import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ApprovalStatus,
  CulturalEventModality,
  CulturalEventRegistrationMode,
  CulturalEventRegistrationStatus,
  CulturalEventStatus,
  Prisma,
} from '@prisma/client';
import {
  DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES,
  PERMISSIONS,
  ROLE_CODES,
  type CulturalEventAdminItem,
  type CulturalEventCategoryItem,
  type CulturalEventCheckInResponse,
  type CulturalEventPublicItem,
  type CulturalEventRegistrationItem,
  type CulturalOrganizerCapabilities,
  type CulturalOrganizerItem,
  type PublicCulturalEventRegistrationResponse,
} from '@suma-kaugsai/shared-types';
import type {
  ApproveCulturalEventInput,
  CreateCulturalEventCategoryInput,
  CreateCulturalEventInput,
  CreateCulturalOrganizerInput,
  RegisterCulturalEventInput,
  UpdateCulturalEventCategoryInput,
  UpdateCulturalEventInput,
  UpdateCulturalEventRegistrationStatusInput,
  UpdateCulturalOrganizerGovernanceInput,
  UpdateCulturalOrganizerInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { assertPartnerOwnerEmailVerifiedForApproval } from '../../common/auth/email-verification.guard';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';

const ACTIVE_REGISTRATION_STATUSES: CulturalEventRegistrationStatus[] = [
  CulturalEventRegistrationStatus.pendiente_pago,
  CulturalEventRegistrationStatus.confirmada,
  CulturalEventRegistrationStatus.asistio,
];

function slugify(value: string, fallback = 'evento-cultural'): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return clean || fallback;
}

function normalizeCapabilities(
  raw: Prisma.JsonValue | null | undefined,
): CulturalOrganizerCapabilities {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES };
  }
  const obj = raw as Record<string, unknown>;
  return {
    canUseGuestRegistration:
      typeof obj.canUseGuestRegistration === 'boolean'
        ? obj.canUseGuestRegistration
        : DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES.canUseGuestRegistration,
    canCollectOnlinePayments:
      typeof obj.canCollectOnlinePayments === 'boolean'
        ? obj.canCollectOnlinePayments
        : DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES.canCollectOnlinePayments,
    canFeatureOnHome:
      typeof obj.canFeatureOnHome === 'boolean'
        ? obj.canFeatureOnHome
        : DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES.canFeatureOnHome,
    canExportExcel:
      typeof obj.canExportExcel === 'boolean'
        ? obj.canExportExcel
        : DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES.canExportExcel,
  };
}

function normalizeGallery(raw: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function normalizeSocialLinks(
  raw: Prisma.JsonValue | null | undefined,
): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v.trim();
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function generateRegistrationCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `EVT-${y}${m}${d}-${suffix}`;
}

