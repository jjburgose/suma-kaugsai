import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  InventoryMovementType,
  Prisma,
  ProductPermissionRequestStatus,
  ProductStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  type CategoryItem,
  type GlobalTariffConfig,
  type PaginatedResult,
  type ProductItem,
  type ProductPermissionRequestItem,
  type ProductPermissionRequestStatus as SharedProductPermissionRequestStatus,
  type ProductPermissionsSummary,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCategoryInput,
  CreateProductInput,
  CreateProductPermissionRequestInput,
  ExtendProductSpecialPermissionsInput,
  ReviewProductPermissionRequestInput,
  RevokeProductSpecialPermissionsInput,
  UpdateCategoryInput,
  UpdateProductInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  extractGlobalStoreVisibility,
  mergeEffectiveStoreVisibility,
} from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TariffsService } from '../stores/tariffs.service';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 150);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ListProductsQuery {
  page: number;
  limit: number;
  search?: string;
  storeId?: string;
  storeSlug?: string;
  categorySlug?: string;
  categoryId?: string;
  status?: ProductStatus;
  featured?: boolean;
  minPrice?: number;
  maxPrice?: number;
}

const PRODUCT_STORE_SELECT = {
  id: true,
  userId: true,
  name: true,
  slug: true,
  logoUrl: true,
  city: true,
  address: true,
  contactPhone: true,
  contactWhatsapp: true,
  socialLinks: true,
  isOfficial: true,
  useGlobalCommission: true,
  commissionPercent: true,
  fixedFeeAmount: true,
  showBrandPublicly: true,
  showContactPublicly: true,
  showAddressPublicly: true,
  showSocialLinksPublicly: true,
  approvalStatus: true,
  isActive: true,
  capabilities: true,
} satisfies Prisma.StoreSelect;

