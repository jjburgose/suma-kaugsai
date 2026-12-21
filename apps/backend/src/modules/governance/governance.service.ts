import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import {
  CeremonyStatus,
  FinancialEntryStatus,
  OrderStatus,
  Prisma,
  ProductStatus,
  ReservationStatus,
} from '@prisma/client';
import {
  EMAIL_VERIFICATION_MODES,
  RESERVATION_CAPACITY_CONSUMING_STATUSES,
  type AuditLogItem,
  type ContactMessageItem,
  type EmailTransportStatus,
  type EmailVerificationMode,
  type FaqAdminItem,
  type PaginatedResult,
  type ReportsSummary,
  type SensitiveAccessLogItem,
  type SettingItem,
  type TestSmtpResponse,
  type TestimonialAdminItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateContactMessageInput,
  CreateFaqInput,
  CreateTestimonialInput,
  TestSmtpEmailInput,
  UpdateContactMessageStatusInput,
  UpdateFaqInput,
  UpdateMailTransportConfigInput,
  UpdateSettingBatchInput,
  UpdateTestimonialInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { invalidateEmailVerificationModeCache } from '../../common/auth/email-verification.guard';
import { invalidateGlobalStoreVisibilityCache } from '../../common/marketplace/global-store-visibility';
import {
  ALL_MAIL_SETTING_KEYS,
  MAIL_SETTING_KEYS,
  MailService,
} from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

export interface ListAuditQuery {
  page: number;
  limit: number;
  module?: string;
  action?: string;
  outcome?: string;
  search?: string;
}

@Injectable()
export class GovernanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  // ============================================================================
  // AUDITORÍA (SOLO LECTURA — APPEND-ONLY)
  // ============================================================================

  async listAuditLogs(query: ListAuditQuery): Promise<PaginatedResult<AuditLogItem>> {
    const where: Prisma.AuditLogWhereInput = {};
    if (query.module?.trim()) where.module = query.module.trim();
    if (query.action?.trim()) where.action = { contains: query.action.trim() };
    if (query.outcome?.trim()) where.outcome = query.outcome.trim();
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { module: { contains: term } },
        { action: { contains: term } },
        { entityName: { contains: term } },
        { entityId: { contains: term } },
        { user: { email: { contains: term } } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { email: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        userEmail: r.user?.email ?? null,
        module: r.module,
        action: r.action,
        entityName: r.entityName,
        entityId: r.entityId,
        outcome: r.outcome,
        beforeRedacted: (r.beforeRedacted as Record<string, unknown> | null) ?? null,
        afterRedacted: (r.afterRedacted as Record<string, unknown> | null) ?? null,
        ipAddress: r.ipAddress,
        requestId: r.requestId,
        createdAt: r.createdAt.toISOString(),
      })),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async listSensitiveAccessLogs(limit = 50): Promise<SensitiveAccessLogItem[]> {
    const rows = await this.prisma.sensitiveDataAccess.findMany({
      include: { user: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });

    return rows.map((r) => ({
      id: r.id,
      healthScreeningId: r.healthScreeningId,
      userId: r.userId,
      actorEmail: r.user.email,
      action: r.action,
      granted: r.granted,
      reason: r.reason,
      ipAddress: r.ipAddress,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  // ============================================================================
  // CONFIGURACIÓN GENERAL
  // ============================================================================

  async listPublicSettings(): Promise<Record<string, unknown>> {
    const rows = await this.prisma.setting.findMany({
      where: { isPublic: true },
      select: { key: true, value: true },
    });
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async listAllSettings(): Promise<SettingItem[]> {
    const rows = await this.prisma.setting.findMany({
      orderBy: [{ groupName: 'asc' }, { key: 'asc' }],
    });
    return rows.map((s) => ({
      id: s.id,
      key: s.key,
      value: s.value,
      groupName: s.groupName,
      description: s.description,
      isPublic: s.isPublic,
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async updateSettingsBatch(
    input: UpdateSettingBatchInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SettingItem[]> {
    if (input.settings.some((s) => s.key.startsWith('mail.'))) {
      throw new BadRequestException({
        code: 'MAIL_SETTINGS_DEDICATED_ENDPOINT',
        message:
          'Los parámetros del transporte de correo deben guardarse mediante el formulario de correo (PATCH /settings/mail-config).',
      });
    }

    await this.prisma.$transaction(
      input.settings.map((entry) =>
        this.prisma.setting.upsert({
          where: { key: entry.key },
          update: {
            value: entry.value as Prisma.InputJsonValue,
            ...(entry.groupName !== undefined ? { groupName: entry.groupName } : {}),
            ...(entry.description !== undefined ? { description: entry.description } : {}),
            ...(entry.isPublic !== undefined ? { isPublic: entry.isPublic } : {}),
          },
          create: {
            key: entry.key,
            value: entry.value as Prisma.InputJsonValue,
            groupName: entry.groupName ?? 'general',
            description: entry.description ?? null,
            isPublic: entry.isPublic ?? false,
          },
        }),
      ),
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'settings',
      action: 'SETTINGS_UPDATED',
      entityName: 'Setting',
      entityId: 'batch',
      outcome: 'success',
      after: { keys: input.settings.map((s) => s.key) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (input.settings.some((s) => s.key === 'auth.email_verification_mode')) {
      invalidateEmailVerificationModeCache();
    }
    if (input.settings.some((s) => s.key.startsWith('marketplace.store_default_show_'))) {
      invalidateGlobalStoreVisibilityCache();
    }

    return this.listAllSettings();
  }

  async getMailStatus(): Promise<EmailTransportStatus> {
    const snapshot = this.mailService
      ? await this.mailService.resolveConfigSnapshot({ skipCache: true })
      : {
          provider: 'mock' as const,
          configured: true,
          configSource: 'env' as const,
          hasSmtpPassword: false,
          smtpHost: null,
          smtpPort: 587,
          smtpSecure: false,
          smtpUser: null,
          emailFrom: 'Suma Kaugsai <no-reply@sumakaugsai.local>',
          replyTo: null,
          appPublicUrl: 'http://localhost:3000',
          envAppPublicUrl: 'http://localhost:3000',
        };

    const settings = await this.prisma.setting.findMany({
      where: {
        key: {
          in: ['auth.email_verification_mode', 'auth.email_verification_token_ttl_minutes'],
        },
      },
      select: { key: true, value: true },
    });
    const map = Object.fromEntries(settings.map((s) => [s.key, s.value]));

    const rawMode =
      typeof map['auth.email_verification_mode'] === 'string'
        ? map['auth.email_verification_mode']
        : 'opcional';
    const verificationMode: EmailVerificationMode = (
      EMAIL_VERIFICATION_MODES as readonly string[]
    ).includes(rawMode)
      ? (rawMode as EmailVerificationMode)
      : 'opcional';

    const rawTtl = Number(map['auth.email_verification_token_ttl_minutes']);
    const tokenTtlMinutes =
      Number.isFinite(rawTtl) && rawTtl >= 5 && rawTtl <= 1440 ? Math.round(rawTtl) : 15;

    return {
      ...snapshot,
      verificationMode,
      tokenTtlMinutes,
    };
  }

  async updateMailConfig(
    input: UpdateMailTransportConfigInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<EmailTransportStatus> {
    const normalizedAppPublicUrl = input.appPublicUrl.trim().replace(/\/+$/, '');
    const effectiveSecure = input.smtpPort === 465 ? true : Boolean(input.smtpSecure);

    const entries: Array<{
      key: string;
      value: Prisma.InputJsonValue;
      description: string;
    }> = [
      {
        key: MAIL_SETTING_KEYS.PROVIDER,
        value: input.provider,
        description: 'Modo de transporte de correo electrónico: mock | smtp',
      },
      {
        key: MAIL_SETTING_KEYS.SMTP_HOST,
        value: input.smtpHost.trim().toLowerCase(),
        description: 'Servidor SMTP (dominio público, sin secretos)',
      },
      {
        key: MAIL_SETTING_KEYS.SMTP_PORT,
        value: input.smtpPort,
        description: 'Puerto TCP del servidor SMTP (465 SSL/TLS o 587 STARTTLS)',
      },
      {
        key: MAIL_SETTING_KEYS.SMTP_SECURE,
        value: effectiveSecure,
        description: 'Uso de SSL/TLS directo (true para 465, false para STARTTLS en 587)',
      },
      {
        key: MAIL_SETTING_KEYS.SMTP_USER,
        value: input.smtpUser.trim(),
        description: 'Usuario técnico SMTP (la contraseña/API key permanece exclusivamente en .env)',
      },
      {
        key: MAIL_SETTING_KEYS.EMAIL_FROM,
        value: input.emailFrom.trim(),
        description: 'Remitente visible de los correos transaccionales',
      },
      {
        key: MAIL_SETTING_KEYS.REPLY_TO,
        value: input.replyTo.trim().toLowerCase(),
        description: 'Correo Reply-To opcional para respuestas de usuarios',
      },
      {
        key: MAIL_SETTING_KEYS.APP_PUBLIC_URL,
        value: normalizedAppPublicUrl,
        description: 'URL pública opcional para enlaces de verificación/recuperación',
      },
    ];

    await this.prisma.$transaction(
      entries.map((entry) =>
        this.prisma.setting.upsert({
          where: { key: entry.key },
          update: {
            value: entry.value,
            groupName: 'mail',
            description: entry.description,
            isPublic: false,
          },
          create: {
            key: entry.key,
            value: entry.value,
            groupName: 'mail',
            description: entry.description,
            isPublic: false,
          },
        }),
      ),
    );

    this.mailService?.invalidateConfigCache();

    await this.auditService.record({
      userId: actor.id,
      module: 'settings',
      action: 'MAIL_TRANSPORT_CONFIG_UPDATED',
      entityName: 'MailTransport',
      entityId: input.provider,
      outcome: 'success',
      after: {
        provider: input.provider,
        smtpHost: input.smtpHost.trim().toLowerCase() || null,
        smtpPort: input.smtpPort,
        smtpSecure: effectiveSecure,
        smtpUser: input.smtpUser.trim() || null,
        emailFrom: input.emailFrom.trim() || null,
        replyTo: input.replyTo.trim().toLowerCase() || null,
        appPublicUrl: normalizedAppPublicUrl || null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.getMailStatus();
  }

  async resetMailConfigToEnv(
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<EmailTransportStatus> {
    await this.prisma.setting.deleteMany({
      where: { key: { in: [...ALL_MAIL_SETTING_KEYS] } },
    });

    this.mailService?.invalidateConfigCache();

    await this.auditService.record({
      userId: actor.id,
      module: 'settings',
      action: 'MAIL_TRANSPORT_CONFIG_RESET_TO_ENV',
      entityName: 'MailTransport',
      entityId: 'env',
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.getMailStatus();
  }

  async sendTestSmtpEmail(
    input: TestSmtpEmailInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TestSmtpResponse> {
    if (!this.mailService) {
      return {
        ok: false,
        provider: 'mock',
        message: 'El servicio de correo no está inicializado en el servidor.',
      };
    }

    const result = await this.mailService.sendTestEmail(input.toEmail);

    await this.auditService.record({
      userId: actor.id,
      module: 'settings',
      action: 'SMTP_TEST_EMAIL',
      entityName: 'MailTransport',
      entityId: result.provider,
      outcome: result.ok ? 'success' : 'failure',
      after: {
        toEmail: input.toEmail,
        provider: result.provider,
        ok: result.ok,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return result;
  }

  // ============================================================================
  // CONTENIDO PÚBLICO (TESTIMONIOS, FAQS, MENSAJES DE CONTACTO)
  // ============================================================================

  async listTestimonials(): Promise<TestimonialAdminItem[]> {
    const rows = await this.prisma.testimonial.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map((t) => ({
      id: t.id,
      authorName: t.authorName,
      location: t.location,
      content: t.content,
      authorized: t.authorized,
      isPublic: t.isPublic,
      sortOrder: t.sortOrder,
      createdAt: t.createdAt.toISOString(),
    }));
  }

  async createTestimonial(
    input: CreateTestimonialInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TestimonialAdminItem> {
    const created = await this.prisma.testimonial.create({
      data: {
        authorName: input.authorName.trim(),
        location: input.location?.trim() || null,
        content: input.content.trim(),
        authorized: input.authorized,
        isPublic: input.authorized ? input.isPublic : false,
        sortOrder: input.sortOrder,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'content',
      action: 'TESTIMONIAL_CREATED',
      entityName: 'Testimonial',
      entityId: created.id,
      outcome: 'success',
      after: { authorName: created.authorName, authorized: created.authorized },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      authorName: created.authorName,
      location: created.location,
      content: created.content,
      authorized: created.authorized,
      isPublic: created.isPublic,
      sortOrder: created.sortOrder,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateTestimonial(
    id: string,
    input: UpdateTestimonialInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<TestimonialAdminItem> {
    const existing = await this.prisma.testimonial.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Testimonio no encontrado.',
      });
    }

    const nextAuthorized = input.authorized ?? existing.authorized;
    const nextPublic = nextAuthorized ? (input.isPublic ?? existing.isPublic) : false;

    const updated = await this.prisma.testimonial.update({
      where: { id },
      data: {
        ...(input.authorName !== undefined ? { authorName: input.authorName.trim() } : {}),
        ...(input.location !== undefined ? { location: input.location.trim() || null } : {}),
        ...(input.content !== undefined ? { content: input.content.trim() } : {}),
        authorized: nextAuthorized,
        isPublic: nextPublic,
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'content',
      action: 'TESTIMONIAL_UPDATED',
      entityName: 'Testimonial',
      entityId: id,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      authorName: updated.authorName,
      location: updated.location,
      content: updated.content,
      authorized: updated.authorized,
      isPublic: updated.isPublic,
      sortOrder: updated.sortOrder,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async deleteTestimonial(id: string): Promise<{ message: string }> {
    const existing = await this.prisma.testimonial.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Testimonio no encontrado.',
      });
    }
    await this.prisma.testimonial.update({
      where: { id },
      data: { deletedAt: new Date(), isPublic: false },
    });
    return { message: 'Testimonio eliminado.' };
  }

  async listFaqs(): Promise<FaqAdminItem[]> {
    const rows = await this.prisma.faq.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((f) => ({
      id: f.id,
      category: f.category,
      question: f.question,
      answer: f.answer,
      sortOrder: f.sortOrder,
      isPublic: f.isPublic,
      createdAt: f.createdAt.toISOString(),
    }));
  }

  async createFaq(input: CreateFaqInput): Promise<FaqAdminItem> {
    const created = await this.prisma.faq.create({
      data: {
        category: input.category.trim(),
        question: input.question.trim(),
        answer: input.answer.trim(),
        sortOrder: input.sortOrder,
        isPublic: input.isPublic,
      },
    });
    return {
      id: created.id,
      category: created.category,
      question: created.question,
      answer: created.answer,
      sortOrder: created.sortOrder,
      isPublic: created.isPublic,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async updateFaq(id: string, input: UpdateFaqInput): Promise<FaqAdminItem> {
    const existing = await this.prisma.faq.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pregunta frecuente no encontrada.',
      });
    }
    const updated = await this.prisma.faq.update({
      where: { id },
      data: {
        ...(input.category !== undefined ? { category: input.category.trim() } : {}),
        ...(input.question !== undefined ? { question: input.question.trim() } : {}),
        ...(input.answer !== undefined ? { answer: input.answer.trim() } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
      },
    });
    return {
      id: updated.id,
      category: updated.category,
      question: updated.question,
      answer: updated.answer,
      sortOrder: updated.sortOrder,
      isPublic: updated.isPublic,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async deleteFaq(id: string): Promise<{ message: string }> {
    const existing = await this.prisma.faq.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pregunta frecuente no encontrada.',
      });
    }
    await this.prisma.faq.update({
      where: { id },
      data: { deletedAt: new Date(), isPublic: false },
    });
    return { message: 'Pregunta frecuente eliminada.' };
  }

  async createContactMessage(input: CreateContactMessageInput): Promise<ContactMessageItem> {
    const created = await this.prisma.contactMessage.create({
      data: {
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone?.trim() || null,
        subject: input.subject.trim(),
        message: input.message.trim(),
        status: 'nuevo',
      },
    });
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      phone: created.phone,
      subject: created.subject,
      message: created.message,
      status: created.status,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async listContactMessages(status?: string): Promise<ContactMessageItem[]> {
    const rows = await this.prisma.contactMessage.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      phone: m.phone,
      subject: m.subject,
      message: m.message,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async updateContactMessageStatus(
    id: string,
    input: UpdateContactMessageStatusInput,
  ): Promise<ContactMessageItem> {
    const existing = await this.prisma.contactMessage.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Mensaje de contacto no encontrado.',
      });
    }
    const updated = await this.prisma.contactMessage.update({
      where: { id },
      data: { status: input.status },
    });
    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      subject: updated.subject,
      message: updated.message,
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  // ============================================================================
  // REPORTES REALES AGREGADOS DESDE MARIADB
  // ============================================================================

  async getReportsSummary(): Promise<ReportsSummary> {
    const [
      ceremonies,
      reservations,
      activeProducts,
      inventories,
      orders,
      incomes,
      expenses,
      totalUsers,
      marketingOptIn,
      unreadContacts,
    ] = await this.prisma.$transaction([
      this.prisma.ceremony.findMany({
        where: { deletedAt: null },
        select: { status: true, maxCapacity: true },
      }),
      this.prisma.reservation.findMany({
        where: { deletedAt: null },
        select: { status: true },
      }),
      this.prisma.product.count({
        where: { deletedAt: null, status: ProductStatus.activo },
      }),
      this.prisma.inventory.findMany({
        select: { stockActual: true, stockMinimo: true },
      }),
      this.prisma.order.findMany({
        where: { deletedAt: null, status: { not: OrderStatus.cancelado } },
        select: {
          status: true,
          total: true,
          items: {
            select: { productNameSnapshot: true, quantity: true, lineTotal: true },
          },
        },
      }),
      this.prisma.income.findMany({
        where: { status: { not: FinancialEntryStatus.anulado } },
        select: { status: true, amount: true },
      }),
      this.prisma.expense.findMany({
        where: { status: { not: FinancialEntryStatus.anulado } },
        select: { status: true, amount: true },
      }),
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({
        where: { deletedAt: null, profile: { marketingConsent: true } },
      }),
      this.prisma.contactMessage.count({ where: { status: 'nuevo' } }),
    ]);

    const published = ceremonies.filter((c) => c.status === CeremonyStatus.publicada).length;
    const totalCapacity = ceremonies.reduce((sum, c) => sum + c.maxCapacity, 0);
    const totalOccupied = reservations.filter((r) =>
      RESERVATION_CAPACITY_CONSUMING_STATUSES.includes(r.status),
    ).length;
    const occupancyRatePercent =
      totalCapacity > 0 ? Number(((totalOccupied / totalCapacity) * 100).toFixed(1)) : 0;

    const statusCountMap = new Map<ReservationStatus, number>();
    for (const r of reservations) {
      statusCountMap.set(r.status, (statusCountMap.get(r.status) ?? 0) + 1);
    }

    const lowStockItems = inventories.filter((i) => i.stockActual <= i.stockMinimo).length;
    const paidOrderStatuses = new Set<OrderStatus>([
      OrderStatus.pagado,
      OrderStatus.en_preparacion,
      OrderStatus.enviado,
      OrderStatus.listo_para_recoger,
      OrderStatus.entregado,
    ]);
    const ordersRevenuePaid = orders
      .filter((o) => paidOrderStatuses.has(o.status))
      .reduce((sum, o) => sum + Number(o.total), 0);

    const productSalesMap = new Map<string, { productName: string; unitsSold: number; revenue: number }>();
    for (const o of orders) {
      for (const it of o.items) {
        const curr = productSalesMap.get(it.productNameSnapshot) ?? {
          productName: it.productNameSnapshot,
          unitsSold: 0,
          revenue: 0,
        };
        curr.unitsSold += it.quantity;
        curr.revenue = Number((curr.revenue + Number(it.lineTotal)).toFixed(2));
        productSalesMap.set(it.productNameSnapshot, curr);
      }
    }

    const topProducts = Array.from(productSalesMap.values())
      .sort((a, b) => b.unitsSold - a.unitsSold)
      .slice(0, 6);

    let incomesPaid = 0;
    let receivablesPending = 0;
    for (const inc of incomes) {
      const val = Number(inc.amount);
      if (inc.status === FinancialEntryStatus.pagado) incomesPaid += val;
      else receivablesPending += val;
    }

    let expensesPaid = 0;
    let payablesPending = 0;
    for (const exp of expenses) {
      const val = Number(exp.amount);
      if (exp.status === FinancialEntryStatus.pagado) expensesPaid += val;
      else payablesPending += val;
    }

    return {
      ceremonies: {
        total: ceremonies.length,
        published,
        totalCapacity,
        totalOccupied,
        occupancyRatePercent,
      },
      reservationsByStatus: Array.from(statusCountMap.entries()).map(([status, count]) => ({
        status,
        count,
      })),
      store: {
        activeProducts,
        lowStockItems,
        ordersCount: orders.length,
        ordersRevenuePaid: Number(ordersRevenuePaid.toFixed(2)),
        topProducts,
      },
      finance: {
        incomesPaid: Number(incomesPaid.toFixed(2)),
        expensesPaid: Number(expensesPaid.toFixed(2)),
        netCashflow: Number((incomesPaid - expensesPaid).toFixed(2)),
        receivablesPending: Number(receivablesPending.toFixed(2)),
        payablesPending: Number(payablesPending.toFixed(2)),
      },
      crm: {
        totalUsers,
        marketingOptIn,
        unreadContacts,
      },
    };
  }
}