@Injectable()
export class CulturalEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private isGlobalAdmin(actor: AuthenticatedUser): boolean {
    return (
      actor.permissionSet.has(PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE) ||
      actor.permissionSet.has(PERMISSIONS.CULTURAL_EVENTS_APPROVE)
    );
  }

  // ============================================================================
  // CATEGORÍAS CURADAS DE EVENTOS CULTURALES
  // ============================================================================

  async listPublicCategories(): Promise<CulturalEventCategoryItem[]> {
    const categories = await this.prisma.culturalEventCategory.findMany({
      where: { isActive: true, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return categories.map((c) => ({
      id: c.id,
      code: c.code,
      slug: c.slug,
      name: c.name,
      description: c.description,
      iconName: c.iconName,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
    }));
  }

  async listAdminCategories(): Promise<CulturalEventCategoryItem[]> {
    const categories = await this.prisma.culturalEventCategory.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { events: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return categories.map((c) => ({
      id: c.id,
      code: c.code,
      slug: c.slug,
      name: c.name,
      description: c.description,
      iconName: c.iconName,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      eventsCount: c._count.events,
    }));
  }

  async createCategory(
    input: CreateCulturalEventCategoryInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventCategoryItem> {
    const baseSlug = slugify(input.name, 'categoria-cultural');
    const code = (
      input.code?.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_') ||
      `CAT_${baseSlug.toUpperCase().replace(/-/g, '_').slice(0, 40)}`
    ).slice(0, 60);

    const existing = await this.prisma.culturalEventCategory.findFirst({
      where: { OR: [{ slug: baseSlug }, { code }] },
    });
    if (existing) {
      throw new ConflictException({
        code: 'CATEGORY_ALREADY_EXISTS',
        message: 'Ya existe una categoría cultural con ese nombre o código.',
      });
    }

    const created = await this.prisma.culturalEventCategory.create({
      data: {
        code,
        slug: baseSlug,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        iconName: input.iconName?.trim() || null,
        sortOrder: input.sortOrder ?? 0,
        isActive: input.isActive ?? true,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'category_created',
      entityName: 'CulturalEventCategory',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, name: created.name },
      ...meta,
    });

    return {
      id: created.id,
      code: created.code,
      slug: created.slug,
      name: created.name,
      description: created.description,
      iconName: created.iconName,
      sortOrder: created.sortOrder,
      isActive: created.isActive,
      eventsCount: 0,
    };
  }

  async updateCategory(
    id: string,
    input: UpdateCulturalEventCategoryInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventCategoryItem> {
    const existing = await this.prisma.culturalEventCategory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Categoría cultural no encontrada.',
      });
    }

    const updated = await this.prisma.culturalEventCategory.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        description: input.description !== undefined ? input.description.trim() || null : undefined,
        iconName: input.iconName !== undefined ? input.iconName.trim() || null : undefined,
        sortOrder: input.sortOrder !== undefined ? input.sortOrder : undefined,
        isActive: input.isActive !== undefined ? input.isActive : undefined,
      },
      include: { _count: { select: { events: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'category_updated',
      entityName: 'CulturalEventCategory',
      entityId: updated.id,
      outcome: 'success',
      after: { name: updated.name, isActive: updated.isActive },
      ...meta,
    });

    return {
      id: updated.id,
      code: updated.code,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      iconName: updated.iconName,
      sortOrder: updated.sortOrder,
      isActive: updated.isActive,
      eventsCount: updated._count.events,
    };
  }

  // ============================================================================
  // ORGANIZADORES CULTURALES (GOBERNANZA + ABAC)
  // ============================================================================

  async listOrganizers(actor: AuthenticatedUser): Promise<CulturalOrganizerItem[]> {
    const isAdmin = this.isGlobalAdmin(actor);
    const organizers = await this.prisma.culturalOrganizer.findMany({
      where: {
        deletedAt: null,
        ...(isAdmin ? {} : { userId: actor.id }),
      },
      include: {
        user: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } },
        _count: { select: { events: true } },
      },
      orderBy: [{ isOfficial: 'desc' }, { createdAt: 'desc' }],
    });

    return organizers.map((o) => this.mapOrganizer(o));
  }

  async createOrganizer(
    input: CreateCulturalOrganizerInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalOrganizerItem> {
    const isAdmin = this.isGlobalAdmin(actor);
    const baseSlug = slugify(input.name, 'organizador');
    const uniqueSlug = await this.ensureUniqueOrganizerSlug(baseSlug);
    const isOfficial = isAdmin ? Boolean(input.isOfficial) : false;

    const created = await this.prisma.$transaction(async (tx) => {
      const organizer = await tx.culturalOrganizer.create({
        data: {
          userId: actor.id,
          slug: uniqueSlug,
          name: input.name.trim(),
          shortDesc: input.shortDesc?.trim() || null,
          description: input.description?.trim() || null,
          culturalFocus: input.culturalFocus.trim(),
          logoUrl: input.logoUrl?.trim() || null,
          coverImageUrl: input.coverImageUrl?.trim() || null,
          city: input.city.trim(),
          department: input.department?.trim() || null,
          contactEmail: input.contactEmail?.trim() || actor.email,
          contactPhone: input.contactPhone?.trim() || actor.profile?.phone || null,
          contactWhatsapp: input.contactWhatsapp?.trim() || null,
          socialLinks: input.socialLinks ?? Prisma.JsonNull,
          isOfficial,
          approvalStatus: isAdmin ? ApprovalStatus.aprobada : ApprovalStatus.pendiente_revision,
          approvedById: isAdmin ? actor.id : null,
          approvedAt: isAdmin ? new Date() : null,
          showBrandPublicly: isOfficial,
          capabilities: {
            ...DEFAULT_CULTURAL_ORGANIZER_CAPABILITIES,
            canCollectOnlinePayments: isOfficial,
            canFeatureOnHome: isOfficial,
          } as unknown as Prisma.InputJsonValue,
        },
        include: {
          user: {
            select: { email: true, profile: { select: { firstName: true, lastName: true } } },
          },
          _count: { select: { events: true } },
        },
      });

      // Asegura el rol EVENT_ORGANIZER si el usuario aún no lo tiene
      const orgRole = await tx.role.findUnique({ where: { code: ROLE_CODES.EVENT_ORGANIZER } });
      if (orgRole) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: actor.id, roleId: orgRole.id } },
          update: {},
          create: { userId: actor.id, roleId: orgRole.id },
        });
      }

      return organizer;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'organizer_created',
      entityName: 'CulturalOrganizer',
      entityId: created.id,
      outcome: 'success',
      after: { name: created.name, approvalStatus: created.approvalStatus },
      ...meta,
    });

    return this.mapOrganizer(created);
  }

  async updateOrganizer(
    id: string,
    input: UpdateCulturalOrganizerInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalOrganizerItem> {
    const existing = await this.prisma.culturalOrganizer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ORGANIZER_NOT_FOUND',
        message: 'Organizador cultural no encontrado.',
      });
    }
    const isAdmin = this.isGlobalAdmin(actor);
    if (!isAdmin && existing.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ORGANIZER_SCOPE',
        message: 'No tienes permiso para modificar este perfil de organizador cultural.',
      });
    }

    const updated = await this.prisma.culturalOrganizer.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        shortDesc: input.shortDesc !== undefined ? input.shortDesc.trim() || null : undefined,
        description: input.description !== undefined ? input.description.trim() || null : undefined,
        culturalFocus:
          input.culturalFocus !== undefined ? input.culturalFocus.trim() : undefined,
        logoUrl: input.logoUrl !== undefined ? input.logoUrl.trim() || null : undefined,
        coverImageUrl:
          input.coverImageUrl !== undefined ? input.coverImageUrl.trim() || null : undefined,
        city: input.city !== undefined ? input.city.trim() : undefined,
        department: input.department !== undefined ? input.department.trim() || null : undefined,
        contactEmail:
          input.contactEmail !== undefined ? input.contactEmail.trim() || null : undefined,
        contactPhone:
          input.contactPhone !== undefined ? input.contactPhone.trim() || null : undefined,
        contactWhatsapp:
          input.contactWhatsapp !== undefined ? input.contactWhatsapp.trim() || null : undefined,
        socialLinks: input.socialLinks !== undefined ? input.socialLinks : undefined,
      },
      include: {
        user: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } },
        _count: { select: { events: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'organizer_updated',
      entityName: 'CulturalOrganizer',
      entityId: updated.id,
      outcome: 'success',
      after: { name: updated.name },
      ...meta,
    });

    return this.mapOrganizer(updated);
  }

  async updateOrganizerGovernance(
    id: string,
    input: UpdateCulturalOrganizerGovernanceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalOrganizerItem> {
    const existing = await this.prisma.culturalOrganizer.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'ORGANIZER_NOT_FOUND',
        message: 'Organizador cultural no encontrado.',
      });
    }

    if (input.approvalStatus === 'aprobada') {
      await assertPartnerOwnerEmailVerifiedForApproval(
        this.prisma,
        existing.userId,
        `el organizador cultural "${existing.name}"`,
      );
    }

    const updated = await this.prisma.culturalOrganizer.update({
      where: { id },
      data: {
        approvalStatus: input.approvalStatus as ApprovalStatus,
        approvalNotes: input.approvalNotes?.trim() || null,
        approvedById:
          input.approvalStatus === 'aprobada' ? actor.id : existing.approvedById,
        approvedAt: input.approvalStatus === 'aprobada' ? new Date() : existing.approvedAt,
        useGlobalCommission: input.useGlobalCommission ?? existing.useGlobalCommission,
        commissionPercent:
          input.commissionPercent !== undefined ? input.commissionPercent : existing.commissionPercent,
        fixedFeeAmount:
          input.fixedFeeAmount !== undefined ? input.fixedFeeAmount : existing.fixedFeeAmount,
        publicationFeeOverride:
          input.publicationFeeOverride !== undefined
            ? input.publicationFeeOverride
            : existing.publicationFeeOverride,
        tariffNotes:
          input.tariffNotes !== undefined ? input.tariffNotes.trim() || null : existing.tariffNotes,
        showBrandPublicly: input.showBrandPublicly ?? existing.showBrandPublicly,
        showContactPublicly: input.showContactPublicly ?? existing.showContactPublicly,
        showSocialLinksPublicly: input.showSocialLinksPublicly ?? existing.showSocialLinksPublicly,
        capabilities:
          input.capabilities !== undefined
            ? (input.capabilities as unknown as Prisma.InputJsonValue)
            : undefined,
        isActive: input.isActive ?? existing.isActive,
      },
      include: {
        user: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } },
        _count: { select: { events: true } },
      },
    });

    await this.notificationsService.notifyInternal({
      userId: updated.userId,
      eventType: 'CULTURAL_ORGANIZER_GOVERNANCE_UPDATED',
      subject: `Perfil de Organizador Cultural: ${updated.name}`,
      bodyRendered: `El estado de tu perfil cultural "${updated.name}" fue actualizado a "${updated.approvalStatus}".${updated.approvalNotes ? ` Nota: ${updated.approvalNotes}` : ''}`,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'organizer_governance_updated',
      entityName: 'CulturalOrganizer',
      entityId: updated.id,
      outcome: 'success',
      after: {
        approvalStatus: updated.approvalStatus,
        showBrandPublicly: updated.showBrandPublicly,
      },
      ...meta,
    });

    return this.mapOrganizer(updated);
  }

  // ============================================================================
  // EVENTOS CULTURALES (PÚBLICO + ADMIN / ORGANIZADOR ABAC)
  // ============================================================================

  async listPublicEvents(query: {
    categorySlug?: string;
    modality?: string;
    isFree?: string;
    search?: string;
    includePast?: boolean;
  }): Promise<CulturalEventPublicItem[]> {
    const where: Prisma.CulturalEventWhereInput = {
      deletedAt: null,
      status: { in: [CulturalEventStatus.publicado, CulturalEventStatus.cerrado] },
      approvalStatus: ApprovalStatus.aprobada,
      organizer: {
        approvalStatus: ApprovalStatus.aprobada,
        isActive: true,
        deletedAt: null,
      },
    };

    if (!query.includePast) {
      where.endAt = { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) };
    }

    if (query.categorySlug) {
      where.category = { slug: query.categorySlug };
    }
    if (
      query.modality &&
      (['presencial', 'virtual', 'hibrido'] as string[]).includes(query.modality)
    ) {
      where.modality = query.modality as CulturalEventModality;
    }
    if (query.isFree === 'true') where.isFree = true;
    if (query.isFree === 'false') where.isFree = false;

    const events = await this.prisma.culturalEvent.findMany({
      where,
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
          select: { attendeesCount: true },
        },
        _count: {
          select: {
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
      orderBy: [{ isFeatured: 'desc' }, { startAt: 'asc' }],
    });

    const mapped = events.map((e) => this.mapPublicEvent(e));
    if (!query.search?.trim()) return mapped;

    const term = query.search
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return mapped.filter((ev) => {
      const haystack = [
        ev.title,
        ev.summary ?? '',
        ev.description,
        ev.city,
        ev.locationName,
        ev.category.name,
        ev.organizer.name,
      ]
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return haystack.includes(term);
    });
  }

  async getPublicEventBySlug(slug: string): Promise<CulturalEventPublicItem> {
    const event = await this.prisma.culturalEvent.findFirst({
      where: {
        slug,
        deletedAt: null,
        approvalStatus: ApprovalStatus.aprobada,
        status: {
          in: [
            CulturalEventStatus.publicado,
            CulturalEventStatus.cerrado,
            CulturalEventStatus.completado,
          ],
        },
        organizer: {
          approvalStatus: ApprovalStatus.aprobada,
          isActive: true,
          deletedAt: null,
        },
      },
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
          select: { attendeesCount: true },
        },
        _count: {
          select: {
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException({
        code: 'CULTURAL_EVENT_NOT_FOUND',
        message: 'Evento cultural no encontrado o no disponible públicamente.',
      });
    }

    return this.mapPublicEvent(event);
  }

  async listAdminEvents(actor: AuthenticatedUser): Promise<CulturalEventAdminItem[]> {
    const isAdmin =
      this.isGlobalAdmin(actor) || actor.permissionSet.has(PERMISSIONS.CULTURAL_EVENTS_READ);

    const events = await this.prisma.culturalEvent.findMany({
      where: {
        deletedAt: null,
        ...(isAdmin ? {} : { organizer: { userId: actor.id, deletedAt: null } }),
      },
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          select: { attendeesCount: true, status: true },
        },
        _count: {
          select: {
            registrations: true,
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return events.map((e) => {
      const confirmedSpots = e.registrations
        .filter((r) => r.status === CulturalEventRegistrationStatus.confirmada)
        .reduce((s, r) => s + r.attendeesCount, 0);
      const attendedSpots = e.registrations
        .filter((r) => r.status === CulturalEventRegistrationStatus.asistio)
        .reduce((s, r) => s + r.attendeesCount, 0);
      const pendingPaymentSpots = e.registrations
        .filter((r) => r.status === CulturalEventRegistrationStatus.pendiente_pago)
        .reduce((s, r) => s + r.attendeesCount, 0);
      const cancelledSpots = e.registrations
        .filter((r) => r.status === CulturalEventRegistrationStatus.cancelada)
        .reduce((s, r) => s + r.attendeesCount, 0);

      return {
        ...this.mapPublicEvent({
          ...e,
          registrations: e.registrations.filter((r) =>
            ACTIVE_REGISTRATION_STATUSES.includes(r.status),
          ),
        }),
        organizerId: e.organizerId,
        organizerName: e.organizer.name,
        approvalStatus: e.approvalStatus,
        approvalNotes: e.approvalNotes,
        registrationsCount: e._count.registrations,
        confirmedSpots,
        attendedSpots,
        pendingPaymentSpots,
        cancelledSpots,
        createdAt: e.createdAt.toISOString(),
      };
    });
  }

  async createEvent(
    input: CreateCulturalEventInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventAdminItem> {
    const isAdmin = this.isGlobalAdmin(actor);

    const category = await this.prisma.culturalEventCategory.findFirst({
      where: { id: input.categoryId, isActive: true, deletedAt: null },
    });
    if (!category) {
      throw new BadRequestException({
        code: 'INVALID_CULTURAL_CATEGORY',
        message: 'Debes seleccionar una categoría cultural válida y activa.',
      });
    }

    // Resolver organizador (propio del aliado o Suma Kaugsai oficial para admin)
    let organizer = input.organizerId
      ? await this.prisma.culturalOrganizer.findFirst({
          where: { id: input.organizerId, deletedAt: null },
        })
      : await this.prisma.culturalOrganizer.findFirst({
          where: isAdmin
            ? { isOfficial: true, deletedAt: null }
            : { userId: actor.id, deletedAt: null },
          orderBy: { createdAt: 'asc' },
        });

    if (!organizer && isAdmin) {
      organizer = await this.prisma.culturalOrganizer.create({
        data: {
          userId: actor.id,
          slug: 'suma-kaugsai-oficial',
          name: 'Maloca Suma Kaugsai',
          culturalFocus: 'Agenda cultural oficial de la Maloca Suma Kaugsai ("Vivir Bonito").',
          city: input.city.trim(),
          department: input.department?.trim() || null,
          isOfficial: true,
          approvalStatus: ApprovalStatus.aprobada,
          approvedById: actor.id,
          approvedAt: new Date(),
          showBrandPublicly: true,
          showContactPublicly: true,
          capabilities: {
            canUseGuestRegistration: true,
            canCollectOnlinePayments: true,
            canFeatureOnHome: true,
            canExportExcel: true,
          } as unknown as Prisma.InputJsonValue,
        },
      });
    }

    if (!organizer) {
      throw new BadRequestException({
        code: 'ORGANIZER_REQUIRED',
        message: 'Primero debes crear tu perfil de Organizador Cultural antes de publicar eventos.',
      });
    }

    if (!isAdmin && organizer.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ORGANIZER_SCOPE',
        message: 'Solo puedes crear eventos dentro de tu propio perfil de organizador cultural.',
      });
    }

    const caps = normalizeCapabilities(organizer.capabilities);
    if (!isAdmin && !organizer.isOfficial) {
      if (input.registrationMode === 'abierta_sin_registro' && !caps.canUseGuestRegistration) {
        throw new ForbiddenException({
          code: 'CAPABILITY_REQUIRED_GUEST_REGISTRATION',
          message:
            'Tu plan de Organizador Cultural no tiene habilitada la inscripción abierta sin registro. Solicita este servicio en Suma Kaugsai.',
        });
      }
      if (!input.isFree && !caps.canCollectOnlinePayments) {
        throw new ForbiddenException({
          code: 'CAPABILITY_REQUIRED_PAID_EVENTS',
          message:
            'Para publicar eventos pagos con recaudo en línea, habilita el servicio de recaudo con administración.',
        });
      }
    }

    const slug = await this.ensureUniqueEventSlug(slugify(input.title, 'evento-cultural'));
    const canAutoApprove = isAdmin || organizer.isOfficial;

    const created = await this.prisma.culturalEvent.create({
      data: {
        organizerId: organizer.id,
        categoryId: category.id,
        malocaId: input.malocaId || null,
        slug,
        title: input.title.trim(),
        summary: input.summary?.trim() || null,
        description: input.description.trim(),
        coverImageUrl: input.coverImageUrl?.trim() || null,
        galleryUrls: input.galleryUrls?.length ? input.galleryUrls : Prisma.JsonNull,
        modality: input.modality as CulturalEventModality,
        city: input.city.trim(),
        department: input.department?.trim() || null,
        locationName: input.locationName.trim(),
        addressDetails: input.addressDetails?.trim() || null,
        streamUrl: input.streamUrl?.trim() || null,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        isFree: input.isFree,
        price: input.isFree ? 0 : input.price,
        currency: input.currency || 'COP',
        maxCapacity: input.maxCapacity ?? null,
        registrationMode: input.registrationMode as CulturalEventRegistrationMode,
        requirements: input.requirements?.trim() || null,
        approvalStatus: canAutoApprove
          ? ApprovalStatus.aprobada
          : ApprovalStatus.pendiente_revision,
        approvedById: canAutoApprove ? actor.id : null,
        approvedAt: canAutoApprove ? new Date() : null,
        status: canAutoApprove
          ? ((input.status as CulturalEventStatus) ?? CulturalEventStatus.publicado)
          : CulturalEventStatus.borrador,
        isFeatured:
          isAdmin || caps.canFeatureOnHome ? Boolean(input.isFeatured) : false,
      },
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
          select: { attendeesCount: true },
        },
        _count: {
          select: {
            registrations: true,
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'event_created',
      entityName: 'CulturalEvent',
      entityId: created.id,
      outcome: 'success',
      after: {
        title: created.title,
        category: category.name,
        approvalStatus: created.approvalStatus,
      },
      ...meta,
    });

    return {
      ...this.mapPublicEvent(created),
      organizerId: created.organizerId,
      organizerName: created.organizer.name,
      approvalStatus: created.approvalStatus,
      approvalNotes: created.approvalNotes,
      registrationsCount: created._count.registrations,
      confirmedSpots: 0,
      attendedSpots: 0,
      pendingPaymentSpots: 0,
      cancelledSpots: 0,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateEvent(
    id: string,
    input: UpdateCulturalEventInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventAdminItem> {
    const existing = await this.prisma.culturalEvent.findFirst({
      where: { id, deletedAt: null },
      include: { organizer: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CULTURAL_EVENT_NOT_FOUND',
        message: 'Evento cultural no encontrado.',
      });
    }

    const isAdmin = this.isGlobalAdmin(actor);
    if (!isAdmin && existing.organizer.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_EVENT_SCOPE',
        message: 'Solo puedes editar eventos de tu propio perfil cultural.',
      });
    }

    const caps = normalizeCapabilities(existing.organizer.capabilities);
    const nextIsFree = input.isFree ?? existing.isFree;
    if (!isAdmin && !existing.organizer.isOfficial) {
      if (input.registrationMode === 'abierta_sin_registro' && !caps.canUseGuestRegistration) {
        throw new ForbiddenException({
          code: 'CAPABILITY_REQUIRED_GUEST_REGISTRATION',
          message: 'Tu perfil no tiene habilitada la inscripción abierta sin registro.',
        });
      }
      if (!nextIsFree && !caps.canCollectOnlinePayments) {
        throw new ForbiddenException({
          code: 'CAPABILITY_REQUIRED_PAID_EVENTS',
          message: 'Tu perfil no tiene habilitado el recaudo en línea para eventos pagos.',
        });
      }
    }

    const updated = await this.prisma.culturalEvent.update({
      where: { id },
      data: {
        categoryId: input.categoryId,
        malocaId: input.malocaId === '' ? null : input.malocaId,
        title: input.title !== undefined ? input.title.trim() : undefined,
        summary: input.summary !== undefined ? input.summary.trim() || null : undefined,
        description: input.description !== undefined ? input.description.trim() : undefined,
        coverImageUrl:
          input.coverImageUrl !== undefined ? input.coverImageUrl.trim() || null : undefined,
        galleryUrls:
          input.galleryUrls !== undefined
            ? input.galleryUrls.length
              ? input.galleryUrls
              : Prisma.JsonNull
            : undefined,
        modality: input.modality as CulturalEventModality | undefined,
        city: input.city !== undefined ? input.city.trim() : undefined,
        department: input.department !== undefined ? input.department.trim() || null : undefined,
        locationName: input.locationName !== undefined ? input.locationName.trim() : undefined,
        addressDetails:
          input.addressDetails !== undefined ? input.addressDetails.trim() || null : undefined,
        streamUrl: input.streamUrl !== undefined ? input.streamUrl.trim() || null : undefined,
        startAt: input.startAt ? new Date(input.startAt) : undefined,
        endAt: input.endAt ? new Date(input.endAt) : undefined,
        isFree: input.isFree,
        price: input.isFree ? 0 : input.price,
        maxCapacity: input.maxCapacity,
        registrationMode: input.registrationMode as CulturalEventRegistrationMode | undefined,
        requirements:
          input.requirements !== undefined ? input.requirements.trim() || null : undefined,
        status: input.status as CulturalEventStatus | undefined,
        isFeatured:
          isAdmin || caps.canFeatureOnHome ? input.isFeatured : undefined,
      },
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
          select: { attendeesCount: true },
        },
        _count: {
          select: {
            registrations: true,
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'event_updated',
      entityName: 'CulturalEvent',
      entityId: updated.id,
      outcome: 'success',
      after: { title: updated.title, status: updated.status },
      ...meta,
    });

    return {
      ...this.mapPublicEvent(updated),
      organizerId: updated.organizerId,
      organizerName: updated.organizer.name,
      approvalStatus: updated.approvalStatus,
      approvalNotes: updated.approvalNotes,
      registrationsCount: updated._count.registrations,
      confirmedSpots: 0,
      attendedSpots: 0,
      pendingPaymentSpots: 0,
      cancelledSpots: 0,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async approveEvent(
    id: string,
    input: ApproveCulturalEventInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventAdminItem> {
    const existing = await this.prisma.culturalEvent.findFirst({
      where: { id, deletedAt: null },
      include: { organizer: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CULTURAL_EVENT_NOT_FOUND',
        message: 'Evento cultural no encontrado.',
      });
    }

    const nextStatus =
      input.approvalStatus === 'aprobada' && input.publishImmediately
        ? CulturalEventStatus.publicado
        : input.approvalStatus === 'rechazada' || input.approvalStatus === 'suspendida'
          ? CulturalEventStatus.borrador
          : existing.status;

    const updated = await this.prisma.culturalEvent.update({
      where: { id },
      data: {
        approvalStatus: input.approvalStatus as ApprovalStatus,
        approvalNotes: input.approvalNotes?.trim() || null,
        approvedById: actor.id,
        approvedAt: input.approvalStatus === 'aprobada' ? new Date() : existing.approvedAt,
        status: nextStatus,
      },
      include: {
        category: { select: { id: true, code: true, slug: true, name: true } },
        maloca: { select: { id: true, slug: true, name: true, location: true } },
        organizer: true,
        registrations: {
          where: { status: { in: ACTIVE_REGISTRATION_STATUSES } },
          select: { attendeesCount: true },
        },
        _count: {
          select: {
            registrations: true,
            memories: { where: { status: 'publicada', deletedAt: null } },
          },
        },
      },
    });

    await this.notificationsService.notifyInternal({
      userId: updated.organizer.userId,
      eventType: 'CULTURAL_EVENT_APPROVAL_UPDATED',
      subject: `Evento Cultural: ${updated.title}`,
      bodyRendered: `Tu evento "${updated.title}" cambió a estado de aprobación "${updated.approvalStatus}".${updated.approvalNotes ? ` Observación: ${updated.approvalNotes}` : ''}`,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'event_approval_updated',
      entityName: 'CulturalEvent',
      entityId: updated.id,
      outcome: 'success',
      after: { approvalStatus: updated.approvalStatus, status: updated.status },
      ...meta,
    });

    return {
      ...this.mapPublicEvent(updated),
      organizerId: updated.organizerId,
      organizerName: updated.organizer.name,
      approvalStatus: updated.approvalStatus,
      approvalNotes: updated.approvalNotes,
      registrationsCount: updated._count.registrations,
      confirmedSpots: 0,
      attendedSpots: 0,
      pendingPaymentSpots: 0,
      cancelledSpots: 0,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // ============================================================================
  // INSCRIPCIONES (ABIERTA SIN REGISTRO Y CON CUENTA + FOR UPDATE)
  // ============================================================================

  async registerForEvent(
    slug: string,
    input: RegisterCulturalEventInput,
    authenticatedUser: AuthenticatedUser | null,
    meta: RequestMeta,
  ): Promise<PublicCulturalEventRegistrationResponse> {
    // Protección anti-spam Honeypot
    if (input.website && input.website.trim().length > 0) {
      throw new BadRequestException({
        code: 'SPAM_DETECTED',
        message: 'Solicitud rechazada por validación de seguridad.',
      });
    }

    const email = input.guestEmail.trim().toLowerCase();

    const result = await this.prisma.$transaction(async (tx) => {
      const event = await tx.culturalEvent.findFirst({
        where: {
          slug,
          deletedAt: null,
          approvalStatus: ApprovalStatus.aprobada,
          status: CulturalEventStatus.publicado,
          organizer: { approvalStatus: ApprovalStatus.aprobada, isActive: true, deletedAt: null },
        },
        include: { organizer: true },
      });

      if (!event) {
        throw new NotFoundException({
          code: 'CULTURAL_EVENT_NOT_AVAILABLE',
          message: 'El evento cultural no existe o ya no acepta inscripciones.',
        });
      }

      if (event.registrationMode === CulturalEventRegistrationMode.informativo) {
        throw new BadRequestException({
          code: 'EVENT_INFO_ONLY',
          message: 'Este evento es solo informativo y no requiere inscripción previa.',
        });
      }

      if (
        event.registrationMode === CulturalEventRegistrationMode.solo_registrados &&
        !authenticatedUser
      ) {
        throw new ForbiddenException({
          code: 'LOGIN_REQUIRED_FOR_EVENT',
          message: 'Este evento requiere iniciar sesión con tu cuenta de Cliente para inscribirte.',
        });
      }

      // Bloqueo transaccional FOR UPDATE para prevenir sobreventa de aforo
      if (typeof tx.$queryRaw === 'function') {
        await tx.$queryRaw`SELECT id FROM eventos_culturales WHERE id = ${event.id} FOR UPDATE`;
      }

      const duplicate = await tx.culturalEventRegistration.findFirst({
        where: {
          eventId: event.id,
          guestEmail: email,
          status: { in: ACTIVE_REGISTRATION_STATUSES },
        },
      });
      if (duplicate) {
        throw new ConflictException({
          code: 'ALREADY_REGISTERED_EVENT',
          message: `Ya existe una inscripción activa con este correo (código ${duplicate.code}).`,
        });
      }

      if (event.maxCapacity !== null) {
        const currentAgg = await tx.culturalEventRegistration.aggregate({
          where: {
            eventId: event.id,
            status: { in: ACTIVE_REGISTRATION_STATUSES },
          },
          _sum: { attendeesCount: true },
        });
        const occupied = currentAgg._sum.attendeesCount ?? 0;
        if (occupied + input.attendeesCount > event.maxCapacity) {
          throw new ConflictException({
            code: 'EVENT_CAPACITY_FULL',
            message: `No hay suficientes cupos disponibles (disponibles: ${Math.max(0, event.maxCapacity - occupied)}).`,
          });
        }
      }

      // Auto-vincula con cuenta existente por correo si el invitado ya es Cliente
      let linkedUserId = authenticatedUser?.id ?? null;
      if (!linkedUserId) {
        const existingUser = await tx.user.findUnique({
          where: { email },
          select: { id: true },
        });
        linkedUserId = existingUser?.id ?? null;
      }

      const unitPrice = event.isFree ? 0 : Number(event.price);
      const totalAmount = unitPrice * input.attendeesCount;
      const status =
        event.isFree || totalAmount <= 0
          ? CulturalEventRegistrationStatus.confirmada
          : CulturalEventRegistrationStatus.pendiente_pago;

      const registration = await tx.culturalEventRegistration.create({
        data: {
          code: generateRegistrationCode(),
          eventId: event.id,
          userId: linkedUserId,
          guestFullName: input.guestFullName.trim(),
          guestEmail: email,
          guestPhone: input.guestPhone?.trim() || null,
          attendeesCount: input.attendeesCount,
          unitPrice,
          totalAmount,
          currency: event.currency,
          notes: input.notes?.trim() || null,
          consentAccepted: true,
          consentAcceptedAt: new Date(),
          consentIp: meta.ipAddress?.slice(0, 64) ?? null,
          status,
        },
        include: {
          event: { select: { id: true, title: true, slug: true, startAt: true, organizer: true } },
        },
      });

      return { registration, organizerUserId: event.organizer.userId };
    });

    await this.notificationsService.notifyInternal({
      userId: result.organizerUserId,
      eventType: 'CULTURAL_EVENT_NEW_REGISTRATION',
      subject: `Nueva inscripción en ${result.registration.event.title}`,
      bodyRendered: `${result.registration.guestFullName} (${result.registration.attendeesCount} cupo(s)) se inscribió con código ${result.registration.code}.`,
    });

    if (result.registration.userId) {
      await this.notificationsService.notifyInternal({
        userId: result.registration.userId,
        eventType: 'CULTURAL_EVENT_REGISTRATION_CONFIRMED',
        subject: `Inscripción registrada: ${result.registration.event.title}`,
        bodyRendered: `Tu código de inscripción es ${result.registration.code}. Estado: ${result.registration.status}.`,
      });
    }

    const requiresPayment = result.registration.status === CulturalEventRegistrationStatus.pendiente_pago;

    return {
      registration: this.mapRegistration(result.registration),
      requiresPayment,
      message: requiresPayment
        ? `Inscripción registrada (${result.registration.code}). Completa el aporte para confirmar tu cupo.`
        : `¡Inscripción confirmada! Conserva tu código ${result.registration.code}.`,
    };
  }

  async listMyRegistrations(actor: AuthenticatedUser): Promise<CulturalEventRegistrationItem[]> {
    const rows = await this.prisma.culturalEventRegistration.findMany({
      where: {
        OR: [{ userId: actor.id }, { guestEmail: actor.email.toLowerCase() }],
      },
      include: {
        event: { select: { id: true, title: true, slug: true, startAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.mapRegistration(r));
  }

  async listEventRegistrations(
    eventId: string,
    actor: AuthenticatedUser,
  ): Promise<CulturalEventRegistrationItem[]> {
    const event = await this.prisma.culturalEvent.findFirst({
      where: { id: eventId, deletedAt: null },
      include: { organizer: true },
    });
    if (!event) {
      throw new NotFoundException({
        code: 'CULTURAL_EVENT_NOT_FOUND',
        message: 'Evento cultural no encontrado.',
      });
    }

    const isAdmin =
      this.isGlobalAdmin(actor) || actor.permissionSet.has(PERMISSIONS.CULTURAL_EVENTS_READ);
    if (!isAdmin && event.organizer.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_EVENT_REGISTRATIONS',
        message: 'No tienes permiso para consultar los inscritos de este evento.',
      });
    }

    const rows = await this.prisma.culturalEventRegistration.findMany({
      where: { eventId },
      include: {
        event: { select: { id: true, title: true, slug: true, startAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.mapRegistration(r));
  }

  async updateRegistrationStatus(
    registrationId: string,
    input: UpdateCulturalEventRegistrationStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventRegistrationItem> {
    const existing = await this.prisma.culturalEventRegistration.findUnique({
      where: { id: registrationId },
      include: {
        event: { include: { organizer: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'REGISTRATION_NOT_FOUND',
        message: 'Inscripción no encontrada.',
      });
    }

    const isAdmin = this.isGlobalAdmin(actor);
    if (!isAdmin && existing.event.organizer.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_REGISTRATION_SCOPE',
        message: 'No tienes permiso para gestionar esta inscripción.',
      });
    }

    const updated = await this.prisma.culturalEventRegistration.update({
      where: { id: registrationId },
      data: {
        status: input.status as CulturalEventRegistrationStatus,
        checkedInAt: input.status === 'asistio' ? new Date() : existing.checkedInAt,
        cancelledAt: input.status === 'cancelada' ? new Date() : existing.cancelledAt,
      },
      include: {
        event: { select: { id: true, title: true, slug: true, startAt: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'registration_status_updated',
      entityName: 'CulturalEventRegistration',
      entityId: updated.id,
      outcome: 'success',
      after: { code: updated.code, status: updated.status },
      ...meta,
    });

    return this.mapRegistration(updated);
  }

  async checkInByQrCode(
    eventId: string,
    rawCode: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CulturalEventCheckInResponse> {
    const cleaned = (rawCode ?? '')
      .trim()
      .toUpperCase()
      .replace(/^SUMA:EVT:/i, '')
      .trim();

    if (!cleaned) {
      throw new BadRequestException({
        code: 'INVALID_QR_CODE',
        message: 'Ingresa o escanea un código de ticket válido (EVT-...).',
      });
    }

    const event = await this.prisma.culturalEvent.findFirst({
      where: { id: eventId, deletedAt: null },
      include: { organizer: true },
    });
    if (!event) {
      throw new NotFoundException({
        code: 'CULTURAL_EVENT_NOT_FOUND',
        message: 'Evento cultural no encontrado.',
      });
    }

    const isAdmin = this.isGlobalAdmin(actor);
    if (!isAdmin && event.organizer.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_EVENT_CHECKIN',
        message: 'No tienes permiso para validar tickets de este evento.',
      });
    }

    const registration = await this.prisma.culturalEventRegistration.findFirst({
      where: { eventId, code: cleaned },
      include: {
        event: { select: { id: true, title: true, slug: true, startAt: true } },
      },
    });

    if (!registration) {
      throw new NotFoundException({
        code: 'TICKET_NOT_FOUND',
        message: `No se encontró ningún ticket con código "${cleaned}" en este evento.`,
      });
    }

    if (registration.status === CulturalEventRegistrationStatus.cancelada) {
      throw new ConflictException({
        code: 'TICKET_CANCELLED',
        message: `El ticket ${registration.code} (${registration.guestFullName}) fue CANCELADO y no es válido para ingreso.`,
      });
    }

    if (registration.status === CulturalEventRegistrationStatus.pendiente_pago) {
      throw new ConflictException({
        code: 'TICKET_PAYMENT_PENDING',
        message: `El ticket ${registration.code} (${registration.guestFullName}) está PENDIENTE DE PAGO.`,
      });
    }

    if (registration.status === CulturalEventRegistrationStatus.asistio) {
      return {
        registration: this.mapRegistration(registration),
        alreadyCheckedIn: true,
        message: `Este ticket (${registration.code}) ya fue validado previamente para ${registration.guestFullName}.`,
      };
    }

    const updated = await this.prisma.culturalEventRegistration.update({
      where: { id: registration.id },
      data: {
        status: CulturalEventRegistrationStatus.asistio,
        checkedInAt: new Date(),
      },
      include: {
        event: { select: { id: true, title: true, slug: true, startAt: true } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cultural_events',
      action: 'qr_check_in',
      entityName: 'CulturalEventRegistration',
      entityId: updated.id,
      outcome: 'success',
      after: { code: updated.code, attendeesCount: updated.attendeesCount },
      ...meta,
    });

    return {
      registration: this.mapRegistration(updated),
      alreadyCheckedIn: false,
      message: `Ingreso validado: ${updated.guestFullName} (${updated.attendeesCount} cupo(s)).`,
    };
  }

  // ============================================================================
  // HELPERS
  // ============================================================================

  private async ensureUniqueOrganizerSlug(base: string): Promise<string> {
    let candidate = base;
    let counter = 1;
    while (await this.prisma.culturalOrganizer.findUnique({ where: { slug: candidate } })) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    return candidate;
  }

  private async ensureUniqueEventSlug(base: string): Promise<string> {
    let candidate = base;
    let counter = 1;
    while (await this.prisma.culturalEvent.findUnique({ where: { slug: candidate } })) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    return candidate;
  }

  private mapOrganizer(o: {
    id: string;
    userId: string;
    billingProfileId: string | null;
    slug: string;
    name: string;
    shortDesc: string | null;
    description: string | null;
    culturalFocus: string | null;
    logoUrl: string | null;
    coverImageUrl: string | null;
    city: string;
    department: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    contactWhatsapp: string | null;
    socialLinks: Prisma.JsonValue | null;
    isOfficial: boolean;
    approvalStatus: ApprovalStatus;
    approvalNotes: string | null;
    useGlobalCommission: boolean;
    commissionPercent: Prisma.Decimal | null;
    fixedFeeAmount: Prisma.Decimal | null;
    publicationFeeOverride: Prisma.Decimal | null;
    tariffNotes: string | null;
    showBrandPublicly: boolean;
    showContactPublicly: boolean;
    showSocialLinksPublicly: boolean;
    capabilities: Prisma.JsonValue | null;
    isActive: boolean;
    createdAt: Date;
    user?: { email: string; profile: { firstName: string; lastName: string } | null };
    _count?: { events: number };
  }): CulturalOrganizerItem {
    return {
      id: o.id,
      userId: o.userId,
      ownerEmail: o.user?.email ?? null,
      ownerName: o.user?.profile
        ? `${o.user.profile.firstName} ${o.user.profile.lastName}`.trim()
        : null,
      billingProfileId: o.billingProfileId,
      slug: o.slug,
      name: o.name,
      shortDesc: o.shortDesc,
      description: o.description,
      culturalFocus: o.culturalFocus,
      logoUrl: o.logoUrl,
      coverImageUrl: o.coverImageUrl,
      city: o.city,
      department: o.department,
      contactEmail: o.contactEmail,
      contactPhone: o.contactPhone,
      contactWhatsapp: o.contactWhatsapp,
      socialLinks: normalizeSocialLinks(o.socialLinks),
      isOfficial: o.isOfficial,
      approvalStatus: o.approvalStatus,
      approvalNotes: o.approvalNotes,
      useGlobalCommission: o.useGlobalCommission,
      commissionPercent: o.commissionPercent !== null ? Number(o.commissionPercent) : null,
      fixedFeeAmount: o.fixedFeeAmount !== null ? Number(o.fixedFeeAmount) : null,
      publicationFeeOverride:
        o.publicationFeeOverride !== null ? Number(o.publicationFeeOverride) : null,
      tariffNotes: o.tariffNotes,
      showBrandPublicly: o.showBrandPublicly,
      showContactPublicly: o.showContactPublicly,
      showSocialLinksPublicly: o.showSocialLinksPublicly,
      capabilities: normalizeCapabilities(o.capabilities),
      isActive: o.isActive,
      eventsCount: o._count?.events ?? 0,
      createdAt: o.createdAt.toISOString(),
    };
  }

  private mapPublicEvent(e: {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    description: string;
    coverImageUrl: string | null;
    galleryUrls: Prisma.JsonValue | null;
    modality: CulturalEventModality;
    city: string;
    department: string | null;
    locationName: string;
    addressDetails: string | null;
    streamUrl: string | null;
    startAt: Date;
    endAt: Date;
    isFree: boolean;
    price: Prisma.Decimal;
    currency: string;
    maxCapacity: number | null;
    registrationMode: CulturalEventRegistrationMode;
    requirements: string | null;
    status: CulturalEventStatus;
    isFeatured: boolean;
    category: { id: string; code: string; slug: string; name: string };
    maloca: { id: string; slug: string; name: string; location: string } | null;
    organizer: {
      id: string;
      name: string;
      isOfficial: boolean;
      showBrandPublicly: boolean;
      showContactPublicly: boolean;
      showSocialLinksPublicly: boolean;
      contactWhatsapp: string | null;
      contactEmail: string | null;
      socialLinks: Prisma.JsonValue | null;
    };
    registrations: Array<{ attendeesCount: number }>;
    _count?: { memories?: number };
  }): CulturalEventPublicItem {
    const occupiedSpots = e.registrations.reduce((sum, r) => sum + r.attendeesCount, 0);
    const availableSpots =
      e.maxCapacity !== null ? Math.max(0, e.maxCapacity - occupiedSpots) : null;
    const exposeBrand = e.organizer.isOfficial || e.organizer.showBrandPublicly;
    const exposeContact = e.organizer.isOfficial || e.organizer.showContactPublicly;
    const exposeSocial = e.organizer.isOfficial || e.organizer.showSocialLinksPublicly;

    return {
      id: e.id,
      slug: e.slug,
      title: e.title,
      summary: e.summary,
      description: e.description,
      coverImageUrl: e.coverImageUrl,
      galleryUrls: normalizeGallery(e.galleryUrls),
      modality: e.modality,
      city: e.city,
      department: e.department,
      locationName: e.locationName,
      addressDetails: e.addressDetails,
      streamUrl: e.streamUrl,
      startAt: e.startAt.toISOString(),
      endAt: e.endAt.toISOString(),
      isFree: e.isFree,
      price: Number(e.price),
      currency: e.currency,
      maxCapacity: e.maxCapacity,
      occupiedSpots,
      availableSpots,
      registrationMode: e.registrationMode,
      requirements: e.requirements,
      status: e.status,
      isFeatured: e.isFeatured,
      category: e.category,
      maloca: e.maloca,
      organizer: {
        id: e.organizer.id,
        name: exposeBrand ? e.organizer.name : 'Agenda Cultural Suma Kaugsai',
        isOfficial: e.organizer.isOfficial,
        showBrandPublicly: exposeBrand,
        contactWhatsapp: exposeContact ? e.organizer.contactWhatsapp : null,
        contactEmail: exposeContact ? e.organizer.contactEmail : null,
        socialLinks: exposeSocial ? normalizeSocialLinks(e.organizer.socialLinks) : null,
      },
      memoriesCount: e._count?.memories ?? 0,
    };
  }

  private mapRegistration(r: {
    id: string;
    code: string;
    eventId: string;
    userId: string | null;
    guestFullName: string;
    guestEmail: string;
    guestPhone: string | null;
    attendeesCount: number;
    unitPrice: Prisma.Decimal;
    totalAmount: Prisma.Decimal;
    currency: string;
    notes: string | null;
    status: CulturalEventRegistrationStatus;
    checkedInAt: Date | null;
    createdAt: Date;
    event: { id: string; title: string; slug: string; startAt: Date };
  }): CulturalEventRegistrationItem {
    return {
      id: r.id,
      code: r.code,
      eventId: r.eventId,
      eventTitle: r.event.title,
      eventSlug: r.event.slug,
      eventStartAt: r.event.startAt.toISOString(),
      userId: r.userId,
      guestFullName: r.guestFullName,
      guestEmail: r.guestEmail,
      guestPhone: r.guestPhone,
      attendeesCount: r.attendeesCount,
      unitPrice: Number(r.unitPrice),
      totalAmount: Number(r.totalAmount),
      currency: r.currency,
      notes: r.notes,
      status: r.status,
      checkedInAt: r.checkedInAt ? r.checkedInAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
