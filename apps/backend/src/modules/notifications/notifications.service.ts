import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import type { NotificationItem, PermissionCode } from '@suma-kaugsai/shared-types';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Lista blanca estricta de variables permitidas en plantillas de notificación (R-08).
 * Ninguna variable del módulo de salud puede ser aceptada o interpolada.
 */
const ALLOWED_TEMPLATE_VARIABLES = new Set([
  'firstName',
  'lastName',
  'reservationCode',
  'ceremonyTitle',
  'ceremonyDate',
  'paymentDueAt',
  'orderCode',
  'totalFormatted',
  'statusLabel',
  'waitlistPosition',
]);

const FORBIDDEN_HEALTH_KEY_PATTERNS = [
  /medical/i,
  /allerg/i,
  /medicat/i,
  /condition/i,
  /health/i,
  /screening/i,
  /tamizaje/i,
  /riskflag/i,
  /encrypted/i,
  /diagnosis/i,
  /antecedent/i,
  /safetyfactor/i,
];

export interface SendTemplateNotificationInput {
  userId: string;
  recipientEmail?: string | null;
  templateCode: string;
  eventType: string;
  variables: Record<string, string>;
  alsoInternal?: boolean;
  fallbackSubject?: string;
  fallbackBody?: string;
}

export interface SendInternalNotificationInput {
  userId: string;
  eventType: string;
  subject: string;
  bodyRendered: string;
}

/**
 * Resuelve la ruta de destino en el frontend al hacer clic sobre una notificación.
 */
