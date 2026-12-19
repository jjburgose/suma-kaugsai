import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AddonScope,
  AddonSubscriptionStatus,
  ApprovalStatus,
  PartnerEntityType,
  type Prisma,
  ProductStatus,
  ReviewModerationMode,
} from '@prisma/client';
import {
  DEFAULT_STORE_CAPABILITIES,
  PERMISSIONS,
  type ApprovalStatus as SharedApprovalStatus,
  type GlobalTariffConfig,
  type ProductItem,
  type PublicStoreCard,
  type PublicStoreDetail,
  type ReviewModerationMode as SharedReviewModerationMode,
  type StoreAdminItem,
  type StoreCapabilities,
} from '@suma-kaugsai/shared-types';
import type {
  CreateStoreInput,
  RequestEntityAddonsInput,
  UpdateStoreGovernanceInput,
  UpdateStoreInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { assertPartnerOwnerEmailVerifiedForApproval } from '../../common/auth/email-verification.guard';
import {
  extractGlobalStoreVisibility,
  mergeEffectiveStoreVisibility,
} from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { TariffsService } from './tariffs.service';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

function normalizeStoreCapabilities(raw: Prisma.JsonValue | null): StoreCapabilities {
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
  };
}

function normalizeSocialLinks(raw: Prisma.JsonValue | null): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return Object.keys(out).length > 0 ? out : null;
}

