import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AddonScope,
  AddonSubscriptionStatus,
  ApprovalStatus,
  CabinAvailabilityStatus,
  CabinBookingStatus,
  CeremonyServiceCategory,
  PartnerEntityType,
  PaymentStatus,
  Prisma,
  ReviewModerationMode,
  ReviewModerationStatus,
} from '@prisma/client';
import {
  DEFAULT_CABIN_HOST_CAPABILITIES,
  PERMISSIONS,
  type ApprovalStatus as SharedApprovalStatus,
  type CabinAdminItem,
  type CabinBookingItem,
  type CabinHostAdminItem,
  type CabinHostCapabilities,
  type CabinPublicDetail,
  type CabinPublicItem,
  type CabinReviewItem,
  type GlobalTariffConfig,
  type PublicCabinHostDetail,
  type ReviewModerationMode as SharedReviewModerationMode,
  type ReviewModerationStatus as SharedReviewModerationStatus,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCabinBookingInput,
  CreateCabinHostInput,
  CreateCabinInput,
  CreateCabinReviewInput,
  RequestEntityAddonsInput,
  UpdateCabinAvailabilityInput,
  UpdateCabinHostGovernanceInput,
  UpdateCabinHostInput,
  UpdateCabinInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { assertPartnerOwnerEmailVerifiedForApproval } from '../../common/auth/email-verification.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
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

function normalizeGallery(raw: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

const CABIN_INCLUDE = {
  host: true,
  services: {
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' as const }, { name: 'asc' as const }],
  },
  _count: { select: { bookings: true } },
} satisfies Prisma.CabinInclude;

type CabinWithRelations = Prisma.CabinGetPayload<{ include: typeof CABIN_INCLUDE }>;

export interface ListPublicCabinsQuery {
  search?: string;
  city?: string;
  host?: string;
  minGuests?: number;
  maxPrice?: number;
  minRating?: number;
  onlyAvailable?: boolean;
  serviceCategory?: CeremonyServiceCategory;
}

const CABIN_HOST_ADMIN_INCLUDE = {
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
  _count: { select: { cabins: { where: { deletedAt: null } } } },
} satisfies Prisma.CabinHostInclude;

type CabinHostWithRelations = Prisma.CabinHostGetPayload<{
  include: typeof CABIN_HOST_ADMIN_INCLUDE;
}>;

function normalizeCabinHostCapabilities(raw: Prisma.JsonValue | null): CabinHostCapabilities {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_CABIN_HOST_CAPABILITIES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    canManageBranding:
      typeof obj.canManageBranding === 'boolean'
        ? obj.canManageBranding
        : DEFAULT_CABIN_HOST_CAPABILITIES.canManageBranding,
    canManageCabins:
      typeof obj.canManageCabins === 'boolean'
        ? obj.canManageCabins
        : DEFAULT_CABIN_HOST_CAPABILITIES.canManageCabins,
    canManageAvailability:
      typeof obj.canManageAvailability === 'boolean'
        ? obj.canManageAvailability
        : DEFAULT_CABIN_HOST_CAPABILITIES.canManageAvailability,
    canManageServices:
      typeof obj.canManageServices === 'boolean'
        ? obj.canManageServices
        : DEFAULT_CABIN_HOST_CAPABILITIES.canManageServices,
    canViewBookings:
      typeof obj.canViewBookings === 'boolean'
        ? obj.canViewBookings
        : DEFAULT_CABIN_HOST_CAPABILITIES.canViewBookings,
    canViewFinancialSummary:
      typeof obj.canViewFinancialSummary === 'boolean'
        ? obj.canViewFinancialSummary
        : DEFAULT_CABIN_HOST_CAPABILITIES.canViewFinancialSummary,
  };
}

function normalizeSocialLinksMap(raw: Prisma.JsonValue | null): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) out[k] = v.trim();
  }
  return Object.keys(out).length > 0 ? out : null;
}

