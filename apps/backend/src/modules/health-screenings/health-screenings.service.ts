import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConsentType, HealthRiskFlag, ReservationStatus } from '@prisma/client';
import {
  PERMISSIONS,
  ROLE_CODES,
  type HealthScreeningDecryptedResponse,
  type HealthScreeningMeta,
  type HealthScreeningPayload,
  type SensitiveAccessLogItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateHealthScreeningInput,
  UpdateHealthScreeningReviewInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

const NON_MEDICAL_NOTICE =
  'Aviso importante: este tamizaje confidencial es un filtro de seguridad de participación y NO constituye acto médico, diagnóstico ni tratamiento terapéutico. Ante cualquier condición o alerta de salud, consulta con un profesional médico calificado.';

const REVIEWABLE_RESERVATION_STATUSES = new Set<ReservationStatus>([
  ReservationStatus.pendiente_revision,
  ReservationStatus.en_revision,
  ReservationStatus.aprobada,
  ReservationStatus.pendiente_pago,
  ReservationStatus.confirmada,
  ReservationStatus.asistio,
]);

@Injectable()
export class HealthScreeningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly healthCrypto: HealthCryptoService,
    private readonly auditService: AuditService,
  ) {}

  async create(
    input: CreateHealthScreeningInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<HealthScreeningMeta> {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: input.reservationId, deletedAt: null },
      select: {
        id: true,
        userId: true,
        healthScreening: { select: { id: true } },
      },
    });

    if (!reservation) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Reserva no encontrada.',
      });
    }

    if (reservation.userId !== actor.id) {
      await this.auditService.record({
        userId: actor.id,
        module: 'health_screenings',
        action: 'CREATE_DENIED_OWNERSHIP',
        entityName: 'Reservation',
        entityId: reservation.id,
        outcome: 'denied',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'Solo puedes registrar el tamizaje de salud sobre tus propias reservas.',
      });
    }

    if (reservation.healthScreening) {
      throw new ConflictException({
        code: 'HEALTH_SCREENING_ALREADY_EXISTS',
        message: 'Ya existe un tamizaje confidencial registrado para esta reserva.',
      });
    }

    const [consentVersionSetting, retentionSetting] = await Promise.all([
      this.prisma.setting.findUnique({
        where: { key: 'health_screening.consent_version' },
        select: { value: true },
      }),
      this.prisma.setting.findUnique({
        where: { key: 'health_screening.retention_days' },
        select: { value: true },
      }),
    ]);

    const consentVersion =
      typeof consentVersionSetting?.value === 'string' ? consentVersionSetting.value : '1.0';
    const retentionDays =
      typeof retentionSetting?.value === 'number' ? retentionSetting.value : 365;

    const documentHash = crypto
      .createHash('sha256')
      .update(`SUMA_KAUGSAI_TAMIZAJE_SALUD_LEY_1581_V${consentVersion}:${NON_MEDICAL_NOTICE}`)
      .digest('hex');

    const payload: HealthScreeningPayload = {
      medicalHistory: input.medicalHistory,
      allergies: input.allergies,
      medications: input.medications,
      conditions: input.conditions,
      safetyFactors: input.safetyFactors,
      emergencyContactName: input.emergencyContactName,
      emergencyContactPhone: input.emergencyContactPhone,
      voluntaryNotes: input.voluntaryNotes || undefined,
    };

    const aadContext = this.buildAadContext(reservation.id, actor.id);
    const envelope = this.healthCrypto.encryptJson(
      payload as unknown as Record<string, unknown>,
      aadContext,
    );

    const retentionUntil = new Date(Date.now() + retentionDays * 24 * 60 * 60 * 1000);

    const created = await this.prisma.$transaction(async (tx) => {
      const consent = await tx.consent.create({
        data: {
          userId: actor.id,
          type: ConsentType.tamizaje_salud,
          version: consentVersion,
          documentHash,
          accepted: true,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      const screening = await tx.healthScreening.create({
        data: {
          reservationId: reservation.id,
          userId: actor.id,
          consentId: consent.id,
          encryptedPayload: envelope.encryptedPayload,
          encryptedDek: envelope.encryptedDek,
          iv: envelope.iv,
          authTag: envelope.authTag,
          keyVersion: envelope.keyVersion,
          riskFlag: HealthRiskFlag.pendiente,
          retentionUntil,
        },
        include: { consent: true },
      });

      await tx.sensitiveDataAccess.create({
        data: {
          healthScreeningId: screening.id,
          userId: actor.id,
          action: 'CREATE',
          granted: true,
          reason: 'Registro voluntario del participante con consentimiento informado',
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      return screening;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'health_screenings',
      action: 'HEALTH_SCREENING_CREATED',
      entityName: 'HealthScreening',
      entityId: created.id,
      outcome: 'success',
      after: {
        reservationId: created.reservationId,
        consentVersion,
        keyVersion: created.keyVersion,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapMeta(created);
  }

  /**
   * Consulta descifrada bajo evaluación estricta de HealthScreeningAccessPolicy (ABAC)
   * y registro obligatorio (éxito o denegación) en `accesos_datos_sensibles`.
   */
  async readByReservationId(
    reservationId: string,
    actor: AuthenticatedUser,
    reason: string | undefined,
    meta: RequestMeta,
  ): Promise<HealthScreeningDecryptedResponse> {
    const screening = await this.prisma.healthScreening.findFirst({
      where: { reservationId, deletedAt: null },
      include: {
        consent: true,
        reservation: {
          select: {
            id: true,
            status: true,
            ceremonyId: true,
            ceremony: {
              select: {
                startAt: true,
                endAt: true,
                taitas: {
                  select: {
                    taita: { select: { userId: true, deletedAt: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!screening) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'No existe un tamizaje de salud asociado a esta reserva.',
      });
    }

    const decision = await this.evaluateAccessPolicy(screening, actor);

    // Registro obligatorio en accesos_datos_sensibles tanto para accesos autorizados como denegados
    await this.prisma.sensitiveDataAccess.create({
      data: {
        healthScreeningId: screening.id,
        userId: actor.id,
        action: 'READ',
        granted: decision.granted,
        reason: decision.granted
          ? reason?.trim() || decision.defaultReason
          : decision.denyReason,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
      },
    });

    if (!decision.granted) {
      await this.auditService.record({
        userId: actor.id,
        module: 'health_screenings',
        action: 'SENSITIVE_ACCESS_DENIED',
        entityName: 'HealthScreening',
        entityId: screening.id,
        outcome: 'denied',
        after: { reason: decision.denyReason },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: decision.denyReason,
      });
    }

    let decryptedPayload: HealthScreeningPayload | null = null;
    if (
      !screening.purgedAt &&
      screening.encryptedPayload &&
      screening.encryptedDek &&
      screening.iv &&
      screening.authTag
    ) {
      const aadContext = this.buildAadContext(screening.reservationId, screening.userId);
      decryptedPayload = this.healthCrypto.decryptJson<HealthScreeningPayload>(
        {
          encryptedPayload: screening.encryptedPayload,
          encryptedDek: screening.encryptedDek,
          iv: screening.iv,
          authTag: screening.authTag,
          keyVersion: screening.keyVersion,
        },
        aadContext,
      );
    }

    return {
      ...this.mapMeta(screening),
      payload: decryptedPayload,
      nonMedicalNotice: NON_MEDICAL_NOTICE,
      accessAudited: true,
    };
  }

  async updateReview(
    id: string,
    input: UpdateHealthScreeningReviewInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<HealthScreeningMeta> {
    const screening = await this.prisma.healthScreening.findFirst({
      where: { id, deletedAt: null },
      include: { consent: true },
    });

    if (!screening) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tamizaje de salud no encontrado.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.healthScreening.update({
        where: { id },
        data: { riskFlag: input.riskFlag as HealthRiskFlag },
        include: { consent: true },
      });

      await tx.sensitiveDataAccess.create({
        data: {
          healthScreeningId: id,
          userId: actor.id,
          action: 'UPDATE_REVIEW',
          granted: true,
          reason: input.reason || `Actualización de indicador de riesgo a ${input.riskFlag}`,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      return next;
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'health_screenings',
      action: 'HEALTH_SCREENING_REVIEW_UPDATED',
      entityName: 'HealthScreening',
      entityId: id,
      outcome: 'success',
      before: { riskFlag: screening.riskFlag },
      after: { riskFlag: updated.riskFlag },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapMeta(updated);
  }

  async revokeConsent(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string; purgedAt: string }> {
    const screening = await this.prisma.healthScreening.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, consentId: true, purgedAt: true },
    });

    if (!screening) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Tamizaje de salud no encontrado.',
      });
    }

    const isOwner = screening.userId === actor.id;
    const canManageRetention = actor.permissionSet.has(
      PERMISSIONS.HEALTH_SCREENINGS_MANAGE_RETENTION,
    );

    if (!isOwner && !canManageRetention) {
      await this.prisma.sensitiveDataAccess.create({
        data: {
          healthScreeningId: id,
          userId: actor.id,
          action: 'REVOKE_CONSENT',
          granted: false,
          reason: 'Intento no autorizado de revocación de consentimiento.',
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'No tienes autorización para revocar este consentimiento.',
      });
    }

    const now = new Date();

    // Crypto-shredding: elimina payload cifrado y DEK manteniendo trazabilidad legal del consentimiento
    await this.prisma.$transaction([
      this.prisma.consent.update({
        where: { id: screening.consentId },
        data: {
          accepted: false,
          revokedAt: now,
        },
      }),
      this.prisma.healthScreening.update({
        where: { id },
        data: {
          encryptedPayload: null,
          encryptedDek: null,
          iv: null,
          authTag: null,
          purgedAt: now,
        },
      }),
      this.prisma.sensitiveDataAccess.create({
        data: {
          healthScreeningId: id,
          userId: actor.id,
          action: 'REVOKE_CONSENT',
          granted: true,
          reason: 'Revocación de consentimiento y purga criptográfica (Ley 1581).',
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      }),
    ]);

    await this.auditService.record({
      userId: actor.id,
      module: 'health_screenings',
      action: 'HEALTH_CONSENT_REVOKED',
      entityName: 'HealthScreening',
      entityId: id,
      outcome: 'success',
      after: { purgedAt: now.toISOString() },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      message:
        'Consentimiento revocado y contenido médico purgado criptográficamente conforme a la Ley 1581.',
      purgedAt: now.toISOString(),
    };
  }

  async listAccessLogs(healthScreeningId: string): Promise<SensitiveAccessLogItem[]> {
    const rows = await this.prisma.sensitiveDataAccess.findMany({
      where: { healthScreeningId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { email: true } },
      },
    });

    return rows.map((row) => ({
      id: row.id,
      healthScreeningId: row.healthScreeningId,
      userId: row.userId,
      actorEmail: row.user.email,
      action: row.action,
      granted: row.granted,
      reason: row.reason,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  private async evaluateAccessPolicy(
    screening: {
      userId: string;
      reservation: {
        status: ReservationStatus;
        ceremony: {
          startAt: Date;
          endAt: Date;
          taitas: Array<{ taita: { userId: string; deletedAt: Date | null } }>;
        };
      };
    },
    actor: AuthenticatedUser,
  ): Promise<
    | { granted: true; defaultReason: string }
    | { granted: false; denyReason: string }
  > {
    const roleCodes = new Set(actor.roles.map((r) => r.code));
    const isSuperAdmin = roleCodes.has(ROLE_CODES.SUPER_ADMIN);

    // 1. Bloqueo explícito de defensa en profundidad para Colaboradores / personal de tienda
    if (roleCodes.has(ROLE_CODES.COLLABORATOR) && !isSuperAdmin) {
      return {
        granted: false,
        denyReason:
          'El personal colaborador o de tienda tiene estrictamente prohibido el acceso a tamizajes de salud.',
      };
    }

    // 2. Acceso global autorizado (Superadmin / Admin con permiso explícito)
    if (actor.permissionSet.has(PERMISSIONS.HEALTH_SCREENINGS_READ_ALL)) {
      return {
        granted: true,
        defaultReason: 'Consulta administrativa autorizada de seguridad.',
      };
    }

    // 3. Propietario del tamizaje (Participante)
    if (
      actor.permissionSet.has(PERMISSIONS.HEALTH_SCREENINGS_READ_OWN) &&
      screening.userId === actor.id
    ) {
      return {
        granted: true,
        defaultReason: 'Consulta de tamizaje propio por el titular de los datos.',
      };
    }

    // 4. Taita asignado a la ceremonia dentro de la ventana temporal autorizada
    if (actor.permissionSet.has(PERMISSIONS.HEALTH_SCREENINGS_READ_ASSIGNED)) {
      const isAssignedTaita = screening.reservation.ceremony.taitas.some(
        (ct) => ct.taita.userId === actor.id && ct.taita.deletedAt === null,
      );

      if (!isAssignedTaita) {
        return {
          granted: false,
          denyReason:
            'Acceso denegado: no estás asignado como Taita en la ceremonia de esta reserva.',
        };
      }

      if (!REVIEWABLE_RESERVATION_STATUSES.has(screening.reservation.status)) {
        return {
          granted: false,
          denyReason: `Acceso denegado: la reserva en estado "${screening.reservation.status}" no permite consulta de tamizaje.`,
        };
      }

      const [beforeSetting, afterSetting] = await Promise.all([
        this.prisma.setting.findUnique({
          where: { key: 'health_screening.taita_access_days_before' },
          select: { value: true },
        }),
        this.prisma.setting.findUnique({
          where: { key: 'health_screening.taita_access_days_after' },
          select: { value: true },
        }),
      ]);

      const daysBefore = typeof beforeSetting?.value === 'number' ? beforeSetting.value : 30;
      const daysAfter = typeof afterSetting?.value === 'number' ? afterSetting.value : 7;

      const now = Date.now();
      const windowStart =
        screening.reservation.ceremony.startAt.getTime() - daysBefore * 24 * 60 * 60 * 1000;
      const windowEnd =
        screening.reservation.ceremony.endAt.getTime() + daysAfter * 24 * 60 * 60 * 1000;

      if (now < windowStart || now > windowEnd) {
        return {
          granted: false,
          denyReason:
            'Acceso denegado: la consulta se encuentra fuera de la ventana temporal autorizada para la ceremonia.',
        };
      }

      return {
        granted: true,
        defaultReason: 'Consulta acotada de Taita asignado dentro de ventana ceremonial autorizada.',
      };
    }

    return {
      granted: false,
      denyReason: 'No tienes autorización de política ABAC para acceder a este tamizaje de salud.',
    };
  }

  private buildAadContext(reservationId: string, userId: string): string {
    return `reservation:${reservationId}:user:${userId}`;
  }

  private mapMeta(screening: {
    id: string;
    reservationId: string;
    userId: string;
    riskFlag: HealthRiskFlag;
    retentionUntil: Date;
    purgedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    consent: {
      version: string;
      acceptedAt: Date;
      revokedAt: Date | null;
    };
  }): HealthScreeningMeta {
    return {
      id: screening.id,
      reservationId: screening.reservationId,
      userId: screening.userId,
      riskFlag: screening.riskFlag,
      consentVersion: screening.consent.version,
      consentAcceptedAt: screening.consent.acceptedAt.toISOString(),
      consentRevokedAt: screening.consent.revokedAt
        ? screening.consent.revokedAt.toISOString()
        : null,
      retentionUntil: screening.retentionUntil.toISOString(),
      purgedAt: screening.purgedAt ? screening.purgedAt.toISOString() : null,
      createdAt: screening.createdAt.toISOString(),
      updatedAt: screening.updatedAt.toISOString(),
    };
  }
}