export function resolveNotificationActionUrl(
  eventType: string,
  subject?: string | null,
  bodyRendered?: string | null,
): string {
  const evt = (eventType || '').toUpperCase();
  const text = `${subject ?? ''} ${bodyRendered ?? ''}`.toUpperCase();

  // Permisos especiales de productos
  if (evt.includes('PRODUCT_PERMISSION') || evt.includes('PRODUCT_SPECIAL_PERMISSIONS')) {
    return '/admin/productos';
  }

  // Reseñas y moderación
  if (evt.includes('ADMIN_REVIEW') || evt.includes('REVIEW_PENDING') || evt.includes('REVIEW_MODERAT')) {
    return '/admin/resenas';
  }
  if (evt.includes('PRODUCT_REVIEW')) {
    return '/mi-cuenta?seccion=pedidos';
  }
  if (evt.includes('CABIN_REVIEW')) {
    return '/mi-cuenta?seccion=cabanas';
  }

  // Tiendas y aprobaciones
  if (evt.includes('ADMIN_STORE') || evt.includes('STORE_APPROV') || evt.includes('STORE_CREATED')) {
    return '/admin/tiendas';
  }

  // Entidades anfitrionas y cabañas
  if (evt.includes('CABIN_HOST')) {
    return '/admin/cabanas/entidades';
  }

  // Eventos culturales
  if (evt.includes('CULTURAL_ORGANIZER')) {
    return '/admin/eventos-culturales';
  }
  if (evt.includes('CULTURAL_EVENT_APPROVAL') || evt.includes('CULTURAL_EVENT_NEW_REGISTRATION')) {
    return '/admin/eventos-culturales';
  }
  if (evt.includes('CULTURAL_EVENT')) {
    return '/mi-cuenta?seccion=eventos';
  }

  // Limpias espirituales
  if (evt.includes('CLEANSING_TAITA_ASSIGNED')) {
    return '/admin/panel-taita';
  }
  if (evt.includes('CLEANSING_ADMIN')) {
    return '/admin/limpias-espirituales';
  }
  if (evt.includes('CLEANSING')) {
    return '/mi-cuenta?seccion=limpias';
  }

  // Memorias
  if (evt.includes('MEMORY')) {
    return '/memorias';
  }
  if (evt.includes('ADMIN_CABIN')) {
    return '/admin/cabanas';
  }
  if (evt.includes('CABIN') || text.includes('CAB-')) {
    return '/mi-cuenta?seccion=cabanas';
  }

  // Pedidos de tienda
  if (evt.includes('ADMIN_ORDER') || evt.includes('STORE_ORDER')) {
    return '/admin/pedidos';
  }
  if (evt.includes('ORDER') || text.includes('ORD-') || text.includes('PEDIDO')) {
    return '/mi-cuenta?seccion=pedidos';
  }

  // Facturación y finanzas
  if (evt.includes('BILLING')) {
    return '/admin/facturacion';
  }
  if (evt.includes('FINANCE') || evt.includes('MONTHLY_CHARGE') || evt.includes('SETTLEMENT')) {
    return '/admin/finanzas';
  }
  if (evt.includes('ADMIN_PAYMENT')) {
    return '/admin/pagos';
  }

  // Reservas de ceremonias
  if (evt.includes('ADMIN_RESERVATION')) {
    return '/admin/reservas';
  }
  if (
    evt.includes('RESERVATION') ||
    evt.includes('WAITLIST') ||
    evt.includes('CEREMONY') ||
    text.includes('RES-') ||
    text.includes('RESERVA')
  ) {
    return '/mi-cuenta?seccion=reservas';
  }

  // Pagos de usuario
  if (evt.includes('PAYMENT') || text.includes('PAGO')) {
    return '/mi-cuenta?seccion=pagos';
  }

  return '/mi-cuenta?seccion=notificaciones';
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  assertNoMedicalVariables(variables: Record<string, unknown>): void {
    for (const key of Object.keys(variables)) {
      if (
        !ALLOWED_TEMPLATE_VARIABLES.has(key) ||
        FORBIDDEN_HEALTH_KEY_PATTERNS.some((pattern) => pattern.test(key))
      ) {
        throw new BadRequestException({
          code: 'MEDICAL_DATA_IN_NOTIFICATION_BLOCKED',
          message: `Variable de notificación no permitida por política de aislamiento de datos sensibles: ${key}`,
        });
      }
    }
  }

  async sendFromTemplate(input: SendTemplateNotificationInput): Promise<void> {
    this.assertNoMedicalVariables(input.variables);

    const template = await this.prisma.notificationTemplate.findUnique({
      where: { code: input.templateCode },
    });

    const subjectRaw = template?.subject ?? input.fallbackSubject ?? 'Notificación — Suma Kaugsai';
    const bodyRaw =
      template?.bodyTemplate ??
      input.fallbackBody ??
      'Tienes una actualización en tu cuenta de Suma Kaugsai.';

    const subject = this.render(subjectRaw, input.variables);
    const bodyRendered = this.render(bodyRaw, input.variables);
    const now = new Date();
    const channel = template?.channel ?? NotificationChannel.email;

    let emailStatus: NotificationStatus = NotificationStatus.enviada;
    let emailSentAt: Date | null = now;
    let emailErrorMessage: string | null = null;

    if (
      channel === NotificationChannel.email &&
      input.recipientEmail &&
      this.mailService
    ) {
      const delivery = await this.mailService.sendMail({
        to: input.recipientEmail,
        subject,
        text: bodyRendered,
        tag: input.eventType,
      });
      if (!delivery.delivered) {
        emailStatus = NotificationStatus.fallida;
        emailSentAt = null;
        emailErrorMessage = delivery.error?.slice(0, 480) ?? 'Error enviando correo SMTP';
      }
    }

    const creates = [
      this.prisma.notification.create({
        data: {
          userId: input.userId,
          templateId: template?.id ?? null,
          channel,
          eventType: input.eventType,
          status: emailStatus,
          recipientAddress: input.recipientEmail ?? null,
          subject,
          bodyRendered,
          errorMessage: emailErrorMessage,
          sentAt: emailSentAt,
        },
      }),
    ];

    if (input.alsoInternal !== false) {
      creates.push(
        this.prisma.notification.create({
          data: {
            userId: input.userId,
            templateId: template?.id ?? null,
            channel: NotificationChannel.interna,
            eventType: input.eventType,
            status: NotificationStatus.enviada,
            subject,
            bodyRendered,
            sentAt: now,
          },
        }),
      );
    }

    await this.prisma.$transaction(creates);
    this.logger.debug(
      `Notificación ${input.eventType} registrada para usuario ${input.userId} (sin datos médicos).`,
    );
  }

  async notifyInternal(input: SendInternalNotificationInput): Promise<void> {
    try {
      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          channel: NotificationChannel.interna,
          eventType: input.eventType,
          status: NotificationStatus.enviada,
          subject: input.subject.slice(0, 250),
          bodyRendered: input.bodyRendered,
          sentAt: new Date(),
        },
      });
    } catch (err) {
      this.logger.warn(
        `No se pudo crear notificación interna ${input.eventType} para ${input.userId}: ${(err as Error).message}`,
      );
    }
  }

  async notifyUsersWithPermissions(
    permissionCodes: PermissionCode[],
    payload: Omit<SendInternalNotificationInput, 'userId'>,
  ): Promise<void> {
    if (permissionCodes.length === 0) return;
    try {
      const users = await this.prisma.user.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          userRoles: {
            some: {
              role: {
                rolePermissions: {
                  some: {
                    permission: {
                      code: { in: permissionCodes },
                    },
                  },
                },
              },
            },
          },
        },
        select: { id: true },
        take: 50,
      });

      if (users.length === 0) return;
      const now = new Date();
      await this.prisma.notification.createMany({
        data: users.map((u) => ({
          userId: u.id,
          channel: NotificationChannel.interna,
          eventType: payload.eventType,
          status: NotificationStatus.enviada,
          subject: payload.subject.slice(0, 250),
          bodyRendered: payload.bodyRendered,
          sentAt: now,
        })),
      });
    } catch (err) {
      this.logger.warn(
        `No se pudo notificar a administradores (${payload.eventType}): ${(err as Error).message}`,
      );
    }
  }

  async listOwn(userId: string): Promise<NotificationItem[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });

    // Deduplicar pares (interna + email) generados en la misma transacción para el mismo evento
    const deduped = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const minuteKey = row.createdAt.toISOString().slice(0, 16);
      const groupKey = `${row.eventType}|${row.subject ?? ''}|${minuteKey}`;
      const existing = deduped.get(groupKey);
      if (!existing) {
        deduped.set(groupKey, row);
      } else if (existing.channel !== NotificationChannel.interna && row.channel === NotificationChannel.interna) {
        deduped.set(groupKey, row);
      }
    }

    return Array.from(deduped.values())
      .slice(0, 40)
      .map((n) => ({
        id: n.id,
        channel: n.channel,
        eventType: n.eventType,
        status: n.status,
        subject: n.subject,
        bodyRendered: n.bodyRendered,
        actionUrl: resolveNotificationActionUrl(n.eventType, n.subject, n.bodyRendered),
        sentAt: n.sentAt ? n.sentAt.toISOString() : null,
        readAt: n.readAt ? n.readAt.toISOString() : null,
        createdAt: n.createdAt.toISOString(),
      }));
  }

  async markAsRead(userId: string, id: string): Promise<{ message: string }> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true, eventType: true, subject: true, createdAt: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Notificación no encontrada.',
      });
    }

    const now = new Date();
    // También marca como leído el par hermano (email/interna) del mismo evento en ventana de 10 segundos
    const from = new Date(existing.createdAt.getTime() - 10_000);
    const to = new Date(existing.createdAt.getTime() + 10_000);

    await this.prisma.notification.updateMany({
      where: {
        userId,
        eventType: existing.eventType,
        subject: existing.subject,
        createdAt: { gte: from, lte: to },
        status: { not: NotificationStatus.leida },
      },
      data: {
        status: NotificationStatus.leida,
        readAt: now,
      },
    });

    return { message: 'Notificación marcada como leída.' };
  }

  async markAllAsRead(userId: string): Promise<{ updatedCount: number; message: string }> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        status: { not: NotificationStatus.leida },
      },
      data: {
        status: NotificationStatus.leida,
        readAt: new Date(),
      },
    });

    return {
      updatedCount: result.count,
      message: 'Todas las notificaciones fueron marcadas como leídas.',
    };
  }

  private render(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
      return variables[key] ?? '';
    });
  }
}