const PERMISSION_REQUEST_INCLUDE = {
  product: { select: { id: true, name: true, sku: true } },
  store: { select: { id: true, name: true, userId: true } },
  requestedBy: {
    select: {
      email: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
} satisfies Prisma.ProductPermissionRequestInclude;

type PermissionRequestWithRelations = Prisma.ProductPermissionRequestGetPayload<{
  include: typeof PERMISSION_REQUEST_INCLUDE;
}>;

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isSpecialPermissionsActiveNow(
  p: {
    specialPermissionsActive: boolean;
    specialPermissionsExpiresAt: Date | null;
  },
  now = new Date(),
): boolean {
  return Boolean(
    p.specialPermissionsActive &&
      (!p.specialPermissionsExpiresAt || p.specialPermissionsExpiresAt > now),
  );
}

function canManageProductsCapability(raw: Prisma.JsonValue | null): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true;
  const obj = raw as Record<string, unknown>;
  return typeof obj.canManageProducts === 'boolean' ? obj.canManageProducts : true;
}

@Injectable()
export class ProductsService {
  private lastExpirySweepAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tariffsService: TariffsService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Desactiva automáticamente los permisos especiales de productos cuya vigencia expiró,
   * regresándolos a la herencia de su tienda y a su comisión estándar.
   */
  async expireOverdueSpecialPermissions(now = new Date(), force = false): Promise<number> {
    if (!force && now.getTime() - this.lastExpirySweepAt < 60_000) {
      return 0;
    }
    this.lastExpirySweepAt = now.getTime();

    const expiredProducts = await this.prisma.product.findMany({
      where: {
        deletedAt: null,
        specialPermissionsActive: true,
        specialPermissionsExpiresAt: { lte: now },
      },
      select: {
        id: true,
        name: true,
        sku: true,
        specialCommissionPercent: true,
        specialPermissionsExpiresAt: true,
        store: { select: { id: true, userId: true, name: true } },
      },
    });

    if (expiredProducts.length === 0) return 0;

    const expiredIds = expiredProducts.map((p) => p.id);

    await this.prisma.$transaction([
      this.prisma.product.updateMany({
        where: { id: { in: expiredIds } },
        data: {
          specialPermissionsActive: false,
          exposeStoreName: false,
          exposeStorePhone: false,
          exposeStoreAddress: false,
          exposeStoreSocialLinks: false,
          isFeatured: false,
          specialCommissionPercent: null,
        },
      }),
      this.prisma.productPermissionRequest.updateMany({
        where: {
          productId: { in: expiredIds },
          status: ProductPermissionRequestStatus.aprobada,
          expiresAt: { lte: now },
        },
        data: {
          status: ProductPermissionRequestStatus.expirada,
        },
      }),
    ]);

    for (const prod of expiredProducts) {
      await this.auditService.record({
        module: 'products',
        action: 'PRODUCT_SPECIAL_PERMISSIONS_EXPIRED',
        entityName: 'Product',
        entityId: prod.id,
        outcome: 'success',
        before: {
          specialCommissionPercent:
            prod.specialCommissionPercent !== null ? Number(prod.specialCommissionPercent) : null,
          expiresAt: prod.specialPermissionsExpiresAt?.toISOString() ?? null,
        },
        after: {
          specialPermissionsActive: false,
        },
      });

      if (prod.store?.userId) {
        await this.notificationsService.notifyInternal({
          userId: prod.store.userId,
          eventType: 'PRODUCT_SPECIAL_PERMISSIONS_EXPIRED',
          subject: `Vigencia vencida de permisos especiales: ${prod.name}`,
          bodyRendered: `Los permisos especiales del producto "${prod.name}" (${prod.sku}) expiraron automáticamente. El producto volvió a heredar los permisos y la comisión estándar de tu tienda "${prod.store.name}".`,
        });
      }
    }

    return expiredProducts.length;
  }

  // ============================================================================
  // CATEGORÍAS
  // ============================================================================

  async listCategories(publicOnly: boolean): Promise<CategoryItem[]> {
    const rows = await this.prisma.category.findMany({
      where: {
        deletedAt: null,
        ...(publicOnly ? { isActive: true } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: {
            products: {
              where: {
                deletedAt: null,
                ...(publicOnly ? { status: ProductStatus.activo, isVisible: true } : {}),
              },
            },
          },
        },
      },
    });

    return rows.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      slug: c.slug,
      name: c.name,
      description: c.description,
      imageUrl: c.imageUrl,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      productsCount: c._count.products,
    }));
  }

  async createCategory(
    input: CreateCategoryInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<CategoryItem> {
    const slug = input.slug?.trim() || slugify(input.name);
    const dup = await this.prisma.category.findUnique({ where: { slug } });
    if (dup) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_EXISTS',
        message: `Ya existe una categoría con el slug "${slug}".`,
      });
    }

    const created = await this.prisma.category.create({
      data: {
        name: input.name,
        slug,
        description: input.description || null,
        imageUrl: input.imageUrl || null,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
        parentId: input.parentId ?? null,
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'categories',
      action: 'CATEGORY_CREATED',
      entityName: 'Category',
      entityId: created.id,
      outcome: 'success',
      after: { name: created.name, slug: created.slug },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      parentId: created.parentId,
      slug: created.slug,
      name: created.name,
      description: created.description,
      imageUrl: created.imageUrl,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
      productsCount: 0,
    };
  }

  async updateCategory(
    id: string,
    input: UpdateCategoryInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<CategoryItem> {
    const existing = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Categoría no encontrada.',
      });
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description || null } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl || null } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      },
      include: {
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'categories',
      action: 'CATEGORY_UPDATED',
      entityName: 'Category',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, isActive: updated.isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      parentId: updated.parentId,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      imageUrl: updated.imageUrl,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
      productsCount: updated._count.products,
    };
  }

  async deleteCategory(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.category.findFirst({
      where: { id, deletedAt: null },
      include: {
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Categoría no encontrada.',
      });
    }
    if (existing._count.products > 0) {
      throw new ConflictException({
        code: 'CATEGORY_IN_USE',
        message: 'No puedes archivar una categoría que aún tiene productos asociados.',
      });
    }

    await this.prisma.category.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'categories',
      action: 'CATEGORY_DELETED',
      entityName: 'Category',
      entityId: id,
      outcome: 'success',
      before: { name: existing.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Categoría archivada correctamente.' };
  }

  // ============================================================================
  // PRODUCTOS
  // ============================================================================

  async listProducts(
    query: ListProductsQuery,
    publicOnly: boolean,
    actor?: AuthenticatedUser,
  ): Promise<PaginatedResult<ProductItem>> {
    await this.expireOverdueSpecialPermissions();
    const canReadAll = !publicOnly && Boolean(actor?.permissionSet.has(PERMISSIONS.PRODUCTS_READ));

    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
    };

    if (publicOnly) {
      where.isVisible = true;
      where.status = { in: [ProductStatus.activo, ProductStatus.agotado] };
      where.OR = [
        { storeId: null },
        {
          store: {
            approvalStatus: ApprovalStatus.aprobada,
            isActive: true,
            deletedAt: null,
          },
        },
      ];
    } else {
      if (query.status) {
        where.status = query.status;
      }
      if (!canReadAll && actor) {
        where.store = {
          userId: actor.id,
          deletedAt: null,
        };
      }
    }

    if (query.storeId) {
      where.storeId = query.storeId;
    }
    if (query.storeSlug) {
      where.store = {
        slug: query.storeSlug,
        deletedAt: null,
        ...(publicOnly ? { approvalStatus: ApprovalStatus.aprobada, isActive: true } : {}),
      };
    }
    if (query.categoryId) {
      where.categoryId = query.categoryId;
    }
    if (query.categorySlug) {
      where.category = { slug: query.categorySlug };
    }
    if (query.featured) {
      where.isFeatured = true;
    }
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      where.price = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    }
    if (query.search) {
      const term = query.search.trim();
      const searchCond: Prisma.ProductWhereInput = {
        OR: [
          { name: { contains: term } },
          { sku: { contains: term } },
          { shortDesc: { contains: term } },
        ],
      };
      where.AND = Array.isArray(where.AND) ? [...where.AND, searchCond] : [searchCond];
    }

    const skip = (query.page - 1) * query.limit;

    const [tariffs, total, rows] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
        include: {
          store: { select: PRODUCT_STORE_SELECT },
          category: { select: { name: true, slug: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { deletedAt: null },
            include: { inventory: true },
            orderBy: { name: 'asc' },
          },
          inventories: true,
        },
      }),
    ]);

    const pendingByProductId = new Map<string, PermissionRequestWithRelations>();
    if (!publicOnly && rows.length > 0) {
      const pendingReqs = await this.prisma.productPermissionRequest.findMany({
        where: {
          productId: { in: rows.map((r) => r.id) },
          status: ProductPermissionRequestStatus.pendiente_revision,
        },
        orderBy: { createdAt: 'desc' },
        include: PERMISSION_REQUEST_INCLUDE,
      });
      for (const req of pendingReqs) {
        if (!pendingByProductId.has(req.productId)) {
          pendingByProductId.set(req.productId, req);
        }
      }
    }

    return {
      items: rows.map((p) =>
        this.mapProduct(
          {
            ...p,
            permissionRequests: pendingByProductId.has(p.id)
              ? [pendingByProductId.get(p.id)!]
              : [],
          },
          publicOnly,
          tariffs,
        ),
      ),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findProductPublic(slugOrId: string): Promise<ProductItem> {
    await this.expireOverdueSpecialPermissions();
    const where: Prisma.ProductWhereInput = {
      deletedAt: null,
      isVisible: true,
      status: { in: [ProductStatus.activo, ProductStatus.agotado] },
      ...(UUID_REGEX.test(slugOrId) ? { id: slugOrId } : { slug: slugOrId }),
      OR: [
        { storeId: null },
        {
          store: {
            approvalStatus: ApprovalStatus.aprobada,
            isActive: true,
            deletedAt: null,
          },
        },
      ],
    };

    const [tariffs, product] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.product.findFirst({
        where,
        include: {
          store: { select: PRODUCT_STORE_SELECT },
          category: { select: { name: true, slug: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { deletedAt: null, isActive: true },
            include: { inventory: true },
            orderBy: { name: 'asc' },
          },
          inventories: true,
        },
      }),
    ]);

    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    return this.mapProduct(product, true, tariffs);
  }

  async createProduct(
    input: CreateProductInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductItem> {
    const isGlobalAdmin =
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_CREATE) ||
      actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);

    let resolvedStoreId: string | null = input.storeId ?? null;

    if (!isGlobalAdmin) {
      const targetStore = resolvedStoreId
        ? await this.prisma.store.findFirst({
            where: { id: resolvedStoreId, userId: actor.id, deletedAt: null },
            select: { id: true, capabilities: true },
          })
        : await this.prisma.store.findFirst({
            where: { userId: actor.id, deletedAt: null },
            orderBy: { createdAt: 'asc' },
            select: { id: true, capabilities: true },
          });

      if (!targetStore) {
        throw new ForbiddenException({
          code: 'STORE_REQUIRED',
          message: 'Debes tener al menos una tienda propia registrada para crear productos.',
        });
      }
      if (!canManageProductsCapability(targetStore.capabilities)) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la creación de productos para esta tienda.',
        });
      }
      resolvedStoreId = targetStore.id;
    } else if (!resolvedStoreId) {
      const official = await this.prisma.store.findFirst({
        where: { isOfficial: true, deletedAt: null },
        select: { id: true },
      });
      resolvedStoreId = official?.id ?? null;
    }

    const category = await this.prisma.category.findFirst({
      where: { id: input.categoryId, deletedAt: null },
      select: { id: true },
    });
    if (!category) {
      throw new BadRequestException({
        code: 'INVALID_CATEGORY',
        message: 'La categoría seleccionada no existe.',
      });
    }

    const sku = input.sku.trim().toUpperCase();
    const slug =
      input.slug?.trim() || `${slugify(input.name)}-${Date.now().toString(36).slice(-4)}`;

    const [dupSku, dupSlug] = await Promise.all([
      this.prisma.product.findUnique({ where: { sku }, select: { id: true } }),
      this.prisma.product.findUnique({ where: { slug }, select: { id: true } }),
    ]);

    if (dupSku) {
      throw new ConflictException({
        code: 'SKU_ALREADY_EXISTS',
        message: `El SKU "${sku}" ya está registrado.`,
      });
    }
    if (dupSlug) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_EXISTS',
        message: `El slug "${slug}" ya está registrado.`,
      });
    }

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const nowCreate = new Date();
    const defaultDurationDays = tariffs.productSpecialDefaultDurationDays ?? 30;
    const surcharge = tariffs.productSpecialCommissionSurchargePercent ?? 3;

    const targetStoreInfo = resolvedStoreId
      ? await this.prisma.store.findFirst({
          where: { id: resolvedStoreId, deletedAt: null },
          select: {
            isOfficial: true,
            useGlobalCommission: true,
            commissionPercent: true,
            showBrandPublicly: true,
            showContactPublicly: true,
            showAddressPublicly: true,
            showSocialLinksPublicly: true,
          },
        })
      : null;

    const globalVisCreate = extractGlobalStoreVisibility(tariffs);
    const inheritedCreate = mergeEffectiveStoreVisibility(globalVisCreate, targetStoreInfo);

    const storeBasePct =
      !targetStoreInfo || targetStoreInfo.isOfficial
        ? 0
        : targetStoreInfo.useGlobalCommission
          ? tariffs.storeDefaultCommissionPercent
          : Number(targetStoreInfo.commissionPercent ?? tariffs.storeDefaultCommissionPercent);

    // Anti-doble cobro: permisos ya heredados desde configuración global o tienda no activan permiso especial
    const createExposeBrand =
      isGlobalAdmin && Boolean(input.exposeStoreName) && !inheritedCreate.showBrandPublicly;
    const createExposePhone =
      isGlobalAdmin && Boolean(input.exposeStorePhone) && !inheritedCreate.showContactPublicly;
    const createExposeAddress =
      isGlobalAdmin && Boolean(input.exposeStoreAddress) && !inheritedCreate.showAddressPublicly;
    const createExposeSocial =
      isGlobalAdmin &&
      Boolean(input.exposeStoreSocialLinks) &&
      !inheritedCreate.showSocialLinksPublicly;
    const createFeatured = isGlobalAdmin && Boolean(input.isFeatured);

    const adminRequestedSpecial =
      createFeatured ||
      createExposeBrand ||
      createExposePhone ||
      createExposeAddress ||
      createExposeSocial;
    const createDuration = input.specialDurationDays ?? defaultDurationDays;
    const createSpecialPct = adminRequestedSpecial
      ? (input.specialCommissionPercent ?? Math.min(100, round2(storeBasePct + surcharge)))
      : null;

    const createdId = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          storeId: resolvedStoreId,
          categoryId: input.categoryId,
          slug,
          sku,
          referenceCode: input.referenceCode || null,
          name: input.name,
          shortDesc: input.shortDesc || null,
          description: input.description,
          price: input.price,
          promoPrice: input.promoPrice ?? null,
          weightGrams: input.weightGrams ?? null,
          dimensions: input.dimensions || null,
          regulatoryNote: input.regulatoryNote || null,
          status: input.status as ProductStatus,
          isVisible: input.isVisible,
          isFeatured: createFeatured,
          exposeStoreName: createExposeBrand,
          exposeStorePhone: createExposePhone,
          exposeStoreAddress: createExposeAddress,
          exposeStoreSocialLinks: createExposeSocial,
          specialPermissionsActive: adminRequestedSpecial,
          specialCommissionPercent: createSpecialPct,
          specialPermissionsStartsAt: adminRequestedSpecial ? nowCreate : null,
          specialPermissionsExpiresAt: adminRequestedSpecial
            ? addDays(nowCreate, createDuration)
            : null,
          images: {
            create: input.images.map((img, idx) => {
              const hasExplicitPrimary = input.images.some((i) => i.isPrimary);
              return {
                url: img.url,
                altText: img.altText || null,
                sortOrder: img.sortOrder ?? idx,
                isPrimary: hasExplicitPrimary ? img.isPrimary : idx === 0,
              };
            }),
          },
        },
        select: { id: true },
      });

      if (input.variants.length > 0) {
        for (const v of input.variants) {
          const variantSku = v.sku.trim().toUpperCase();
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku: variantSku,
              name: v.name,
              attributes: (v.attributes ?? undefined) as Prisma.InputJsonValue | undefined,
              priceOverride: v.priceOverride ?? null,
              isActive: true,
            },
          });

          const inv = await tx.inventory.create({
            data: {
              storeId: resolvedStoreId,
              productId: product.id,
              variantId: variant.id,
              skuKey: variantSku,
              stockActual: v.initialStock,
              stockMinimo: v.stockMinimo,
              locationCode: input.locationCode || 'MALOCA-PRINCIPAL',
            },
          });

          if (v.initialStock > 0) {
            await tx.inventoryMovement.create({
              data: {
                inventoryId: inv.id,
                type: InventoryMovementType.entrada_ajuste,
                quantity: v.initialStock,
                previousStock: 0,
                newStock: v.initialStock,
                referenceType: 'PRODUCT_INIT',
                referenceId: product.id,
                notes: 'Stock inicial al crear variante de producto.',
                responsibleId: actor.id,
              },
            });
          }
        }
      } else {
        const inv = await tx.inventory.create({
          data: {
            storeId: resolvedStoreId,
            productId: product.id,
            variantId: null,
            skuKey: sku,
            stockActual: input.initialStock,
            stockMinimo: input.stockMinimo,
            locationCode: input.locationCode || 'MALOCA-PRINCIPAL',
          },
        });

        if (input.initialStock > 0) {
          await tx.inventoryMovement.create({
            data: {
              inventoryId: inv.id,
              type: InventoryMovementType.entrada_ajuste,
              quantity: input.initialStock,
              previousStock: 0,
              newStock: input.initialStock,
              referenceType: 'PRODUCT_INIT',
              referenceId: product.id,
              notes: 'Stock inicial al crear producto.',
              responsibleId: actor.id,
            },
          });
        }
      }

      return product.id;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_CREATED',
      entityName: 'Product',
      entityId: createdId,
      outcome: 'success',
      after: { sku, name: input.name, price: input.price, storeId: resolvedStoreId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findProductByIdAdmin(createdId, actor);
  }

  async findProductByIdAdmin(id: string, actor?: AuthenticatedUser): Promise<ProductItem> {
    await this.expireOverdueSpecialPermissions();
    const [tariffs, product] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.product.findFirst({
        where: { id, deletedAt: null },
        include: {
          store: { select: PRODUCT_STORE_SELECT },
          category: { select: { name: true, slug: true } },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { deletedAt: null },
            include: { inventory: true },
            orderBy: { name: 'asc' },
          },
          inventories: true,
          permissionRequests: {
            where: { status: ProductPermissionRequestStatus.pendiente_revision },
            orderBy: { createdAt: 'desc' },
            take: 1,
            include: PERMISSION_REQUEST_INCLUDE,
          },
        },
      }),
    ]);

    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    if (
      actor &&
      !actor.permissionSet.has(PERMISSIONS.PRODUCTS_READ) &&
      !actor.permissionSet.has(PERMISSIONS.STORES_APPROVE) &&
      !actor.permissionSet.has(PERMISSIONS.PRODUCTS_UPDATE) &&
      !actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL)
    ) {
      if (!product.store || product.store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes consultar productos de tus propias tiendas.',
        });
      }
    }

    return this.mapProduct(product, false, tariffs);
  }

  async updateProduct(
    id: string,
    input: UpdateProductInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductItem> {
    const isGlobalAdmin =
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_UPDATE) ||
      actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);

    const existing = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: {
        store: {
          select: {
            id: true,
            userId: true,
            capabilities: true,
            isOfficial: true,
            useGlobalCommission: true,
            commissionPercent: true,
            showBrandPublicly: true,
            showContactPublicly: true,
            showAddressPublicly: true,
            showSocialLinksPublicly: true,
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    if (!isGlobalAdmin) {
      if (!existing.store || existing.store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes modificar productos de tus propias tiendas.',
        });
      }
      if (!canManageProductsCapability(existing.store.capabilities)) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la edición de productos para esta tienda.',
        });
      }
    }

    let adminSpecialData: Prisma.ProductUncheckedUpdateInput = {};
    if (isGlobalAdmin) {
      const touchesSpecial =
        input.isFeatured !== undefined ||
        input.exposeStoreName !== undefined ||
        input.exposeStorePhone !== undefined ||
        input.exposeStoreAddress !== undefined ||
        input.exposeStoreSocialLinks !== undefined ||
        input.specialCommissionPercent !== undefined ||
        input.specialDurationDays !== undefined;

      if (touchesSpecial) {
        const tariffs = await this.tariffsService.getGlobalTariffConfig();
        const targetStoreForPerms =
          input.storeId && input.storeId !== existing.storeId
            ? await this.prisma.store.findFirst({
                where: { id: input.storeId, deletedAt: null },
                select: {
                  isOfficial: true,
                  useGlobalCommission: true,
                  commissionPercent: true,
                  showBrandPublicly: true,
                  showContactPublicly: true,
                  showAddressPublicly: true,
                  showSocialLinksPublicly: true,
                },
              })
            : existing.store;

        const inheritedUpdate = mergeEffectiveStoreVisibility(
          extractGlobalStoreVisibility(tariffs),
          targetStoreForPerms,
        );

        // Anti-doble cobro: los permisos ya heredados desde global o tienda se mantienen en false a nivel producto
        const nextBrand = inheritedUpdate.showBrandPublicly
          ? false
          : (input.exposeStoreName ?? existing.exposeStoreName);
        const nextPhone = inheritedUpdate.showContactPublicly
          ? false
          : (input.exposeStorePhone ?? existing.exposeStorePhone);
        const nextAddress = inheritedUpdate.showAddressPublicly
          ? false
          : (input.exposeStoreAddress ?? existing.exposeStoreAddress);
        const nextSocial = inheritedUpdate.showSocialLinksPublicly
          ? false
          : (input.exposeStoreSocialLinks ?? existing.exposeStoreSocialLinks);
        const nextFeatured = input.isFeatured ?? existing.isFeatured;
        const anySpecialOn = nextBrand || nextPhone || nextAddress || nextSocial || nextFeatured;

        if (anySpecialOn) {
          const nowUpd = new Date();
          const defaultDays = tariffs.productSpecialDefaultDurationDays ?? 30;
          const surcharge = tariffs.productSpecialCommissionSurchargePercent ?? 3;
          const storeBasePct =
            !targetStoreForPerms || targetStoreForPerms.isOfficial
              ? 0
              : targetStoreForPerms.useGlobalCommission
                ? tariffs.storeDefaultCommissionPercent
                : Number(
                    targetStoreForPerms.commissionPercent ?? tariffs.storeDefaultCommissionPercent,
                  );

          const nextCommission =
            input.specialCommissionPercent !== undefined
              ? input.specialCommissionPercent
              : existing.specialCommissionPercent !== null
                ? Number(existing.specialCommissionPercent)
                : Math.min(100, round2(storeBasePct + surcharge));

          const nextExpiresAt =
            input.specialDurationDays !== undefined && input.specialDurationDays !== null
              ? addDays(nowUpd, input.specialDurationDays)
              : existing.specialPermissionsExpiresAt && existing.specialPermissionsExpiresAt > nowUpd
                ? existing.specialPermissionsExpiresAt
                : addDays(nowUpd, defaultDays);

          adminSpecialData = {
            exposeStoreName: nextBrand,
            exposeStorePhone: nextPhone,
            exposeStoreAddress: nextAddress,
            exposeStoreSocialLinks: nextSocial,
            isFeatured: nextFeatured,
            specialPermissionsActive: true,
            specialCommissionPercent: nextCommission,
            specialPermissionsStartsAt: existing.specialPermissionsStartsAt ?? nowUpd,
            specialPermissionsExpiresAt: nextExpiresAt,
          };
        } else {
          adminSpecialData = {
            exposeStoreName: false,
            exposeStorePhone: false,
            exposeStoreAddress: false,
            exposeStoreSocialLinks: false,
            isFeatured: false,
            specialPermissionsActive: false,
            specialCommissionPercent: null,
            specialPermissionsStartsAt: null,
            specialPermissionsExpiresAt: null,
          };
        }
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.images) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        if (input.images.length > 0) {
          const hasExplicitPrimary = input.images.some((i) => i.isPrimary);
          await tx.productImage.createMany({
            data: input.images.map((img, idx) => ({
              productId: id,
              url: img.url,
              altText: img.altText || null,
              sortOrder: img.sortOrder ?? idx,
              isPrimary: hasExplicitPrimary ? img.isPrimary : idx === 0,
            })),
          });
        }
      }

      await tx.product.update({
        where: { id },
        data: {
          ...(isGlobalAdmin && input.storeId !== undefined ? { storeId: input.storeId } : {}),
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.referenceCode !== undefined
            ? { referenceCode: input.referenceCode || null }
            : {}),
          ...(input.shortDesc !== undefined ? { shortDesc: input.shortDesc || null } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(input.promoPrice !== undefined ? { promoPrice: input.promoPrice } : {}),
          ...(input.weightGrams !== undefined ? { weightGrams: input.weightGrams } : {}),
          ...(input.dimensions !== undefined ? { dimensions: input.dimensions || null } : {}),
          ...(input.regulatoryNote !== undefined
            ? { regulatoryNote: input.regulatoryNote || null }
            : {}),
          ...(input.status !== undefined ? { status: input.status as ProductStatus } : {}),
          ...(input.isVisible !== undefined ? { isVisible: input.isVisible } : {}),
          ...(isGlobalAdmin && input.isFeatured !== undefined
            ? { isFeatured: input.isFeatured }
            : {}),
          ...(isGlobalAdmin && input.exposeStoreName !== undefined
            ? { exposeStoreName: input.exposeStoreName }
            : {}),
          ...(isGlobalAdmin && input.exposeStorePhone !== undefined
            ? { exposeStorePhone: input.exposeStorePhone }
            : {}),
          ...(isGlobalAdmin && input.exposeStoreAddress !== undefined
            ? { exposeStoreAddress: input.exposeStoreAddress }
            : {}),
          ...(isGlobalAdmin && input.exposeStoreSocialLinks !== undefined
            ? { exposeStoreSocialLinks: input.exposeStoreSocialLinks }
            : {}),
          ...adminSpecialData,
        },
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_UPDATED',
      entityName: 'Product',
      entityId: id,
      outcome: 'success',
      after: {
        name: input.name ?? existing.name,
        status: input.status ?? existing.status,
        exposeStoreName: isGlobalAdmin ? input.exposeStoreName : undefined,
        exposeStorePhone: isGlobalAdmin ? input.exposeStorePhone : undefined,
        exposeStoreAddress: isGlobalAdmin ? input.exposeStoreAddress : undefined,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findProductByIdAdmin(id, actor);
  }

  async deleteProduct(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const isGlobalAdmin = actor.permissionSet.has(PERMISSIONS.PRODUCTS_DELETE);
    const existing = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: { store: { select: { userId: true, capabilities: true } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    if (!isGlobalAdmin) {
      if (!existing.store || existing.store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes archivar productos de tus propias tiendas.',
        });
      }
      if (!canManageProductsCapability(existing.store.capabilities)) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la gestión de productos para esta tienda.',
        });
      }
    }

    await this.prisma.product.update({
      where: { id },
      data: {
        status: ProductStatus.archivado,
        isVisible: false,
        deletedAt: new Date(),
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_DELETED',
      entityName: 'Product',
      entityId: id,
      outcome: 'success',
      before: { sku: existing.sku, name: existing.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Producto archivado correctamente.' };
  }

  // ============================================================================
  // SOLICITUDES DE PERMISOS ESPECIALES, VIGENCIA 30 DÍAS Y COMISIÓN DIFERENCIAL
  // ============================================================================

  async listPermissionRequests(actor: AuthenticatedUser): Promise<ProductPermissionRequestItem[]> {
    await this.expireOverdueSpecialPermissions();
    const isAdmin =
      actor.permissionSet.has(PERMISSIONS.STORES_APPROVE) ||
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_UPDATE) ||
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_READ);

    const rows = await this.prisma.productPermissionRequest.findMany({
      where: isAdmin ? {} : { store: { userId: actor.id, deletedAt: null } },
      include: PERMISSION_REQUEST_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
      take: 150,
    });

    return rows.map((r) => this.mapPermissionRequest(r));
  }

  async createPermissionRequest(
    productId: string,
    input: CreateProductPermissionRequestInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductPermissionRequestItem> {
    await this.expireOverdueSpecialPermissions();
    const isAdmin =
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_UPDATE) ||
      actor.permissionSet.has(PERMISSIONS.STORES_MANAGE_ALL);

    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      include: { store: { select: PRODUCT_STORE_SELECT } },
    });

    if (!product || !product.store) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto o tienda asociada no encontrada.',
      });
    }

    if (!isAdmin && product.store.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'STORE_OWNERSHIP_REQUIRED',
        message: 'Solo puedes solicitar permisos especiales para productos de tus propias tiendas.',
      });
    }

    const store = product.store;
    const tariffsForReq = await this.tariffsService.getGlobalTariffConfig();
    const inheritedForReq = mergeEffectiveStoreVisibility(
      extractGlobalStoreVisibility(tariffsForReq),
      store,
    );
    // Anti-doble cobro: solo solicitar permisos que NI la configuración global NI la tienda tienen activos
    const requestBrand = Boolean(input.requestBrand && !inheritedForReq.showBrandPublicly);
    const requestContact = Boolean(input.requestContact && !inheritedForReq.showContactPublicly);
    const requestAddress = Boolean(input.requestAddress && !inheritedForReq.showAddressPublicly);
    const requestSocialLinks = Boolean(
      input.requestSocialLinks && !inheritedForReq.showSocialLinksPublicly,
    );
    const requestFeatured = Boolean(input.requestFeatured);

    if (
      !requestBrand &&
      !requestContact &&
      !requestAddress &&
      !requestSocialLinks &&
      !requestFeatured
    ) {
      throw new BadRequestException({
        code: 'PERMISSIONS_ALREADY_INHERITED',
        message:
          'Los permisos seleccionados ya están activos a nivel global o en tu tienda y este producto los hereda automáticamente sin tarifa adicional.',
      });
    }

    const existingPending = await this.prisma.productPermissionRequest.findFirst({
      where: {
        productId: product.id,
        status: ProductPermissionRequestStatus.pendiente_revision,
      },
      select: { id: true },
    });
    if (existingPending) {
      throw new ConflictException({
        code: 'PENDING_PERMISSION_REQUEST_EXISTS',
        message:
          'Este producto ya tiene una solicitud de permisos especiales pendiente de revisión.',
      });
    }

    const tariffs = tariffsForReq;
    const storeBasePct = store.isOfficial
      ? 0
      : store.useGlobalCommission
        ? tariffs.storeDefaultCommissionPercent
        : Number(store.commissionPercent ?? tariffs.storeDefaultCommissionPercent);
    const surcharge = tariffs.productSpecialCommissionSurchargePercent ?? 3;
    const proposedCommissionPercent = Math.min(100, round2(storeBasePct + surcharge));
    const durationDays = tariffs.productSpecialDefaultDurationDays ?? 30;

    const created = await this.prisma.productPermissionRequest.create({
      data: {
        productId: product.id,
        storeId: store.id,
        requestedById: actor.id,
        requestBrand,
        requestContact,
        requestAddress,
        requestSocialLinks,
        requestFeatured,
        justification: input.justification?.trim() || null,
        status: ProductPermissionRequestStatus.pendiente_revision,
        proposedCommissionPercent: new Prisma.Decimal(proposedCommissionPercent),
        durationDays,
      },
      include: PERMISSION_REQUEST_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_PERMISSION_REQUEST_CREATED',
      entityName: 'ProductPermissionRequest',
      entityId: created.id,
      outcome: 'success',
      after: {
        productId: product.id,
        sku: product.sku,
        proposedCommissionPercent,
        durationDays,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    await this.notificationsService.notifyUsersWithPermissions(
      [PERMISSIONS.STORES_APPROVE, PERMISSIONS.PRODUCTS_UPDATE],
      {
        eventType: 'PRODUCT_PERMISSION_REQUEST_CREATED',
        subject: `Nueva solicitud de permisos especiales: ${product.name}`,
        bodyRendered: `La tienda "${store.name}" solicitó permisos especiales por ${durationDays} días para el producto "${product.name}" (${product.sku}) con comisión propuesta del ${proposedCommissionPercent}%.`,
      },
    );

    return this.mapPermissionRequest(created);
  }

  async reviewPermissionRequest(
    requestId: string,
    input: ReviewProductPermissionRequestInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductPermissionRequestItem> {
    const req = await this.prisma.productPermissionRequest.findUnique({
      where: { id: requestId },
      include: {
        product: true,
        store: { select: { id: true, userId: true, name: true } },
      },
    });
    if (!req) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Solicitud de permisos especiales no encontrada.',
      });
    }
    if (req.status !== ProductPermissionRequestStatus.pendiente_revision) {
      throw new ConflictException({
        code: 'REQUEST_ALREADY_REVIEWED',
        message: 'Esta solicitud ya fue revisada previamente.',
      });
    }

    const now = new Date();

    if (input.decision === 'rechazada') {
      const rejected = await this.prisma.productPermissionRequest.update({
        where: { id: req.id },
        data: {
          status: ProductPermissionRequestStatus.rechazada,
          reviewedById: actor.id,
          reviewedAt: now,
          reviewNotes: input.reviewNotes?.trim() || null,
        },
        include: PERMISSION_REQUEST_INCLUDE,
      });

      await this.auditService.record({
        userId: actor.id,
        module: 'products',
        action: 'PRODUCT_PERMISSION_REQUEST_REJECTED',
        entityName: 'ProductPermissionRequest',
        entityId: req.id,
        outcome: 'success',
        after: { productId: req.productId, reviewNotes: rejected.reviewNotes },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      await this.notificationsService.notifyInternal({
        userId: req.requestedById,
        eventType: 'PRODUCT_PERMISSION_REQUEST_REVIEWED',
        subject: `Solicitud de permisos rechazada: ${req.product.name}`,
        bodyRendered: `La solicitud de permisos especiales para "${req.product.name}" fue rechazada.${rejected.reviewNotes ? ` Nota: ${rejected.reviewNotes}` : ''}`,
      });

      return this.mapPermissionRequest(rejected);
    }

    const durationDays = input.durationDays ?? req.durationDays ?? 30;
    const approvedPct =
      input.approvedCommissionPercent !== undefined && input.approvedCommissionPercent !== null
        ? input.approvedCommissionPercent
        : Number(req.proposedCommissionPercent);
    const startsAt = now;
    const expiresAt = addDays(now, durationDays);

    const approved = await this.prisma.$transaction(async (tx) => {
      const updatedReq = await tx.productPermissionRequest.update({
        where: { id: req.id },
        data: {
          status: ProductPermissionRequestStatus.aprobada,
          approvedCommissionPercent: new Prisma.Decimal(approvedPct),
          durationDays,
          startsAt,
          expiresAt,
          reviewedById: actor.id,
          reviewedAt: now,
          reviewNotes: input.reviewNotes?.trim() || null,
        },
        include: PERMISSION_REQUEST_INCLUDE,
      });

      const currentActive = isSpecialPermissionsActiveNow(req.product, now);
      await tx.product.update({
        where: { id: req.productId },
        data: {
          specialPermissionsActive: true,
          specialCommissionPercent: new Prisma.Decimal(approvedPct),
          specialPermissionsStartsAt: startsAt,
          specialPermissionsExpiresAt: expiresAt,
          exposeStoreName: req.requestBrand || (currentActive && req.product.exposeStoreName),
          exposeStorePhone: req.requestContact || (currentActive && req.product.exposeStorePhone),
          exposeStoreAddress:
            req.requestAddress || (currentActive && req.product.exposeStoreAddress),
          exposeStoreSocialLinks:
            req.requestSocialLinks || (currentActive && req.product.exposeStoreSocialLinks),
          isFeatured: req.requestFeatured || (currentActive && req.product.isFeatured),
        },
      });

      return updatedReq;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_PERMISSION_REQUEST_APPROVED',
      entityName: 'ProductPermissionRequest',
      entityId: req.id,
      outcome: 'success',
      after: {
        productId: req.productId,
        approvedCommissionPercent: approvedPct,
        durationDays,
        expiresAt: expiresAt.toISOString(),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    await this.notificationsService.notifyInternal({
      userId: req.requestedById,
      eventType: 'PRODUCT_PERMISSION_REQUEST_REVIEWED',
      subject: `Permisos especiales aprobados: ${req.product.name}`,
      bodyRendered: `Se aprobaron los permisos especiales para "${req.product.name}" con comisión diferencial del ${approvedPct}% y vigencia de ${durationDays} días (hasta ${expiresAt.toLocaleDateString('es-CO')}).`,
    });

    return this.mapPermissionRequest(approved);
  }

  async extendSpecialPermissions(
    productId: string,
    input: ExtendProductSpecialPermissionsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductItem> {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      include: { store: { select: PRODUCT_STORE_SELECT } },
    });
    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    const lastApprovedOrExpired = await this.prisma.productPermissionRequest.findFirst({
      where: {
        productId,
        status: {
          in: [
            ProductPermissionRequestStatus.aprobada,
            ProductPermissionRequestStatus.expirada,
          ],
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const hasCurrentFlags =
      product.specialPermissionsActive ||
      product.exposeStoreName ||
      product.exposeStorePhone ||
      product.exposeStoreAddress ||
      product.exposeStoreSocialLinks ||
      product.isFeatured;

    if (!hasCurrentFlags && !lastApprovedOrExpired) {
      throw new BadRequestException({
        code: 'NO_SPECIAL_PERMISSIONS_TO_EXTEND',
        message: 'Este producto no tiene permisos especiales previos ni activos para extender.',
      });
    }

    const now = new Date();
    const baseDate =
      product.specialPermissionsExpiresAt && product.specialPermissionsExpiresAt > now
        ? product.specialPermissionsExpiresAt
        : now;
    const nextExpiresAt = addDays(baseDate, input.extraDays);
    const tariffs = await this.tariffsService.getGlobalTariffConfig();

    const storeBasePct =
      !product.store || product.store.isOfficial
        ? 0
        : product.store.useGlobalCommission
          ? tariffs.storeDefaultCommissionPercent
          : Number(product.store.commissionPercent ?? tariffs.storeDefaultCommissionPercent);
    const fallbackPct = Math.min(
      100,
      round2(storeBasePct + (tariffs.productSpecialCommissionSurchargePercent ?? 3)),
    );

    const nextPct =
      input.commissionPercent !== undefined && input.commissionPercent !== null
        ? input.commissionPercent
        : product.specialCommissionPercent !== null
          ? Number(product.specialCommissionPercent)
          : lastApprovedOrExpired?.approvedCommissionPercent !== null &&
              lastApprovedOrExpired?.approvedCommissionPercent !== undefined
            ? Number(lastApprovedOrExpired.approvedCommissionPercent)
            : fallbackPct;

    const restoreFromLast =
      !product.specialPermissionsActive && Boolean(lastApprovedOrExpired);

    await this.prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          specialPermissionsActive: true,
          specialCommissionPercent: new Prisma.Decimal(nextPct),
          specialPermissionsStartsAt: product.specialPermissionsStartsAt ?? now,
          specialPermissionsExpiresAt: nextExpiresAt,
          ...(restoreFromLast && lastApprovedOrExpired
            ? {
                exposeStoreName: lastApprovedOrExpired.requestBrand || product.exposeStoreName,
                exposeStorePhone: lastApprovedOrExpired.requestContact || product.exposeStorePhone,
                exposeStoreAddress:
                  lastApprovedOrExpired.requestAddress || product.exposeStoreAddress,
                exposeStoreSocialLinks:
                  lastApprovedOrExpired.requestSocialLinks || product.exposeStoreSocialLinks,
                isFeatured: lastApprovedOrExpired.requestFeatured || product.isFeatured,
              }
            : {}),
        },
      });

      if (lastApprovedOrExpired) {
        await tx.productPermissionRequest.update({
          where: { id: lastApprovedOrExpired.id },
          data: {
            status: ProductPermissionRequestStatus.aprobada,
            approvedCommissionPercent: new Prisma.Decimal(nextPct),
            durationDays: lastApprovedOrExpired.durationDays + input.extraDays,
            expiresAt: nextExpiresAt,
            reviewNotes: input.notes?.trim()
              ? `${lastApprovedOrExpired.reviewNotes ? `${lastApprovedOrExpired.reviewNotes}\n` : ''}Extensión (+${input.extraDays} días): ${input.notes.trim()}`
              : lastApprovedOrExpired.reviewNotes,
          },
        });
      }
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_SPECIAL_PERMISSIONS_EXTENDED',
      entityName: 'Product',
      entityId: productId,
      outcome: 'success',
      after: {
        extraDays: input.extraDays,
        commissionPercent: nextPct,
        expiresAt: nextExpiresAt.toISOString(),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (product.store?.userId) {
      await this.notificationsService.notifyInternal({
        userId: product.store.userId,
        eventType: 'PRODUCT_SPECIAL_PERMISSIONS_EXTENDED',
        subject: `Vigencia extendida: ${product.name}`,
        bodyRendered: `Los permisos especiales de "${product.name}" se extendieron por +${input.extraDays} días (vigentes hasta ${nextExpiresAt.toLocaleDateString('es-CO')}) con comisión del ${nextPct}%.`,
      });
    }

    return this.findProductByIdAdmin(productId, actor);
  }

  async revokeSpecialPermissions(
    productId: string,
    input: RevokeProductSpecialPermissionsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ProductItem> {
    const isAdmin =
      actor.permissionSet.has(PERMISSIONS.STORES_APPROVE) ||
      actor.permissionSet.has(PERMISSIONS.PRODUCTS_UPDATE);

    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      include: { store: { select: PRODUCT_STORE_SELECT } },
    });
    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    if (!isAdmin && (!product.store || product.store.userId !== actor.id)) {
      throw new ForbiddenException({
        code: 'STORE_OWNERSHIP_REQUIRED',
        message: 'Solo puedes desactivar permisos especiales en productos de tus tiendas.',
      });
    }

    await this.prisma.$transaction([
      this.prisma.product.update({
        where: { id: productId },
        data: {
          specialPermissionsActive: false,
          exposeStoreName: false,
          exposeStorePhone: false,
          exposeStoreAddress: false,
          exposeStoreSocialLinks: false,
          isFeatured: false,
          specialCommissionPercent: null,
        },
      }),
      this.prisma.productPermissionRequest.updateMany({
        where: {
          productId,
          status: ProductPermissionRequestStatus.aprobada,
        },
        data: {
          status: ProductPermissionRequestStatus.revocada,
          ...(input.reason?.trim() ? { reviewNotes: input.reason.trim() } : {}),
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'products',
      action: 'PRODUCT_SPECIAL_PERMISSIONS_REVOKED',
      entityName: 'Product',
      entityId: productId,
      outcome: 'success',
      after: { reason: input.reason?.trim() || null },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (product.store?.userId && product.store.userId !== actor.id) {
      await this.notificationsService.notifyInternal({
        userId: product.store.userId,
        eventType: 'PRODUCT_SPECIAL_PERMISSIONS_REVOKED',
        subject: `Permisos especiales desactivados: ${product.name}`,
        bodyRendered: `Se desactivaron los permisos especiales de "${product.name}". El producto volvió a heredar los permisos y comisión estándar de tu tienda.`,
      });
    }

    return this.findProductByIdAdmin(productId, actor);
  }

  private mapPermissionRequest(r: PermissionRequestWithRelations): ProductPermissionRequestItem {
    const profileName = r.requestedBy.profile
      ? `${r.requestedBy.profile.firstName} ${r.requestedBy.profile.lastName}`.trim()
      : r.requestedBy.email;
    return {
      id: r.id,
      productId: r.productId,
      productName: r.product.name,
      productSku: r.product.sku,
      storeId: r.storeId,
      storeName: r.store.name,
      requestedByName: profileName || r.requestedBy.email,
      requestedByEmail: r.requestedBy.email,
      requestBrand: r.requestBrand,
      requestContact: r.requestContact,
      requestAddress: r.requestAddress,
      requestSocialLinks: r.requestSocialLinks,
      requestFeatured: r.requestFeatured,
      justification: r.justification,
      status: r.status as SharedProductPermissionRequestStatus,
      proposedCommissionPercent: Number(r.proposedCommissionPercent),
      approvedCommissionPercent:
        r.approvedCommissionPercent !== null ? Number(r.approvedCommissionPercent) : null,
      durationDays: r.durationDays,
      startsAt: r.startsAt ? r.startsAt.toISOString() : null,
      expiresAt: r.expiresAt ? r.expiresAt.toISOString() : null,
      reviewNotes: r.reviewNotes,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    };
  }

  private mapProduct(
    p: {
      id: string;
      storeId: string | null;
      categoryId: string;
      slug: string;
      sku: string;
      referenceCode: string | null;
      name: string;
      shortDesc: string | null;
      description: string;
      price: Prisma.Decimal;
      promoPrice: Prisma.Decimal | null;
      weightGrams: Prisma.Decimal | null;
      dimensions: string | null;
      regulatoryNote: string | null;
      status: ProductStatus;
      isVisible: boolean;
      isFeatured: boolean;
      ratingAvg: Prisma.Decimal;
      ratingCount: number;
      exposeStoreName: boolean;
      exposeStorePhone: boolean;
      exposeStoreAddress: boolean;
      exposeStoreSocialLinks: boolean;
      specialPermissionsActive: boolean;
      specialCommissionPercent: Prisma.Decimal | null;
      specialPermissionsStartsAt: Date | null;
      specialPermissionsExpiresAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
      store: {
        id: string;
        name: string;
        slug: string;
        logoUrl: string | null;
        city: string;
        address: string | null;
        contactPhone: string | null;
        contactWhatsapp: string | null;
        socialLinks: Prisma.JsonValue | null;
        isOfficial?: boolean;
        useGlobalCommission?: boolean;
        commissionPercent?: Prisma.Decimal | null;
        showBrandPublicly: boolean;
        showContactPublicly: boolean;
        showAddressPublicly: boolean;
        showSocialLinksPublicly: boolean;
      } | null;
      category: { name: string; slug: string };
      images: Array<{
        id: string;
        url: string;
        altText: string | null;
        sortOrder: number;
        isPrimary: boolean;
      }>;
      variants: Array<{
        id: string;
        sku: string;
        name: string;
        attributes: Prisma.JsonValue;
        priceOverride: Prisma.Decimal | null;
        isActive: boolean;
        inventory: { id: string; stockActual: number } | null;
      }>;
      inventories: Array<{ id: string; variantId: string | null; stockActual: number }>;
      permissionRequests?: PermissionRequestWithRelations[];
    },
    publicOnly: boolean,
    tariffs?: GlobalTariffConfig,
  ): ProductItem {
    const now = new Date();
    const baseInventory = p.inventories.find((inv) => inv.variantId === null);
    const totalStock = p.inventories.reduce((acc, inv) => acc + inv.stockActual, 0);
    const price = Number(p.price);
    const promoPrice = p.promoPrice !== null ? Number(p.promoPrice) : null;

    const specialActive = isSpecialPermissionsActiveNow(p, now);
    const specialExpired = Boolean(
      p.specialPermissionsActive &&
        p.specialPermissionsExpiresAt &&
        p.specialPermissionsExpiresAt <= now,
    );

    const globalVis = extractGlobalStoreVisibility(tariffs);
    const inheritedVis = mergeEffectiveStoreVisibility(globalVis, p.store);
    const inheritedBrand = inheritedVis.showBrandPublicly;
    const inheritedContact = inheritedVis.showContactPublicly;
    const inheritedAddress = inheritedVis.showAddressPublicly;
    const inheritedSocial = inheritedVis.showSocialLinksPublicly;

    const effBrand = inheritedBrand || Boolean(specialActive && p.exposeStoreName);
    const effContact = inheritedContact || Boolean(specialActive && p.exposeStorePhone);
    const effAddress = inheritedAddress || Boolean(specialActive && p.exposeStoreAddress);
    const effSocial = inheritedSocial || Boolean(specialActive && p.exposeStoreSocialLinks);
    const effFeatured = Boolean(p.isFeatured && (!p.specialPermissionsExpiresAt || specialActive));

    const showBrand = !publicOnly || effBrand;
    const showContact = !publicOnly || effContact;
    const showAddress = !publicOnly || effAddress;
    const showSocial = !publicOnly || effSocial;

    const parsedSocial =
      p.store?.socialLinks &&
      typeof p.store.socialLinks === 'object' &&
      !Array.isArray(p.store.socialLinks)
        ? (p.store.socialLinks as Record<string, string>)
        : null;

    const defaultGlobalPct = tariffs?.storeDefaultCommissionPercent ?? 10;
    const storeBasePct =
      !p.store || p.store.isOfficial
        ? 0
        : p.store.useGlobalCommission
          ? defaultGlobalPct
          : Number(p.store.commissionPercent ?? defaultGlobalPct);
    const specialPct =
      p.specialCommissionPercent !== null ? Number(p.specialCommissionPercent) : null;
    const effectiveCommissionPct =
      specialActive && specialPct !== null ? specialPct : storeBasePct;

    const daysRemaining =
      specialActive && p.specialPermissionsExpiresAt
        ? Math.max(
            0,
            Math.ceil((p.specialPermissionsExpiresAt.getTime() - now.getTime()) / 86_400_000),
          )
        : null;

    const pendingReq = p.permissionRequests?.[0]
      ? this.mapPermissionRequest(p.permissionRequests[0])
      : null;

    const permissionsSummary: ProductPermissionsSummary | undefined = !publicOnly
      ? {
          storeBaseCommissionPercent: storeBasePct,
          effectiveCommissionPercent: effectiveCommissionPct,
          inheritedFromGlobal: globalVis,
          inheritedFromStore: {
            showBrandPublicly: inheritedBrand,
            showContactPublicly: inheritedContact,
            showAddressPublicly: inheritedAddress,
            showSocialLinksPublicly: inheritedSocial,
          },
          specialPermissions: {
            active: specialActive,
            isExpired: specialExpired,
            exposeStoreName: p.exposeStoreName,
            exposeStorePhone: p.exposeStorePhone,
            exposeStoreAddress: p.exposeStoreAddress,
            exposeStoreSocialLinks: p.exposeStoreSocialLinks,
            isFeatured: p.isFeatured,
            commissionPercent: specialPct,
            startsAt: p.specialPermissionsStartsAt
              ? p.specialPermissionsStartsAt.toISOString()
              : null,
            expiresAt: p.specialPermissionsExpiresAt
              ? p.specialPermissionsExpiresAt.toISOString()
              : null,
            daysRemaining,
          },
          effective: {
            showBrandPublicly: effBrand,
            showContactPublicly: effContact,
            showAddressPublicly: effAddress,
            showSocialLinksPublicly: effSocial,
            isFeatured: effFeatured,
          },
          pendingRequest: pendingReq,
        }
      : undefined;

    return {
      id: p.id,
      storeId: p.storeId,
      storeName: showBrand ? (p.store?.name ?? null) : null,
      storeSlug: !publicOnly || inheritedBrand ? (p.store?.slug ?? null) : null,
      storeLogoUrl: showBrand ? (p.store?.logoUrl ?? null) : null,
      storeCity: p.store?.city ?? null,
      publicContactPhone: showContact ? (p.store?.contactPhone ?? null) : null,
      publicContactWhatsapp: showContact ? (p.store?.contactWhatsapp ?? null) : null,
      publicAddress: showAddress ? (p.store?.address ?? null) : null,
      publicSocialLinks: showSocial ? parsedSocial : null,
      ...(!publicOnly
        ? {
            exposeStoreName: p.exposeStoreName,
            exposeStorePhone: p.exposeStorePhone,
            exposeStoreAddress: p.exposeStoreAddress,
            exposeStoreSocialLinks: p.exposeStoreSocialLinks,
            specialPermissionsActive: specialActive,
            specialCommissionPercent: specialPct,
            specialPermissionsStartsAt: p.specialPermissionsStartsAt
              ? p.specialPermissionsStartsAt.toISOString()
              : null,
            specialPermissionsExpiresAt: p.specialPermissionsExpiresAt
              ? p.specialPermissionsExpiresAt.toISOString()
              : null,
            permissionsSummary,
          }
        : {}),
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
      isFeatured: publicOnly ? effFeatured : p.isFeatured,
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
  }
}
