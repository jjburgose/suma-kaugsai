import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CeremonyServiceCategory,
  CeremonyStatus,
  Prisma,
  ReservationStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  RESERVATION_CAPACITY_CONSUMING_STATUSES,
  type CeremonyItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCeremonyInput,
  PublishCeremonyInput,
  UpdateCeremonyInput,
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

@Injectable()
export class CeremoniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPublic(): Promise<CeremonyItem[]> {
    const ceremonies = await this.prisma.ceremony.findMany({
      where: {
        status: CeremonyStatus.publicada,
        deletedAt: null,
      },
      orderBy: [{ isFeatured: 'desc' }, { startAt: 'asc' }],
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    return this.attachCapacityAndMap(ceremonies, true);
  }

  async findPublicBySlugOrId(slugOrId: string): Promise<CeremonyItem> {
    const where: Prisma.CeremonyWhereInput = UUID_REGEX.test(slugOrId)
      ? { id: slugOrId, status: CeremonyStatus.publicada, deletedAt: null }
      : { slug: slugOrId, status: CeremonyStatus.publicada, deletedAt: null };

    const ceremony = await this.prisma.ceremony.findFirst({
      where,
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    if (!ceremony) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ceremonia publicada no encontrada.',
      });
    }

    const [mapped] = await this.attachCapacityAndMap([ceremony], true);
    return mapped;
  }

  async listForActor(
    actor: AuthenticatedUser,
    statusFilter?: CeremonyStatus,
  ): Promise<CeremonyItem[]> {
    const canReadAll = actor.permissionSet.has(PERMISSIONS.CEREMONIES_READ);
    const where: Prisma.CeremonyWhereInput = {
      deletedAt: null,
      ...(statusFilter ? { status: statusFilter } : {}),
    };

    if (!canReadAll) {
      where.taitas = {
        some: {
          taita: {
            userId: actor.id,
            deletedAt: null,
          },
        },
      };
    }

    const ceremonies = await this.prisma.ceremony.findMany({
      where,
      orderBy: [{ startAt: 'desc' }],
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    return this.attachCapacityAndMap(ceremonies, false);
  }

  async findByIdForActor(id: string, actor: AuthenticatedUser): Promise<CeremonyItem> {
    const ceremony = await this.prisma.ceremony.findFirst({
      where: { id, deletedAt: null },
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    if (!ceremony) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ceremonia no encontrada.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.CEREMONIES_READ);
    if (!canReadAll) {
      const isAssigned = ceremony.taitas.some(
        (ct) => ct.taita.userId === actor.id && ct.taita.deletedAt === null,
      );
      if (!isAssigned) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_POLICY',
          message: 'Solo puedes consultar ceremonias en las que estés asignado como Taita.',
        });
      }
    }

    const [mapped] = await this.attachCapacityAndMap([ceremony], false);
    return mapped;
  }

