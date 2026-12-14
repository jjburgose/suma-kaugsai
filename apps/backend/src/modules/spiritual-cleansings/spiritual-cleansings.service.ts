import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CleansingCategory,
  CleansingModality,
  CleansingPricingMode,
  CleansingRequestStatus,
  CleansingTimeSlot,
  ConsentType,
  Prisma,
} from '@prisma/client';
import {
  PERMISSIONS,
  type CleansingModality as SharedCleansingModality,
  type CleansingRequestItem,
  type CleansingTaitaNoteItem,
  type CleansingTaitaPublicItem,
  type SpiritualCleansingServiceItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCleansingRequestInput,
  CreateCleansingServiceInput,
  CreateCleansingTaitaNoteInput,
  UpdateCleansingRequestStatusInput,
  UpdateCleansingServiceInput,
  UpdateTaitaCleansingProfileInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { HealthCryptoService } from '../../common/crypto/health-crypto.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { NotificationsService } from '../notifications/notifications.service';

const CLEANSING_CONSENT_VERSION = '1.0.0';
const CLEANSING_CONSENT_HASH = crypto
  .createHash('sha256')
  .update('SUMA_KAUGSAI_CONSENTIMIENTO_LIMPIA_ESPIRITUAL_LEY_1581_V1.0.0')
  .digest('hex');

function slugify(value: string, fallback = 'limpia-espiritual'): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return clean || fallback;
}

function generateRequestCode(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `LMP-${y}${m}${d}-${suffix}`;
}

function normalizeModalities(raw: Prisma.JsonValue | null | undefined): SharedCleansingModality[] {
  if (!Array.isArray(raw)) return ['presencial_maloca'];
  const valid = raw.filter(
    (v): v is SharedCleansingModality =>
      v === 'presencial_maloca' || v === 'domicilio' || v === 'virtual',
  );
  return valid.length > 0 ? valid : ['presencial_maloca'];
}