@Injectable()
export class CabinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly tariffsService: TariffsService,
  ) {}

  // ============================================================================
  // ENTIDADES ADMINISTRADORAS (ANFITRIONES) VINCULADAS A USUARIOS
  // ============================================================================

  async listHosts(actor: AuthenticatedUser): Promise<CabinHostAdminItem[]> {
    const canManageAll =
      actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    const [tariffs, rows] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.cabinHost.findMany({
        where: {
          deletedAt: null,
          ...(canManageAll ? {} : { userId: actor.id }),
        },
        include: CABIN_HOST_ADMIN_INCLUDE,
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    return rows.map((h) => this.mapCabinHostAdmin(h, tariffs));
  }

  async createHost(
    input: CreateCabinHostInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinHostAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE);
    const targetUserId = canManageAll && input.userId ? input.userId : actor.id;

    const targetUser = await this.prisma.user.findFirst({
      where: { id: targetUserId, deletedAt: null },
      select: { id: true, email: true },
    });
    if (!targetUser) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'El usuario seleccionado para vincular la entidad no existe.',
      });
    }

    const baseSlug = slugify(input.name) || 'entidad-cabanas';
    let slug = baseSlug;
    let counter = 1;
    while (await this.prisma.cabinHost.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    const initialApprovalStatus =
      canManageAll ? ApprovalStatus.aprobada : ApprovalStatus.pendiente_revision;

    const created = await this.prisma.cabinHost.create({
      data: {
        userId: targetUserId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        description: input.description?.trim() || null,
        culturalFocus: input.culturalFocus?.trim() || null,
        city: input.city.trim(),
        department: input.department?.trim() || null,
        taxId: input.taxId?.trim() || null,
        contactEmail: input.contactEmail?.trim() || targetUser.email,
        contactPhone: input.contactPhone?.trim() || null,
        contactWhatsapp: input.contactWhatsapp?.trim() || null,
        exactAddress: input.exactAddress?.trim() || null,
        logoUrl: input.logoUrl?.trim() || null,
        coverImageUrl: input.coverImageUrl?.trim() || null,
        checkInTime: input.checkInTime?.trim() || null,
        checkOutTime: input.checkOutTime?.trim() || null,
        policies: input.policies?.trim() || null,
        socialLinks: input.socialLinks
          ? (input.socialLinks as unknown as Prisma.InputJsonValue)
          : undefined,
        approvalStatus: initialApprovalStatus,
        ...(canManageAll ? { approvedById: actor.id, approvedAt: new Date() } : {}),
        useGlobalCommission: true,
        showBrandPublicly: false,
        showContactPublicly: false,
        showAddressPublicly: false,
        capabilities: DEFAULT_CABIN_HOST_CAPABILITIES as unknown as Prisma.InputJsonValue,
        isActive: input.isActive,
      },
      include: CABIN_HOST_ADMIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_HOST_CREATED',
      entityName: 'CabinHost',
      entityId: created.id,
      outcome: 'success',
      after: {
        name: created.name,
        linkedUserId: created.userId,
        city: created.city,
        approvalStatus: created.approvalStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapCabinHostAdmin(created, tariffs);
  }

  async updateHost(
    id: string,
    input: UpdateCabinHostInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinHostAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE);
    const existing = await this.prisma.cabinHost.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Entidad administradora de cabañas no encontrada.',
      });
    }

    if (!canManageAll) {
      if (existing.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'CABIN_HOST_OWNERSHIP_REQUIRED',
          message: 'Solo puedes modificar entidades anfitrionas de tu propiedad.',
        });
      }
      const caps = normalizeCabinHostCapabilities(existing.capabilities);
      if (!caps.canManageBranding) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la edición de perfil/marca para esta entidad.',
        });
      }
    }

    const updated = await this.prisma.cabinHost.update({
      where: { id },
      data: {
        ...(canManageAll && input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.shortDesc !== undefined ? { shortDesc: input.shortDesc.trim() || null } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
        ...(input.culturalFocus !== undefined
          ? { culturalFocus: input.culturalFocus.trim() || null }
          : {}),
        ...(input.city !== undefined ? { city: input.city.trim() } : {}),
        ...(input.department !== undefined ? { department: input.department.trim() || null } : {}),
        ...(input.taxId !== undefined ? { taxId: input.taxId.trim() || null } : {}),
        ...(input.contactEmail !== undefined
          ? { contactEmail: input.contactEmail.trim() || null }
          : {}),
        ...(input.contactPhone !== undefined
          ? { contactPhone: input.contactPhone.trim() || null }
          : {}),
        ...(input.contactWhatsapp !== undefined
          ? { contactWhatsapp: input.contactWhatsapp.trim() || null }
          : {}),
        ...(input.exactAddress !== undefined
          ? { exactAddress: input.exactAddress.trim() || null }
          : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl.trim() || null } : {}),
        ...(input.coverImageUrl !== undefined
          ? { coverImageUrl: input.coverImageUrl.trim() || null }
          : {}),
        ...(input.checkInTime !== undefined
          ? { checkInTime: input.checkInTime.trim() || null }
          : {}),
        ...(input.checkOutTime !== undefined
          ? { checkOutTime: input.checkOutTime.trim() || null }
          : {}),
        ...(input.policies !== undefined ? { policies: input.policies.trim() || null } : {}),
        ...(input.socialLinks !== undefined
          ? {
              socialLinks: input.socialLinks
                ? (input.socialLinks as unknown as Prisma.InputJsonValue)
                : ({} as Prisma.InputJsonValue),
            }
          : {}),
        ...(canManageAll && input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: CABIN_HOST_ADMIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_HOST_UPDATED',
      entityName: 'CabinHost',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, isActive: updated.isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    return this.mapCabinHostAdmin(updated, tariffs);
  }

  async requestHostAddons(
    id: string,
    input: RequestEntityAddonsInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinHostAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE);
    const existing = await this.prisma.cabinHost.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Entidad administradora de cabañas no encontrada.',
      });
    }
    if (!canManageAll && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'CABIN_HOST_OWNERSHIP_REQUIRED',
        message: 'Solo puedes solicitar servicios adicionales para tus propias entidades.',
      });
    }

    const validAddons = await this.prisma.marketplaceAddon.findMany({
      where: {
        id: { in: input.addonIds },
        isActive: true,
        deletedAt: null,
        scope: { in: [AddonScope.cabana, AddonScope.ambos] },
      },
      select: { id: true },
    });

    if (validAddons.length === 0) {
      throw new BadRequestException({
        code: 'INVALID_ADDON_SELECTION',
        message: 'No se encontraron servicios adicionales vigentes para cabañas.',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const addon of validAddons) {
        const sub = await tx.entityAddonSubscription.findFirst({
          where: {
            addonId: addon.id,
            entityType: PartnerEntityType.cabana_host,
            cabinHostId: existing.id,
          },
        });
        if (!sub) {
          await tx.entityAddonSubscription.create({
            data: {
              addonId: addon.id,
              entityType: PartnerEntityType.cabana_host,
              cabinHostId: existing.id,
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
      module: 'cabins',
      action: 'CABIN_HOST_ADDONS_REQUESTED',
      entityName: 'CabinHost',
      entityId: existing.id,
      outcome: 'success',
      after: { addonIds: validAddons.map((a) => a.id) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const [tariffs, refreshed] = await Promise.all([
      this.tariffsService.getGlobalTariffConfig(),
      this.prisma.cabinHost.findUniqueOrThrow({
        where: { id: existing.id },
        include: CABIN_HOST_ADMIN_INCLUDE,
      }),
    ]);

    return this.mapCabinHostAdmin(refreshed, tariffs);
  }

  async updateHostGovernance(
    id: string,
    input: UpdateCabinHostGovernanceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinHostAdminItem> {
    const existing = await this.prisma.cabinHost.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Entidad administradora de cabañas no encontrada.',
      });
    }

    if (
      !input.useGlobalCommission &&
      (input.commissionPercent === null || input.commissionPercent === undefined)
    ) {
      throw new BadRequestException({
        code: 'CUSTOM_COMMISSION_REQUIRED',
        message: 'Debes indicar el porcentaje de comisión personalizado o usar la tarifa global.',
      });
    }

    if (input.approvalStatus === 'aprobada') {
      await assertPartnerOwnerEmailVerifiedForApproval(
        this.prisma,
        existing.userId,
        `la entidad anfitriona "${existing.name}"`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.cabinHost.update({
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
        },
      });

      await this.tariffsService.syncEntityAddonsInTx(tx, {
        entityType: PartnerEntityType.cabana_host,
        cabinHostId: id,
        actorId: actor.id,
        addons: input.addons,
      });

      return tx.cabinHost.findUniqueOrThrow({
        where: { id },
        include: CABIN_HOST_ADMIN_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_HOST_GOVERNANCE_UPDATED',
      entityName: 'CabinHost',
      entityId: updated.id,
      outcome: 'success',
      after: {
        approvalStatus: updated.approvalStatus,
        useGlobalCommission: updated.useGlobalCommission,
        commissionPercent:
          updated.commissionPercent !== null ? Number(updated.commissionPercent) : null,
        showBrandPublicly: updated.showBrandPublicly,
        showContactPublicly: updated.showContactPublicly,
        showAddressPublicly: updated.showAddressPublicly,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const tariffs = await this.tariffsService.getGlobalTariffConfig();
    return this.mapCabinHostAdmin(updated, tariffs);
  }

  private mapCabinHostAdmin(
    h: CabinHostWithRelations,
    tariffs: GlobalTariffConfig,
  ): CabinHostAdminItem {
    const customPercent = h.commissionPercent !== null ? Number(h.commissionPercent) : null;
    const customFixed = h.fixedFeeAmount !== null ? Number(h.fixedFeeAmount) : null;

    return {
      id: h.id,
      slug: h.slug,
      name: h.name,
      shortDesc: h.shortDesc,
      description: h.description,
      culturalFocus: h.culturalFocus,
      city: h.city,
      department: h.department,
      logoUrl: h.logoUrl,
      coverImageUrl: h.coverImageUrl,
      socialLinks: normalizeSocialLinksMap(h.socialLinks),
      checkInTime: h.checkInTime,
      checkOutTime: h.checkOutTime,
      policies: h.policies,
      userId: h.userId,
      userEmail: h.user.email,
      userName: h.user.profile
        ? `${h.user.profile.firstName} ${h.user.profile.lastName}`.trim()
        : h.user.email,
      billingProfileId: h.billingProfileId,
      taxId: h.taxId,
      contactEmail: h.contactEmail,
      contactPhone: h.contactPhone,
      contactWhatsapp: h.contactWhatsapp,
      exactAddress: h.exactAddress,
      approvalStatus: h.approvalStatus as SharedApprovalStatus,
      approvalNotes: h.approvalNotes,
      approvedAt: h.approvedAt ? h.approvedAt.toISOString() : null,
      useGlobalCommission: h.useGlobalCommission,
      commissionPercent: customPercent,
      fixedFeeAmount: customFixed,
      effectiveCommissionPercent: h.useGlobalCommission
        ? tariffs.cabinDefaultCommissionPercent
        : (customPercent ?? tariffs.cabinDefaultCommissionPercent),
      effectiveFixedFee: h.useGlobalCommission
        ? tariffs.cabinDefaultFixedFee
        : (customFixed ?? tariffs.cabinDefaultFixedFee),
      tariffNotes: h.tariffNotes,
      showBrandPublicly: h.showBrandPublicly,
      showContactPublicly: h.showContactPublicly,
      showAddressPublicly: h.showAddressPublicly,
      showSocialLinksPublicly: h.showSocialLinksPublicly,
      capabilities: normalizeCabinHostCapabilities(h.capabilities),
      addons: h.addonSubscriptions.map((sub) => this.tariffsService.mapAddonSubscription(sub)),
      isActive: h.isActive,
      cabinsCount: h._count.cabins,
      createdAt: h.createdAt.toISOString(),
      updatedAt: h.updatedAt.toISOString(),
    };
  }

  // ============================================================================
  // CATÁLOGO PÚBLICO DE CABAÑAS (SIN EXPONER CONTACTO NI DIRECCIÓN EXACTA)
  // ============================================================================

  async listPublicCabins(query: ListPublicCabinsQuery): Promise<CabinPublicItem[]> {
    const where: Prisma.CabinWhereInput = {
      deletedAt: null,
      isPublic: true,
      availabilityStatus: query.onlyAvailable
        ? CabinAvailabilityStatus.disponible
        : { not: CabinAvailabilityStatus.inactiva },
      host: { isActive: true, approvalStatus: ApprovalStatus.aprobada, deletedAt: null },
    };

    if (query.city?.trim()) {
      where.city = { contains: query.city.trim() };
    }
    if (query.host?.trim()) {
      where.host = {
        isActive: true,
        approvalStatus: ApprovalStatus.aprobada,
        deletedAt: null,
        name: { contains: query.host.trim() },
      };
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { name: { contains: term } },
        { city: { contains: term } },
        { department: { contains: term } },
        { approxLocation: { contains: term } },
        { host: { name: { contains: term } } },
      ];
    }
    if (query.minGuests) {
      where.maxGuests = { gte: query.minGuests };
    }
    if (query.maxPrice) {
      where.pricePerNight = { lte: new Prisma.Decimal(query.maxPrice) };
    }
    if (query.minRating) {
      where.ratingAvg = { gte: new Prisma.Decimal(query.minRating) };
    }
    if (query.serviceCategory) {
      where.services = {
        some: { isActive: true, category: query.serviceCategory },
      };
    }

    const rows = await this.prisma.cabin.findMany({
      where,
      include: CABIN_INCLUDE,
      orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((c) => this.mapPublicCabin(c));
  }

  async getPublicCabinBySlug(slug: string): Promise<CabinPublicDetail> {
    const cabin = await this.prisma.cabin.findFirst({
      where: {
        slug,
        deletedAt: null,
        isPublic: true,
        availabilityStatus: { not: CabinAvailabilityStatus.inactiva },
        host: { isActive: true, approvalStatus: ApprovalStatus.aprobada, deletedAt: null },
      },
      include: {
        ...CABIN_INCLUDE,
        reviews: {
          where: {
            moderationStatus: ReviewModerationStatus.aprobada,
            isPublic: true,
          },
          include: {
            user: {
              select: {
                email: true,
                profile: { select: { firstName: true, lastName: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 30,
        },
      },
    });

    if (!cabin) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabaña no encontrada o no disponible públicamente.',
      });
    }

    const reviews: CabinReviewItem[] = cabin.reviews.map((r) => ({
      id: r.id,
      cabinId: r.cabinId,
      bookingId: r.bookingId,
      userId: r.userId,
      authorName: r.user.profile
        ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
        : 'Huésped verificado',
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      ...this.mapPublicCabin(cabin),
      reviews,
    };
  }

  async getPublicHostBySlug(slug: string): Promise<PublicCabinHostDetail> {
    const host = await this.prisma.cabinHost.findFirst({
      where: {
        slug,
        deletedAt: null,
        isActive: true,
        approvalStatus: ApprovalStatus.aprobada,
        showBrandPublicly: true,
      },
      include: {
        cabins: {
          where: {
            deletedAt: null,
            isPublic: true,
            availabilityStatus: { not: CabinAvailabilityStatus.inactiva },
          },
          include: CABIN_INCLUDE,
          orderBy: [{ ratingAvg: 'desc' }, { createdAt: 'desc' }],
        },
      },
    });

    if (!host) {
      throw new NotFoundException({
        code: 'CABIN_HOST_NOT_FOUND',
        message: 'Vitrina de entidad anfitriona no encontrada o no habilitada públicamente.',
      });
    }

    return {
      id: host.id,
      slug: host.slug,
      name: host.name,
      shortDesc: host.shortDesc,
      description: host.description,
      culturalFocus: host.culturalFocus,
      city: host.city,
      department: host.department,
      logoUrl: host.logoUrl,
      coverImageUrl: host.coverImageUrl,
      checkInTime: host.checkInTime,
      checkOutTime: host.checkOutTime,
      policies: host.policies,
      cabinsCount: host.cabins.length,
      publicContact: host.showContactPublicly
        ? {
            email: host.contactEmail,
            phone: host.contactPhone,
            whatsapp: host.contactWhatsapp,
          }
        : null,
      publicAddress: host.showAddressPublicly ? host.exactAddress : null,
      publicSocialLinks: host.showSocialLinksPublicly
        ? normalizeSocialLinksMap(host.socialLinks)
        : null,
      cabins: host.cabins.map((c) => this.mapPublicCabin(c)),
    };
  }

  // ============================================================================
  // GESTIÓN DE CABAÑAS (ADMIN GLOBAL + CABIN_ADMIN CON AISLAMIENTO ABAC)
  // ============================================================================

  async listAdminCabins(actor: AuthenticatedUser): Promise<CabinAdminItem[]> {
    const canReadAll =
      actor.permissionSet.has(PERMISSIONS.CABINS_READ) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    const rows = await this.prisma.cabin.findMany({
      where: {
        deletedAt: null,
        ...(canReadAll ? {} : { host: { userId: actor.id, deletedAt: null } }),
      },
      include: CABIN_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
    });

    return rows.map((c) => this.mapAdminCabin(c));
  }

  async createCabin(
    input: CreateCabinInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinAdminItem> {
    const canManageAll = actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    let hostId = input.hostId;
    if (!canManageAll) {
      // CABIN_ADMIN solo puede crear cabañas para SU propia entidad anfitriona
      const ownHosts = await this.prisma.cabinHost.findMany({
        where: { userId: actor.id, deletedAt: null, isActive: true },
        select: { id: true },
      });

      if (ownHosts.length === 0) {
        throw new ForbiddenException({
          code: 'CABIN_HOST_REQUIRED',
          message:
            'Tu usuario aún no tiene una entidad administradora de cabañas vinculada. Solicita al Administrador vincular tu entidad.',
        });
      }

      if (hostId && !ownHosts.some((h) => h.id === hostId)) {
        await this.auditService.record({
          userId: actor.id,
          module: 'cabins',
          action: 'CABIN_CROSS_HOST_CREATE_DENIED',
          entityName: 'CabinHost',
          entityId: hostId,
          outcome: 'denied',
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });
        throw new ForbiddenException({
          code: 'FORBIDDEN_POLICY',
          message: 'No puedes crear cabañas para una entidad administradora que no te pertenece.',
        });
      }
      hostId = hostId ?? ownHosts[0].id;
    } else {
      if (!hostId) {
        throw new BadRequestException({
          code: 'HOST_REQUIRED',
          message: 'Debes seleccionar la entidad administradora para esta cabaña.',
        });
      }
      const hostExists = await this.prisma.cabinHost.findFirst({
        where: { id: hostId, deletedAt: null },
        select: { id: true },
      });
      if (!hostExists) {
        throw new NotFoundException({
          code: 'HOST_NOT_FOUND',
          message: 'La entidad administradora seleccionada no existe.',
        });
      }
    }

    const baseSlug = slugify(input.name) || 'cabana';
    let slug = baseSlug;
    let counter = 1;
    while (await this.prisma.cabin.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const created = await this.prisma.cabin.create({
      data: {
        hostId,
        slug,
        name: input.name.trim(),
        city: input.city.trim(),
        department: input.department?.trim() || null,
        approxLocation: input.approxLocation.trim(),
        exactAddress: input.exactAddress.trim(),
        arrivalInstructions: input.arrivalInstructions?.trim() || null,
        shortDesc: input.shortDesc?.trim() || null,
        description: input.description.trim(),
        maxGuests: input.maxGuests,
        bedrooms: input.bedrooms,
        beds: input.beds,
        bathrooms: input.bathrooms,
        pricePerNight: new Prisma.Decimal(Number(input.pricePerNight.toFixed(2))),
        currency: input.currency || 'COP',
        availabilityStatus: input.availabilityStatus as CabinAvailabilityStatus,
        coverImageUrl: input.coverImageUrl?.trim() || null,
        galleryUrls: input.galleryUrls ?? [],
        isPublic: input.isPublic,
        ...(actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL)
          ? {
              ...(input.reviewModerationMode !== undefined
                ? { reviewModerationMode: input.reviewModerationMode as ReviewModerationMode }
                : {}),
              ...(input.exposeHostPhone !== undefined
                ? { exposeHostPhone: input.exposeHostPhone }
                : {}),
              ...(input.exposeHostAddress !== undefined
                ? { exposeHostAddress: input.exposeHostAddress }
                : {}),
            }
          : {}),
        services: {
          create: (input.services ?? []).map((srv, idx) => ({
            catalogId: srv.catalogId ?? null,
            name: srv.name.trim(),
            category: srv.category as CeremonyServiceCategory,
            description: srv.description?.trim() || null,
            price: new Prisma.Decimal(srv.isIncluded ? 0 : Number(srv.price.toFixed(2))),
            isIncluded: srv.isIncluded,
            isActive: srv.isActive ?? true,
            sortOrder: srv.sortOrder ?? idx,
          })),
        },
      },
      include: CABIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_CREATED',
      entityName: 'Cabin',
      entityId: created.id,
      outcome: 'success',
      after: { name: created.name, city: created.city, pricePerNight: Number(created.pricePerNight) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapAdminCabin(created);
  }

  async updateCabin(
    id: string,
    input: UpdateCabinInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinAdminItem> {
    const existing = await this.prisma.cabin.findFirst({
      where: { id, deletedAt: null },
      include: { host: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabaña no encontrada.',
      });
    }

    await this.assertCanManageCabin(existing.host.userId, id, actor, meta);

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.services) {
        await tx.cabinService.deleteMany({ where: { cabinId: id } });
        if (input.services.length > 0) {
          await tx.cabinService.createMany({
            data: input.services.map((srv, idx) => ({
              cabinId: id,
              catalogId: srv.catalogId ?? null,
              name: srv.name.trim(),
              category: srv.category as CeremonyServiceCategory,
              description: srv.description?.trim() || null,
              price: new Prisma.Decimal(srv.isIncluded ? 0 : Number(srv.price.toFixed(2))),
              isIncluded: srv.isIncluded,
              isActive: srv.isActive ?? true,
              sortOrder: srv.sortOrder ?? idx,
            })),
          });
        }
      }

      return tx.cabin.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.city !== undefined ? { city: input.city.trim() } : {}),
          ...(input.department !== undefined ? { department: input.department.trim() || null } : {}),
          ...(input.approxLocation !== undefined
            ? { approxLocation: input.approxLocation.trim() }
            : {}),
          ...(input.exactAddress !== undefined ? { exactAddress: input.exactAddress.trim() } : {}),
          ...(input.arrivalInstructions !== undefined
            ? { arrivalInstructions: input.arrivalInstructions.trim() || null }
            : {}),
          ...(input.shortDesc !== undefined ? { shortDesc: input.shortDesc.trim() || null } : {}),
          ...(input.description !== undefined ? { description: input.description.trim() } : {}),
          ...(input.maxGuests !== undefined ? { maxGuests: input.maxGuests } : {}),
          ...(input.bedrooms !== undefined ? { bedrooms: input.bedrooms } : {}),
          ...(input.beds !== undefined ? { beds: input.beds } : {}),
          ...(input.bathrooms !== undefined ? { bathrooms: input.bathrooms } : {}),
          ...(input.pricePerNight !== undefined
            ? { pricePerNight: new Prisma.Decimal(Number(input.pricePerNight.toFixed(2))) }
            : {}),
          ...(input.availabilityStatus !== undefined
            ? { availabilityStatus: input.availabilityStatus as CabinAvailabilityStatus }
            : {}),
          ...(input.coverImageUrl !== undefined
            ? { coverImageUrl: input.coverImageUrl.trim() || null }
            : {}),
          ...(input.galleryUrls !== undefined ? { galleryUrls: input.galleryUrls } : {}),
          ...(actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL)
            ? {
                ...(input.reviewModerationMode !== undefined
                  ? { reviewModerationMode: input.reviewModerationMode as ReviewModerationMode }
                  : {}),
                ...(input.exposeHostPhone !== undefined
                  ? { exposeHostPhone: input.exposeHostPhone }
                  : {}),
                ...(input.exposeHostAddress !== undefined
                  ? { exposeHostAddress: input.exposeHostAddress }
                  : {}),
              }
            : {}),
          ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
        },
        include: CABIN_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_UPDATED',
      entityName: 'Cabin',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, availabilityStatus: updated.availabilityStatus },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapAdminCabin(updated);
  }

  async updateAvailability(
    id: string,
    input: UpdateCabinAvailabilityInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinAdminItem> {
    const existing = await this.prisma.cabin.findFirst({
      where: { id, deletedAt: null },
      include: { host: { select: { userId: true } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabaña no encontrada.',
      });
    }

    await this.assertCanManageCabin(existing.host.userId, id, actor, meta);

    const updated = await this.prisma.cabin.update({
      where: { id },
      data: {
        availabilityStatus: input.availabilityStatus as CabinAvailabilityStatus,
      },
      include: CABIN_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_AVAILABILITY_UPDATED',
      entityName: 'Cabin',
      entityId: id,
      outcome: 'success',
      before: { availabilityStatus: existing.availabilityStatus },
      after: { availabilityStatus: updated.availabilityStatus },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapAdminCabin(updated);
  }

  async deleteCabin(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.cabin.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Cabaña no encontrada.',
      });
    }

    await this.prisma.cabin.update({
      where: { id },
      data: {
        deletedAt: new Date(),
        availabilityStatus: CabinAvailabilityStatus.inactiva,
        isPublic: false,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_DELETED',
      entityName: 'Cabin',
      entityId: id,
      outcome: 'success',
      before: { name: existing.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: `Cabaña "${existing.name}" archivada correctamente.` };
  }

  // ============================================================================
  // RESERVAS DE CABAÑAS (CON REVELACIÓN DE CONTACTO SOLO TRAS PAGO VERIFICADO)
  // ============================================================================

  async createBooking(
    input: CreateCabinBookingInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinBookingItem> {
    const checkIn = new Date(`${input.checkIn}T00:00:00.000Z`);
    const checkOut = new Date(`${input.checkOut}T00:00:00.000Z`);
    const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
    if (nights < 1 || nights > 60) {
      throw new BadRequestException({
        code: 'INVALID_STAY_DATES',
        message: 'La estadía debe tener entre 1 y 60 noches.',
      });
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM cabanas WHERE id = ${input.cabinId} AND deleted_at IS NULL FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Cabaña no encontrada.',
        });
      }

      const cabin = await tx.cabin.findUniqueOrThrow({
        where: { id: input.cabinId },
        include: {
          host: true,
          services: { where: { isActive: true } },
        },
      });

      if (!cabin.isPublic || cabin.availabilityStatus !== CabinAvailabilityStatus.disponible) {
        throw new ConflictException({
          code: 'CABIN_NOT_AVAILABLE',
          message: `Esta cabaña no está disponible actualmente (estado: ${cabin.availabilityStatus}).`,
        });
      }

      if (input.guests > cabin.maxGuests) {
        throw new BadRequestException({
          code: 'GUESTS_EXCEED_CAPACITY',
          message: `La cabaña admite máximo ${cabin.maxGuests} huésped(es).`,
        });
      }

      const overlapping = await tx.cabinBooking.count({
        where: {
          cabinId: cabin.id,
          status: { in: [CabinBookingStatus.confirmada, CabinBookingStatus.completada] },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
        },
      });

      if (overlapping > 0) {
        throw new ConflictException({
          code: 'CABIN_DATES_UNAVAILABLE',
          message: 'Las fechas seleccionadas ya están reservadas en esta cabaña.',
        });
      }

      const selectedSet = new Set(input.selectedServiceIds ?? []);
      const chosenServices = cabin.services
        .filter((s) => !s.isIncluded && selectedSet.has(s.id))
        .map((s) => ({
          cabinServiceId: s.id,
          name: s.name,
          price: Number(s.price),
        }));

      const baseAmount = Number((nights * Number(cabin.pricePerNight)).toFixed(2));
      const servicesAmount = Number(
        chosenServices.reduce((sum, s) => sum + s.price, 0).toFixed(2),
      );
      const totalAmount = Number((baseAmount + servicesAmount).toFixed(2));

      const code = this.generateBookingCode();
      return tx.cabinBooking.create({
        data: {
          code,
          cabinId: cabin.id,
          userId: actor.id,
          checkIn,
          checkOut,
          nights,
          guests: input.guests,
          baseAmount: new Prisma.Decimal(baseAmount),
          servicesAmount: new Prisma.Decimal(servicesAmount),
          totalAmount: new Prisma.Decimal(totalAmount),
          currency: cabin.currency,
          selectedServicesSnapshot: chosenServices as Prisma.InputJsonValue,
          status: CabinBookingStatus.pendiente_pago,
          guestNotes: input.guestNotes?.trim() || null,
        },
        include: {
          cabin: { include: { host: true } },
          user: {
            select: {
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
          payments: {
            where: { status: PaymentStatus.verificado },
            select: { amount: true },
          },
          review: { select: { id: true } },
        },
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_BOOKING_CREATED',
      entityName: 'CabinBooking',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, nights, totalAmount: Number(created.totalAmount) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapBooking(created, false);
  }

  async listBookings(
    actor: AuthenticatedUser,
    scope: 'mine' | 'all' = 'all',
  ): Promise<CabinBookingItem[]> {
    const isPersonalScope = scope === 'mine';
    const canReadAll =
      !isPersonalScope &&
      (actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL) ||
        actor.permissionSet.has(PERMISSIONS.CABINS_READ));
    const canReadHostBookings =
      !isPersonalScope && actor.permissionSet.has(PERMISSIONS.CABINS_BOOKINGS_READ_OWN);

    const where: Prisma.CabinBookingWhereInput = canReadAll
      ? {}
      : canReadHostBookings
        ? {
            OR: [
              { userId: actor.id },
              { cabin: { host: { userId: actor.id, deletedAt: null } } },
            ],
          }
        : { userId: actor.id };

    const rows = await this.prisma.cabinBooking.findMany({
      where,
      include: {
        cabin: { include: { host: true } },
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        payments: {
          where: { status: PaymentStatus.verificado },
          select: { amount: true },
        },
        review: { select: { id: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });

    return rows.map((b) => {
      const isHostOrAdmin = !isPersonalScope && (canReadAll || b.cabin.host.userId === actor.id);
      return this.mapBooking(b, isHostOrAdmin);
    });
  }

  async cancelBooking(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinBookingItem> {
    const existing = await this.prisma.cabinBooking.findUnique({
      where: { id },
      include: { cabin: { include: { host: true } } },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva de cabaña no encontrada.',
      });
    }

    const canCancel =
      existing.userId === actor.id ||
      existing.cabin.host.userId === actor.id ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    if (!canCancel) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_RESOURCE',
        message: 'No tienes autorización para cancelar esta reserva de cabaña.',
      });
    }

    if (existing.status === CabinBookingStatus.completada) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: 'No se puede cancelar una estadía ya completada.',
      });
    }

    const updated = await this.prisma.cabinBooking.update({
      where: { id },
      data: {
        status: CabinBookingStatus.cancelada,
        cancelledAt: new Date(),
      },
      include: {
        cabin: { include: { host: true } },
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        payments: {
          where: { status: PaymentStatus.verificado },
          select: { amount: true },
        },
        review: { select: { id: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_BOOKING_CANCELLED',
      entityName: 'CabinBooking',
      entityId: id,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapBooking(updated, false);
  }

  // ============================================================================
  // CALIFICACIONES Y RESEÑAS VERIFICADAS (1–5 ESTRELLAS)
  // ============================================================================

  async createReview(
    cabinId: string,
    input: CreateCabinReviewInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinReviewItem> {
    const globalSetting = await this.prisma.setting.findUnique({
      where: { key: 'reviews.cabins_moderation_mode' },
      select: { value: true },
    });
    const globalCabinModeration =
      globalSetting?.value === 'automatica' ? 'automatica' : 'revision_manual';

    const { review: created, publishedImmediately } = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.cabinBooking.findFirst({
        where: { id: input.bookingId, cabinId },
        include: {
          review: { select: { id: true } },
          cabin: { select: { reviewModerationMode: true } },
        },
      });

      if (!booking) {
        throw new NotFoundException({
          code: 'BOOKING_NOT_FOUND',
          message: 'Reserva de cabaña no encontrada para calificar.',
        });
      }

      if (booking.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_RESOURCE',
          message: 'Solo el huésped titular de la reserva puede dejar una calificación.',
        });
      }

      if (
        booking.status !== CabinBookingStatus.confirmada &&
        booking.status !== CabinBookingStatus.completada
      ) {
        throw new ForbiddenException({
          code: 'BOOKING_NOT_CONFIRMED_FOR_REVIEW',
          message: 'Solo puedes calificar una cabaña una vez tu reserva haya sido pagada y confirmada.',
        });
      }

      if (booking.review) {
        throw new ConflictException({
          code: 'REVIEW_ALREADY_EXISTS',
          message: 'Ya enviaste una calificación para esta estadía.',
        });
      }

      const entityMode = booking.cabin.reviewModerationMode;
      const effectiveMode =
        entityMode === ReviewModerationMode.automatica
          ? 'automatica'
          : entityMode === ReviewModerationMode.revision_manual
            ? 'revision_manual'
            : globalCabinModeration;
      const publishNow = effectiveMode === 'automatica';

      const review = await tx.cabinReview.create({
        data: {
          cabinId,
          bookingId: booking.id,
          userId: actor.id,
          rating: input.rating,
          comment: input.comment.trim(),
          moderationStatus: publishNow
            ? ReviewModerationStatus.aprobada
            : ReviewModerationStatus.pendiente_revision,
          isPublic: publishNow,
        },
        include: {
          user: {
            select: {
              profile: { select: { firstName: true, lastName: true } },
            },
          },
        },
      });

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

      return { review, publishedImmediately: publishNow };
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_REVIEW_CREATED',
      entityName: 'CabinReview',
      entityId: created.id,
      outcome: 'success',
      after: {
        cabinId,
        rating: created.rating,
        moderationStatus: created.moderationStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      cabinId: created.cabinId,
      bookingId: created.bookingId,
      userId: created.userId,
      authorName: created.user.profile
        ? `${created.user.profile.firstName} ${created.user.profile.lastName}`.trim()
        : 'Huésped verificado',
      rating: created.rating,
      comment: created.comment,
      moderationStatus: created.moderationStatus as SharedReviewModerationStatus,
      publishedImmediately,
      message: publishedImmediately
        ? '¡Gracias por tu calificación! Tu reseña ya se encuentra publicada.'
        : '¡Gracias por tu calificación! Tu mensaje fue enviado a revisión del administrador de Suma Kaugsai antes de publicarse.',
      createdAt: created.createdAt.toISOString(),
    };
  }

  private async assertCanManageCabin(
    hostUserId: string,
    cabinId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<void> {
    if (actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL)) return;
    if (hostUserId === actor.id) return;

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_ACCESS_DENIED',
      entityName: 'Cabin',
      entityId: cabinId,
      outcome: 'denied',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    throw new ForbiddenException({
      code: 'FORBIDDEN_POLICY',
      message: 'Solo puedes gestionar las cabañas que pertenecen a tu propia entidad administradora.',
    });
  }

  private generateBookingCode(): string {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `CAB-${ymd}-${rnd}`;
  }

  private mapPublicCabin(c: CabinWithRelations): CabinPublicItem {
    const showBrand = Boolean(c.host.showBrandPublicly);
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

    return {
      id: c.id,
      hostId: c.hostId,
      host: {
        id: c.host.id,
        slug: showBrand ? c.host.slug : '',
        name: showBrand ? c.host.name : 'Anfitrión Verificado Suma Kaugsai',
        shortDesc: showBrand ? c.host.shortDesc : null,
        description: showBrand ? c.host.description : null,
        city: c.host.city,
        department: c.host.department,
        logoUrl: showBrand ? c.host.logoUrl : null,
        showBrandPublicly: showBrand,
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
  }

  private mapAdminCabin(c: CabinWithRelations): CabinAdminItem {
    return {
      ...this.mapPublicCabin(c),
      exactAddress: c.exactAddress,
      arrivalInstructions: c.arrivalInstructions,
      reviewModerationMode: c.reviewModerationMode as SharedReviewModerationMode,
      exposeHostPhone: c.exposeHostPhone,
      exposeHostAddress: c.exposeHostAddress,
      bookingsCount: c._count.bookings,
    };
  }

  private mapBooking(
    b: {
      id: string;
      code: string;
      cabinId: string;
      userId: string;
      checkIn: Date;
      checkOut: Date;
      nights: number;
      guests: number;
      baseAmount: Prisma.Decimal;
      servicesAmount: Prisma.Decimal;
      totalAmount: Prisma.Decimal;
      currency: string;
      selectedServicesSnapshot: Prisma.JsonValue | null;
      status: CabinBookingStatus;
      guestNotes: string | null;
      confirmedAt: Date | null;
      createdAt: Date;
      cabin: {
        name: string;
        slug: string;
        city: string;
        exactAddress: string;
        arrivalInstructions: string | null;
        host: {
          name: string;
          contactEmail: string | null;
          contactPhone: string | null;
          contactWhatsapp: string | null;
        };
      };
      user: {
        email: string;
        profile: { firstName: string; lastName: string } | null;
      };
      payments: Array<{ amount: Prisma.Decimal }>;
      review: { id: string } | null;
    },
    isHostOrAdmin: boolean,
  ): CabinBookingItem {
    const totalAmount = Number(b.totalAmount);
    const paidAmount = Number(
      b.payments.reduce((sum, p) => sum + Number(p.amount), 0).toFixed(2),
    );
    const balanceDue = Math.max(0, Number((totalAmount - paidAmount).toFixed(2)));
    const isConfirmed =
      b.status === CabinBookingStatus.confirmada || b.status === CabinBookingStatus.completada;

    const selectedServices = Array.isArray(b.selectedServicesSnapshot)
      ? (b.selectedServicesSnapshot as Array<{
          cabinServiceId: string;
          name: string;
          price: number;
        }>)
      : [];

    return {
      id: b.id,
      code: b.code,
      cabinId: b.cabinId,
      cabinName: b.cabin.name,
      cabinSlug: b.cabin.slug,
      cabinCity: b.cabin.city,
      hostName: b.cabin.host.name,
      userId: b.userId,
      guestName: b.user.profile
        ? `${b.user.profile.firstName} ${b.user.profile.lastName}`.trim()
        : b.user.email,
      guestEmail: b.user.email,
      checkIn: b.checkIn.toISOString().slice(0, 10),
      checkOut: b.checkOut.toISOString().slice(0, 10),
      nights: b.nights,
      guests: b.guests,
      baseAmount: Number(b.baseAmount),
      servicesAmount: Number(b.servicesAmount),
      totalAmount,
      paidAmount,
      balanceDue,
      currency: b.currency,
      status: b.status,
      guestNotes: b.guestNotes,
      hasReview: Boolean(b.review),
      selectedServices,
      // PRIVACIDAD ESTRICTA: solo se revela dirección exacta y contactos cuando el pago ha sido confirmado
      privateAccessDetails:
        isConfirmed || isHostOrAdmin
          ? {
              exactAddress: b.cabin.exactAddress,
              arrivalInstructions: b.cabin.arrivalInstructions,
              hostContactEmail: b.cabin.host.contactEmail,
              hostContactPhone: b.cabin.host.contactPhone,
              hostContactWhatsapp: b.cabin.host.contactWhatsapp,
            }
          : null,
      confirmedAt: b.confirmedAt ? b.confirmedAt.toISOString() : null,
      createdAt: b.createdAt.toISOString(),
    };
  }
}
