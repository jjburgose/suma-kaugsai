import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CabinAvailabilityStatus,
  CabinBookingStatus,
  CeremonyServiceCategory,
  PaymentStatus,
  Prisma,
} from '@prisma/client';
import {
  PERMISSIONS,
  type CabinAdminItem,
  type CabinBookingItem,
  type CabinHostAdminItem,
  type CabinPublicDetail,
  type CabinPublicItem,
  type CabinReviewItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCabinBookingInput,
  CreateCabinHostInput,
  CreateCabinInput,
  CreateCabinReviewInput,
  UpdateCabinAvailabilityInput,
  UpdateCabinHostInput,
  UpdateCabinInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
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

@Injectable()
export class CabinsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================================
  // ENTIDADES ADMINISTRADORAS (ANFITRIONES) VINCULADAS A USUARIOS
  // ============================================================================

  async listHosts(actor: AuthenticatedUser): Promise<CabinHostAdminItem[]> {
    const canManageAll =
      actor.permissionSet.has(PERMISSIONS.CABINS_HOSTS_MANAGE) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    const rows = await this.prisma.cabinHost.findMany({
      where: {
        deletedAt: null,
        ...(canManageAll ? {} : { userId: actor.id }),
      },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        _count: { select: { cabins: { where: { deletedAt: null } } } },
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });

    return rows.map((h) => ({
      id: h.id,
      slug: h.slug,
      name: h.name,
      shortDesc: h.shortDesc,
      description: h.description,
      city: h.city,
      department: h.department,
      logoUrl: h.logoUrl,
      userId: h.userId,
      userEmail: h.user.email,
      userName: h.user.profile
        ? `${h.user.profile.firstName} ${h.user.profile.lastName}`.trim()
        : h.user.email,
      taxId: h.taxId,
      contactEmail: h.contactEmail,
      contactPhone: h.contactPhone,
      contactWhatsapp: h.contactWhatsapp,
      exactAddress: h.exactAddress,
      isActive: h.isActive,
      cabinsCount: h._count.cabins,
      createdAt: h.createdAt.toISOString(),
      updatedAt: h.updatedAt.toISOString(),
    }));
  }

  async createHost(
    input: CreateCabinHostInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CabinHostAdminItem> {
    const targetUser = await this.prisma.user.findFirst({
      where: { id: input.userId, deletedAt: null },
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

    const created = await this.prisma.cabinHost.create({
      data: {
        userId: input.userId,
        slug,
        name: input.name.trim(),
        shortDesc: input.shortDesc?.trim() || null,
        description: input.description?.trim() || null,
        city: input.city.trim(),
        department: input.department?.trim() || null,
        taxId: input.taxId?.trim() || null,
        contactEmail: input.contactEmail?.trim() || null,
        contactPhone: input.contactPhone?.trim() || null,
        contactWhatsapp: input.contactWhatsapp?.trim() || null,
        exactAddress: input.exactAddress?.trim() || null,
        logoUrl: input.logoUrl?.trim() || null,
        isActive: input.isActive,
      },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        _count: { select: { cabins: { where: { deletedAt: null } } } },
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_HOST_CREATED',
      entityName: 'CabinHost',
      entityId: created.id,
      outcome: 'success',
      after: { name: created.name, linkedUserId: created.userId, city: created.city },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      slug: created.slug,
      name: created.name,
      shortDesc: created.shortDesc,
      description: created.description,
      city: created.city,
      department: created.department,
      logoUrl: created.logoUrl,
      userId: created.userId,
      userEmail: created.user.email,
      userName: created.user.profile
        ? `${created.user.profile.firstName} ${created.user.profile.lastName}`.trim()
        : created.user.email,
      taxId: created.taxId,
      contactEmail: created.contactEmail,
      contactPhone: created.contactPhone,
      contactWhatsapp: created.contactWhatsapp,
      exactAddress: created.exactAddress,
      isActive: created.isActive,
      cabinsCount: created._count.cabins,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateHost(
    id: string,
    input: UpdateCabinHostInput,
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

    const updated = await this.prisma.cabinHost.update({
      where: { id },
      data: {
        ...(input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.shortDesc !== undefined ? { shortDesc: input.shortDesc.trim() || null } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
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
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        _count: { select: { cabins: { where: { deletedAt: null } } } },
      },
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

    return {
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      shortDesc: updated.shortDesc,
      description: updated.description,
      city: updated.city,
      department: updated.department,
      logoUrl: updated.logoUrl,
      userId: updated.userId,
      userEmail: updated.user.email,
      userName: updated.user.profile
        ? `${updated.user.profile.firstName} ${updated.user.profile.lastName}`.trim()
        : updated.user.email,
      taxId: updated.taxId,
      contactEmail: updated.contactEmail,
      contactPhone: updated.contactPhone,
      contactWhatsapp: updated.contactWhatsapp,
      exactAddress: updated.exactAddress,
      isActive: updated.isActive,
      cabinsCount: updated._count.cabins,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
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
      host: { isActive: true, deletedAt: null },
    };

    if (query.city?.trim()) {
      where.city = { contains: query.city.trim() };
    }
    if (query.host?.trim()) {
      where.host = {
        isActive: true,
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
        host: { isActive: true, deletedAt: null },
      },
      include: {
        ...CABIN_INCLUDE,
        reviews: {
          where: { isPublic: true },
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

  async listBookings(actor: AuthenticatedUser): Promise<CabinBookingItem[]> {
    const canReadAll =
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_READ);
    const canReadHostBookings = actor.permissionSet.has(PERMISSIONS.CABINS_BOOKINGS_READ_OWN);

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
      const isHostOrAdmin = canReadAll || b.cabin.host.userId === actor.id;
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
    const created = await this.prisma.$transaction(async (tx) => {
      const booking = await tx.cabinBooking.findFirst({
        where: { id: input.bookingId, cabinId },
        include: { review: { select: { id: true } } },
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

      const review = await tx.cabinReview.create({
        data: {
          cabinId,
          bookingId: booking.id,
          userId: actor.id,
          rating: input.rating,
          comment: input.comment.trim(),
          isPublic: true,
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
        where: { cabinId, isPublic: true },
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

      return review;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'cabins',
      action: 'CABIN_REVIEW_CREATED',
      entityName: 'CabinReview',
      entityId: created.id,
      outcome: 'success',
      after: { cabinId, rating: created.rating },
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
    return {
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