@Injectable()
export class SpiritualCleansingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cryptoService: HealthCryptoService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private isGlobalAdmin(actor: AuthenticatedUser): boolean {
    return (
      actor.permissionSet.has(PERMISSIONS.CLEANSINGS_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.CLEANSINGS_READ_ALL)
    );
  }

  private buildRequestAad(userId: string, taitaId: string): string {
    return `cleansing_request:${userId}:${taitaId}`;
  }

  private buildNoteAad(requestId: string, taitaId: string): string {
    return `cleansing_note:${requestId}:${taitaId}`;
  }

  // ============================================================================
  // CATÁLOGO PÚBLICO Y DE ADMINISTRACIÓN
  // ============================================================================

  async listPublicServices(): Promise<SpiritualCleansingServiceItem[]> {
    const services = await this.prisma.spiritualCleansingService.findMany({
      where: { isActive: true, isPublic: true, deletedAt: null },
      include: { taita: { select: { id: true, publicName: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return services.map((s) => this.mapService(s));
  }

  async listPublicCleansingTaitas(): Promise<CleansingTaitaPublicItem[]> {
    const taitas = await this.prisma.taita.findMany({
      where: {
        isPublic: true,
        offersSpiritualCleansings: true,
        deletedAt: null,
      },
      orderBy: { publicName: 'asc' },
    });

    return taitas.map((t) => ({
      id: t.id,
      slug: t.slug,
      publicName: t.publicName,
      photoUrl: t.photoUrl,
      authorizedBio: t.authorizedBio,
      lineage: t.lineageConsent ? t.lineage : null,
      cleansingSummary: t.cleansingSummary,
      cleansingModalities: normalizeModalities(t.cleansingModalities),
      cleansingPreparation: t.cleansingPreparation,
    }));
  }

  async listAdminServices(): Promise<SpiritualCleansingServiceItem[]> {
    const services = await this.prisma.spiritualCleansingService.findMany({
      where: { deletedAt: null },
      include: { taita: { select: { id: true, publicName: true } } },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return services.map((s) => this.mapService(s));
  }

  async createService(
    input: CreateCleansingServiceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SpiritualCleansingServiceItem> {
    const slug = slugify(input.name, 'limpia-espiritual');
    const code = (
      input.code?.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, '_') ||
      `LMP_${slug.toUpperCase().replace(/-/g, '_').slice(0, 40)}`
    ).slice(0, 60);

    const dup = await this.prisma.spiritualCleansingService.findFirst({
      where: { OR: [{ slug }, { code }] },
    });
    if (dup) {
      throw new ConflictException({
        code: 'CLEANSING_SERVICE_EXISTS',
        message: 'Ya existe un servicio de limpia espiritual con ese nombre o código.',
      });
    }

    const created = await this.prisma.spiritualCleansingService.create({
      data: {
        code,
        slug,
        name: input.name.trim(),
        category: input.category as CleansingCategory,
        description: input.description.trim(),
        preparationNotes: input.preparationNotes?.trim() || null,
        durationMinutes: input.durationMinutes ?? 60,
        modality: input.modality as CleansingModality,
        pricingMode: input.pricingMode as CleansingPricingMode,
        price: input.pricingMode === 'tarifa_fija' ? input.price ?? 0 : 0,
        currency: input.currency || 'COP',
        taitaId: input.taitaId || null,
        isActive: input.isActive ?? true,
        isPublic: input.isPublic ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
      include: { taita: { select: { id: true, publicName: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'service_created',
      entityName: 'SpiritualCleansingService',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, name: created.name },
      ...meta,
    });

    return this.mapService(created);
  }

  async updateService(
    id: string,
    input: UpdateCleansingServiceInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SpiritualCleansingServiceItem> {
    const existing = await this.prisma.spiritualCleansingService.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CLEANSING_SERVICE_NOT_FOUND',
        message: 'Servicio de limpia espiritual no encontrado.',
      });
    }

    const updated = await this.prisma.spiritualCleansingService.update({
      where: { id },
      data: {
        name: input.name !== undefined ? input.name.trim() : undefined,
        category: input.category as CleansingCategory | undefined,
        description: input.description !== undefined ? input.description.trim() : undefined,
        preparationNotes:
          input.preparationNotes !== undefined ? input.preparationNotes.trim() || null : undefined,
        durationMinutes: input.durationMinutes,
        modality: input.modality as CleansingModality | undefined,
        pricingMode: input.pricingMode as CleansingPricingMode | undefined,
        price: input.price,
        taitaId: input.taitaId === '' ? null : input.taitaId,
        isActive: input.isActive,
        isPublic: input.isPublic,
        sortOrder: input.sortOrder,
      },
      include: { taita: { select: { id: true, publicName: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'service_updated',
      entityName: 'SpiritualCleansingService',
      entityId: updated.id,
      outcome: 'success',
      after: { name: updated.name, isActive: updated.isActive },
      ...meta,
    });

    return this.mapService(updated);
  }

  async listTaitasConfig(): Promise<
    Array<{
      id: string;
      publicName: string;
      isPublic: boolean;
      offersSpiritualCleansings: boolean;
      cleansingSummary: string | null;
      cleansingModalities: SharedCleansingModality[];
      cleansingPreparation: string | null;
    }>
  > {
    const taitas = await this.prisma.taita.findMany({
      where: { deletedAt: null },
      orderBy: { publicName: 'asc' },
    });
    return taitas.map((t) => ({
      id: t.id,
      publicName: t.publicName,
      isPublic: t.isPublic,
      offersSpiritualCleansings: t.offersSpiritualCleansings,
      cleansingSummary: t.cleansingSummary,
      cleansingModalities: normalizeModalities(t.cleansingModalities),
      cleansingPreparation: t.cleansingPreparation,
    }));
  }

  async updateTaitaCleansingProfile(
    taitaId: string,
    input: UpdateTaitaCleansingProfileInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ) {
    const taita = await this.prisma.taita.findFirst({
      where: { id: taitaId, deletedAt: null },
    });
    if (!taita) {
      throw new NotFoundException({
        code: 'TAITA_NOT_FOUND',
        message: 'Perfil de Taita no encontrado.',
      });
    }

    const canManageGlobal =
      actor.permissionSet.has(PERMISSIONS.CLEANSINGS_SERVICES_MANAGE) ||
      actor.permissionSet.has(PERMISSIONS.CLEANSINGS_MANAGE_ALL) ||
      actor.permissionSet.has(PERMISSIONS.TAITAS_UPDATE);

    if (!canManageGlobal && taita.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_TAITA_PROFILE',
        message: 'Solo puedes actualizar tu propio perfil de atención de limpias espirituales.',
      });
    }

    const updated = await this.prisma.taita.update({
      where: { id: taitaId },
      data: {
        offersSpiritualCleansings: input.offersSpiritualCleansings,
        cleansingSummary: input.cleansingSummary?.trim() || null,
        cleansingModalities:
          input.cleansingModalities?.length
            ? (input.cleansingModalities as unknown as Prisma.InputJsonValue)
            : (['presencial_maloca'] as unknown as Prisma.InputJsonValue),
        cleansingPreparation: input.cleansingPreparation?.trim() || null,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'taita_profile_updated',
      entityName: 'Taita',
      entityId: updated.id,
      outcome: 'success',
      after: { offersSpiritualCleansings: updated.offersSpiritualCleansings },
      ...meta,
    });

    return {
      id: updated.id,
      publicName: updated.publicName,
      offersSpiritualCleansings: updated.offersSpiritualCleansings,
      cleansingSummary: updated.cleansingSummary,
      cleansingModalities: normalizeModalities(updated.cleansingModalities),
      cleansingPreparation: updated.cleansingPreparation,
    };
  }

  // ============================================================================
  // SOLICITUDES DE LIMPIA ESPIRITUAL (CON TAITA SELECCIONADO + CIFRADO AES-256-GCM)
  // ============================================================================

  async createRequest(
    input: CreateCleansingRequestInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CleansingRequestItem> {
    const [taita, service] = await Promise.all([
      this.prisma.taita.findFirst({
        where: {
          id: input.taitaId,
          deletedAt: null,
          isPublic: true,
          offersSpiritualCleansings: true,
        },
      }),
      this.prisma.spiritualCleansingService.findFirst({
        where: { id: input.serviceId, isActive: true, isPublic: true, deletedAt: null },
      }),
    ]);

    if (!taita) {
      throw new BadRequestException({
        code: 'TAITA_NOT_AVAILABLE_FOR_CLEANSING',
        message: 'El Taita seleccionado no se encuentra disponible para limpias espirituales.',
      });
    }

    if (!service) {
      throw new BadRequestException({
        code: 'CLEANSING_SERVICE_NOT_AVAILABLE',
        message: 'El tipo de limpia espiritual seleccionado no está disponible.',
      });
    }

    if (service.taitaId && service.taitaId !== taita.id) {
      throw new BadRequestException({
        code: 'SERVICE_TAITA_MISMATCH',
        message: 'El servicio elegido está asociado exclusivamente a otro Taita.',
      });
    }

    const encrypted = this.cryptoService.encryptJson(
      { intention: input.intention.trim() },
      this.buildRequestAad(actor.id, taita.id),
    );

    const created = await this.prisma.$transaction(async (tx) => {
      const consent = await tx.consent.create({
        data: {
          userId: actor.id,
          type: ConsentType.limpia_espiritual,
          version: CLEANSING_CONSENT_VERSION,
          documentHash: CLEANSING_CONSENT_HASH,
          accepted: true,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      return tx.cleansingRequest.create({
        data: {
          code: generateRequestCode(),
          userId: actor.id,
          taitaId: taita.id,
          serviceId: service.id,
          malocaId: input.malocaId || null,
          consentId: consent.id,
          modality: input.modality as CleansingModality,
          preferredDate: new Date(`${input.preferredDate}T00:00:00.000Z`),
          preferredTimeSlot: input.preferredTimeSlot as CleansingTimeSlot,
          quotedAmount: service.pricingMode === 'tarifa_fija' ? service.price : 0,
          currency: service.currency,
          encryptedIntention: encrypted.encryptedPayload,
          encryptedDek: encrypted.encryptedDek,
          iv: encrypted.iv,
          authTag: encrypted.authTag,
          keyVersion: encrypted.keyVersion,
          status: CleansingRequestStatus.solicitada,
        },
        include: {
          user: { select: { email: true, profile: true } },
          taita: {
            select: {
              id: true,
              userId: true,
              publicName: true,
              user: { select: { email: true, profile: { select: { phone: true } } } },
            },
          },
          service: { select: { id: true, name: true, category: true } },
          maloca: { select: { id: true, name: true } },
          _count: { select: { notes: true } },
        },
      });
    });

    await this.notificationsService.notifyInternal({
      userId: created.taita.userId,
      eventType: 'CLEANSING_TAITA_ASSIGNED',
      subject: `Nueva solicitud de limpia espiritual (${created.code})`,
      bodyRendered: `Un Cliente solicitó "${created.service.name}" contigo para fecha preferida ${input.preferredDate}. Revisa tu Panel del Taita.`,
    });

    await this.notificationsService.notifyUsersWithPermissions(
      [PERMISSIONS.CLEANSINGS_MANAGE_ALL],
      {
        eventType: 'CLEANSING_ADMIN_NEW_REQUEST',
        subject: `Nueva solicitud de limpia espiritual (${created.code})`,
        bodyRendered: `Solicitud ${created.code} asignada al Taita ${created.taita.publicName} para "${created.service.name}".`,
      },
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'request_created',
      entityName: 'CleansingRequest',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, taitaId: created.taitaId, serviceId: created.serviceId },
      ...meta,
    });

    return this.mapRequest(created, input.intention.trim());
  }

  async listMyRequests(actor: AuthenticatedUser): Promise<CleansingRequestItem[]> {
    const rows = await this.prisma.cleansingRequest.findMany({
      where: { userId: actor.id },
      include: {
        user: { select: { email: true, profile: true } },
        taita: { select: { id: true, userId: true, publicName: true } },
        service: { select: { id: true, name: true, category: true } },
        maloca: { select: { id: true, name: true } },
        _count: { select: { notes: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.mapRequest(r, this.safeDecryptIntention(r)));
  }

  async listAdminOrTaitaRequests(actor: AuthenticatedUser): Promise<CleansingRequestItem[]> {
    const isAdmin = this.isGlobalAdmin(actor);
    const canReadAssigned = actor.permissionSet.has(PERMISSIONS.CLEANSINGS_READ_ASSIGNED);

    if (!isAdmin && !canReadAssigned) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_CLEANSING_ACCESS',
        message: 'No tienes permisos para consultar solicitudes de limpias espirituales.',
      });
    }

    const where: Prisma.CleansingRequestWhereInput = isAdmin
      ? {}
      : { taita: { userId: actor.id } };

    const rows = await this.prisma.cleansingRequest.findMany({
      where,
      include: {
        user: { select: { email: true, profile: true } },
        taita: { select: { id: true, userId: true, publicName: true } },
        service: { select: { id: true, name: true, category: true } },
        maloca: { select: { id: true, name: true } },
        _count: { select: { notes: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => this.mapRequest(r, this.safeDecryptIntention(r)));
  }

  async updateRequestStatus(
    id: string,
    input: UpdateCleansingRequestStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CleansingRequestItem> {
    const existing = await this.prisma.cleansingRequest.findUnique({
      where: { id },
      include: {
        taita: { select: { id: true, userId: true, publicName: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CLEANSING_REQUEST_NOT_FOUND',
        message: 'Solicitud de limpia espiritual no encontrada.',
      });
    }

    const isAdmin = actor.permissionSet.has(PERMISSIONS.CLEANSINGS_MANAGE_ALL);
    const isAssignedTaita =
      actor.permissionSet.has(PERMISSIONS.CLEANSINGS_MANAGE_ASSIGNED) &&
      existing.taita.userId === actor.id;

    if (!isAdmin && !isAssignedTaita) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_CLEANSING_MANAGE',
        message: 'Solo el Taita seleccionado o la administración pueden gestionar esta solicitud.',
      });
    }

    const updated = await this.prisma.cleansingRequest.update({
      where: { id },
      data: {
        status: input.status as CleansingRequestStatus,
        scheduledAt:
          input.scheduledAt !== undefined
            ? input.scheduledAt
              ? new Date(input.scheduledAt)
              : null
            : undefined,
        quotedAmount: input.quotedAmount !== undefined ? input.quotedAmount : undefined,
        adminNotes:
          input.adminNotes !== undefined ? input.adminNotes.trim() || null : undefined,
        cancellationReason:
          input.cancellationReason !== undefined
            ? input.cancellationReason.trim() || null
            : undefined,
        completedAt: input.status === 'realizada' ? new Date() : existing.completedAt,
        cancelledAt: input.status === 'cancelada' ? new Date() : existing.cancelledAt,
      },
      include: {
        user: { select: { email: true, profile: true } },
        taita: { select: { id: true, userId: true, publicName: true } },
        service: { select: { id: true, name: true, category: true } },
        maloca: { select: { id: true, name: true } },
        _count: { select: { notes: true } },
      },
    });

    const scheduledText = updated.scheduledAt
      ? ` Fecha agendada: ${updated.scheduledAt.toLocaleString('es-CO')}.`
      : '';
    await this.notificationsService.notifyInternal({
      userId: updated.userId,
      eventType: 'CLEANSING_STATUS_UPDATED',
      subject: `Actualización de tu limpia espiritual (${updated.code})`,
      bodyRendered: `Tu solicitud con el Taita ${updated.taita.publicName} cambió a estado "${updated.status}".${scheduledText}`,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'request_status_updated',
      entityName: 'CleansingRequest',
      entityId: updated.id,
      outcome: 'success',
      after: { code: updated.code, status: updated.status },
      ...meta,
    });

    return this.mapRequest(updated, this.safeDecryptIntention(updated));
  }

  // ============================================================================
  // NOTAS PRIVADAS CIFRADAS DEL TAITA SOBRE UNA LIMPIA
  // ============================================================================

  async listNotes(requestId: string, actor: AuthenticatedUser): Promise<CleansingTaitaNoteItem[]> {
    const request = await this.prisma.cleansingRequest.findUnique({
      where: { id: requestId },
      include: { taita: { select: { id: true, userId: true, publicName: true } } },
    });
    if (!request) {
      throw new NotFoundException({
        code: 'CLEANSING_REQUEST_NOT_FOUND',
        message: 'Solicitud de limpia espiritual no encontrada.',
      });
    }

    const isAdmin = actor.permissionSet.has(PERMISSIONS.CLEANSINGS_MANAGE_ALL);
    if (!isAdmin && request.taita.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_CLEANSING_NOTES',
        message: 'Las notas confidenciales solo pueden ser consultadas por el Taita asignado.',
      });
    }

    const notes = await this.prisma.cleansingTaitaNote.findMany({
      where: { requestId, deletedAt: null },
      include: { taita: { select: { publicName: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return notes.map((n) => {
      let plain = '[Nota cifrada]';
      try {
        const dec = this.cryptoService.decryptJson<{ note: string }>(
          {
            encryptedPayload: n.encryptedNote,
            encryptedDek: n.encryptedDek,
            iv: n.iv,
            authTag: n.authTag,
            keyVersion: n.keyVersion,
          },
          this.buildNoteAad(n.requestId, n.taitaId),
        );
        plain = dec.note;
      } catch {
        plain = '[No fue posible descifrar la nota]';
      }
      return {
        id: n.id,
        requestId: n.requestId,
        taitaId: n.taitaId,
        taitaName: n.taita.publicName,
        note: plain,
        createdAt: n.createdAt.toISOString(),
        updatedAt: n.updatedAt.toISOString(),
      };
    });
  }

  async addNote(
    requestId: string,
    input: CreateCleansingTaitaNoteInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CleansingTaitaNoteItem> {
    const request = await this.prisma.cleansingRequest.findUnique({
      where: { id: requestId },
      include: { taita: { select: { id: true, userId: true, publicName: true } } },
    });
    if (!request) {
      throw new NotFoundException({
        code: 'CLEANSING_REQUEST_NOT_FOUND',
        message: 'Solicitud de limpia espiritual no encontrada.',
      });
    }

    if (request.taita.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_CLEANSING_NOTES_WRITE',
        message: 'Únicamente el Taita asignado puede registrar notas privadas de esta sesión.',
      });
    }

    const encrypted = this.cryptoService.encryptJson(
      { note: input.note.trim() },
      this.buildNoteAad(request.id, request.taitaId),
    );

    const created = await this.prisma.cleansingTaitaNote.create({
      data: {
        requestId: request.id,
        taitaId: request.taitaId,
        encryptedNote: encrypted.encryptedPayload,
        encryptedDek: encrypted.encryptedDek,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        keyVersion: encrypted.keyVersion,
      },
      include: { taita: { select: { publicName: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'spiritual_cleansings',
      action: 'taita_note_created',
      entityName: 'CleansingTaitaNote',
      entityId: created.id,
      outcome: 'success',
      after: { requestId: request.id },
      ...meta,
    });

    return {
      id: created.id,
      requestId: created.requestId,
      taitaId: created.taitaId,
      taitaName: created.taita.publicName,
      note: input.note.trim(),
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  // ============================================================================
  // HELPERS
  // ============================================================================

  private safeDecryptIntention(r: {
    userId: string;
    taitaId: string;
    encryptedIntention: string;
    encryptedDek: string;
    iv: string;
    authTag: string;
    keyVersion: string;
  }): string | null {
    try {
      const dec = this.cryptoService.decryptJson<{ intention: string }>(
        {
          encryptedPayload: r.encryptedIntention,
          encryptedDek: r.encryptedDek,
          iv: r.iv,
          authTag: r.authTag,
          keyVersion: r.keyVersion,
        },
        this.buildRequestAad(r.userId, r.taitaId),
      );
      return dec.intention;
    } catch {
      return null;
    }
  }

  private mapService(s: {
    id: string;
    code: string;
    slug: string;
    name: string;
    category: CleansingCategory;
    description: string;
    preparationNotes: string | null;
    durationMinutes: number;
    modality: CleansingModality;
    pricingMode: CleansingPricingMode;
    price: Prisma.Decimal;
    currency: string;
    taitaId: string | null;
    taita?: { id: string; publicName: string } | null;
    isActive: boolean;
    isPublic: boolean;
    sortOrder: number;
  }): SpiritualCleansingServiceItem {
    return {
      id: s.id,
      code: s.code,
      slug: s.slug,
      name: s.name,
      category: s.category,
      description: s.description,
      preparationNotes: s.preparationNotes,
      durationMinutes: s.durationMinutes,
      modality: s.modality,
      pricingMode: s.pricingMode,
      price: Number(s.price),
      currency: s.currency,
      taitaId: s.taitaId,
      taitaName: s.taita?.publicName ?? null,
      isActive: s.isActive,
      isPublic: s.isPublic,
      sortOrder: s.sortOrder,
    };
  }

  private mapRequest(
    r: {
      id: string;
      code: string;
      userId: string;
      taitaId: string;
      serviceId: string;
      malocaId: string | null;
      modality: CleansingModality;
      preferredDate: Date;
      preferredTimeSlot: CleansingTimeSlot;
      scheduledAt: Date | null;
      quotedAmount: Prisma.Decimal;
      currency: string;
      status: CleansingRequestStatus;
      adminNotes: string | null;
      cancellationReason: string | null;
      completedAt: Date | null;
      cancelledAt: Date | null;
      createdAt: Date;
      user: {
        email: string;
        profile: { firstName: string; lastName: string; phone: string | null } | null;
      };
      taita: {
        id: string;
        publicName: string;
        user?: { email: string; profile: { phone: string | null } | null } | null;
      };
      service: { id: string; name: string; category: CleansingCategory };
      maloca: { id: string; name: string } | null;
      _count?: { notes: number };
    },
    intention: string | null,
  ): CleansingRequestItem {
    return {
      id: r.id,
      code: r.code,
      userId: r.userId,
      clientName: r.user.profile
        ? `${r.user.profile.firstName} ${r.user.profile.lastName}`.trim()
        : r.user.email,
      clientEmail: r.user.email,
      clientPhone: r.user.profile?.phone ?? null,
      taitaId: r.taita.id,
      taitaName: r.taita.publicName,
      taitaEmail: r.taita.user?.email ?? null,
      taitaPhone: r.taita.user?.profile?.phone ?? null,
      serviceId: r.service.id,
      serviceName: r.service.name,
      serviceCategory: r.service.category,
      malocaId: r.maloca?.id ?? null,
      malocaName: r.maloca?.name ?? null,
      modality: r.modality,
      preferredDate: r.preferredDate.toISOString().slice(0, 10),
      preferredTimeSlot: r.preferredTimeSlot,
      scheduledAt: r.scheduledAt ? r.scheduledAt.toISOString() : null,
      quotedAmount: Number(r.quotedAmount),
      currency: r.currency,
      status: r.status,
      intention,
      adminNotes: r.adminNotes,
      cancellationReason: r.cancellationReason,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      cancelledAt: r.cancelledAt ? r.cancelledAt.toISOString() : null,
      notesCount: r._count?.notes ?? 0,
      createdAt: r.createdAt.toISOString(),
    };
  }
}
