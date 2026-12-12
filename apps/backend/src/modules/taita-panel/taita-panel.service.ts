import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ReservationStatus } from '@prisma/client';
import {
  RESERVATION_CAPACITY_CONSUMING_STATUSES,
  type TaitaObservationView,
  type TaitaPanelCeremonyItem,
  type TaitaPanelParticipantItem,
} from '@suma-kaugsai/shared-types';
import type { CreateTaitaObservationInput } from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

/**
 * Panel Privado del Taita con aislamiento estricto ABAC por asignación de ceremonia
 * y cifrado AES-256-GCM + AAD para observaciones privadas (`observaciones_taita`).
 */
@Injectable()
export class TaitaPanelService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: HealthCryptoService,
    private readonly auditService: AuditService,
  ) {}

  async listAssignedCeremonies(actor: AuthenticatedUser): Promise<TaitaPanelCeremonyItem[]> {
    const taita = await this.requireTaitaForActor(actor);

    const assignments = await this.prisma.ceremonyTaita.findMany({
      where: {
        taitaId: taita.id,
        ceremony: { deletedAt: null },
      },
      include: {
        ceremony: {
          include: {
            reservations: {
              where: { deletedAt: null },
              select: { status: true },
            },
          },
        },
      },
      orderBy: { ceremony: { startAt: 'desc' } },
    });

    return assignments.map((a) => {
      const c = a.ceremony;
      const occupiedSpots = c.reservations.filter((r) =>
        RESERVATION_CAPACITY_CONSUMING_STATUSES.includes(r.status),
      ).length;
      const confirmedCount = c.reservations.filter(
        (r) =>
          r.status === ReservationStatus.confirmada || r.status === ReservationStatus.asistio,
      ).length;

      return {
        id: c.id,
        slug: c.slug,
        title: c.title,
        startAt: c.startAt.toISOString(),
        endAt: c.endAt.toISOString(),
        location: c.location,
        status: c.status,
        maxCapacity: c.maxCapacity,
        occupiedSpots,
        isLead: a.isLead,
        reservationsCount: c.reservations.length,
        confirmedCount,
      };
    });
  }

  async listCeremonyParticipants(
    ceremonyId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TaitaPanelParticipantItem[]> {
    const taita = await this.requireTaitaForActor(actor);
    await this.assertTaitaAssignedToCeremony(taita.id, ceremonyId, actor.id, meta);

    const reservations = await this.prisma.reservation.findMany({
      where: {
        ceremonyId,
        deletedAt: null,
        status: { notIn: [ReservationStatus.cancelada, ReservationStatus.rechazada] },
      },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        healthScreening: { select: { id: true } },
        observations: {
          where: { taitaId: taita.id, deletedAt: null },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return reservations.map((r) => ({
      reservationId: r.id,
      reservationCode: r.code,
      status: r.status,
      participantName: r.user.profile
        ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
        : r.user.email,
      participantEmail: r.user.email,
      hasHealthScreening: Boolean(r.healthScreening),
      observationsCount: r.observations.length,
      attendanceAt: r.attendanceAt ? r.attendanceAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async listObservations(
    reservationId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TaitaObservationView[]> {
    const taita = await this.requireTaitaForActor(actor);
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, deletedAt: null },
      select: { id: true, ceremonyId: true },
    });
    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    await this.assertTaitaAssignedToCeremony(taita.id, reservation.ceremonyId, actor.id, meta);

    const rows = await this.prisma.taitaObservation.findMany({
      where: {
        reservationId,
        taitaId: taita.id,
        deletedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    const aad = this.buildAad(taita.id, reservationId);
    return rows.map((row) => {
      const decrypted = this.cryptoService.decryptJson<{ note: string }>(
        {
          encryptedPayload: row.encryptedNote,
          encryptedDek: row.encryptedDek,
          iv: row.iv,
          authTag: row.authTag,
          keyVersion: row.keyVersion,
        },
        aad,
      );

      return {
        id: row.id,
        reservationId: row.reservationId,
        taitaId: row.taitaId,
        taitaName: taita.publicName,
        note: decrypted.note,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });
  }

  async createObservation(
    reservationId: string,
    input: CreateTaitaObservationInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TaitaObservationView> {
    const taita = await this.requireTaitaForActor(actor);
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, deletedAt: null },
      select: { id: true, ceremonyId: true },
    });
    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    await this.assertTaitaAssignedToCeremony(taita.id, reservation.ceremonyId, actor.id, meta);

    const aad = this.buildAad(taita.id, reservationId);
    const envelope = this.cryptoService.encryptJson({ note: input.note.trim() }, aad);

    const created = await this.prisma.taitaObservation.create({
      data: {
        reservationId,
        taitaId: taita.id,
        encryptedNote: envelope.encryptedPayload,
        encryptedDek: envelope.encryptedDek,
        iv: envelope.iv,
        authTag: envelope.authTag,
        keyVersion: envelope.keyVersion,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'taita_panel',
      action: 'TAITA_OBSERVATION_CREATED',
      entityName: 'TaitaObservation',
      entityId: created.id,
      outcome: 'success',
      after: { reservationId, taitaId: taita.id, encrypted: true },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      reservationId: created.reservationId,
      taitaId: created.taitaId,
      taitaName: taita.publicName,
      note: input.note.trim(),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateObservation(
    observationId: string,
    input: CreateTaitaObservationInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TaitaObservationView> {
    const taita = await this.requireTaitaForActor(actor);
    const existing = await this.prisma.taitaObservation.findFirst({
      where: { id: observationId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Observación no encontrada.',
      });
    }

    if (existing.taitaId !== taita.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'Solo el Taita autor puede modificar su propia observación privada.',
      });
    }

    const aad = this.buildAad(taita.id, existing.reservationId);
    const envelope = this.cryptoService.encryptJson({ note: input.note.trim() }, aad);

    const updated = await this.prisma.taitaObservation.update({
      where: { id: observationId },
      data: {
        encryptedNote: envelope.encryptedPayload,
        encryptedDek: envelope.encryptedDek,
        iv: envelope.iv,
        authTag: envelope.authTag,
        keyVersion: envelope.keyVersion,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'taita_panel',
      action: 'TAITA_OBSERVATION_UPDATED',
      entityName: 'TaitaObservation',
      entityId: updated.id,
      outcome: 'success',
      after: { encrypted: true },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      reservationId: updated.reservationId,
      taitaId: updated.taitaId,
      taitaName: taita.publicName,
      note: input.note.trim(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  private async requireTaitaForActor(actor: AuthenticatedUser) {
    const taita = await this.prisma.taita.findFirst({
      where: { userId: actor.id, deletedAt: null },
      select: { id: true, publicName: true },
    });
    if (!taita) {
      throw new ForbiddenException({
        code: 'TAITA_PROFILE_REQUIRED',
        message: 'Tu usuario no tiene un perfil de Taita activo asociado.',
      });
    }
    return taita;
  }

  private async assertTaitaAssignedToCeremony(
    taitaId: string,
    ceremonyId: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<void> {
    const assignment = await this.prisma.ceremonyTaita.findUnique({
      where: { ceremonyId_taitaId: { ceremonyId, taitaId } },
      select: { ceremonyId: true },
    });

    if (!assignment) {
      await this.auditService.record({
        userId: actorUserId,
        module: 'taita_panel',
        action: 'TAITA_UNASSIGNED_CEREMONY_DENIED',
        entityName: 'Ceremony',
        entityId: ceremonyId,
        outcome: 'denied',
        after: { taitaId },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'No estás asignado a esta ceremonia; el acceso a sus participantes y notas está restringido.',
      });
    }
  }

  private buildAad(taitaId: string, reservationId: string): string {
    return `taita_obs:${taitaId}:${reservationId}`;
  }
}
