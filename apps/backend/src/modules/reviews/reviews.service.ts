import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  CabinAvailabilityStatus,
  CabinBookingStatus,
  OrderStatus,
  Prisma,
  ProductStatus,
  ReviewModerationMode,
  ReviewModerationStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  type AdminReviewModerationItem,
  type AdminReviewModerationListResponse,
  type CabinPublicItem,
  type CreateProductReviewResponse,
  type EligibleProductReviewItem,
  type FeaturedStorePublicCard,
  type GlobalReviewModerationConfig,
  type GlobalReviewModerationMode,
  type HomeCabinsSortMode,
  type HomeProductsSortMode,
  type HomeRankedCabinItem,
  type HomeRankedProductItem,
  type HomeStoreVisibilityMode,
  type HomeVisibilityMode,
  type HomepageVisibilityConfig,
  type ProductItem,
  type ProductReviewItem,
  type PublicHomeShowcaseResponse,
  type ReviewModerationStatus as SharedReviewModerationStatus,
} from '@suma-kaugsai/shared-types';
import {
  type CreateProductReviewInput,
  type ModerateReviewInput,
  type UpdateGlobalReviewModerationInput,
  type UpdateHomepageConfigInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  mergeEffectiveStoreVisibility,
  readGlobalStoreVisibility,
} from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface ListAdminReviewsQuery {
  page?: number;
  limit?: number;
  entityType?: 'all' | 'product' | 'cabin';
  status?: 'all' | SharedReviewModerationStatus;
  search?: string;
}

export const DEFAULT_HOMEPAGE_CONFIG: HomepageVisibilityConfig = {
  visibilityMode: 'all',
  showNavCeremonies: true,
  showNavSpiritualCleansings: true,
  showNavCulturalEvents: true,
  showNavCabins: true,
  showNavTaitas: true,
  showNavMemories: true,
  showNavStore: true,
  showHero: true,
  showPillars: true,
  showCeremonies: true,
  ceremoniesLimit: 6,
  showSpiritualCleansings: true,
  showCulturalEvents: true,
  showTaitas: true,
  showMemories: true,
  showTopProducts: true,
  topProductsLimit: 8,
  productsSortMode: 'most_sold',
  storeVisibilityMode: 'all',
  showTopCabins: true,
  topCabinsLimit: 6,
  cabinsSortMode: 'most_booked',
  showFeaturedStores: true,
  showCommunitySections: true,
  showPartnerCta: true,
};

export const DEFAULT_GLOBAL_REVIEW_MODERATION: GlobalReviewModerationConfig = {
  productsModerationMode: 'revision_manual',
  cabinsModerationMode: 'revision_manual',
};

const ELIGIBLE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.pagado,
  OrderStatus.en_preparacion,
  OrderStatus.enviado,
  OrderStatus.listo_para_recoger,
  OrderStatus.entregado,
];

const RANKED_BOOKING_STATUSES: CabinBookingStatus[] = [
  CabinBookingStatus.confirmada,
  CabinBookingStatus.completada,
];

/**
 * Resuelve el modo efectivo de moderación de reseñas aplicando la jerarquía:
 * 1) Override de entidad (Store.reviewModerationMode o Cabin.reviewModerationMode) si != 'heredar_global'
 * 2) Configuración global de Suma Kaugsai ('automatica' | 'revision_manual')
 */
export function resolveEffectiveReviewModerationMode(
  entityMode: ReviewModerationMode | 'heredar_global' | 'automatica' | 'revision_manual' | null | undefined,
  globalMode: GlobalReviewModerationMode,
): GlobalReviewModerationMode {
  if (entityMode === 'automatica') return 'automatica';
  if (entityMode === 'revision_manual') return 'revision_manual';
  return globalMode === 'automatica' ? 'automatica' : 'revision_manual';
}

function readBool(map: Map<string, unknown>, key: string, fallback: boolean): boolean {
  const val = map.get(key);
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true') return true;
    if (val.toLowerCase() === 'false') return false;
  }
  return fallback;
}

