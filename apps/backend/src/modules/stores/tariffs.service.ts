import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AddonScope,
  AddonSubscriptionStatus,
  PartnerEntityType,
  type Prisma,
} from '@prisma/client';
import type {
  AddonScope as SharedAddonScope,
  AddonSubscriptionStatus as SharedAddonSubscriptionStatus,
  EntityAddonSubscriptionItem,
  GlobalTariffConfig,
  MarketplaceAddonAdminItem,
  MarketplaceTariffsOverview,
} from '@suma-kaugsai/shared-types';
import type {
  CreateMarketplaceAddonInput,
  EntityAddonGovernanceItemInput,
  UpdateGlobalTariffsInput,
  UpdateMarketplaceAddonInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

// Helper type inference alias for validation input
type GovernanceAddonRow = EntityAddonGovernanceItemInput;

export type SubscriptionWithAddon = Prisma.EntityAddonSubscriptionGetPayload<{
  include: { addon: true };
}>;

@Injectable()
export class TariffsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async getGlobalTariffConfig(): Promise<GlobalTariffConfig> {
    const settings = await this.prisma.setting.findMany({
      where: {
        key: {
          in: [
            'general.currency',
            'marketplace.store_default_commission_percent',
            'marketplace.store_default_fixed_fee',
            'marketplace.cabin_default_commission_percent',
            'marketplace.cabin_default_fixed_fee',
            'marketplace.require_store_approval',
            'marketplace.require_cabin_host_approval',
          ],
        },
      },
      select: { key: true, value: true },
    });

    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    const readNumber = (key: string, fallback: number): number => {
      const val = map[key];
      if (typeof val === 'number' && Number.isFinite(val)) return val;
      if (typeof val === 'string' && val.trim() !== '' && !Number.isNaN(Number(val))) {
        return Number(val);
      }
      return fallback;
    };
    const readBool = (key: string, fallback: boolean): boolean => {
      const val = map[key];
      if (typeof val === 'boolean') return val;
      if (val === 'true') return true;
      if (val === 'false') return false;
      return fallback;
    };

    const currency =
      typeof map['general.currency'] === 'string' && map['general.currency'].trim()
        ? map['general.currency'].trim()
        : 'COP';

    return {
      currency,
      storeDefaultCommissionPercent: readNumber('marketplace.store_default_commission_percent', 10),
      storeDefaultFixedFee: readNumber('marketplace.store_default_fixed_fee', 0),
      cabinDefaultCommissionPercent: readNumber('marketplace.cabin_default_commission_percent', 12),
      cabinDefaultFixedFee: readNumber('marketplace.cabin_default_fixed_fee', 0),
      requireStoreApproval: readBool('marketplace.require_store_approval', true),
      requireCabinHostApproval: readBool('marketplace.require_cabin_host_approval', true),
    };
  }

  async getTariffsOverview(): Promise<MarketplaceTariffsOverview> {
    const [tariffs, addons] = await Promise.all([
      this.getGlobalTariffConfig(),
      this.prisma.marketplaceAddon.findMany({
        where: { deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: {
          _count: {
            select: {
              subscriptions: {
                where: { status: AddonSubscriptionStatus.activo },
              },
            },
          },
        },
      }),
    ]);

    return {
      tariffs,
      addons: addons.map((a) => ({
        id: a.id,
        code: a.code,
        featureKey: a.featureKey,
        name: a.name,
        description: a.description,
        scope: a.scope as SharedAddonScope,
        monthlyPrice: Number(a.monthlyPrice),
        currency: a.currency,
        sortOrder: a.sortOrder,
        isActive: a.isActive,
        activeSubscriptionsCount: a._count.subscriptions,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      })),
    };
  }

  async updateGlobalTariffs(
    input: UpdateGlobalTariffsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<GlobalTariffConfig> {
    const entries: Array<{ key: string; value: Prisma.InputJsonValue; description: string }> = [
      {
        key: 'marketplace.store_default_commission_percent',
        value: input.storeDefaultCommissionPercent,
        description: 'Porcentaje de comisión global por venta para tiendas sin servicios adicionales',
      },
      {
        key: 'marketplace.store_default_fixed_fee',
        value: input.storeDefaultFixedFee,
        description: 'Tarifa fija opcional en COP por pedido de tienda',
      },
      {
        key: 'marketplace.cabin_default_commission_percent',
        value: input.cabinDefaultCommissionPercent,
        description: 'Porcentaje de comisión global por reserva de cabaña',
      },
      {
        key: 'marketplace.cabin_default_fixed_fee',
        value: input.cabinDefaultFixedFee,
        description: 'Tarifa fija opcional en COP por reserva de cabaña',
      },
      {
        key: 'marketplace.require_store_approval',
        value: input.requireStoreApproval,
        description: 'Exige aprobación administrativa por identidad cultural antes de publicar tiendas',
      },
      {
        key: 'marketplace.require_cabin_host_approval',
        value: input.requireCabinHostApproval,
        description: 'Exige aprobación administrativa antes de publicar nuevas entidades de cabañas',
      },
    ];

    await this.prisma.$transaction(
      entries.map((e) =>
        this.prisma.setting.upsert({
          where: { key: e.key },
          update: { value: e.value, groupName: 'tariffs', isPublic: true },
          create: {
            key: e.key,
            value: e.value,
            groupName: 'tariffs',
            description: e.description,
            isPublic: true,
          },
        }),
      ),
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'tariffs',
      action: 'GLOBAL_TARIFFS_UPDATED',
      entityName: 'Setting',
      outcome: 'success',
      after: input as unknown as Record<string, unknown>,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.getGlobalTariffConfig();
  }

  async createAddon(
    input: CreateMarketplaceAddonInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MarketplaceAddonAdminItem> {
    const existing = await this.prisma.marketplaceAddon.findUnique({
      where: { code: input.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ADDON_CODE_EXISTS',
        message: `Ya existe un servicio adicional con el código ${input.code}.`,
      });
    }

    const created = await this.prisma.marketplaceAddon.create({
      data: {
        code: input.code,
        featureKey: input.featureKey,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        scope: input.scope as AddonScope,
        monthlyPrice: input.monthlyPrice,
        currency: input.currency || 'COP',
        sortOrder: input.sortOrder ?? 0,
        isActive: input.isActive ?? true,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'tariffs',
      action: 'MARKETPLACE_ADDON_CREATED',
      entityName: 'MarketplaceAddon',
      entityId: created.id,
      outcome: 'success',
      after: {
        code: created.code,
        name: created.name,
        monthlyPrice: Number(created.monthlyPrice),
        scope: created.scope,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      code: created.code,
      featureKey: created.featureKey,
      name: created.name,
      description: created.description,
      scope: created.scope as SharedAddonScope,
      monthlyPrice: Number(created.monthlyPrice),
      currency: created.currency,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
      activeSubscriptionsCount: 0,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateAddon(
    id: string,
    input: UpdateMarketplaceAddonInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MarketplaceAddonAdminItem> {
    const existing = await this.prisma.marketplaceAddon.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Servicio adicional no encontrado.',
      });
    }

    const updated = await this.prisma.marketplaceAddon.update({
      where: { id },
      data: {
        ...(input.featureKey !== undefined ? { featureKey: input.featureKey } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.scope !== undefined ? { scope: input.scope as AddonScope } : {}),
        ...(input.monthlyPrice !== undefined ? { monthlyPrice: input.monthlyPrice } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        _count: {
          select: {
            subscriptions: { where: { status: AddonSubscriptionStatus.activo } },
          },
        },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'tariffs',
      action: 'MARKETPLACE_ADDON_UPDATED',
      entityName: 'MarketplaceAddon',
      entityId: updated.id,
      outcome: 'success',
      after: {
        code: updated.code,
        name: updated.name,
        monthlyPrice: Number(updated.monthlyPrice),
        isActive: updated.isActive,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      code: updated.code,
      featureKey: updated.featureKey,
      name: updated.name,
      description: updated.description,
      scope: updated.scope as SharedAddonScope,
      monthlyPrice: Number(updated.monthlyPrice),
      currency: updated.currency,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
      activeSubscriptionsCount: updated._count.subscriptions,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async syncEntityAddonsInTx(
    tx: Prisma.TransactionClient,
    params: {
      entityType: PartnerEntityType;
      storeId?: string;
      cabinHostId?: string;
      actorId: string;
      addons: GovernanceAddonRow[];
    },
  ): Promise<void> {
    if (!params.addons.length) return;

    const allowedScopes: AddonScope[] =
      params.entityType === PartnerEntityType.tienda
        ? [AddonScope.tienda, AddonScope.ambos]
        : [AddonScope.cabana, AddonScope.ambos];

    const requestedIds = Array.from(new Set(params.addons.map((a) => a.addonId)));
    const catalogRows = await tx.marketplaceAddon.findMany({
      where: {
        id: { in: requestedIds },
        deletedAt: null,
        scope: { in: allowedScopes },
      },
      select: { id: true },
    });
    const validIds = new Set(catalogRows.map((c) => c.id));

    for (const item of params.addons) {
      if (!validIds.has(item.addonId)) {
        throw new BadRequestException({
          code: 'INVALID_ADDON_FOR_ENTITY',
          message: 'Uno de los servicios adicionales seleccionados no es válido para este tipo de entidad.',
        });
      }

      const existing = await tx.entityAddonSubscription.findFirst({
        where: {
          addonId: item.addonId,
          entityType: params.entityType,
          ...(params.storeId ? { storeId: params.storeId } : { cabinHostId: params.cabinHostId }),
        },
      });

      const now = new Date();
      const isNowActive = item.status === 'activo';
      const data = {
        status: item.status as AddonSubscriptionStatus,
        useGlobalPrice: item.useGlobalPrice,
        customMonthlyPrice: item.useGlobalPrice ? null : (item.customMonthlyPrice ?? 0),
        billingDayOfMonth: item.billingDayOfMonth ?? 1,
        notes: item.notes?.trim() || null,
        ...(isNowActive
          ? {
              approvedById: params.actorId,
              approvedAt: existing?.approvedAt ?? now,
              startsAt: existing?.startsAt ?? now,
              endsAt: null,
            }
          : {}),
        ...(item.status === 'cancelado' ? { endsAt: now } : {}),
      };

      if (existing) {
        await tx.entityAddonSubscription.update({
          where: { id: existing.id },
          data,
        });
      } else {
        await tx.entityAddonSubscription.create({
          data: {
            addonId: item.addonId,
            entityType: params.entityType,
            storeId: params.storeId ?? null,
            cabinHostId: params.cabinHostId ?? null,
            ...data,
          },
        });
      }
    }
  }

  mapAddonSubscription(sub: SubscriptionWithAddon): EntityAddonSubscriptionItem {
    const globalPrice = Number(sub.addon.monthlyPrice);
    const customPrice = sub.customMonthlyPrice !== null ? Number(sub.customMonthlyPrice) : null;
    const effectiveMonthlyPrice = sub.useGlobalPrice ? globalPrice : (customPrice ?? globalPrice);

    return {
      id: sub.id,
      addonId: sub.addonId,
      addonCode: sub.addon.code,
      featureKey: sub.addon.featureKey,
      addonName: sub.addon.name,
      addonDescription: sub.addon.description,
      globalMonthlyPrice: globalPrice,
      currency: sub.addon.currency,
      status: sub.status as SharedAddonSubscriptionStatus,
      useGlobalPrice: sub.useGlobalPrice,
      customMonthlyPrice: customPrice,
      effectiveMonthlyPrice,
      billingDayOfMonth: sub.billingDayOfMonth,
      startsAt: sub.startsAt ? sub.startsAt.toISOString() : null,
      endsAt: sub.endsAt ? sub.endsAt.toISOString() : null,
      notes: sub.notes,
      approvedAt: sub.approvedAt ? sub.approvedAt.toISOString() : null,
    };
  }
}