const STORE_ADMIN_INCLUDE = {
  user: {
    select: {
      email: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  addonSubscriptions: {
    include: { addon: true },
    orderBy: { createdAt: 'asc' as const },
  },
  _count: {
    select: {
      products: { where: { deletedAt: null } },
      orders: { where: { deletedAt: null } },
    },
  },
} satisfies Prisma.StoreInclude;

type StoreWithAdminRelations = Prisma.StoreGetPayload<{ include: typeof STORE_ADMIN_INCLUDE }>;

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tariffsService: TariffsService,
  ) {}

  async listAdminStores(actor: AuthenticatedUser): Promise<StoreAdminItem[]> {
    const canManageAll =
      actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.STORES_APPROVE);

    const [tariffs, rows] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.store.findMany({
        where: {
          deletedAt: null,
          ...(canManageAll ? {} : { userId: actor.id }),
        },
        include: STORE_ADMIN_INCLUDE,
        orderBy: [{ isOfficial: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    return rows.map((row) => this.mapStoreAdminItem(row, tariffs));
  }

  async createStore(
    input: CreateStoreInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<StoreAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);
    const ownerUserId = canManageAll && input.userId ? input.userId : actor.id;

    const owner = await this.prisma.user.findFirst({
      where: { id: ownerUserId, deletedAt: null },
      select: { id: true, email: true },
    });
    if (!owner) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'El usuario propietario seleccionado no existe.',
      });
    }

    const baseSlug = slugify(input.name) || 'tienda-cultural';
    let slug = baseSlug;
    let counter = 1;
    while (await this.prisma.store.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const defaultPerms = tariffs.storeDefaultPermissions;
    const initialApprovalStatus =
      canManageAll && !tariffs.requireStoreApproval
        ? ApprovalStatus.aprobada
        : ApprovalStatus.pendiente_revision;

    const created = await this.prisma.store.create({
      data: {
        userId: ownerUserId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        description: input.description?.trim() || null,
        culturalFocus: input.culturalFocus.trim(),
        logoUrl: input.logoUrl?.trim() || null,
        coverImageUrl: input.coverImageUrl?.trim() || null,
        city: input.city.trim(),
        department: input.department?.trim() || null,
        address: input.address?.trim() || null,
        contactEmail: input.contactEmail?.trim() || owner.email,
        contactPhone: input.contactPhone?.trim() || null,
        contactWhatsapp: input.contactWhatsapp?.trim() || null,
        businessHours: input.businessHours?.trim() || null,
        socialLinks: input.socialLinks
          ? (input.socialLinks as unknown as Prisma.InputJsonValue)
          : undefined,
        shippingPolicy: input.shippingPolicy?.trim() || null,
        returnPolicy: input.returnPolicy?.trim() || null,
        allowsNationalShipping: input.allowsNationalShipping ?? true,
        allowsLocalPickup: input.allowsLocalPickup ?? false,
        defaultShippingFee: input.defaultShippingFee ?? 18000,
        approvalStatus: initialApprovalStatus,
        useGlobalCommission: true,
        showBrandPublicly: defaultPerms?.showBrandPublicly ?? false,
        showContactPublicly: defaultPerms?.showContactPublicly ?? false,
        showAddressPublicly: defaultPerms?.showAddressPublicly ?? false,
        showSocialLinksPublicly: defaultPerms?.showSocialLinksPublicly ?? false,
        capabilities: (defaultPerms?.capabilities ??
          DEFAULT_STORE_CAPABILITIES) as unknown as Prisma.InputJsonValue,
        isActive: input.isActive ?? true,
      },
      include: STORE_ADMIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'stores',
      action: 'STORE_CREATED',
      entityName: 'Store',
      entityId: created.id,
      outcome: 'success',
      after: {
        name: created.name,
        ownerUserId: created.userId,
        city: created.city,
        approvalStatus: created.approvalStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapStoreAdminItem(created, tariffs);
  }

  async updateStore(
    id: string,
    input: UpdateStoreInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<StoreAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);
    const existing = await this.prisma.store.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tienda no encontrada.',
      });
    }

    if (!canManageAll) {
      if (existing.userId !== actor.id) {
        await this.auditService.record({
          userId: actor.id,
          module: 'stores',
          action: 'STORE_ACCESS_DENIED',
          entityName: 'Store',
          entityId: id,
          outcome: 'denied',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes modificar tiendas de tu propiedad.',
        });
      }
      const caps = normalizeStoreCapabilities(existing.capabilities);
      if (!caps.canManageBranding) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la edición de perfil/marca para esta tienda.',
        });
      }
    }

    const updated = await this.prisma.store.update({
      where: { id },
      data: {
        ...(canManageAll && input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.shortDesc !== undefined ? { shortDesc: input.shortDesc.trim() || null } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.culturalFocus !== undefined
          ? { culturalFocus: input.culturalFocus.trim() }
          : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl.trim() || null } : {}),
        ...(input.coverImageUrl !== undefined
          ? { coverImageUrl: input.coverImageUrl.trim() || null }
          : {}),
        ...(input.city !== undefined ? { city: input.city.trim() } : {}),
        ...(input.department !== undefined
          ? { department: input.department.trim() || null }
          : {}),
        ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
        ...(input.contactEmail !== undefined
          ? { contactEmail: input.contactEmail.trim() || null }
          : {}),
        ...(input.contactPhone !== undefined
          ? { contactPhone: input.contactPhone.trim() || null }
          : {}),
        ...(input.contactWhatsapp !== undefined
          ? { contactWhatsapp: input.contactWhatsapp.trim() || null }
          : {}),
        ...(input.businessHours !== undefined
          ? { businessHours: input.businessHours.trim() || null }
          : {}),
        ...(input.socialLinks !== undefined
          ? {
              socialLinks: input.socialLinks
                ? (input.socialLinks as unknown as Prisma.InputJsonValue)
                : ({} as Prisma.InputJsonValue),
            }
          : {}),
        ...(input.shippingPolicy !== undefined
          ? { shippingPolicy: input.shippingPolicy.trim() || null }
          : {}),
        ...(input.returnPolicy !== undefined
          ? { returnPolicy: input.returnPolicy.trim() || null }
          : {}),
        ...(input.allowsNationalShipping !== undefined
          ? { allowsNationalShipping: input.allowsNationalShipping }
          : {}),
        ...(input.allowsLocalPickup !== undefined
          ? { allowsLocalPickup: input.allowsLocalPickup }
          : {}),
        ...(input.defaultShippingFee !== undefined
          ? { defaultShippingFee: input.defaultShippingFee }
          : {}),
        ...(canManageAll && input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: STORE_ADMIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'stores',
      action: 'STORE_UPDATED',
      entityName: 'Store',
      entityId: updated.id,
      outcome: 'success',
      after: { name: updated.name, city: updated.city, isActive: updated.isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    return this.mapStoreAdminItem(updated, tariffs);
  }

  async requestAddons(
    id: string,
    input: RequestEntityAddonsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<StoreAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);
    const existing = await this.prisma.store.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, name: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tienda no encontrada.',
      });
    }
    if (!canManageAll && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'STORE_OWNERSHIP_REQUIRED',
        message: 'Solo puedes solicitar servicios adicionales para tus propias tiendas.',
      });
    }

    const validAddons = await this.prisma.marketplaceAddon.findMany({
      where: {
        id: { in: input.addonIds },
        isActive: true,
        deletedAt: null,
        scope: { in: [AddonScope.tienda, AddonScope.ambos] },
      },
      select: { id: true },
    });

    if (validAddons.length === 0) {
      throw new BadRequestException({
        code: 'INVALID_ADDON_SELECTION',
        message: 'No se encontraron servicios adicionales vigentes para tiendas.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const addon of validAddons) {
        const sub = await tx.entityAddonSubscription.findFirst({
          where: {
            addonId: addon.id,
            entityType: PartnerEntityType.tienda,
            storeId: existing.id,
          },
        });
        if (!sub) {
          await tx.entityAddonSubscription.create({
            data: {
              addonId: addon.id,
              entityType: PartnerEntityType.tienda,
              storeId: existing.id,
              status: AddonSubscriptionStatus.solicitado,
              useGlobalPrice: true,
              notes: input.notes?.trim() || null,
            },
          });
        } else if (
          sub.status === AddonSubscriptionStatus.cancelado ||
          sub.status === AddonSubscriptionStatus.rechazado
        ) {
          await tx.entityAddonSubscription.update({
            where: { id: sub.id },
            data: {
              status: AddonSubscriptionStatus.solicitado,
              notes: input.notes?.trim() || sub.notes,
            },
          });
        }
      }
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'stores',
      action: 'STORE_ADDONS_REQUESTED',
      entityName: 'Store',
      entityId: existing.id,
      outcome: 'success',
      after: { addonIds: validAddons.map((a) => a.id) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const [tariffs, refreshed] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.store.findUniqueOrThrow({
        where: { id: existing.id },
        include: STORE_ADMIN_INCLUDE,
      }),
    ]);

    return this.mapStoreAdminItem(refreshed, tariffs);
  }

  async updateGovernance(
    id: string,
    input: UpdateStoreGovernanceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<StoreAdminItem> {
    const existing = await this.prisma.store.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tienda no encontrada.',
      });
    }

    if (!input.useGlobalCommission && (input.commissionPercent === null || input.commissionPercent === undefined)) {
      throw new BadRequestException({
        code: 'CUSTOM_COMMISSION_REQUIRED',
        message: 'Debes indicar el porcentaje de comisión personalizado o usar la tarifa global.',
      });
    }

    if (input.approvalStatus === 'aprobada' && !existing.isOfficial) {
      await assertPartnerOwnerEmailVerifiedForApproval(
        this.prisma,
        existing.userId,
        `la tienda "${existing.name}"`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.store.update({
        where: { id },
        data: {
          approvalStatus: input.approvalStatus as ApprovalStatus,
          approvalNotes: input.approvalNotes?.trim() || null,
          ...(input.approvalStatus === 'aprobada'
            ? { approvedById: actor.id, approvedAt: existing.approvedAt ?? now }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          useGlobalCommission: input.useGlobalCommission,
          commissionPercent: input.useGlobalCommission ? null : (input.commissionPercent ?? 0),
          fixedFeeAmount: input.useGlobalCommission ? null : (input.fixedFeeAmount ?? 0),
          tariffNotes: input.tariffNotes?.trim() || null,
          showBrandPublicly: input.showBrandPublicly,
          showContactPublicly: input.showContactPublicly,
          showAddressPublicly: input.showAddressPublicly,
          showSocialLinksPublicly: Boolean(input.showSocialLinksPublicly),
          capabilities: input.capabilities as unknown as Prisma.InputJsonValue,
          reviewModerationMode: input.reviewModerationMode as ReviewModerationMode,
        },
      });

      await this.tariffsService.syncEntityAddonsInTx(tx, {
        entityType: PartnerEntityType.tienda,
        storeId: id,
        actorId: actor.id,
        addons: input.addons,
      });

      return tx.store.findUniqueOrThrow({
        where: { id },
        include: STORE_ADMIN_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'stores',
      action: 'STORE_GOVERNANCE_UPDATED',
      entityName: 'Store',
      entityId: updated.id,
      outcome: 'success',
      after: {
        approvalStatus: updated.approvalStatus,
        useGlobalCommission: updated.useGlobalCommission,
        commissionPercent: updated.commissionPercent !== null ? Number(updated.commissionPercent) : null,
        showBrandPublicly: updated.showBrandPublicly,
        showContactPublicly: updated.showContactPublicly,
        showAddressPublicly: updated.showAddressPublicly,
        reviewModerationMode: updated.reviewModerationMode,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    return this.mapStoreAdminItem(updated, tariffs);
  }

  // ============================================================================
  // VITRINAS PÚBLICAS CONDICIONADAS POR SERVICIO (FASE 6)
  // ============================================================================

  async listPublicStores(query: { search?: string; city?: string } = {}): Promise<PublicStoreCard[]> {
    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const globalVis = extractGlobalStoreVisibility(tariffs);

    const where: Prisma.StoreWhereInput = {
      deletedAt: null,
      isActive: true,
      approvalStatus: ApprovalStatus.aprobada,
      ...(globalVis.showBrandPublicly ? {} : { showBrandPublicly: true }),
    };

    if (query.city?.trim()) {
      where.city = { contains: query.city.trim() };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term } },
        { shortDesc: { contains: term } },
        { culturalFocus: { contains: term } },
        { city: { contains: term } },
        { department: { contains: term } },
      ];
    }

    const stores = await this.prisma.store.findMany({
      where,
      include: {
        _count: {
          select: {
            products: {
              where: {
                deletedAt: null,
                isVisible: true,
                status: ProductStatus.activo,
              },
            },
          },
        },
      },
      orderBy: [{ isOfficial: 'desc' }, { createdAt: 'asc' }],
      take: 60,
    });

    return stores.map((s) => {
      const eff = mergeEffectiveStoreVisibility(globalVis, s);
      return {
        id: s.id,
        slug: s.slug,
        name: s.name,
        shortDesc: s.shortDesc,
        culturalFocus: s.culturalFocus,
        city: s.city,
        department: s.department,
        logoUrl: s.logoUrl,
        coverImageUrl: s.coverImageUrl,
        isOfficial: s.isOfficial,
        productsCount: s._count.products,
        publicContact: eff.showContactPublicly
          ? {
              email: s.contactEmail,
              phone: s.contactPhone,
              whatsapp: s.contactWhatsapp,
            }
          : null,
        publicAddress: eff.showAddressPublicly ? s.address : null,
        publicSocialLinks: eff.showSocialLinksPublicly ? normalizeSocialLinks(s.socialLinks) : null,
      };
    });
  }

  async getPublicStoreBySlug(slug: string): Promise<PublicStoreDetail> {
    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const globalVis = extractGlobalStoreVisibility(tariffs);

    const store = await this.prisma.store.findFirst({
      where: {
        slug,
        deletedAt: null,
        isActive: true,
        approvalStatus: ApprovalStatus.aprobada,
        ...(globalVis.showBrandPublicly ? {} : { showBrandPublicly: true }),
      },
      include: {
        products: {
          where: {
            deletedAt: null,
            isVisible: true,
            status: ProductStatus.activo,
          },
          include: {
            category: { select: { name: true, slug: true } },
            images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
            variants: {
              where: { isActive: true },
              include: { inventory: { select: { id: true, stockActual: true } } },
            },
            inventories: { select: { id: true, variantId: true, stockActual: true } },
          },
          orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
          take: 100,
        },
      },
    });

    if (!store) {
      throw new NotFoundException({
        code: 'STORE_NOT_FOUND',
        message: 'Vitrina de tienda no encontrada o no habilitada públicamente.',
      });
    }

    const effStore = mergeEffectiveStoreVisibility(globalVis, store);
    const socialMap = effStore.showSocialLinksPublicly ? normalizeSocialLinks(store.socialLinks) : null;
    const rawSocialMap = normalizeSocialLinks(store.socialLinks);
    const now = new Date();

    const products: ProductItem[] = store.products.map((p) => {
      const baseInventory = p.inventories.find((inv) => inv.variantId === null);
      const totalStock = p.inventories.reduce((acc, inv) => acc + inv.stockActual, 0);
      const price = Number(p.price);
      const promoPrice = p.promoPrice !== null ? Number(p.promoPrice) : null;
      const specialActive = Boolean(
        p.specialPermissionsActive &&
          (!p.specialPermissionsExpiresAt || p.specialPermissionsExpiresAt > now),
      );
      const showContact = Boolean(effStore.showContactPublicly || (specialActive && p.exposeStorePhone));
      const showAddress = Boolean(
        effStore.showAddressPublicly || (specialActive && p.exposeStoreAddress),
      );
      const showSocial = Boolean(
        effStore.showSocialLinksPublicly || (specialActive && p.exposeStoreSocialLinks),
      );

      return {
        id: p.id,
        storeId: p.storeId,
        storeName: store.name,
        storeSlug: store.slug,
        storeLogoUrl: store.logoUrl,
        storeCity: store.city,
        publicContactPhone: showContact ? store.contactPhone : null,
        publicContactWhatsapp: showContact ? store.contactWhatsapp : null,
        publicAddress: showAddress ? store.address : null,
        publicSocialLinks: showSocial ? (rawSocialMap ?? socialMap) : null,
        ratingAvg: Number(p.ratingAvg),
        ratingCount: p.ratingCount,
        categoryId: p.categoryId,
        categoryName: p.category.name,
        categorySlug: p.category.slug,
        slug: p.slug,
        sku: p.sku,
        referenceCode: p.referenceCode,
        name: p.name,
        shortDesc: p.shortDesc,
        description: p.description,
        price,
        promoPrice,
        effectivePrice: promoPrice !== null && promoPrice < price ? promoPrice : price,
        weightGrams: p.weightGrams !== null ? Number(p.weightGrams) : null,
        dimensions: p.dimensions,
        regulatoryNote: p.regulatoryNote,
        status: p.status,
        isVisible: p.isVisible,
        isFeatured: p.isFeatured,
        totalStock,
        baseInventoryId: baseInventory?.id ?? null,
        images: p.images,
        variants: p.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          name: v.name,
          attributes:
            v.attributes && typeof v.attributes === 'object' && !Array.isArray(v.attributes)
              ? (v.attributes as Record<string, unknown>)
              : null,
          priceOverride: v.priceOverride !== null ? Number(v.priceOverride) : null,
          isActive: v.isActive,
          stockActual: v.inventory?.stockActual ?? 0,
          inventoryId: v.inventory?.id ?? null,
        })),
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      };
    });

    return {
      id: store.id,
      slug: store.slug,
      name: store.name,
      shortDesc: store.shortDesc,
      description: store.description,
      culturalFocus: store.culturalFocus,
      city: store.city,
      department: store.department,
      logoUrl: store.logoUrl,
      coverImageUrl: store.coverImageUrl,
      isOfficial: store.isOfficial,
      businessHours: store.businessHours,
      shippingPolicy: store.shippingPolicy,
      returnPolicy: store.returnPolicy,
      allowsNationalShipping: store.allowsNationalShipping,
      allowsLocalPickup: store.allowsLocalPickup,
      defaultShippingFee: Number(store.defaultShippingFee),
      productsCount: products.length,
      publicContact: effStore.showContactPublicly
        ? {
            email: store.contactEmail,
            phone: store.contactPhone,
            whatsapp: store.contactWhatsapp,
          }
        : null,
      publicAddress: effStore.showAddressPublicly ? store.address : null,
      publicSocialLinks: socialMap,
      products,
    };
  }

  private mapStoreAdminItem(
    row: StoreWithAdminRelations,
    tariffs: GlobalTariffConfig,
  ): StoreAdminItem {
    const customPercent = row.commissionPercent !== null ? Number(row.commissionPercent) : null;
    const customFixed = row.fixedFeeAmount !== null ? Number(row.fixedFeeAmount) : null;

    return {
      id: row.id,
      userId: row.userId,
      userEmail: row.user.email,
      userName: row.user.profile
        ? `${row.user.profile.firstName} ${row.user.profile.lastName}`.trim()
        : row.user.email,
      billingProfileId: row.billingProfileId,
      slug: row.slug,
      name: row.name,
      shortDesc: row.shortDesc,
      description: row.description,
      culturalFocus: row.culturalFocus,
      logoUrl: row.logoUrl,
      coverImageUrl: row.coverImageUrl,
      city: row.city,
      department: row.department,
      address: row.address,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      contactWhatsapp: row.contactWhatsapp,
      businessHours: row.businessHours,
      socialLinks: normalizeSocialLinks(row.socialLinks),
      shippingPolicy: row.shippingPolicy,
      returnPolicy: row.returnPolicy,
      allowsNationalShipping: row.allowsNationalShipping,
      allowsLocalPickup: row.allowsLocalPickup,
      defaultShippingFee: Number(row.defaultShippingFee),
      isOfficial: row.isOfficial,
      approvalStatus: row.approvalStatus as SharedApprovalStatus,
      approvalNotes: row.approvalNotes,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      useGlobalCommission: row.useGlobalCommission,
      commissionPercent: customPercent,
      fixedFeeAmount: customFixed,
      effectiveCommissionPercent: row.useGlobalCommission
        ? tariffs.storeDefaultCommissionPercent
        : (customPercent ?? tariffs.storeDefaultCommissionPercent),
      effectiveFixedFee: row.useGlobalCommission
        ? tariffs.storeDefaultFixedFee
        : (customFixed ?? tariffs.storeDefaultFixedFee),
      tariffNotes: row.tariffNotes,
      showBrandPublicly: row.showBrandPublicly,
      showContactPublicly: row.showContactPublicly,
      showAddressPublicly: row.showAddressPublicly,
      showSocialLinksPublicly: row.showSocialLinksPublicly,
      inheritedFromGlobal: extractGlobalStoreVisibility(tariffs),
      effectiveVisibility: mergeEffectiveStoreVisibility(extractGlobalStoreVisibility(tariffs), row),
      capabilities: normalizeStoreCapabilities(row.capabilities),
      reviewModerationMode: row.reviewModerationMode as SharedReviewModerationMode,
      addons: row.addonSubscriptions.map((sub) => this.tariffsService.mapAddonSubscription(sub)),
      isActive: row.isActive,
      productsCount: row._count.products,
      ordersCount: row._count.orders,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