function readInt(
  map: Map<string, unknown>,
  key: string,
  fallback: number,
  min = 1,
  max = 24,
): number {
  const val = map.get(key);
  const parsed = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

function readEnum<T extends string>(
  map: Map<string, unknown>,
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const val = map.get(key);
  if (typeof val === 'string' && (allowed as readonly string[]).includes(val)) {
    return val as T;
  }
  return fallback;
}

function normalizeGallery(val: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function normalizeSocialLinksMap(
  val: Prisma.JsonValue | null | undefined,
): Record<string, string> | null {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) {
      result[k] = v.trim();
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ============================================================================
  // CONFIGURACIÓN GLOBAL DE PÁGINA PRINCIPAL (HOME)
  // ============================================================================

  async getHomepageConfig(): Promise<HomepageVisibilityConfig> {
    const rows = await this.prisma.setting.findMany({
      where: {
        key: { startsWith: 'home.' },
      },
      select: { key: true, value: true },
    });

    const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));

    return {
      visibilityMode: readEnum<HomeVisibilityMode>(
        map,
        'home.visibility_mode',
        ['all', 'custom'],
        DEFAULT_HOMEPAGE_CONFIG.visibilityMode,
      ),
      showNavCeremonies: readBool(
        map,
        'home.show_nav_ceremonies',
        DEFAULT_HOMEPAGE_CONFIG.showNavCeremonies,
      ),
      showNavSpiritualCleansings: readBool(
        map,
        'home.show_nav_spiritual_cleansings',
        DEFAULT_HOMEPAGE_CONFIG.showNavSpiritualCleansings,
      ),
      showNavCulturalEvents: readBool(
        map,
        'home.show_nav_cultural_events',
        DEFAULT_HOMEPAGE_CONFIG.showNavCulturalEvents,
      ),
      showNavCabins: readBool(map, 'home.show_nav_cabins', DEFAULT_HOMEPAGE_CONFIG.showNavCabins),
      showNavTaitas: readBool(map, 'home.show_nav_taitas', DEFAULT_HOMEPAGE_CONFIG.showNavTaitas),
      showNavMemories: readBool(
        map,
        'home.show_nav_memories',
        DEFAULT_HOMEPAGE_CONFIG.showNavMemories,
      ),
      showNavStore: readBool(map, 'home.show_nav_store', DEFAULT_HOMEPAGE_CONFIG.showNavStore),
      showHero: readBool(map, 'home.show_hero', DEFAULT_HOMEPAGE_CONFIG.showHero),
      showPillars: readBool(map, 'home.show_pillars', DEFAULT_HOMEPAGE_CONFIG.showPillars),
      showCeremonies: readBool(map, 'home.show_ceremonies', DEFAULT_HOMEPAGE_CONFIG.showCeremonies),
      ceremoniesLimit: readInt(
        map,
        'home.ceremonies_limit',
        DEFAULT_HOMEPAGE_CONFIG.ceremoniesLimit,
      ),
      showSpiritualCleansings: readBool(
        map,
        'home.show_spiritual_cleansings',
        DEFAULT_HOMEPAGE_CONFIG.showSpiritualCleansings,
      ),
      showCulturalEvents: readBool(
        map,
        'home.show_cultural_events',
        DEFAULT_HOMEPAGE_CONFIG.showCulturalEvents,
      ),
      showTaitas: readBool(map, 'home.show_taitas', DEFAULT_HOMEPAGE_CONFIG.showTaitas),
      showMemories: readBool(map, 'home.show_memories', DEFAULT_HOMEPAGE_CONFIG.showMemories),
      showTopProducts: readBool(
        map,
        'home.show_top_products',
        DEFAULT_HOMEPAGE_CONFIG.showTopProducts,
      ),
      topProductsLimit: readInt(
        map,
        'home.top_products_limit',
        DEFAULT_HOMEPAGE_CONFIG.topProductsLimit,
      ),
      productsSortMode: readEnum<HomeProductsSortMode>(
        map,
        'home.products_sort_mode',
        ['most_sold', 'featured', 'recent'],
        DEFAULT_HOMEPAGE_CONFIG.productsSortMode,
      ),
      storeVisibilityMode: readEnum<HomeStoreVisibilityMode>(
        map,
        'home.store_visibility_mode',
        ['all', 'featured_only', 'hidden'],
        DEFAULT_HOMEPAGE_CONFIG.storeVisibilityMode,
      ),
      showTopCabins: readBool(map, 'home.show_top_cabins', DEFAULT_HOMEPAGE_CONFIG.showTopCabins),
      topCabinsLimit: readInt(map, 'home.top_cabins_limit', DEFAULT_HOMEPAGE_CONFIG.topCabinsLimit),
      cabinsSortMode: readEnum<HomeCabinsSortMode>(
        map,
        'home.cabins_sort_mode',
        ['most_booked', 'top_rated', 'recent'],
        DEFAULT_HOMEPAGE_CONFIG.cabinsSortMode,
      ),
      showFeaturedStores: readBool(
        map,
        'home.show_featured_stores',
        DEFAULT_HOMEPAGE_CONFIG.showFeaturedStores,
      ),
      showCommunitySections: readBool(
        map,
        'home.show_community_sections',
        DEFAULT_HOMEPAGE_CONFIG.showCommunitySections,
      ),
      showPartnerCta: readBool(
        map,
        'home.show_partner_cta',
        DEFAULT_HOMEPAGE_CONFIG.showPartnerCta,
      ),
    };
  }

  async updateHomepageConfig(
    input: UpdateHomepageConfigInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<HomepageVisibilityConfig> {
    const entries: Array<{ key: string; value: Prisma.InputJsonValue; description: string }> = [
      {
        key: 'home.visibility_mode',
        value: input.visibilityMode,
        description: 'Modo de visibilidad de la página principal (all | custom)',
      },
      {
        key: 'home.show_nav_ceremonies',
        value: input.showNavCeremonies,
        description: 'Mostrar módulo Ceremonias en la navegación y página principal',
      },
      {
        key: 'home.show_nav_spiritual_cleansings',
        value: input.showNavSpiritualCleansings,
        description: 'Mostrar módulo Limpias Espirituales en la navegación y página principal',
      },
      {
        key: 'home.show_nav_cultural_events',
        value: input.showNavCulturalEvents,
        description: 'Mostrar módulo Eventos Culturales en la navegación y página principal',
      },
      {
        key: 'home.show_nav_cabins',
        value: input.showNavCabins,
        description: 'Mostrar módulo Cabañas en la navegación y página principal',
      },
      {
        key: 'home.show_nav_taitas',
        value: input.showNavTaitas,
        description: 'Mostrar módulo Taitas en la navegación y página principal',
      },
      {
        key: 'home.show_nav_memories',
        value: input.showNavMemories,
        description: 'Mostrar módulo Memorias en la navegación y página principal',
      },
      {
        key: 'home.show_nav_store',
        value: input.showNavStore,
        description: 'Mostrar módulo Tienda Artesanal en la navegación y página principal',
      },
      {
        key: 'home.show_hero',
        value: input.showHero,
        description: 'Mostrar portada principal (Hero) en la página de inicio',
      },
      {
        key: 'home.show_pillars',
        value: input.showPillars,
        description: 'Mostrar pilares de Suma Kaugsai en la página de inicio',
      },
      {
        key: 'home.show_ceremonies',
        value: input.showCeremonies,
        description: 'Mostrar próximas ceremonias en la página de inicio',
      },
      {
        key: 'home.ceremonies_limit',
        value: input.ceremoniesLimit,
        description: 'Número máximo de ceremonias en portada',
      },
      {
        key: 'home.show_spiritual_cleansings',
        value: input.showSpiritualCleansings,
        description: 'Mostrar bloque de Limpias Espirituales en la página de inicio',
      },
      {
        key: 'home.show_cultural_events',
        value: input.showCulturalEvents,
        description: 'Mostrar próximos Eventos Culturales en la página de inicio',
      },
      {
        key: 'home.show_taitas',
        value: input.showTaitas,
        description: 'Mostrar bloque de Taitas en la página de inicio',
      },
      {
        key: 'home.show_memories',
        value: input.showMemories,
        description: 'Mostrar bloque de Memorias recientes en la página de inicio',
      },
      {
        key: 'home.show_top_products',
        value: input.showTopProducts,
        description: 'Mostrar bloque de productos destacados / más vendidos',
      },
      {
        key: 'home.top_products_limit',
        value: input.topProductsLimit,
        description: 'Número máximo de productos mostrados en portada',
      },
      {
        key: 'home.products_sort_mode',
        value: input.productsSortMode,
        description: 'Criterio de ordenamiento de productos en portada (most_sold | featured | recent)',
      },
      {
        key: 'home.store_visibility_mode',
        value: input.storeVisibilityMode,
        description: 'Visibilidad de la tienda en portada (all | featured_only | hidden)',
      },
      {
        key: 'home.show_top_cabins',
        value: input.showTopCabins,
        description: 'Mostrar bloque de cabañas más alquiladas en portada',
      },
      {
        key: 'home.top_cabins_limit',
        value: input.topCabinsLimit,
        description: 'Número máximo de cabañas mostradas en portada',
      },
      {
        key: 'home.cabins_sort_mode',
        value: input.cabinsSortMode,
        description: 'Criterio de ordenamiento de cabañas en portada (most_booked | top_rated | recent)',
      },
      {
        key: 'home.show_featured_stores',
        value: input.showFeaturedStores,
        description: 'Mostrar bloque de tiendas artesanales destacadas con marca pública',
      },
      {
        key: 'home.show_community_sections',
        value: input.showCommunitySections,
        description: 'Mostrar secciones de comunidad (testimonios, FAQs, contacto)',
      },
      {
        key: 'home.show_partner_cta',
        value: input.showPartnerCta,
        description: 'Mostrar invitación para registrar tiendas artesanales o cabañas aliadas',
      },
    ];

    await this.prisma.$transaction(
      entries.map((item) =>
        this.prisma.setting.upsert({
          where: { key: item.key },
          update: {
            value: item.value,
            groupName: 'homepage',
            description: item.description,
            isPublic: true,
          },
          create: {
            key: item.key,
            value: item.value,
            groupName: 'homepage',
            description: item.description,
            isPublic: true,
          },
        }),
      ),
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'settings',
      action: 'HOMEPAGE_CONFIG_UPDATED',
      entityName: 'Setting',
      entityId: 'home.*',
      outcome: 'success',
      after: input as unknown as Record<string, unknown>,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.getHomepageConfig();
  }

  // ============================================================================
  // CONFIGURACIÓN GLOBAL DE MODERACIÓN DE RESEÑAS
  // ============================================================================

  async getGlobalReviewModerationConfig(): Promise<GlobalReviewModerationConfig> {
    const rows = await this.prisma.setting.findMany({
      where: {
        key: { in: ['reviews.products_moderation_mode', 'reviews.cabins_moderation_mode'] },
      },
      select: { key: true, value: true },
    });
    const map = new Map<string, unknown>(rows.map((r) => [r.key, r.value]));

    return {
      productsModerationMode: readEnum<GlobalReviewModerationMode>(
        map,
        'reviews.products_moderation_mode',
        ['revision_manual', 'automatica'],
        DEFAULT_GLOBAL_REVIEW_MODERATION.productsModerationMode,
      ),
      cabinsModerationMode: readEnum<GlobalReviewModerationMode>(
        map,
        'reviews.cabins_moderation_mode',
        ['revision_manual', 'automatica'],
        DEFAULT_GLOBAL_REVIEW_MODERATION.cabinsModerationMode,
      ),
    };
  }

  async updateGlobalReviewModerationConfig(
    input: UpdateGlobalReviewModerationInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<GlobalReviewModerationConfig> {
    await this.prisma.$transaction([
      this.prisma.setting.upsert({
        where: { key: 'reviews.products_moderation_mode' },
        update: {
          value: input.productsModerationMode,
          groupName: 'reviews',
          description: 'Moderación global de calificaciones y reseñas de productos',
          isPublic: false,
        },
        create: {
          key: 'reviews.products_moderation_mode',
          value: input.productsModerationMode,
          groupName: 'reviews',
          description: 'Moderación global de calificaciones y reseñas de productos',
          isPublic: false,
        },
      }),
      this.prisma.setting.upsert({
        where: { key: 'reviews.cabins_moderation_mode' },
        update: {
          value: input.cabinsModerationMode,
          groupName: 'reviews',
          description: 'Moderación global de calificaciones y reseñas de cabañas',
          isPublic: false,
        },
        create: {
          key: 'reviews.cabins_moderation_mode',
          value: input.cabinsModerationMode,
          groupName: 'reviews',
          description: 'Moderación global de calificaciones y reseñas de cabañas',
          isPublic: false,
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'reviews',
      action: 'GLOBAL_REVIEW_MODERATION_UPDATED',
      entityName: 'Setting',
      entityId: 'reviews.*',
      outcome: 'success',
      after: input as unknown as Record<string, unknown>,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.getGlobalReviewModerationConfig();
  }

  // ============================================================================
  // SHOWCASE PÚBLICO DE PÁGINA PRINCIPAL (RANKINGS REALES + PRIVACIDAD)
  // ============================================================================

  async getPublicHomeShowcase(): Promise<PublicHomeShowcaseResponse> {
    const config = await this.getHomepageConfig();

    const shouldLoadProducts =
      (config.visibilityMode === 'all' || (config.showNavStore && config.showTopProducts)) &&
      config.storeVisibilityMode !== 'hidden';
    const shouldLoadCabins =
      config.visibilityMode === 'all' || (config.showNavCabins && config.showTopCabins);
    const shouldLoadFeaturedStores =
      (config.visibilityMode === 'all' || (config.showNavStore && config.showFeaturedStores)) &&
      config.storeVisibilityMode !== 'hidden';

    const [topProducts, topCabins, featuredStores] = await Promise.all([
      shouldLoadProducts ? this.computeRankedHomeProducts(config) : Promise.resolve([]),
      shouldLoadCabins ? this.computeRankedHomeCabins(config) : Promise.resolve([]),
      shouldLoadFeaturedStores ? this.computeFeaturedStores() : Promise.resolve([]),
    ]);

    return {
      config,
      topProducts,
      topCabins,
      featuredStores,
    };
  }

  private async computeRankedHomeProducts(
    config: HomepageVisibilityConfig,
  ): Promise<HomeRankedProductItem[]> {
    const [salesAgg, products] = await Promise.all([
      this.prisma.orderItem.groupBy({
        by: ['productId'],
        where: {
          order: {
            status: { in: ELIGIBLE_ORDER_STATUSES },
          },
        },
        _sum: { quantity: true },
      }),
      this.prisma.product.findMany({
        where: {
          deletedAt: null,
          isVisible: true,
          status: ProductStatus.activo,
          ...(config.storeVisibilityMode === 'featured_only' ? { isFeatured: true } : {}),
          OR: [
            { storeId: null },
            {
              store: {
                deletedAt: null,
                isActive: true,
                approvalStatus: ApprovalStatus.aprobada,
              },
            },
          ],
        },
        include: {
          category: { select: { name: true, slug: true } },
          store: {
            select: {
              id: true,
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
            },
          },
          images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
          variants: {
            where: { isActive: true },
            include: { inventory: { select: { id: true, stockActual: true } } },
          },
          inventories: { select: { id: true, variantId: true, stockActual: true } },
        },
        take: 120,
      }),
    ]);

    const soldMap = new Map<string, number>(
      salesAgg.map((row) => [row.productId, Number(row._sum.quantity ?? 0)]),
    );

    const globalVis = await readGlobalStoreVisibility(this.prisma);
    const now = new Date();
    const mapped: HomeRankedProductItem[] = products.map((p) => {
      const baseInventory = p.inventories.find((inv) => inv.variantId === null);
      const totalStock = p.inventories.reduce((acc, inv) => acc + inv.stockActual, 0);
      const price = Number(p.price);
      const promoPrice = p.promoPrice !== null ? Number(p.promoPrice) : null;

      // Privacidad estricta: propagación global en vivo -> tienda -> permiso especial vigente del producto
      const specialActive = Boolean(
        p.specialPermissionsActive &&
          (!p.specialPermissionsExpiresAt || p.specialPermissionsExpiresAt > now),
      );
      const inherited = mergeEffectiveStoreVisibility(globalVis, p.store);
      const showBrand = Boolean(inherited.showBrandPublicly || (specialActive && p.exposeStoreName));
      const showContact = Boolean(
        inherited.showContactPublicly || (specialActive && p.exposeStorePhone),
      );
      const showAddress = Boolean(
        inherited.showAddressPublicly || (specialActive && p.exposeStoreAddress),
      );
      const showSocial = Boolean(
        inherited.showSocialLinksPublicly || (specialActive && p.exposeStoreSocialLinks),
      );

      const item: ProductItem = {
        id: p.id,
        storeId: p.storeId,
        storeName: showBrand ? (p.store?.name ?? null) : null,
        storeSlug: inherited.showBrandPublicly ? (p.store?.slug ?? null) : null,
        storeLogoUrl: showBrand ? (p.store?.logoUrl ?? null) : null,
        storeCity: p.store?.city ?? null,
        publicContactPhone: showContact ? (p.store?.contactPhone ?? null) : null,
        publicContactWhatsapp: showContact ? (p.store?.contactWhatsapp ?? null) : null,
        publicAddress: showAddress ? (p.store?.address ?? null) : null,
        publicSocialLinks: showSocial ? normalizeSocialLinksMap(p.store?.socialLinks) : null,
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

      return {
        ...item,
        unitsSold: soldMap.get(p.id) ?? 0,
      };
    });

    mapped.sort((a, b) => {
      if (config.productsSortMode === 'most_sold') {
        if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
        if (Number(b.isFeatured) !== Number(a.isFeatured)) {
          return Number(b.isFeatured) - Number(a.isFeatured);
        }
        if ((b.ratingAvg ?? 0) !== (a.ratingAvg ?? 0)) return (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0);
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (config.productsSortMode === 'featured') {
        if (Number(b.isFeatured) !== Number(a.isFeatured)) {
          return Number(b.isFeatured) - Number(a.isFeatured);
        }
        if (b.unitsSold !== a.unitsSold) return b.unitsSold - a.unitsSold;
        return b.createdAt.localeCompare(a.createdAt);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return mapped.slice(0, config.topProductsLimit);
  }

  private async computeRankedHomeCabins(
    config: HomepageVisibilityConfig,
  ): Promise<HomeRankedCabinItem[]> {
    const [bookingsAgg, cabins] = await Promise.all([
      this.prisma.cabinBooking.groupBy({
        by: ['cabinId'],
        where: {
          status: { in: RANKED_BOOKING_STATUSES },
        },
        _count: { _all: true },
      }),
      this.prisma.cabin.findMany({
        where: {
          deletedAt: null,
          isPublic: true,
          availabilityStatus: { not: CabinAvailabilityStatus.inactiva },
          host: {
            deletedAt: null,
            isActive: true,
            approvalStatus: ApprovalStatus.aprobada,
          },
        },
        include: {
          host: {
            select: {
              id: true,
              slug: true,
              name: true,
              shortDesc: true,
              description: true,
              city: true,
              department: true,
              logoUrl: true,
              contactPhone: true,
              contactWhatsapp: true,
              socialLinks: true,
              showContactPublicly: true,
              showAddressPublicly: true,
              showSocialLinksPublicly: true,
            },
          },
          services: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          },
        },
        take: 80,
      }),
    ]);

    const countMap = new Map<string, number>(
      bookingsAgg.map((row) => [row.cabinId, row._count._all]),
    );

    const mapped: HomeRankedCabinItem[] = cabins.map((c) => {
      const canExposePhone = Boolean(c.host.showContactPublicly || c.exposeHostPhone);
      const canExposeAddress = Boolean(c.host.showAddressPublicly || c.exposeHostAddress);
      const publicHostContact =
        canExposePhone || canExposeAddress
          ? {
              phone: canExposePhone ? c.host.contactPhone : null,
              whatsapp: canExposePhone ? c.host.contactWhatsapp : null,
              address: canExposeAddress ? c.exactAddress : null,
            }
          : null;

      const base: CabinPublicItem = {
        id: c.id,
        hostId: c.hostId,
        host: {
          id: c.host.id,
          slug: c.host.slug,
          name: c.host.name,
          shortDesc: c.host.shortDesc,
          description: c.host.description,
          city: c.host.city,
          department: c.host.department,
          logoUrl: c.host.logoUrl,
        },
        slug: c.slug,
        name: c.name,
        city: c.city,
        department: c.department,
        approxLocation: c.approxLocation,
        shortDesc: c.shortDesc,
        description: c.description,
        maxGuests: c.maxGuests,
        bedrooms: c.bedrooms,
        beds: c.beds,
        bathrooms: c.bathrooms,
        pricePerNight: Number(c.pricePerNight),
        currency: c.currency,
        availabilityStatus: c.availabilityStatus,
        coverImageUrl: c.coverImageUrl,
        galleryUrls: normalizeGallery(c.galleryUrls),
        ratingAvg: Number(c.ratingAvg),
        ratingCount: c.ratingCount,
        isPublic: c.isPublic,
        publicHostContact,
        publicSocialLinks: c.host.showSocialLinksPublicly
          ? normalizeSocialLinksMap(c.host.socialLinks)
          : null,
        services: c.services.map((s) => ({
          id: s.id,
          catalogId: s.catalogId,
          name: s.name,
          category: s.category,
          description: s.description,
          price: Number(s.price),
          isIncluded: s.isIncluded,
          isActive: s.isActive,
          sortOrder: s.sortOrder,
        })),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };

      return {
        ...base,
        bookingsCount: countMap.get(c.id) ?? 0,
      };
    });

    mapped.sort((a, b) => {
      if (config.cabinsSortMode === 'most_booked') {
        if (b.bookingsCount !== a.bookingsCount) return b.bookingsCount - a.bookingsCount;
        if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
        if (b.ratingCount !== a.ratingCount) return b.ratingCount - a.ratingCount;
        return b.createdAt.localeCompare(a.createdAt);
      }
      if (config.cabinsSortMode === 'top_rated') {
        if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
        if (b.ratingCount !== a.ratingCount) return b.ratingCount - a.ratingCount;
        return b.bookingsCount - a.bookingsCount;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return mapped.slice(0, config.topCabinsLimit);
  }

  private async computeFeaturedStores(): Promise<FeaturedStorePublicCard[]> {
    const globalVis = await readGlobalStoreVisibility(this.prisma);
    const stores = await this.prisma.store.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        approvalStatus: ApprovalStatus.aprobada,
        ...(globalVis.showBrandPublicly ? {} : { showBrandPublicly: true }),
      },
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
      take: 24,
    });

    return stores.map((s) => ({
      id: s.id,
      slug: s.slug,
      name: s.name,
      shortDesc: s.shortDesc,
      city: s.city,
      department: s.department,
      logoUrl: s.logoUrl,
      coverImageUrl: s.coverImageUrl,
      isOfficial: s.isOfficial,
      productsCount: s._count.products,
    }));
  }

  // ============================================================================
  // RESEÑAS DE PRODUCTOS (PÚBLICO + CLIENTE CON COMPRA VERIFICADA)
  // ============================================================================

  async listPublicProductReviews(productId: string): Promise<ProductReviewItem[]> {
    const rows = await this.prisma.productReview.findMany({
      where: {
        productId,
        moderationStatus: ReviewModerationStatus.aprobada,
        isPublic: true,
      },
      include: {
        user: {
          select: {
            profile: { select: { firstName: true, lastName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return rows.map((r) => this.mapProductReview(r));
  }

  async listMyEligibleProducts(actor: AuthenticatedUser): Promise<EligibleProductReviewItem[]> {
    const orders = await this.prisma.order.findMany({
      where: {
        userId: actor.id,
        status: { in: ELIGIBLE_ORDER_STATUSES },
      },
      include: {
        items: {
          include: {
            product: {
              select: {
                id: true,
                slug: true,
                name: true,
                images: {
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                  select: { url: true },
                },
              },
            },
          },
        },
        productReviews: {
          where: { userId: actor.id },
          include: {
            user: {
              select: {
                profile: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    const results: EligibleProductReviewItem[] = [];
    for (const order of orders) {
      const seenProductIds = new Set<string>();
      const reviewByProduct = new Map(order.productReviews.map((r) => [r.productId, r]));

      for (const item of order.items) {
        if (seenProductIds.has(item.productId)) continue;
        seenProductIds.add(item.productId);
        const existing = reviewByProduct.get(item.productId) ?? null;

        results.push({
          orderId: order.id,
          orderCode: order.code,
          orderDate: order.createdAt.toISOString(),
          productId: item.productId,
          productSlug: item.product.slug,
          productName: item.productNameSnapshot || item.product.name,
          imageUrl: item.product.images[0]?.url ?? null,
          existingReview: existing ? this.mapProductReview(existing) : null,
        });
      }
    }

    return results;
  }

  async createProductReview(
    productId: string,
    input: CreateProductReviewInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CreateProductReviewResponse> {
    const globalModeration = await this.getGlobalReviewModerationConfig();

    const result = await this.prisma.$transaction(async (tx) => {
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        include: {
          store: {
            select: { id: true, name: true, reviewModerationMode: true },
          },
        },
      });

      if (!product) {
        throw new NotFoundException({
          code: 'PRODUCT_NOT_FOUND',
          message: 'El producto no existe o no está disponible.',
        });
      }

      // Buscar pedido elegible del usuario para este producto
      const candidateOrders = await tx.order.findMany({
        where: {
          userId: actor.id,
          status: { in: ELIGIBLE_ORDER_STATUSES },
          ...(input.orderId ? { id: input.orderId } : {}),
          items: { some: { productId } },
        },
        include: {
          items: {
            where: { productId },
            select: { id: true },
          },
          productReviews: {
            where: { productId },
            select: { id: true, orderItemId: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (candidateOrders.length === 0) {
        throw new ForbiddenException({
          code: 'PURCHASE_REQUIRED_FOR_REVIEW',
          message:
            'Solo puedes calificar productos que hayas comprado con pago confirmado en Suma Kaugsai.',
        });
      }

      const eligibleOrder = candidateOrders.find(
        (o) => o.productReviews.length === 0 && o.items.length > 0,
      );
      if (!eligibleOrder || !eligibleOrder.items[0]) {
        throw new ConflictException({
          code: 'REVIEW_ALREADY_EXISTS',
          message: 'Ya registraste una calificación para este producto en tu(s) pedido(s).',
        });
      }

      const effectiveMode = resolveEffectiveReviewModerationMode(
        product.store?.reviewModerationMode,
        globalModeration.productsModerationMode,
      );
      const publishedImmediately = effectiveMode === 'automatica';

      const created = await tx.productReview.create({
        data: {
          productId,
          orderId: eligibleOrder.id,
          orderItemId: eligibleOrder.items[0].id,
          userId: actor.id,
          rating: input.rating,
          comment: input.comment.trim(),
          moderationStatus: publishedImmediately
            ? ReviewModerationStatus.aprobada
            : ReviewModerationStatus.pendiente_revision,
          isPublic: publishedImmediately,
        },
        include: {
          user: {
            select: {
              profile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      });

      await this.recalculateProductRatingTx(tx, productId);

      return {
        created,
        publishedImmediately,
        orderCode: eligibleOrder.code,
        productName: product.name,
      };
    });

    if (!result.publishedImmediately) {
      await this.notificationsService.notifyUsersWithPermissions([PERMISSIONS.REVIEWS_MODERATE], {
        eventType: 'ADMIN_REVIEW_PENDING',
        subject: `Nueva calificación pendiente de revisión — ${result.productName}`,
        bodyRendered: `Un cliente calificó "${result.productName}" con ${result.created.rating}/5 estrellas (Pedido ${result.orderCode}). Haz clic para aprobarla o rechazarla.`,
      });
    }

    await this.auditService.record({
      userId: actor.id,
      module: 'reviews',
      action: 'PRODUCT_REVIEW_CREATED',
      entityName: 'ProductReview',
      entityId: result.created.id,
      outcome: 'success',
      after: {
        productId,
        orderCode: result.orderCode,
        rating: result.created.rating,
        moderationStatus: result.created.moderationStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      review: this.mapProductReview(result.created),
      publishedImmediately: result.publishedImmediately,
      message: result.publishedImmediately
        ? '¡Gracias por tu calificación! Tu reseña ya se encuentra publicada.'
        : '¡Gracias por tu calificación! Tu mensaje fue enviado a revisión del administrador de Suma Kaugsai antes de publicarse.',
    };
  }

  // ============================================================================
  // BANDEJA UNIFICADA DE MODERACIÓN PARA ADMIN SUMA KAUGSAI
  // ============================================================================

  async listAdminReviews(query: ListAdminReviewsQuery): Promise<AdminReviewModerationListResponse> {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.max(1, Math.min(100, Number(query.limit ?? 20)));
    const entityType = query.entityType ?? 'all';
    const status = query.status ?? 'all';
    const search = query.search?.trim().toLowerCase() ?? '';

    const statusWhere =
      status !== 'all' ? { moderationStatus: status as ReviewModerationStatus } : {};

    const [productReviews, cabinReviews, pendingProducts, pendingCabins] = await Promise.all([
      entityType === 'all' || entityType === 'product'
        ? this.prisma.productReview.findMany({
            where: statusWhere,
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  store: { select: { name: true } },
                },
              },
              order: { select: { code: true } },
              user: {
                select: {
                  email: true,
                  profile: { select: { firstName: true, lastName: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 500,
          })
        : Promise.resolve([]),
      entityType === 'all' || entityType === 'cabin'
        ? this.prisma.cabinReview.findMany({
            where: statusWhere,
            include: {
              cabin: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  host: { select: { name: true } },
                },
              },
              booking: { select: { code: true } },
              user: {
                select: {
                  email: true,
                  profile: { select: { firstName: true, lastName: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 500,
          })
        : Promise.resolve([]),
      this.prisma.productReview.count({
        where: { moderationStatus: ReviewModerationStatus.pendiente_revision },
      }),
      this.prisma.cabinReview.count({
        where: { moderationStatus: ReviewModerationStatus.pendiente_revision },
      }),
    ]);

    let merged: AdminReviewModerationItem[] = [
      ...productReviews.map((r) => ({
        id: r.id,
        entityType: 'product' as const,
        entityId: r.productId,
        entityName: r.product.name,
        entitySlug: r.product.slug,
        partnerName: r.product.store?.name ?? 'Tienda Suma Kaugsai',
        authorName: r.user.profile
          ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
          : r.user.email,
        authorEmail: r.user.email,
        orderOrBookingCode: r.order.code,
        rating: r.rating,
        comment: r.comment,
        moderationStatus: r.moderationStatus as SharedReviewModerationStatus,
        moderationNotes: r.moderationNotes,
        moderatedAt: r.moderatedAt ? r.moderatedAt.toISOString() : null,
        isPublic: r.isPublic,
        createdAt: r.createdAt.toISOString(),
      })),
      ...cabinReviews.map((r) => ({
        id: r.id,
        entityType: 'cabin' as const,
        entityId: r.cabinId,
        entityName: r.cabin.name,
        entitySlug: r.cabin.slug,
        partnerName: r.cabin.host.name,
        authorName: r.user.profile
          ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
          : r.user.email,
        authorEmail: r.user.email,
        orderOrBookingCode: r.booking.code,
        rating: r.rating,
        comment: r.comment,
        moderationStatus: r.moderationStatus as SharedReviewModerationStatus,
        moderationNotes: r.moderationNotes,
        moderatedAt: r.moderatedAt ? r.moderatedAt.toISOString() : null,
        isPublic: r.isPublic,
        createdAt: r.createdAt.toISOString(),
      })),
    ];

    if (search) {
      merged = merged.filter(
        (item) =>
          item.entityName.toLowerCase().includes(search) ||
          item.partnerName.toLowerCase().includes(search) ||
          item.authorName.toLowerCase().includes(search) ||
          item.authorEmail.toLowerCase().includes(search) ||
          item.orderOrBookingCode.toLowerCase().includes(search) ||
          item.comment.toLowerCase().includes(search),
      );
    }

    // Pendientes primero, luego más recientes
    merged.sort((a, b) => {
      const aPending = a.moderationStatus === 'pendiente_revision' ? 0 : 1;
      const bPending = b.moderationStatus === 'pendiente_revision' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const total = merged.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    const data = merged.slice(start, start + limit);

    return {
      data,
      pendingCount: pendingProducts + pendingCabins,
      pagination: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
    };
  }

  async moderateReview(
    entityType: string,
    id: string,
    input: ModerateReviewInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<AdminReviewModerationItem> {
    if (entityType !== 'product' && entityType !== 'cabin') {
      throw new BadRequestException({
        code: 'INVALID_REVIEW_ENTITY_TYPE',
        message: 'Tipo de reseña inválido. Usa "product" o "cabin".',
      });
    }

    const nextStatus = input.moderationStatus as ReviewModerationStatus;
    const isPublic = nextStatus === ReviewModerationStatus.aprobada;
    const notes = input.moderationNotes?.trim() || null;

    if (entityType === 'product') {
      const updated = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.productReview.findUnique({ where: { id } });
        if (!existing) {
          throw new NotFoundException({
            code: 'REVIEW_NOT_FOUND',
            message: 'Reseña de producto no encontrada.',
          });
        }

        const rev = await tx.productReview.update({
          where: { id },
          data: {
            moderationStatus: nextStatus,
            isPublic,
            moderationNotes: notes,
            moderatedById: actor.id,
            moderatedAt: new Date(),
          },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                store: { select: { name: true } },
              },
            },
            order: { select: { code: true } },
            user: {
              select: {
                email: true,
                profile: { select: { firstName: true, lastName: true } },
              },
            },
          },
        });

        await this.recalculateProductRatingTx(tx, existing.productId);
        return rev;
      });

      await this.auditService.record({
        userId: actor.id,
        module: 'reviews',
        action: 'PRODUCT_REVIEW_MODERATED',
        entityName: 'ProductReview',
        entityId: id,
        outcome: 'success',
        after: { moderationStatus: nextStatus, isPublic, moderationNotes: notes },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      return {
        id: updated.id,
        entityType: 'product',
        entityId: updated.productId,
        entityName: updated.product.name,
        entitySlug: updated.product.slug,
        partnerName: updated.product.store?.name ?? 'Tienda Suma Kaugsai',
        authorName: updated.user.profile
          ? `${updated.user.profile.firstName} ${updated.user.profile.lastName}`.trim()
          : updated.user.email,
        authorEmail: updated.user.email,
        orderOrBookingCode: updated.order.code,
        rating: updated.rating,
        comment: updated.comment,
        moderationStatus: updated.moderationStatus as SharedReviewModerationStatus,
        moderationNotes: updated.moderationNotes,
        moderatedAt: updated.moderatedAt ? updated.moderatedAt.toISOString() : null,
        isPublic: updated.isPublic,
        createdAt: updated.createdAt.toISOString(),
      };
    }

    // entityType === 'cabin'
    const updated = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.cabinReview.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException({
          code: 'REVIEW_NOT_FOUND',
          message: 'Reseña de cabaña no encontrada.',
        });
      }

      const rev = await tx.cabinReview.update({
        where: { id },
        data: {
          moderationStatus: nextStatus,
          isPublic,
          moderationNotes: notes,
          moderatedById: actor.id,
          moderatedAt: new Date(),
        },
        include: {
          cabin: {
            select: {
              id: true,
              name: true,
              slug: true,
              host: { select: { name: true } },
            },
          },
          booking: { select: { code: true } },
          user: {
            select: {
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      });

      await this.recalculateCabinRatingTx(tx, existing.cabinId);
      return rev;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'reviews',
      action: 'CABIN_REVIEW_MODERATED',
      entityName: 'CabinReview',
      entityId: id,
      outcome: 'success',
      after: { moderationStatus: nextStatus, isPublic, moderationNotes: notes },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      entityType: 'cabin',
      entityId: updated.cabinId,
      entityName: updated.cabin.name,
      entitySlug: updated.cabin.slug,
      partnerName: updated.cabin.host.name,
      authorName: updated.user.profile
        ? `${updated.user.profile.firstName} ${updated.user.profile.lastName}`.trim()
        : updated.user.email,
      authorEmail: updated.user.email,
      orderOrBookingCode: updated.booking.code,
      rating: updated.rating,
      comment: updated.comment,
      moderationStatus: updated.moderationStatus as SharedReviewModerationStatus,
      moderationNotes: updated.moderationNotes,
      moderatedAt: updated.moderatedAt ? updated.moderatedAt.toISOString() : null,
      isPublic: updated.isPublic,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // ============================================================================
  // HELPERS DE RECÁLCULO DE PROMEDIOS (SOLO RESEÑAS APROBADAS Y PÚBLICAS)
  // ============================================================================

  async recalculateProductRatingTx(tx: Prisma.TransactionClient, productId: string): Promise<void> {
    const agg = await tx.productReview.aggregate({
      where: {
        productId,
        moderationStatus: ReviewModerationStatus.aprobada,
        isPublic: true,
      },
      _avg: { rating: true },
      _count: { _all: true },
    });

    await tx.product.update({
      where: { id: productId },
      data: {
        ratingAvg: new Prisma.Decimal(Number((agg._avg.rating ?? 0).toFixed(2))),
        ratingCount: agg._count._all,
      },
    });
  }

  async recalculateCabinRatingTx(tx: Prisma.TransactionClient, cabinId: string): Promise<void> {
    const agg = await tx.cabinReview.aggregate({
      where: {
        cabinId,
        moderationStatus: ReviewModerationStatus.aprobada,
        isPublic: true,
      },
      _avg: { rating: true },
      _count: { _all: true },
    });

    await tx.cabin.update({
      where: { id: cabinId },
      data: {
        ratingAvg: new Prisma.Decimal(Number((agg._avg.rating ?? 0).toFixed(2))),
        ratingCount: agg._count._all,
      },
    });
  }

  private mapProductReview(r: {
    id: string;
    productId: string;
    orderId: string;
    userId: string;
    rating: number;
    comment: string;
    moderationStatus: ReviewModerationStatus;
    isPublic: boolean;
    createdAt: Date;
    user: { profile: { firstName: string; lastName: string } | null };
  }): ProductReviewItem {
    return {
      id: r.id,
      productId: r.productId,
      orderId: r.orderId,
      userId: r.userId,
      authorName: r.user.profile
        ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
        : 'Comprador verificado',
      rating: r.rating,
      comment: r.comment,
      moderationStatus: r.moderationStatus as SharedReviewModerationStatus,
      isPublic: r.isPublic,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
