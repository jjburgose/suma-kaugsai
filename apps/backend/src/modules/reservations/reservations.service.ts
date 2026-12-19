import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CeremonyStatus,
  PaymentStatus,
  Prisma,
  ReservationStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  RESERVATION_CAPACITY_CONSUMING_STATUSES,
  VALID_RESERVATION_TRANSITIONS,
  type PaginatedResult,
  type ReservationDetail,
  type ReservationListItem,
  type ReservationStatus as SharedReservationStatus,
} from '@suma-kaugsai/shared-types';
import type {
  AttendanceInput,
  CancelReservationInput,
  CreateReservationInput,
  ReviewDecisionInput,
  TransitionReservationStatusInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';

interface LockedCeremonyRow {
  id: string;
  title: string;
  status: CeremonyStatus;
  max_capacity: number;
  price: Prisma.Decimal | string | number;
  currency: string;
  booking_open_at: Date;
  booking_close_at: Date;
}

export interface ListReservationsQuery {
  page: number;
  limit: number;
  status?: ReservationStatus;
  ceremonyId?: string;
  search?: string;
  scope?: 'mine' | 'all';
}

const ACTIVE_OR_WAITLIST_STATUSES: ReservationStatus[] = [
  ...(RESERVATION_CAPACITY_CONSUMING_STATUSES as ReservationStatus[]),
  ReservationStatus.borrador,
  ReservationStatus.lista_espera,
];

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async create(
    input: CreateReservationInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const now = new Date();

    const created = await this.prisma.$transaction(
      async (tx) => {
        // Bloqueo pesimista sobre la fila de la ceremonia para prevenir sobreventa bajo concurrencia
        const lockedRows = await tx.$queryRaw<LockedCeremonyRow[]>`
          SELECT id, title, status, max_capacity, price, currency, booking_open_at, booking_close_at
          FROM ceremonias
          WHERE id = ${input.ceremonyId} AND deleted_at IS NULL
          FOR UPDATE
        `;

        const ceremony = lockedRows[0];
        if (!ceremony) {
          throw new NotFoundException({
            code: 'RESOURCE_NOT_FOUND',
            message: 'Ceremonia no encontrada.',
          });
        }

        if (ceremony.status !== CeremonyStatus.publicada) {
          throw new ConflictException({
            code: 'CEREMONY_NOT_PUBLISHED',
            message: 'Esta ceremonia no está abierta para inscripciones.',
          });
        }

        const openAt = new Date(ceremony.booking_open_at);
        const closeAt = new Date(ceremony.booking_close_at);
        if (now < openAt || now > closeAt) {
          throw new ConflictException({
            code: 'BOOKING_WINDOW_CLOSED',
            message: 'La ventana de inscripción para esta ceremonia no se encuentra abierta.',
          });
        }

        // Prevenir reserva duplicada activa del mismo participante en la misma ceremonia
        const duplicate = await tx.reservation.findFirst({
          where: {
            ceremonyId: ceremony.id,
            userId: actor.id,
            deletedAt: null,
            status: { in: ACTIVE_OR_WAITLIST_STATUSES },
          },
          select: { id: true, code: true, status: true },
        });

        if (duplicate) {
          throw new ConflictException({
            code: 'DUPLICATE_RESERVATION',
            message: `Ya tienes una reserva activa (${duplicate.code}) para esta ceremonia.`,
          });
        }

        // Conteo atómico de cupos ocupados bajo el lock de ceremonia
        const occupiedCount = await tx.reservation.count({
          where: {
            ceremonyId: ceremony.id,
            deletedAt: null,
            status: { in: RESERVATION_CAPACITY_CONSUMING_STATUSES as ReservationStatus[] },
          },
        });

        const maxCapacity = Number(ceremony.max_capacity);
        let targetStatus: ReservationStatus = ReservationStatus.pendiente_revision;
        let waitlistPosition: number | null = null;

        if (occupiedCount >= maxCapacity) {
          if (!input.allowWaitlist) {
            throw new ConflictException({
              code: 'CAPACITY_EXCEEDED',
              message: 'No hay cupos disponibles para esta ceremonia.',
            });
          }

          const maxPos = await tx.reservation.aggregate({
            where: {
              ceremonyId: ceremony.id,
              deletedAt: null,
              status: ReservationStatus.lista_espera,
            },
            _max: { waitlistPosition: true },
          });
          targetStatus = ReservationStatus.lista_espera;
          waitlistPosition = (maxPos._max.waitlistPosition ?? 0) + 1;
        }

        // Validar y calcular servicios seleccionados/obligatorios bajo el mismo lock de ceremonia
        const activeCeremonyServices = await tx.ceremonyService.findMany({
          where: { ceremonyId: ceremony.id, isActive: true },
        });
        const serviceMap = new Map(activeCeremonyServices.map((s) => [s.id, s]));

        const requestedById = new Map<string, number>();
        for (const sel of input.selectedServices ?? []) {
          const prev = requestedById.get(sel.ceremonyServiceId) ?? 0;
          requestedById.set(sel.ceremonyServiceId, prev + sel.quantity);
        }

        // Incluir automáticamente servicios obligatorios o incluidos (precio 0)
        for (const srv of activeCeremonyServices) {
          if ((srv.isRequired || srv.isIncluded) && !requestedById.has(srv.id)) {
            requestedById.set(srv.id, 1);
          }
        }

        const resolvedServices: Array<{
          ceremonyServiceId: string;
          nameSnapshot: string;
          categorySnapshot: typeof activeCeremonyServices[number]['category'];
          quantity: number;
          unitPriceSnapshot: number;
          lineTotal: number;
        }> = [];

        for (const [serviceId, qty] of requestedById.entries()) {
          const srv = serviceMap.get(serviceId);
          if (!srv) {
            throw new BadRequestException({
              code: 'INVALID_CEREMONY_SERVICE',
              message: 'Uno de los servicios seleccionados no pertenece a esta ceremonia.',
            });
          }

          if (targetStatus !== ReservationStatus.lista_espera && srv.maxCapacity !== null) {
            const usedAgg = await tx.reservationService.aggregate({
              where: {
                ceremonyServiceId: srv.id,
                reservation: {
                  deletedAt: null,
                  status: { in: RESERVATION_CAPACITY_CONSUMING_STATUSES as ReservationStatus[] },
                },
              },
              _sum: { quantity: true },
            });
            const used = usedAgg._sum.quantity ?? 0;
            if (used + qty > srv.maxCapacity) {
              throw new ConflictException({
                code: 'SERVICE_CAPACITY_EXCEEDED',
                message: `No hay cupos suficientes para el servicio "${srv.name}" (disponible: ${Math.max(0, srv.maxCapacity - used)}).`,
              });
            }
          }

          const unitPrice = srv.isIncluded ? 0 : Number(srv.price);
          resolvedServices.push({
            ceremonyServiceId: srv.id,
            nameSnapshot: srv.name,
            categorySnapshot: srv.category,
            quantity: qty,
            unitPriceSnapshot: unitPrice,
            lineTotal: unitPrice * qty,
          });
        }

        const baseAmount = Number(ceremony.price);
        const servicesAmount = resolvedServices.reduce((acc, s) => acc + s.lineTotal, 0);
        const totalAmount = baseAmount + servicesAmount;

        const code = this.generateReservationCode(now);

        const reservation = await tx.reservation.create({
          data: {
            code,
            ceremonyId: ceremony.id,
            userId: actor.id,
            status: targetStatus,
            baseAmount: new Prisma.Decimal(baseAmount),
            servicesAmount: new Prisma.Decimal(servicesAmount),
            discountAmount: new Prisma.Decimal(0),
            amount: new Prisma.Decimal(totalAmount),
            currency: ceremony.currency,
            waitlistPosition,
            services: {
              create: resolvedServices.map((rs) => ({
                ceremonyServiceId: rs.ceremonyServiceId,
                nameSnapshot: rs.nameSnapshot,
                categorySnapshot: rs.categorySnapshot,
                quantity: rs.quantity,
                unitPriceSnapshot: new Prisma.Decimal(rs.unitPriceSnapshot),
                lineTotal: new Prisma.Decimal(rs.lineTotal),
              })),
            },
            history: {
              create: {
                previousStatus: null,
                newStatus: targetStatus,
                justification:
                  targetStatus === ReservationStatus.lista_espera
                    ? `Ingreso automático a lista de espera (posición #${waitlistPosition}).`
                    : 'Solicitud de reserva creada por el participante.',
                changedById: actor.id,
              },
            },
          },
          select: {
            id: true,
            code: true,
            status: true,
            waitlistPosition: true,
          },
        });

        return {
          reservation,
          ceremonyTitle: ceremony.title,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10000,
        timeout: 15000,
      },
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_CREATED',
      entityName: 'Reservation',
      entityId: created.reservation.id,
      outcome: 'success',
      after: {
        code: created.reservation.code,
        status: created.reservation.status,
        waitlistPosition: created.reservation.waitlistPosition,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    await this.notificationsService.sendFromTemplate({
      userId: actor.id,
      recipientEmail: actor.email,
      templateCode: 'RESERVATION_REQUESTED_EMAIL',
      eventType:
        created.reservation.status === ReservationStatus.lista_espera
          ? 'RESERVATION_WAITLISTED'
          : 'RESERVATION_REQUESTED',
      variables: {
        firstName: actor.profile?.firstName ?? 'Participante',
        reservationCode: created.reservation.code,
        ceremonyTitle: created.ceremonyTitle,
      },
    });

    return this.findByIdForActor(created.reservation.id, actor);
  }

  async listForActor(
    actor: AuthenticatedUser,
    query: ListReservationsQuery,
  ): Promise<PaginatedResult<ReservationListItem>> {
    const where: Prisma.ReservationWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.ceremonyId ? { ceremonyId: query.ceremonyId } : {}),
    };

    const isPersonalScope = query.scope === 'mine';
    const canReadAll = !isPersonalScope && actor.permissionSet.has(PERMISSIONS.RESERVATIONS_READ);
    const canReadAssigned =
      !isPersonalScope && actor.permissionSet.has(PERMISSIONS.RESERVATIONS_READ_ASSIGNED);

    if (!canReadAll) {
      if (canReadAssigned) {
        where.ceremony = {
          taitas: {
            some: {
              taita: {
                userId: actor.id,
                deletedAt: null,
              },
            },
          },
        };
      } else {
        where.userId = actor.id;
      }
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term } },
        { user: { email: { contains: term } } },
        { user: { profile: { firstName: { contains: term } } } },
        { user: { profile: { lastName: { contains: term } } } },
        { ceremony: { title: { contains: term } } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.reservation.count({ where }),
      this.prisma.reservation.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          code: true,
          ceremonyId: true,
          userId: true,
          status: true,
          baseAmount: true,
          servicesAmount: true,
          discountAmount: true,
          amount: true,
          currency: true,
          waitlistPosition: true,
          paymentDueAt: true,
          approvedAt: true,
          confirmedAt: true,
          cancelledAt: true,
          attendanceAt: true,
          createdAt: true,
          ceremony: {
            select: {
              title: true,
              slug: true,
              startAt: true,
              allowPartialPayment: true,
              minDepositPercent: true,
            },
          },
          payments: {
            where: { status: PaymentStatus.verificado },
            select: { amount: true },
          },
          user: {
            select: {
              email: true,
              profile: {
                select: { firstName: true, lastName: true },
              },
            },
          },
          // Solo verificamos existencia booleana; jamás cargamos ciphertext ni campos médicos
          healthScreening: {
            select: { id: true },
          },
        },
      }),
    ]);

    const items: ReservationListItem[] = rows.map((r) => {
      const amount = Number(r.amount);
      const baseAmount = Number(r.baseAmount) || amount;
      const servicesAmount = Number(r.servicesAmount);
      const discountAmount = Number(r.discountAmount);
      const paidAmount = r.payments.reduce((acc, p) => acc + Number(p.amount), 0);
      return {
        id: r.id,
        code: r.code,
        ceremonyId: r.ceremonyId,
        ceremonyTitle: r.ceremony.title,
        ceremonySlug: r.ceremony.slug,
        ceremonyStartAt: r.ceremony.startAt.toISOString(),
        userId: r.userId,
        participantName: r.user.profile
          ? `${r.user.profile.firstName} ${r.user.profile.lastName}`
          : r.user.email,
        participantEmail: r.user.email,
        status: r.status,
        baseAmount,
        servicesAmount,
        discountAmount,
        amount,
        paidAmount,
        balanceDue: Math.max(0, amount - paidAmount),
        allowPartialPayment: r.ceremony.allowPartialPayment,
        minDepositPercent: r.ceremony.minDepositPercent,
        currency: r.currency,
        waitlistPosition: r.waitlistPosition,
        paymentDueAt: r.paymentDueAt ? r.paymentDueAt.toISOString() : null,
        approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
        confirmedAt: r.confirmedAt ? r.confirmedAt.toISOString() : null,
        cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
        attendanceAt: r.attendanceAt ? r.attendanceAt.toISOString() : null,
        hasHealthScreening: Boolean(r.healthScreening),
        createdAt: r.createdAt.toISOString(),
      };
    });

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findByIdForActor(id: string, actor: AuthenticatedUser): Promise<ReservationDetail> {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        code: true,
        ceremonyId: true,
        userId: true,
        status: true,
        baseAmount: true,
        servicesAmount: true,
        discountAmount: true,
        amount: true,
        currency: true,
        waitlistPosition: true,
        paymentDueAt: true,
        approvedAt: true,
        confirmedAt: true,
        cancelledAt: true,
        cancellationNote: true,
        attendanceAt: true,
        createdAt: true,
        ceremony: {
          select: {
            title: true,
            slug: true,
            location: true,
            startAt: true,
            endAt: true,
            allowPartialPayment: true,
            minDepositPercent: true,
            taitas: {
              select: {
                taita: { select: { userId: true, deletedAt: true } },
              },
            },
          },
        },
        payments: {
          where: { status: PaymentStatus.verificado },
          select: { amount: true },
        },
        services: true,
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        healthScreening: { select: { id: true } },
        history: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            previousStatus: true,
            newStatus: true,
            justification: true,
            createdAt: true,
            changedBy: { select: { email: true } },
          },
        },
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.RESERVATIONS_READ);
    const isOwner = reservation.userId === actor.id;
    const isAssignedTaita =
      actor.permissionSet.has(PERMISSIONS.RESERVATIONS_READ_ASSIGNED) &&
      reservation.ceremony.taitas.some(
        (ct) => ct.taita.userId === actor.id && ct.taita.deletedAt === null,
      );

    if (!canReadAll && !isOwner && !isAssignedTaita) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'No tienes autorización para consultar esta reserva.',
      });
    }

    const amount = Number(reservation.amount);
    const baseAmount = Number(reservation.baseAmount) || amount;
    const servicesAmount = Number(reservation.servicesAmount);
    const discountAmount = Number(reservation.discountAmount);
    const paidAmount = reservation.payments.reduce((acc, p) => acc + Number(p.amount), 0);

    return {
      id: reservation.id,
      code: reservation.code,
      ceremonyId: reservation.ceremonyId,
      ceremonyTitle: reservation.ceremony.title,
      ceremonySlug: reservation.ceremony.slug,
      ceremonyLocation: reservation.ceremony.location,
      ceremonyStartAt: reservation.ceremony.startAt.toISOString(),
      ceremonyEndAt: reservation.ceremony.endAt.toISOString(),
      userId: reservation.userId,
      participantName: reservation.user.profile
        ? `${reservation.user.profile.firstName} ${reservation.user.profile.lastName}`
        : reservation.user.email,
      participantEmail: reservation.user.email,
      status: reservation.status,
      baseAmount,
      servicesAmount,
      discountAmount,
      amount,
      paidAmount,
      balanceDue: Math.max(0, amount - paidAmount),
      allowPartialPayment: reservation.ceremony.allowPartialPayment,
      minDepositPercent: reservation.ceremony.minDepositPercent,
      currency: reservation.currency,
      waitlistPosition: reservation.waitlistPosition,
      paymentDueAt: reservation.paymentDueAt ? reservation.paymentDueAt.toISOString() : null,
      approvedAt: reservation.approvedAt ? reservation.approvedAt.toISOString() : null,
      confirmedAt: reservation.confirmedAt ? reservation.confirmedAt.toISOString() : null,
      cancelledAt: reservation.cancelledAt ? reservation.cancelledAt.toISOString() : null,
      cancellationNote: reservation.cancellationNote,
      attendanceAt: reservation.attendanceAt ? reservation.attendanceAt.toISOString() : null,
      hasHealthScreening: Boolean(reservation.healthScreening),
      createdAt: reservation.createdAt.toISOString(),
      services: reservation.services.map((s) => ({
        id: s.id,
        ceremonyServiceId: s.ceremonyServiceId,
        nameSnapshot: s.nameSnapshot,
        categorySnapshot: s.categorySnapshot,
        quantity: s.quantity,
        unitPriceSnapshot: Number(s.unitPriceSnapshot),
        lineTotal: Number(s.lineTotal),
      })),
      history: reservation.history.map((h) => ({
        id: h.id,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        justification: h.justification,
        changedByEmail: h.changedBy.email,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  }

  async startReview(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.loadForOperation(id, actor, false);

    if (reservation.status !== ReservationStatus.pendiente_revision) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `Solo se puede iniciar revisión desde estado pendiente_revision (actual: ${reservation.status}).`,
      });
    }

    await this.prisma.$transaction([
      this.prisma.reservation.update({
        where: { id },
        data: { status: ReservationStatus.en_revision },
      }),
      this.prisma.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: ReservationStatus.pendiente_revision,
          newStatus: ReservationStatus.en_revision,
          justification: 'Revisión operativa iniciada.',
          changedById: actor.id,
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_REVIEW_STARTED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      before: { status: reservation.status },
      after: { status: ReservationStatus.en_revision },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  async approve(
    id: string,
    input: ReviewDecisionInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.loadForOperation(id, actor, true);

    if (
      reservation.status !== ReservationStatus.pendiente_revision &&
      reservation.status !== ReservationStatus.en_revision
    ) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `No se puede aprobar una reserva en estado ${reservation.status}.`,
      });
    }

    const windowSetting = await this.prisma.setting.findUnique({
      where: { key: 'reservations.payment_window_hours' },
      select: { value: true },
    });
    const configuredHours =
      input.paymentWindowHours ??
      (typeof windowSetting?.value === 'number' ? windowSetting.value : 48);

    const now = new Date();
    const paymentDueAt = new Date(now.getTime() + configuredHours * 60 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      let prev = reservation.status;

      if (prev === ReservationStatus.pendiente_revision) {
        await tx.reservationHistory.create({
          data: {
            reservationId: id,
            previousStatus: prev,
            newStatus: ReservationStatus.en_revision,
            justification: 'Revisión iniciada durante aprobación operativa.',
            changedById: actor.id,
          },
        });
        prev = ReservationStatus.en_revision;
      }

      await tx.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: prev,
          newStatus: ReservationStatus.aprobada,
          justification: input.justification,
          changedById: actor.id,
        },
      });

      await tx.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: ReservationStatus.aprobada,
          newStatus: ReservationStatus.pendiente_pago,
          justification: `Pago habilitado con plazo hasta ${paymentDueAt.toISOString()}.`,
          changedById: actor.id,
        },
      });

      await tx.reservation.update({
        where: { id },
        data: {
          status: ReservationStatus.pendiente_pago,
          approvedAt: now,
          paymentDueAt,
        },
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_APPROVED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      before: { status: reservation.status },
      after: {
        status: ReservationStatus.pendiente_pago,
        paymentDueAt: paymentDueAt.toISOString(),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    await this.notificationsService.sendFromTemplate({
      userId: reservation.userId,
      recipientEmail: reservation.user.email,
      templateCode: 'RESERVATION_APPROVED_EMAIL',
      eventType: 'RESERVATION_APPROVED',
      variables: {
        firstName: reservation.user.profile?.firstName ?? 'Participante',
        reservationCode: reservation.code,
        paymentDueAt: paymentDueAt.toLocaleString('es-CO'),
      },
    });

    return this.findByIdForActor(id, actor);
  }

  async reject(
    id: string,
    input: ReviewDecisionInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.loadForOperation(id, actor, true);

    if (
      reservation.status !== ReservationStatus.pendiente_revision &&
      reservation.status !== ReservationStatus.en_revision
    ) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `No se puede rechazar una reserva en estado ${reservation.status}.`,
      });
    }

    const promoted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ceremonias WHERE id = ${reservation.ceremonyId} FOR UPDATE`;

      await tx.reservation.update({
        where: { id },
        data: { status: ReservationStatus.rechazada },
      });

      await tx.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: reservation.status,
          newStatus: ReservationStatus.rechazada,
          justification: input.justification,
          changedById: actor.id,
        },
      });

      return this.promoteNextWaitlistEntry(tx, reservation.ceremonyId, actor.id);
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_REJECTED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      before: { status: reservation.status },
      after: {
        status: ReservationStatus.rechazada,
        promotedWaitlistReservationId: promoted?.id ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  async cancel(
    id: string,
    input: CancelReservationInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        code: true,
        ceremonyId: true,
        userId: true,
        status: true,
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    const canCancelAny = actor.permissionSet.has(PERMISSIONS.RESERVATIONS_CANCEL);
    const isOwner = reservation.userId === actor.id;
    if (!canCancelAny && !isOwner) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'No tienes autorización para cancelar esta reserva.',
      });
    }

    const allowedTargets = VALID_RESERVATION_TRANSITIONS[reservation.status as SharedReservationStatus];
    if (!allowedTargets.includes('cancelada')) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `No se puede cancelar una reserva en estado ${reservation.status}.`,
      });
    }

    const consumedCapacity = RESERVATION_CAPACITY_CONSUMING_STATUSES.includes(
      reservation.status as SharedReservationStatus,
    );

    const promoted = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM ceremonias WHERE id = ${reservation.ceremonyId} FOR UPDATE`;

      await tx.reservation.update({
        where: { id },
        data: {
          status: ReservationStatus.cancelada,
          cancelledAt: new Date(),
          cancellationNote: input.reason,
          waitlistPosition: null,
        },
      });

      await tx.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: reservation.status,
          newStatus: ReservationStatus.cancelada,
          justification: input.reason,
          changedById: actor.id,
        },
      });

      return consumedCapacity
        ? this.promoteNextWaitlistEntry(tx, reservation.ceremonyId, actor.id)
        : null;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_CANCELLED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      before: { status: reservation.status },
      after: {
        status: ReservationStatus.cancelada,
        promotedWaitlistReservationId: promoted?.id ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  async transitionStatus(
    id: string,
    input: TransitionReservationStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.loadForOperation(id, actor, true);
    const current = reservation.status as SharedReservationStatus;
    const next = input.status as SharedReservationStatus;

    const validNext = VALID_RESERVATION_TRANSITIONS[current] ?? [];
    if (!validNext.includes(next)) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: `Transición inválida de "${current}" a "${next}".`,
      });
    }

    // Invariante crítico: no puede pasar a confirmada sin estar aprobada (pendiente_pago) y tener pago verificado
    if (next === 'confirmada') {
      const verifiedSum = await this.prisma.payment.aggregate({
        where: {
          reservationId: id,
          status: PaymentStatus.verificado,
        },
        _sum: { amount: true },
      });

      const paidAmount = Number(verifiedSum._sum.amount ?? 0);
      const requiredAmount = Number(reservation.amount);

      if (!reservation.approvedAt || paidAmount < requiredAmount) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message:
            'Una reserva solo puede pasar a confirmada tras aprobación previa y pago verificado por el monto total.',
        });
      }
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.reservation.update({
        where: { id },
        data: {
          status: next as ReservationStatus,
          ...(next === 'confirmada' ? { confirmedAt: now } : {}),
          ...(next === 'cancelada' ? { cancelledAt: now } : {}),
          ...(next === 'asistio' || next === 'no_asistio' ? { attendanceAt: now } : {}),
        },
      }),
      this.prisma.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: reservation.status,
          newStatus: next as ReservationStatus,
          justification: input.justification || `Cambio de estado a ${next}.`,
          changedById: actor.id,
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_STATUS_UPDATED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      before: { status: current },
      after: { status: next },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  async markAttendance(
    id: string,
    input: AttendanceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<ReservationDetail> {
    const reservation = await this.loadForOperation(id, actor, false);

    if (reservation.status !== ReservationStatus.confirmada) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: 'Solo se puede registrar asistencia en reservas confirmadas.',
      });
    }

    const nextStatus = input.status as ReservationStatus;
    const now = new Date();

    await this.prisma.$transaction([
      this.prisma.reservation.update({
        where: { id },
        data: {
          status: nextStatus,
          attendanceAt: now,
        },
      }),
      this.prisma.reservationHistory.create({
        data: {
          reservationId: id,
          previousStatus: ReservationStatus.confirmada,
          newStatus: nextStatus,
          justification: input.notes || `Asistencia registrada: ${nextStatus}.`,
          changedById: actor.id,
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'reservations',
      action: 'RESERVATION_ATTENDANCE_RECORDED',
      entityName: 'Reservation',
      entityId: id,
      outcome: 'success',
      after: { status: nextStatus },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  private async loadForOperation(
    id: string,
    actor: AuthenticatedUser,
    requireAdminRead: boolean,
  ) {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        code: true,
        ceremonyId: true,
        userId: true,
        status: true,
        amount: true,
        approvedAt: true,
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true } },
          },
        },
        ceremony: {
          select: {
            taitas: {
              select: {
                taita: { select: { userId: true, deletedAt: true } },
              },
            },
          },
        },
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.RESERVATIONS_READ);
    if (!canReadAll && !requireAdminRead) {
      const isAssignedTaita = reservation.ceremony.taitas.some(
        (ct) => ct.taita.userId === actor.id && ct.taita.deletedAt === null,
      );
      if (!isAssignedTaita) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_POLICY',
          message: 'Solo puedes operar reservas de ceremonias a las que estés asignado.',
        });
      }
    }

    return reservation;
  }

  private async promoteNextWaitlistEntry(
    tx: Prisma.TransactionClient,
    ceremonyId: string,
    actorUserId: string,
  ): Promise<{ id: string; code: string } | null> {
    const nextInWaitlist = await tx.reservation.findFirst({
      where: {
        ceremonyId,
        deletedAt: null,
        status: ReservationStatus.lista_espera,
      },
      orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
      select: { id: true, code: true },
    });

    if (!nextInWaitlist) return null;

    await tx.reservation.update({
      where: { id: nextInWaitlist.id },
      data: {
        status: ReservationStatus.pendiente_revision,
        waitlistPosition: null,
      },
    });

    await tx.reservationHistory.create({
      data: {
        reservationId: nextInWaitlist.id,
        previousStatus: ReservationStatus.lista_espera,
        newStatus: ReservationStatus.pendiente_revision,
        justification: 'Promoción automática desde lista de espera al liberarse un cupo.',
        changedById: actorUserId,
      },
    });

    return nextInWaitlist;
  }

  private generateReservationCode(now: Date): string {
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `RES-${yyyy}${mm}${dd}-${rand}`;
  }
}
