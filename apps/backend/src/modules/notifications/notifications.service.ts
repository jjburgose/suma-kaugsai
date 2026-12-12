import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import type { NotificationItem } from '@suma-kaugsai/shared-types';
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

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(private readonly prisma: PrismaService) {}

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

    const creates = [
      this.prisma.notification.create({
        data: {
          userId: input.userId,
          templateId: template?.id ?? null,
          channel: template?.channel ?? NotificationChannel.email,
          eventType: input.eventType,
          status: NotificationStatus.enviada,
          recipientAddress: input.recipientEmail ?? null,
          subject,
          bodyRendered,
          sentAt: now,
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

  async listOwn(userId: string): Promise<NotificationItem[]> {
    const rows = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });

    return rows.map((n) => ({
      id: n.id,
      channel: n.channel,
      eventType: n.eventType,
      status: n.status,
      subject: n.subject,
      bodyRendered: n.bodyRendered,
      sentAt: n.sentAt ? n.sentAt.toISOString() : null,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    }));
  }

  async markAsRead(userId: string, id: string): Promise<{ message: string }> {
    const existing = await this.prisma.notification.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Notificación no encontrada.',
      });
    }

    await this.prisma.notification.update({
      where: { id },
      data: {
        status: NotificationStatus.leida,
        readAt: new Date(),
      },
    });

    return { message: 'Notificación marcada como leída.' };
  }

  private render(template: string, variables: Record<string, string>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
      return variables[key] ?? '';
    });
  }
}