  async create(
    input: CreateCeremonyInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<CeremonyItem> {
    const slug =
      input.slug?.trim() ||
      `${slugify(input.title)}-${Date.now().toString(36).slice(-4)}`;

    const existingSlug = await this.prisma.ceremony.findUnique({ where: { slug } });
    if (existingSlug) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_EXISTS',
        message: `El slug "${slug}" ya está en uso.`,
      });
    }

    const uniqueTaitaIds = Array.from(new Set(input.taitaIds));
    if (uniqueTaitaIds.length > 0) {
      const count = await this.prisma.taita.count({
        where: { id: { in: uniqueTaitaIds }, deletedAt: null },
      });
      if (count !== uniqueTaitaIds.length) {
        throw new BadRequestException({
          code: 'INVALID_TAITAS',
          message: 'Uno o más Taitas seleccionados no existen.',
        });
      }
    }

    if (input.malocaId) {
      const maloca = await this.prisma.maloca.findFirst({
        where: { id: input.malocaId, deletedAt: null, isActive: true },
        select: { id: true },
      });
      if (!maloca) {
        throw new BadRequestException({
          code: 'INVALID_MALOCA',
          message:
            'La Maloca seleccionada está inactiva o eliminada. Elige una Maloca activa para la ceremonia.',
        });
      }
    }

    const created = await this.prisma.ceremony.create({
      data: {
        slug,
        title: input.title,
        summary: input.summary || null,
        description: input.description,
        coverImageUrl: input.coverImageUrl || null,
        startAt: new Date(input.startAt),
        endAt: new Date(input.endAt),
        durationHours: input.durationHours,
        location: input.location,
        locationDetails: input.locationDetails || null,
        malocaId: input.malocaId ?? null,
        maxCapacity: input.maxCapacity,
        price: input.price,
        currency: input.currency || 'COP',
        requirements: input.requirements || null,
        preparationInfo: input.preparationInfo || null,
        conditions: input.conditions || null,
        bookingOpenAt: new Date(input.bookingOpenAt),
        bookingCloseAt: new Date(input.bookingCloseAt),
        allowPartialPayment: input.allowPartialPayment,
        minDepositPercent: input.allowPartialPayment ? input.minDepositPercent : 100,
        status: CeremonyStatus.borrador,
        isFeatured: input.isFeatured,
        taitas: {
          create: uniqueTaitaIds.map((taitaId) => ({
            taitaId,
            isLead: input.leadTaitaId ? input.leadTaitaId === taitaId : false,
          })),
        },
        services: {
          create: (input.services ?? []).map((srv, idx) => ({
            catalogId: srv.catalogId ?? null,
            name: srv.name,
            category: srv.category as CeremonyServiceCategory,
            description: srv.description || null,
            price: srv.isIncluded ? 0 : srv.price,
            isIncluded: srv.isIncluded,
            isRequired: srv.isRequired,
            maxCapacity: srv.maxCapacity ?? null,
            sortOrder: srv.sortOrder ?? idx,
            isActive: srv.isActive ?? true,
          })),
        },
      },
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'ceremonies',
      action: 'CEREMONY_CREATED',
      entityName: 'Ceremony',
      entityId: created.id,
      outcome: 'success',
      after: {
        title: created.title,
        maxCapacity: created.maxCapacity,
        status: created.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const [mapped] = await this.attachCapacityAndMap([created], false);
    return mapped;
  }

  async update(
    id: string,
    input: UpdateCeremonyInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<CeremonyItem> {
    const existing = await this.prisma.ceremony.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ceremonia no encontrada.',
      });
    }

    const nextStart = input.startAt ? new Date(input.startAt) : existing.startAt;
    const nextEnd = input.endAt ? new Date(input.endAt) : existing.endAt;
    if (nextEnd <= nextStart) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'La fecha de finalización debe ser posterior al inicio.',
      });
    }

    let uniqueTaitaIds: string[] | undefined;
    if (input.taitaIds) {
      uniqueTaitaIds = Array.from(new Set(input.taitaIds));
      if (uniqueTaitaIds.length > 0) {
        const count = await this.prisma.taita.count({
          where: { id: { in: uniqueTaitaIds }, deletedAt: null },
        });
        if (count !== uniqueTaitaIds.length) {
          throw new BadRequestException({
            code: 'INVALID_TAITAS',
            message: 'Uno o más Taitas seleccionados no existen.',
          });
        }
      }
    }

    if (input.malocaId && input.malocaId !== existing.malocaId) {
      const maloca = await this.prisma.maloca.findFirst({
        where: { id: input.malocaId, deletedAt: null, isActive: true },
        select: { id: true },
      });
      if (!maloca) {
        throw new BadRequestException({
          code: 'INVALID_MALOCA',
          message:
            'La Maloca seleccionada está inactiva o eliminada. Elige una Maloca activa para reasignar la ceremonia.',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (uniqueTaitaIds) {
        await tx.ceremonyTaita.deleteMany({ where: { ceremonyId: id } });
        if (uniqueTaitaIds.length > 0) {
          await tx.ceremonyTaita.createMany({
            data: uniqueTaitaIds.map((taitaId) => ({
              ceremonyId: id,
              taitaId,
              isLead: input.leadTaitaId ? input.leadTaitaId === taitaId : false,
            })),
          });
        }
      }

      if (input.services) {
        const existingServices = await tx.ceremonyService.findMany({
          where: { ceremonyId: id },
          include: { _count: { select: { reservationServices: true } } },
        });
        for (const srv of existingServices) {
          if (srv._count.reservationServices === 0) {
            await tx.ceremonyService.delete({ where: { id: srv.id } });
          } else {
            await tx.ceremonyService.update({
              where: { id: srv.id },
              data: { isActive: false },
            });
          }
        }
        if (input.services.length > 0) {
          await tx.ceremonyService.createMany({
            data: input.services.map((srv, idx) => ({
              ceremonyId: id,
              catalogId: srv.catalogId ?? null,
              name: srv.name,
              category: srv.category as CeremonyServiceCategory,
              description: srv.description || null,
              price: srv.isIncluded ? 0 : srv.price,
              isIncluded: srv.isIncluded,
              isRequired: srv.isRequired,
              maxCapacity: srv.maxCapacity ?? null,
              sortOrder: srv.sortOrder ?? idx,
              isActive: srv.isActive ?? true,
            })),
          });
        }
      }

      return tx.ceremony.update({
        where: { id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.summary !== undefined ? { summary: input.summary || null } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.coverImageUrl !== undefined
            ? { coverImageUrl: input.coverImageUrl || null }
            : {}),
          ...(input.startAt !== undefined ? { startAt: new Date(input.startAt) } : {}),
          ...(input.endAt !== undefined ? { endAt: new Date(input.endAt) } : {}),
          ...(input.durationHours !== undefined ? { durationHours: input.durationHours } : {}),
          ...(input.location !== undefined ? { location: input.location } : {}),
          ...(input.locationDetails !== undefined
            ? { locationDetails: input.locationDetails || null }
            : {}),
          ...(input.malocaId !== undefined ? { malocaId: input.malocaId ?? null } : {}),
          ...(input.maxCapacity !== undefined ? { maxCapacity: input.maxCapacity } : {}),
          ...(input.price !== undefined ? { price: input.price } : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
          ...(input.requirements !== undefined ? { requirements: input.requirements || null } : {}),
          ...(input.preparationInfo !== undefined
            ? { preparationInfo: input.preparationInfo || null }
            : {}),
          ...(input.conditions !== undefined ? { conditions: input.conditions || null } : {}),
          ...(input.bookingOpenAt !== undefined
            ? { bookingOpenAt: new Date(input.bookingOpenAt) }
            : {}),
          ...(input.bookingCloseAt !== undefined
            ? { bookingCloseAt: new Date(input.bookingCloseAt) }
            : {}),
          ...(input.allowPartialPayment !== undefined
            ? { allowPartialPayment: input.allowPartialPayment }
            : {}),
          ...(input.minDepositPercent !== undefined
            ? { minDepositPercent: input.minDepositPercent }
            : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
        },
        include: {
          maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
          services: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          },
          taitas: {
            include: {
              taita: {
                include: {
                  user: { select: { profile: { select: { avatarUrl: true } } } },
                },
              },
            },
          },
        },
      });
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'ceremonies',
      action: 'CEREMONY_UPDATED',
      entityName: 'Ceremony',
      entityId: id,
      outcome: 'success',
      after: { title: updated.title, maxCapacity: updated.maxCapacity },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const [mapped] = await this.attachCapacityAndMap([updated], false);
    return mapped;
  }

  async publishStatus(
    id: string,
    input: PublishCeremonyInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<CeremonyItem> {
    const existing = await this.prisma.ceremony.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ceremonia no encontrada.',
      });
    }

    if (input.status === 'publicada') {
      if (!existing.title || !existing.description || !existing.location || existing.maxCapacity < 1) {
        throw new BadRequestException({
          code: 'CEREMONY_INCOMPLETE',
          message: 'La ceremonia requiere título, descripción, ubicación y cupo válido antes de publicarse.',
        });
      }
    }

    const updated = await this.prisma.ceremony.update({
      where: { id },
      data: { status: input.status as CeremonyStatus },
      include: {
        maloca: {
          include: {
            taita: { select: { id: true, publicName: true, deletedAt: true } },
          },
        },
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        },
        taitas: {
          include: {
            taita: {
              include: {
                user: { select: { profile: { select: { avatarUrl: true } } } },
              },
            },
          },
        },
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'ceremonies',
      action: 'CEREMONY_STATUS_CHANGED',
      entityName: 'Ceremony',
      entityId: id,
      outcome: 'success',
      before: { status: existing.status },
      after: { status: updated.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const [mapped] = await this.attachCapacityAndMap([updated], false);
    return mapped;
  }

  async softDelete(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.ceremony.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ceremonia no encontrada.',
      });
    }

    const confirmedCount = await this.prisma.reservation.count({
      where: {
        ceremonyId: id,
        status: ReservationStatus.confirmada,
        deletedAt: null,
      },
    });
    if (confirmedCount > 0) {
      throw new ConflictException({
        code: 'CEREMONY_HAS_CONFIRMED_RESERVATIONS',
        message: 'No se puede archivar una ceremonia que tiene reservas confirmadas.',
      });
    }

    await this.prisma.ceremony.update({
      where: { id },
      data: {
        status: CeremonyStatus.archivada,
        deletedAt: new Date(),
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'ceremonies',
      action: 'CEREMONY_DELETED',
      entityName: 'Ceremony',
      entityId: id,
      outcome: 'success',
      before: { title: existing.title, status: existing.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Ceremonia archivada correctamente.' };
  }

  private async attachCapacityAndMap(
    ceremonies: Array<{
      id: string;
      slug: string;
      title: string;
      summary: string | null;
      description: string;
      coverImageUrl: string | null;
      startAt: Date;
      endAt: Date;
      durationHours: number;
      location: string;
      locationDetails: string | null;
      malocaId: string | null;
      maloca?: {
        id: string;
        slug: string;
        name: string;
        location: string;
        addressDetails: string | null;
        maxCapacity: number;
        amenities: string | null;
        coverImageUrl: string | null;
        galleryUrls: Prisma.JsonValue | null;
        mapUrl: string | null;
        taitaId: string | null;
        taita?: { id: string; publicName: string; deletedAt: Date | null } | null;
        lineageOrCabildo: string | null;
        deletedAt: Date | null;
      } | null;
      maxCapacity: number;
      price: Prisma.Decimal;
      currency: string;
      requirements: string | null;
      preparationInfo: string | null;
      conditions: string | null;
      bookingOpenAt: Date;
      bookingCloseAt: Date;
      allowPartialPayment: boolean;
      minDepositPercent: number;
      status: CeremonyStatus;
      isFeatured: boolean;
      createdAt: Date;
      updatedAt: Date;
      services: Array<{
        id: string;
        catalogId: string | null;
        name: string;
        category: CeremonyServiceCategory;
        description: string | null;
        price: Prisma.Decimal;
        isIncluded: boolean;
        isRequired: boolean;
        maxCapacity: number | null;
        sortOrder: number;
        isActive: boolean;
      }>;
      taitas: Array<{
        isLead: boolean;
        taita: {
          id: string;
          publicName: string;
          slug: string;
          photoUrl: string | null;
          lineage: string | null;
          lineageConsent: boolean;
          deletedAt: Date | null;
          user?: { profile?: { avatarUrl: string | null } | null } | null;
        };
      }>;
    }>,
    publicMode: boolean,
  ): Promise<CeremonyItem[]> {
    if (ceremonies.length === 0) return [];
    const ids = ceremonies.map((c) => c.id);

    const allServiceIds = ceremonies.flatMap((c) => c.services.map((s) => s.id));

    const [occupiedGroups, waitlistGroups, serviceUsageGroups] = await Promise.all([
      this.prisma.reservation.groupBy({
        by: ['ceremonyId'],
        where: {
          ceremonyId: { in: ids },
          deletedAt: null,
          status: { in: RESERVATION_CAPACITY_CONSUMING_STATUSES as ReservationStatus[] },
        },
        _count: { _all: true },
      }),
      this.prisma.reservation.groupBy({
        by: ['ceremonyId'],
        where: {
          ceremonyId: { in: ids },
          deletedAt: null,
          status: ReservationStatus.lista_espera,
        },
        _count: { _all: true },
      }),
      allServiceIds.length > 0
        ? this.prisma.reservationService.groupBy({
            by: ['ceremonyServiceId'],
            where: {
              ceremonyServiceId: { in: allServiceIds },
              reservation: {
                deletedAt: null,
                status: { in: RESERVATION_CAPACITY_CONSUMING_STATUSES as ReservationStatus[] },
              },
            },
            _sum: { quantity: true },
          })
        : Promise.resolve([]),
    ]);

    const occupiedMap = new Map(occupiedGroups.map((g) => [g.ceremonyId, g._count._all]));
    const waitlistMap = new Map(waitlistGroups.map((g) => [g.ceremonyId, g._count._all]));
    const serviceUsedMap = new Map(
      serviceUsageGroups.map((g) => [g.ceremonyServiceId, g._sum.quantity ?? 0]),
    );

    return ceremonies.map((c) => {
      const occupiedSpots = occupiedMap.get(c.id) ?? 0;
      const availableSpots = Math.max(0, c.maxCapacity - occupiedSpots);
      const waitlistCount = waitlistMap.get(c.id) ?? 0;

      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        summary: c.summary,
        description: c.description,
        coverImageUrl: c.coverImageUrl,
        startAt: c.startAt.toISOString(),
        endAt: c.endAt.toISOString(),
        durationHours: c.durationHours,
        location: c.location,
        locationDetails: c.locationDetails,
        malocaId: c.malocaId,
        maloca:
          c.maloca && c.maloca.deletedAt === null
            ? {
                id: c.maloca.id,
                slug: c.maloca.slug,
                name: c.maloca.name,
                location: c.maloca.location,
                addressDetails: c.maloca.addressDetails,
                maxCapacity: c.maloca.maxCapacity,
                amenities: c.maloca.amenities,
                coverImageUrl: c.maloca.coverImageUrl,
                galleryUrls: Array.isArray(c.maloca.galleryUrls)
                  ? c.maloca.galleryUrls.filter(
                      (u): u is string => typeof u === 'string' && u.trim().length > 0,
                    )
                  : [],
                mapUrl: c.maloca.mapUrl,
                taitaId:
                  c.maloca.taita && c.maloca.taita.deletedAt === null ? c.maloca.taita.id : null,
                taitaName:
                  c.maloca.taita && c.maloca.taita.deletedAt === null
                    ? c.maloca.taita.publicName
                    : null,
                lineageOrCabildo: c.maloca.lineageOrCabildo,
              }
            : null,
        maxCapacity: c.maxCapacity,
        occupiedSpots,
        availableSpots,
        waitlistCount,
        price: Number(c.price),
        currency: c.currency,
        requirements: c.requirements,
        preparationInfo: c.preparationInfo,
        conditions: c.conditions,
        bookingOpenAt: c.bookingOpenAt.toISOString(),
        bookingCloseAt: c.bookingCloseAt.toISOString(),
        allowPartialPayment: c.allowPartialPayment,
        minDepositPercent: c.minDepositPercent,
        status: c.status,
        isFeatured: c.isFeatured,
        services: c.services.map((s) => {
          const used = serviceUsedMap.get(s.id) ?? 0;
          return {
            id: s.id,
            catalogId: s.catalogId,
            name: s.name,
            category: s.category,
            description: s.description,
            price: Number(s.price),
            isIncluded: s.isIncluded,
            isRequired: s.isRequired,
            maxCapacity: s.maxCapacity,
            occupiedSpots: used,
            availableSpots: s.maxCapacity !== null ? Math.max(0, s.maxCapacity - used) : null,
            sortOrder: s.sortOrder,
            isActive: s.isActive,
          };
        }),
        taitas: c.taitas
          .filter((ct) => ct.taita.deletedAt === null)
          .map((ct) => ({
            taitaId: ct.taita.id,
            publicName: ct.taita.publicName,
            slug: ct.taita.slug,
            photoUrl: ct.taita.photoUrl ?? ct.taita.user?.profile?.avatarUrl ?? null,
            isLead: ct.isLead,
            lineage:
              !publicMode || ct.taita.lineageConsent ? ct.taita.lineage : null,
          })),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      };
    });
  }
}
