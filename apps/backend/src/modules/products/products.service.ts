import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApprovalStatus, InventoryMovementType, Prisma, ProductStatus } from '@prisma/client';
import {
  PERMISSIONS,
  type CategoryItem,
  type PaginatedResult,
  type ProductItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCategoryInput,
  CreateProductInput,
  UpdateCategoryInput,
  UpdateProductInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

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
  showBrandPublicly: true,
  showContactPublicly: true,
  showAddressPublicly: true,
  showSocialLinksPublicly: true,
  approvalStatus: true,
  isActive: true,
  capabilities: true,
} satisfies Prisma.StoreSelect;

function canManageProductsCapability(raw: Prisma.JsonValue | null): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true;
  const obj = raw as Record<string, unknown>;
  return typeof obj.canManageProducts === 'boolean' ? obj.canManageProducts : true;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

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

    const [total, rows] = await this.prisma.$transaction([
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

    return {
      items: rows.map((p) => this.mapProduct(p, publicOnly)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findProductPublic(slugOrId: string): Promise<ProductItem> {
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

    const product = await this.prisma.product.findFirst({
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
    });

    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    return this.mapProduct(product, true);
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
          isFeatured: isGlobalAdmin ? input.isFeatured : false,
          exposeStoreName: isGlobalAdmin ? Boolean(input.exposeStoreName) : false,
          exposeStorePhone: isGlobalAdmin ? Boolean(input.exposeStorePhone) : false,
          exposeStoreAddress: isGlobalAdmin ? Boolean(input.exposeStoreAddress) : false,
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
    const product = await this.prisma.product.findFirst({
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
      },
    });

    if (!product) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no encontrado.',
      });
    }

    if (actor && !actor.permissionSet.has(PERMISSIONS.PRODUCTS_READ)) {
      if (!product.store || product.store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes consultar productos de tus propias tiendas.',
        });
      }
    }

    return this.mapProduct(product, false);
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
      include: { store: { select: { id: true, userId: true, capabilities: true } } },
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
    },
    publicOnly: boolean,
  ): ProductItem {
    const baseInventory = p.inventories.find((inv) => inv.variantId === null);
    const totalStock = p.inventories.reduce((acc, inv) => acc + inv.stockActual, 0);
    const price = Number(p.price);
    const promoPrice = p.promoPrice !== null ? Number(p.promoPrice) : null;

    const showBrand = !publicOnly || Boolean(p.store?.showBrandPublicly || p.exposeStoreName);
    const showContact = !publicOnly || Boolean(p.store?.showContactPublicly || p.exposeStorePhone);
    const showAddress = !publicOnly || Boolean(p.store?.showAddressPublicly || p.exposeStoreAddress);
    const showSocial = !publicOnly || Boolean(p.store?.showSocialLinksPublicly);
    const parsedSocial =
      p.store?.socialLinks &&
      typeof p.store.socialLinks === 'object' &&
      !Array.isArray(p.store.socialLinks)
        ? (p.store.socialLinks as Record<string, string>)
        : null;

    return {
      id: p.id,
      storeId: p.storeId,
      storeName: showBrand ? (p.store?.name ?? null) : null,
      storeSlug: !publicOnly || p.store?.showBrandPublicly ? (p.store?.slug ?? null) : null,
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
  }
}
