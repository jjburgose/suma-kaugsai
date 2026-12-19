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
import {
  DEFAULT_STORE_CAPABILITIES,
  type AddonScope as SharedAddonScope,
  type AddonSubscriptionStatus as SharedAddonSubscriptionStatus,
  type EntityAddonSubscriptionItem,
  type GlobalTariffConfig,
  type MarketplaceAddonAdminItem,
  type MarketplaceTariffsOverview,
  type StoreCapabilities,
  type SyncStoresGlobalPermissionsResult,
} from '@suma-kaugsai/shared-types';
import type {
  CreateMarketplaceAddonInput,
  EntityAddonGovernanceItemInput,
  SyncStoresGlobalPermissionsInput,
  UpdateGlobalTariffsInput,
  UpdateMarketplaceAddonInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { invalidateGlobalStoreVisibilityCache } from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

// Helper type inference alias for validation input
type GovernanceAddonRow = EntityAddonGovernanceItemInput;

export type SubscriptionWithAddon = Prisma.EntityAddonSubscriptionGetPayload<{
  include: { addon: true };
}>;

function normalizeDefaultStoreCapabilities(raw: unknown): StoreCapabilities {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_STORE_CAPABILITIES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    canManageBranding:
      typeof obj.canManageBranding === 'boolean'
        ? obj.canManageBranding
        : DEFAULT_STORE_CAPABILITIES.canManageBranding,
    canManageProducts:
      typeof obj.canManageProducts === 'boolean'
        ? obj.canManageProducts
        : DEFAULT_STORE_CAPABILITIES.canManageProducts,
    canManageInventory:
      typeof obj.canManageInventory === 'boolean'
        ? obj.canManageInventory
        : DEFAULT_STORE_CAPABILITIES.canManageInventory,
    canManageOrders:
      typeof obj.canManageOrders === 'boolean'
        ? obj.canManageOrders
        : DEFAULT_STORE_CAPABILITIES.canManageOrders,
    canManageSuppliers:
      typeof obj.canManageSuppliers === 'boolean'
        ? obj.canManageSuppliers
        : DEFAULT_STORE_CAPABILITIES.canManageSuppliers,
    canViewFinancialSummary:
      typeof obj.canViewFinancialSummary === 'boolean'
        ? obj.canViewFinancialSummary
        : DEFAULT_STORE_CAPABILITIES.canViewFinancialSummary,
    canExportExcel:
      typeof obj.canExportExcel === 'boolean'
        ? obj.canExportExcel
        : Boolean(DEFAULT_STORE_CAPABILITIES.canExportExcel),
  };
}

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
            'marketplace.store_default_show_brand_publicly',
            'marketplace.store_default_show_contact_publicly',
            'marketplace.store_default_show_address_publicly',
            'marketplace.store_default_show_social_links_publicly',
            'marketplace.store_default_capabilities',
            'marketplace.product_special_commission_surcharge_percent',
            'marketplace.product_special_default_duration_days',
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
      storeDefaultPermissions: {
        showBrandPublicly: readBool('marketplace.store_default_show_brand_publicly', false),
        showContactPublicly: readBool('marketplace.store_default_show_contact_publicly', false),
        showAddressPublicly: readBool('marketplace.store_default_show_address_publicly', false),
        showSocialLinksPublicly: readBool(
          'marketplace.store_default_show_social_links_publicly',
          false,
        ),
        capabilities: normalizeDefaultStoreCapabilities(map['marketplace.store_default_capabilities']),
      },
      productSpecialCommissionSurchargePercent: readNumber(
        'marketplace.product_special_commission_surcharge_percent',
        3,
      ),
      productSpecialDefaultDurationDays: Math.max(
        1,
        Math.round(readNumber('marketplace.product_special_default_duration_days', 30)),
      ),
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
    const entries: Array<{
      key: string;
      value: Prisma.InputJsonValue;
      description: string;
      isPublic: boolean;
    }> = [
      {
        key: 'marketplace.store_default_commission_percent',
        value: input.storeDefaultCommissionPercent,
        description: 'Porcentaje de comisión global por venta para tiendas sin servicios adicionales',
        isPublic: true,
      },
      {
        key: 'marketplace.store_default_fixed_fee',
        value: input.storeDefaultFixedFee,
        description: 'Tarifa fija opcional en COP por pedido de tienda',
        isPublic: true,
      },
      {
        key: 'marketplace.cabin_default_commission_percent',
        value: input.cabinDefaultCommissionPercent,
        description: 'Porcentaje de comisión global por reserva de cabaña',
        isPublic: true,
      },
      {
        key: 'marketplace.cabin_default_fixed_fee',
        value: input.cabinDefaultFixedFee,
        description: 'Tarifa fija opcional en COP por reserva de cabaña',
        isPublic: true,
      },
      {
        key: 'marketplace.require_store_approval',
        value: input.requireStoreApproval,
        description: 'Exige aprobación administrativa por identidad cultural antes de publicar tiendas',
        isPublic: true,
      },
      {
        key: 'marketplace.require_cabin_host_approval',
        value: input.requireCabinHostApproval,
        description: 'Exige aprobación administrativa antes de publicar nuevas entidades de cabañas',
        isPublic: true,
      },
    ];

    if (input.storeDefaultPermissions) {
      const p = input.storeDefaultPermissions;
      entries.push(
        {
          key: 'marketplace.store_default_show_brand_publicly',
          value: p.showBrandPublicly,
          description: 'Permiso inicial de visibilidad de marca/nombre al crear nuevas tiendas',
          isPublic: false,
        },
        {
          key: 'marketplace.store_default_show_contact_publicly',
          value: p.showContactPublicly,
          description: 'Permiso inicial de visibilidad de contacto directo al crear nuevas tiendas',
          isPublic: false,
        },
        {
          key: 'marketplace.store_default_show_address_publicly',
          value: p.showAddressPublicly,
          description: 'Permiso inicial de visibilidad de dirección física al crear nuevas tiendas',
          isPublic: false,
        },
        {
          key: 'marketplace.store_default_show_social_links_publicly',
          value: p.showSocialLinksPublicly,
          description: 'Permiso inicial de visibilidad de redes sociales al crear nuevas tiendas',
          isPublic: false,
        },
        {
          key: 'marketplace.store_default_capabilities',
          value: p.capabilities as unknown as Prisma.InputJsonValue,
          description: 'Matriz inicial de capacidades operativas asignada al crear nuevas tiendas',
          isPublic: false,
        },
      );
    }

    if (input.productSpecialCommissionSurchargePercent !== undefined) {
      entries.push({
        key: 'marketplace.product_special_commission_surcharge_percent',
        value: input.productSpecialCommissionSurchargePercent,
        description:
          'Recargo sugerido en % sobre la comisión base cuando un producto recibe permisos especiales',
        isPublic: true,
      });
    }

    if (input.productSpecialDefaultDurationDays !== undefined) {
      entries.push({
        key: 'marketplace.product_special_default_duration_days',
        value: input.productSpecialDefaultDurationDays,
        description: 'Vigencia estándar en días para permisos especiales aprobados en productos',
        isPublic: true,
      });
    }

    await this.prisma.$transaction(
      entries.map((e) =>
        this.prisma.setting.upsert({
          where: { key: e.key },
          update: { value: e.value, groupName: 'tariffs', isPublic: e.isPublic },
          create: {
            key: e.key,
            value: e.value,
            groupName: 'tariffs',
            description: e.description,
            isPublic: e.isPublic,
          },
        }),
      ),
    );

    invalidateGlobalStoreVisibilityCache();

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

  /**
   * Sincroniza la plantilla global de permisos de tienda con las tiendas existentes,
   * protegiendo tiendas oficiales, tiendas con planes/servicios mensuales activos
   * y (por defecto) tiendas con tarifas personalizadas.
   */
  async syncExistingStoresWithGlobalDefaults(
    input: SyncStoresGlobalPermissionsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SyncStoresGlobalPermissionsResult> {
    const tariffs = await this.getGlobalTariffConfig();
    const defaults = tariffs.storeDefaultPermissions ?? {
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      showSocialLinksPublicly: false,
      capabilities: { ...DEFAULT_STORE_CAPABILITIES },
    };

    const stores = await this.prisma.store.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        isOfficial: true,
        useGlobalCommission: true,
        addonSubscriptions: {
          where: { status: AddonSubscriptionStatus.activo },
          select: { id: true, addon: { select: { name: true } } },
        },
      },
      orderBy: [{ isOfficial: 'desc' }, { name: 'asc' }],
    });

    const syncedStores: Array<{ id: string; name: string }> = [];
    const skippedStores: Array<{ id: string; name: string; reason: string }> = [];

    for (const store of stores) {
      if (store.isOfficial) {
        skippedStores.push({
          id: store.id,
          name: store.name,
          reason: 'Tienda oficial de Suma Kaugsai (configuración propia protegida)',
        });
        continue;
      }

      if (store.addonSubscriptions.length > 0) {
        const planNames = store.addonSubscriptions.map((s) => s.addon.name).join(', ');
        skippedStores.push({
          id: store.id,
          name: store.name,
          reason: `Tiene ${store.addonSubscriptions.length} plan(es)/servicio(s) mensual(es) activo(s): ${planNames}`,
        });
        continue;
      }

      if (!store.useGlobalCommission && !input.includeCustomTariffStores) {
        skippedStores.push({
          id: store.id,
          name: store.name,
          reason: 'Tiene tarifa de comisión personalizada (acuerdo independiente)',
        });
        continue;
      }

      syncedStores.push({ id: store.id, name: store.name });
    }

    if (!input.dryRun && syncedStores.length > 0) {
      const targetIds = syncedStores.map((s) => s.id);
      await this.prisma.store.updateMany({
        where: { id: { in: targetIds } },
        data: {
          showBrandPublicly: defaults.showBrandPublicly,
          showContactPublicly: defaults.showContactPublicly,
          showAddressPublicly: defaults.showAddressPublicly,
          showSocialLinksPublicly: defaults.showSocialLinksPublicly,
          capabilities: defaults.capabilities as unknown as Prisma.InputJsonValue,
        },
      });

      await this.auditService.record({
        userId: actor.id,
        module: 'tariffs',
        action: 'GLOBAL_STORE_PERMISSIONS_SYNCED',
        entityName: 'Store',
        outcome: 'success',
        after: {
          syncedCount: syncedStores.length,
          skippedCount: skippedStores.length,
          includeCustomTariffStores: input.includeCustomTariffStores,
          syncedStoreIds: targetIds,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
    }

    return {
      dryRun: input.dryRun,
      totalEvaluated: stores.length,
      syncedCount: syncedStores.length,
      skippedCount: skippedStores.length,
      syncedStores,
      skippedStores,
    };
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
