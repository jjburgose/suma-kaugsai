import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AddonSubscriptionStatus,
  FinancialEntryStatus,
  MonthlyChargeStatus,
  PartnerEntityType,
  PaymentMethod,
  Prisma,
  SettlementStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  type DocumentVerificationStatus,
  type MarketplaceFinanceOverview,
  type MonthlyChargeStatus as SharedMonthlyChargeStatus,
  type PartnerBalanceRow,
  type PartnerEntityType as SharedPartnerEntityType,
  type PartnerLedgerItem,
  type PartnerMonthlyChargeItem,
  type SettlementStatus as SharedSettlementStatus,
} from '@suma-kaugsai/shared-types';
import type {
  GenerateMonthlyChargesInput,
  UpdateMonthlyChargeStatusInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { TariffsService } from '../stores/tariffs.service';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function canViewFinancialSummaryFromJson(raw: Prisma.JsonValue | null): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true;
  const obj = raw as Record<string, unknown>;
  return typeof obj.canViewFinancialSummary === 'boolean' ? obj.canViewFinancialSummary : true;
}

@Injectable()
export class PartnerFinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tariffsService: TariffsService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Registra de forma idempotente el desglose inmutable de comisión Suma Kaugsai y neto por girar
   * cada vez que se verifica un pago de pedido de tienda (no oficial) o reserva de cabaña.
   */
  async recordLedgerForVerifiedPaymentInTx(
    tx: Prisma.TransactionClient,
    payment: {
      id: string;
      orderId: string | null;
      cabinBookingId: string | null;
      amount: Prisma.Decimal;
      currency: string;
      referenceCode: string;
    },
  ): Promise<void> {
    if (!payment.orderId && !payment.cabinBookingId) return;

    const existing = await tx.partnerLedgerEntry.findFirst({
      where: { paymentId: payment.id },
      select: { id: true },
    });
    if (existing) return;

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const grossAmount = Number(payment.amount);

    if (payment.orderId) {
      const order = await tx.order.findUnique({
        where: { id: payment.orderId },
        include: {
          store: true,
          items: {
            select: {
              productNameSnapshot: true,
              lineTotal: true,
              commissionPercentSnapshot: true,
            },
          },
        },
      });
      if (!order?.store || order.store.isOfficial) {
        return;
      }

      const storeBasePct = order.store.useGlobalCommission
        ? tariffs.storeDefaultCommissionPercent
        : Number(order.store.commissionPercent ?? tariffs.storeDefaultCommissionPercent);
      const fixedFee = order.store.useGlobalCommission
        ? tariffs.storeDefaultFixedFee
        : Number(order.store.fixedFeeAmount ?? tariffs.storeDefaultFixedFee);

      const orderItems = order.items ?? [];
      const hasSpecialLineRate = orderItems.some(
        (item) => item.commissionPercentSnapshot !== null && item.commissionPercentSnapshot !== undefined,
      );

      let effectivePct = storeBasePct;
      let rawVariableFee = round2((grossAmount * storeBasePct) / 100);
      let extraNote = '';

      if (hasSpecialLineRate && orderItems.length > 0) {
        const itemsSubtotal = orderItems.reduce((sum, item) => sum + Number(item.lineTotal), 0);
        const rawLinesCommission = orderItems.reduce((sum, item) => {
          const itemPct =
            item.commissionPercentSnapshot !== null && item.commissionPercentSnapshot !== undefined
              ? Number(item.commissionPercentSnapshot)
              : storeBasePct;
          return sum + round2((Number(item.lineTotal) * itemPct) / 100);
        }, 0);

        const nonItemAmount = Math.max(0, round2(grossAmount - itemsSubtotal));
        const nonItemFee = round2((nonItemAmount * storeBasePct) / 100);

        // Si el pago fuera menor al subtotal (ej. descuento o pago parcial), escalamos proporcionalmente
        const ratio =
          itemsSubtotal > 0 && grossAmount < itemsSubtotal ? grossAmount / itemsSubtotal : 1;
        rawVariableFee = round2(rawLinesCommission * ratio + nonItemFee);
        effectivePct = grossAmount > 0 ? round2((rawVariableFee / grossAmount) * 100) : storeBasePct;

        const specialItemsSummary = orderItems
          .filter((i) => i.commissionPercentSnapshot !== null)
          .map((i) => `${i.productNameSnapshot} (${Number(i.commissionPercentSnapshot)}%)`)
          .join(', ');
        if (specialItemsSummary) {
          extraNote = ` · Comisión diferencial por producto: ${specialItemsSummary}`;
        }
      }

      const rawFee = round2(rawVariableFee + fixedFee);
      const platformFeeAmount = Math.min(grossAmount, Math.max(0, rawFee));
      const netPartnerAmount = round2(Math.max(0, grossAmount - platformFeeAmount));

      await tx.partnerLedgerEntry.create({
        data: {
          entityType: PartnerEntityType.tienda,
          storeId: order.store.id,
          paymentId: payment.id,
          orderId: order.id,
          grossAmount: new Prisma.Decimal(grossAmount),
          commissionPercentSnapshot: new Prisma.Decimal(effectivePct),
          fixedFeeSnapshot: new Prisma.Decimal(fixedFee),
          platformFeeAmount: new Prisma.Decimal(platformFeeAmount),
          netPartnerAmount: new Prisma.Decimal(netPartnerAmount),
          currency: payment.currency,
          settlementStatus: SettlementStatus.pendiente_liquidacion,
          notes: `Pedido ${order.code} · Pago ${payment.referenceCode}${extraNote}`,
        },
      });
      return;
    }

    if (payment.cabinBookingId) {
      const booking = await tx.cabinBooking.findUnique({
        where: { id: payment.cabinBookingId },
        include: {
          cabin: {
            include: { host: true },
          },
        },
      });
      const host = booking?.cabin?.host;
      if (!booking || !host) return;

      const pct = host.useGlobalCommission
        ? tariffs.cabinDefaultCommissionPercent
        : Number(host.commissionPercent ?? tariffs.cabinDefaultCommissionPercent);
      const fixedFee = host.useGlobalCommission
        ? tariffs.cabinDefaultFixedFee
        : Number(host.fixedFeeAmount ?? tariffs.cabinDefaultFixedFee);

      const rawFee = round2((grossAmount * pct) / 100 + fixedFee);
      const platformFeeAmount = Math.min(grossAmount, Math.max(0, rawFee));
      const netPartnerAmount = round2(Math.max(0, grossAmount - platformFeeAmount));

      await tx.partnerLedgerEntry.create({
        data: {
          entityType: PartnerEntityType.cabana_host,
          cabinHostId: host.id,
          paymentId: payment.id,
          cabinBookingId: booking.id,
          grossAmount: new Prisma.Decimal(grossAmount),
          commissionPercentSnapshot: new Prisma.Decimal(pct),
          fixedFeeSnapshot: new Prisma.Decimal(fixedFee),
          platformFeeAmount: new Prisma.Decimal(platformFeeAmount),
          netPartnerAmount: new Prisma.Decimal(netPartnerAmount),
          currency: payment.currency,
          settlementStatus: SettlementStatus.pendiente_liquidacion,
          notes: `Reserva cabaña ${booking.code} · Pago ${payment.referenceCode}`,
        },
      });
    }
  }

  async getMarketplaceOverview(actor: AuthenticatedUser): Promise<MarketplaceFinanceOverview> {
    const isGlobalView =
      actor.permissionSet.has(PERMISSIONS.FINANCE_READ) ||
      actor.permissionSet.has(PERMISSIONS.PARTNER_FINANCE_MANAGE);

    const tariffs = await this.tariffsService.getGlobalTariffConfig();

    const [storesRaw, hostsRaw] = await Promise.all([
      this.prisma.store.findMany({
        where: {
          deletedAt: null,
          ...(isGlobalView ? { isOfficial: false } : { userId: actor.id }),
        },
        include: {
          user: {
            select: {
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
          billingProfile: {
            include: {
              bankAccounts: {
                where: { deletedAt: null },
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              },
            },
          },
          addonSubscriptions: {
            where: { status: AddonSubscriptionStatus.activo },
            include: { addon: true },
          },
        },
      }),
      this.prisma.cabinHost.findMany({
        where: {
          deletedAt: null,
          ...(isGlobalView ? {} : { userId: actor.id }),
        },
        include: {
          user: {
            select: {
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
          billingProfile: {
            include: {
              bankAccounts: {
                where: { deletedAt: null },
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
              },
            },
          },
          addonSubscriptions: {
            where: { status: AddonSubscriptionStatus.activo },
            include: { addon: true },
          },
        },
      }),
    ]);

    const stores = isGlobalView
      ? storesRaw
      : storesRaw.filter((s) => canViewFinancialSummaryFromJson(s.capabilities));
    const hosts = isGlobalView
      ? hostsRaw
      : hostsRaw.filter((h) => canViewFinancialSummaryFromJson(h.capabilities));

    const allowedStoreIds = stores.map((s) => s.id);
    const allowedHostIds = hosts.map((h) => h.id);

    const ledgerWhere: Prisma.PartnerLedgerEntryWhereInput = isGlobalView
      ? {}
      : {
          OR: [
            ...(allowedStoreIds.length ? [{ storeId: { in: allowedStoreIds } }] : []),
            ...(allowedHostIds.length ? [{ cabinHostId: { in: allowedHostIds } }] : []),
          ],
        };

    const chargesWhere: Prisma.PartnerMonthlyChargeWhereInput = isGlobalView
      ? {}
      : {
          OR: [
            ...(allowedStoreIds.length ? [{ storeId: { in: allowedStoreIds } }] : []),
            ...(allowedHostIds.length ? [{ cabinHostId: { in: allowedHostIds } }] : []),
          ],
        };

    const hasScopedEntities = isGlobalView || allowedStoreIds.length > 0 || allowedHostIds.length > 0;

    const [ledgerRows, chargeRows, ceremonyAndOfficialIncomes] = hasScopedEntities
      ? await Promise.all([
          this.prisma.partnerLedgerEntry.findMany({
            where: ledgerWhere,
            include: {
              store: { select: { id: true, name: true } },
              cabinHost: { select: { id: true, name: true } },
              payment: { select: { referenceCode: true } },
              order: { select: { code: true } },
              cabinBooking: { select: { code: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 200,
          }),
          this.prisma.partnerMonthlyCharge.findMany({
            where: chargesWhere,
            include: {
              store: { select: { id: true, name: true } },
              cabinHost: { select: { id: true, name: true } },
              subscription: {
                include: { addon: { select: { name: true } } },
              },
            },
            orderBy: [{ billingPeriod: 'desc' }, { createdAt: 'desc' }],
            take: 200,
          }),
          isGlobalView
            ? this.prisma.income.aggregate({
                where: {
                  status: FinancialEntryStatus.pagado,
                  sourceType: { in: ['reserva_ceremonia', 'ceremonia_manual', 'manual'] },
                },
                _sum: { amount: true },
              })
            : Promise.resolve({ _sum: { amount: null } }),
        ])
      : [[], [], { _sum: { amount: null } }];

    // Construir balances por tienda y entidad de cabañas
    const balanceMap = new Map<string, PartnerBalanceRow>();

    for (const s of stores) {
      const primaryBank = s.billingProfile?.bankAccounts[0] ?? null;
      const activeMonthly = s.addonSubscriptions.reduce(
        (sum, sub) =>
          sum +
          (sub.useGlobalPrice
            ? Number(sub.addon.monthlyPrice)
            : Number(sub.customMonthlyPrice ?? sub.addon.monthlyPrice)),
        0,
      );
      balanceMap.set(`tienda:${s.id}`, {
        entityType: 'tienda',
        entityId: s.id,
        entityName: s.name,
        ownerName: s.user.profile
          ? `${s.user.profile.firstName} ${s.user.profile.lastName}`.trim()
          : s.user.email,
        ownerEmail: s.user.email,
        effectiveCommissionPercent: s.useGlobalCommission
          ? tariffs.storeDefaultCommissionPercent
          : Number(s.commissionPercent ?? tariffs.storeDefaultCommissionPercent),
        activeMonthlyAddonsTotal: round2(activeMonthly),
        grossSalesTotal: 0,
        platformCommissionTotal: 0,
        netPendingPayout: 0,
        netSettledTotal: 0,
        pendingMonthlyCharges: 0,
        netAfterPendingCharges: 0,
        billingStatus: s.billingProfile
          ? (s.billingProfile.verificationStatus as DocumentVerificationStatus)
          : 'sin_perfil',
        primaryBankSummary: primaryBank
          ? `${primaryBank.bankName} •••• ${primaryBank.accountLast4} (${primaryBank.verificationStatus})`
          : null,
      });
    }

    for (const h of hosts) {
      const primaryBank = h.billingProfile?.bankAccounts[0] ?? null;
      const activeMonthly = h.addonSubscriptions.reduce(
        (sum, sub) =>
          sum +
          (sub.useGlobalPrice
            ? Number(sub.addon.monthlyPrice)
            : Number(sub.customMonthlyPrice ?? sub.addon.monthlyPrice)),
        0,
      );
      balanceMap.set(`cabana_host:${h.id}`, {
        entityType: 'cabana_host',
        entityId: h.id,
        entityName: h.name,
        ownerName: h.user.profile
          ? `${h.user.profile.firstName} ${h.user.profile.lastName}`.trim()
          : h.user.email,
        ownerEmail: h.user.email,
        effectiveCommissionPercent: h.useGlobalCommission
          ? tariffs.cabinDefaultCommissionPercent
          : Number(h.commissionPercent ?? tariffs.cabinDefaultCommissionPercent),
        activeMonthlyAddonsTotal: round2(activeMonthly),
        grossSalesTotal: 0,
        platformCommissionTotal: 0,
        netPendingPayout: 0,
        netSettledTotal: 0,
        pendingMonthlyCharges: 0,
        netAfterPendingCharges: 0,
        billingStatus: h.billingProfile
          ? (h.billingProfile.verificationStatus as DocumentVerificationStatus)
          : 'sin_perfil',
        primaryBankSummary: primaryBank
          ? `${primaryBank.bankName} •••• ${primaryBank.accountLast4} (${primaryBank.verificationStatus})`
          : null,
      });
    }

    let grossPartnerVolume = 0;
    let platformCommissionsEarned = 0;
    let thirdPartyPendingPayout = 0;
    let thirdPartySettledPayout = 0;

    for (const entry of ledgerRows) {
      if (entry.settlementStatus === SettlementStatus.anulado) continue;
      const gross = Number(entry.grossAmount);
      const fee = Number(entry.platformFeeAmount);
      const net = Number(entry.netPartnerAmount);

      grossPartnerVolume += gross;
      platformCommissionsEarned += fee;
      if (entry.settlementStatus === SettlementStatus.girado) {
        thirdPartySettledPayout += net;
      } else {
        thirdPartyPendingPayout += net;
      }

      const key =
        entry.entityType === PartnerEntityType.tienda
          ? `tienda:${entry.storeId}`
          : `cabana_host:${entry.cabinHostId}`;
      const row = balanceMap.get(key);
      if (row) {
        row.grossSalesTotal = round2(row.grossSalesTotal + gross);
        row.platformCommissionTotal = round2(row.platformCommissionTotal + fee);
        if (entry.settlementStatus === SettlementStatus.girado) {
          row.netSettledTotal = round2(row.netSettledTotal + net);
        } else {
          row.netPendingPayout = round2(row.netPendingPayout + net);
        }
      }
    }

    let monthlyAddonsBilled = 0;
    let monthlyAddonsCollected = 0;
    let monthlyAddonsPending = 0;

    for (const charge of chargeRows) {
      if (charge.status === MonthlyChargeStatus.anulado) continue;
      const amt = Number(charge.amount);
      monthlyAddonsBilled += amt;
      if (
        charge.status === MonthlyChargeStatus.pagado ||
        charge.status === MonthlyChargeStatus.descontado_de_liquidacion
      ) {
        monthlyAddonsCollected += amt;
      } else if (charge.status === MonthlyChargeStatus.pendiente) {
        monthlyAddonsPending += amt;
        const key =
          charge.entityType === PartnerEntityType.tienda
            ? `tienda:${charge.storeId}`
            : `cabana_host:${charge.cabinHostId}`;
        const row = balanceMap.get(key);
        if (row) {
          row.pendingMonthlyCharges = round2(row.pendingMonthlyCharges + amt);
        }
      }
    }

    const balances = Array.from(balanceMap.values()).map((row) => ({
      ...row,
      netAfterPendingCharges: round2(row.netPendingPayout - row.pendingMonthlyCharges),
    }));

    const baseDirectRevenue = Number(ceremonyAndOfficialIncomes._sum.amount ?? 0);

    const recentLedger: PartnerLedgerItem[] = ledgerRows.slice(0, 60).map((entry) => ({
      id: entry.id,
      entityType: entry.entityType as SharedPartnerEntityType,
      entityId: entry.storeId ?? entry.cabinHostId ?? null,
      entityName: entry.store?.name ?? entry.cabinHost?.name ?? 'Entidad',
      paymentId: entry.paymentId,
      paymentReference: entry.payment?.referenceCode ?? null,
      orderCode: entry.order?.code ?? null,
      cabinBookingCode: entry.cabinBooking?.code ?? null,
      grossAmount: Number(entry.grossAmount),
      commissionPercentSnapshot: Number(entry.commissionPercentSnapshot),
      fixedFeeSnapshot: Number(entry.fixedFeeSnapshot),
      platformFeeAmount: Number(entry.platformFeeAmount),
      netPartnerAmount: Number(entry.netPartnerAmount),
      currency: entry.currency,
      settlementStatus: entry.settlementStatus as SharedSettlementStatus,
      settledAt: entry.settledAt ? entry.settledAt.toISOString() : null,
      notes: entry.notes,
      createdAt: entry.createdAt.toISOString(),
    }));

    const monthlyCharges: PartnerMonthlyChargeItem[] = chargeRows.slice(0, 80).map((charge) => ({
      id: charge.id,
      entityType: charge.entityType as SharedPartnerEntityType,
      entityId: charge.storeId ?? charge.cabinHostId ?? null,
      entityName: charge.store?.name ?? charge.cabinHost?.name ?? 'Entidad',
      subscriptionId: charge.subscriptionId,
      addonName: charge.subscription?.addon.name ?? null,
      billingPeriod: charge.billingPeriod,
      concept: charge.concept,
      amount: Number(charge.amount),
      currency: charge.currency,
      status: charge.status as SharedMonthlyChargeStatus,
      dueDate: charge.dueDate ? charge.dueDate.toISOString() : null,
      paidAt: charge.paidAt ? charge.paidAt.toISOString() : null,
      incomeId: charge.incomeId,
      notes: charge.notes,
      createdAt: charge.createdAt.toISOString(),
    }));

    return {
      isGlobalView,
      currency: tariffs.currency,
      summary: {
        grossPartnerVolume: round2(grossPartnerVolume),
        platformCommissionsEarned: round2(platformCommissionsEarned),
        monthlyAddonsBilled: round2(monthlyAddonsBilled),
        monthlyAddonsCollected: round2(monthlyAddonsCollected),
        monthlyAddonsPending: round2(monthlyAddonsPending),
        thirdPartyPendingPayout: round2(thirdPartyPendingPayout),
        thirdPartySettledPayout: round2(thirdPartySettledPayout),
        platformOwnRevenueEstimate: round2(
          baseDirectRevenue + platformCommissionsEarned + monthlyAddonsCollected,
        ),
      },
      balances,
      recentLedger,
      monthlyCharges,
    };
  }

  async generateMonthlyCharges(
    input: GenerateMonthlyChargesInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ billingPeriod: string; createdCount: number; skippedCount: number }> {
    const activeSubs = await this.prisma.entityAddonSubscription.findMany({
      where: {
        status: AddonSubscriptionStatus.activo,
      },
      include: {
        addon: true,
        store: { select: { id: true, name: true, isActive: true, deletedAt: true } },
        cabinHost: { select: { id: true, name: true, isActive: true, deletedAt: true } },
      },
    });

    let createdCount = 0;
    let skippedCount = 0;

    const [yearStr, monthStr] = input.billingPeriod.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);

    for (const sub of activeSubs) {
      if (sub.entityType === PartnerEntityType.tienda && (!sub.store || sub.store.deletedAt || !sub.store.isActive)) {
        skippedCount++;
        continue;
      }
      if (
        sub.entityType === PartnerEntityType.cabana_host &&
        (!sub.cabinHost || sub.cabinHost.deletedAt || !sub.cabinHost.isActive)
      ) {
        skippedCount++;
        continue;
      }

      const existing = await this.prisma.partnerMonthlyCharge.findFirst({
        where: {
          subscriptionId: sub.id,
          billingPeriod: input.billingPeriod,
          status: { not: MonthlyChargeStatus.anulado },
        },
        select: { id: true },
      });
      if (existing) {
        skippedCount++;
        continue;
      }

      const effectiveAmount = sub.useGlobalPrice
        ? Number(sub.addon.monthlyPrice)
        : Number(sub.customMonthlyPrice ?? sub.addon.monthlyPrice);
      if (effectiveAmount <= 0) {
        skippedCount++;
        continue;
      }

      const entityName = sub.store?.name ?? sub.cabinHost?.name ?? 'Aliado';
      const dueDay = Math.min(28, Math.max(1, sub.billingDayOfMonth || 5));
      const dueDate = new Date(Date.UTC(year, month - 1, dueDay, 23, 59, 59));

      await this.prisma.partnerMonthlyCharge.create({
        data: {
          entityType: sub.entityType,
          storeId: sub.storeId,
          cabinHostId: sub.cabinHostId,
          subscriptionId: sub.id,
          billingPeriod: input.billingPeriod,
          concept: `${sub.addon.name} (${input.billingPeriod}) — ${entityName}`,
          amount: new Prisma.Decimal(round2(effectiveAmount)),
          currency: sub.addon.currency,
          status: MonthlyChargeStatus.pendiente,
          dueDate,
        },
      });
      createdCount++;
    }

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'MONTHLY_CHARGES_GENERATED',
      entityName: 'PartnerMonthlyCharge',
      outcome: 'success',
      after: { billingPeriod: input.billingPeriod, createdCount, skippedCount },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { billingPeriod: input.billingPeriod, createdCount, skippedCount };
  }

  async updateMonthlyChargeStatus(
    id: string,
    input: UpdateMonthlyChargeStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PartnerMonthlyChargeItem> {
    const existing = await this.prisma.partnerMonthlyCharge.findUnique({
      where: { id },
      include: {
        store: { select: { id: true, name: true } },
        cabinHost: { select: { id: true, name: true } },
        subscription: { include: { addon: { select: { name: true } } } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cargo mensual no encontrado.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      let incomeId = existing.incomeId;
      const now = new Date();

      if (
        (input.status === 'pagado' || input.status === 'descontado_de_liquidacion') &&
        !incomeId
      ) {
        const category =
          (await tx.financialCategory.findUnique({ where: { code: 'ING_SERVICIOS_MENSUALES' } })) ??
          (await tx.financialCategory.findFirst({ where: { type: 'ingreso', isActive: true } }));

        if (category) {
          const income = await tx.income.create({
            data: {
              categoryId: category.id,
              sourceType: 'servicio_mensual_aliado',
              concept: existing.concept,
              amount: existing.amount,
              currency: existing.currency,
              paymentMethod:
                input.status === 'descontado_de_liquidacion'
                  ? PaymentMethod.otro
                  : PaymentMethod.transferencia_bancaria,
              status: FinancialEntryStatus.pagado,
              occurredAt: now,
              recordedById: actor.id,
              notes: input.notes?.trim() || `Periodo ${existing.billingPeriod}`,
            },
            select: { id: true },
          });
          incomeId = income.id;
        }
      }

      return tx.partnerMonthlyCharge.update({
        where: { id },
        data: {
          status: input.status as MonthlyChargeStatus,
          incomeId,
          paidAt:
            input.status === 'pagado' || input.status === 'descontado_de_liquidacion'
              ? existing.paidAt ?? now
              : null,
          ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        },
        include: {
          store: { select: { id: true, name: true } },
          cabinHost: { select: { id: true, name: true } },
          subscription: { include: { addon: { select: { name: true } } } },
        },
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'finance',
      action: 'MONTHLY_CHARGE_STATUS_UPDATED',
      entityName: 'PartnerMonthlyCharge',
      entityId: id,
      outcome: 'success',
      after: { status: updated.status, incomeId: updated.incomeId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      entityType: updated.entityType as SharedPartnerEntityType,
      entityId: updated.storeId ?? updated.cabinHostId ?? null,
      entityName: updated.store?.name ?? updated.cabinHost?.name ?? 'Entidad',
      subscriptionId: updated.subscriptionId,
      addonName: updated.subscription?.addon.name ?? null,
      billingPeriod: updated.billingPeriod,
      concept: updated.concept,
      amount: Number(updated.amount),
      currency: updated.currency,
      status: updated.status as SharedMonthlyChargeStatus,
      dueDate: updated.dueDate ? updated.dueDate.toISOString() : null,
      paidAt: updated.paidAt ? updated.paidAt.toISOString() : null,
      incomeId: updated.incomeId,
      notes: updated.notes,
      createdAt: updated.createdAt.toISOString(),
    };
  }
}
