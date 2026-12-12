import { Injectable, NotFoundException } from '@nestjs/common';
import { OrderStatus, PaymentStatus, Prisma, ReservationStatus } from '@prisma/client';
import type {
  CrmNoteItem,
  CrmParticipantItem,
  CrmSegmentsSummary,
  PaginatedResult,
} from '@suma-kaugsai/shared-types';
import type { CreateCrmNoteInput } from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

export interface ListCrmQuery {
  page: number;
  limit: number;
  search?: string;
  segment?: 'frecuente' | 'ceremonias' | 'tienda' | 'nuevo';
  marketingOnly?: boolean;
}

/**
 * CRM Comercial estrictamente aislado de datos de salud (R-01 / Ley 1581).
 * Ninguna consulta en este servicio accede ni proyecta `tamizajes_salud`.
 */
@Injectable()
export class CrmService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listParticipants(query: ListCrmQuery): Promise<PaginatedResult<CrmParticipantItem>> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.marketingOnly ? { profile: { marketingConsent: true } } : {}),
      ...(query.search?.trim()
        ? {
            OR: [
              { email: { contains: query.search.trim() } },
              { profile: { firstName: { contains: query.search.trim() } } },
              { profile: { lastName: { contains: query.search.trim() } } },
            ],
          }
        : {}),
    };

    const users = await this.prisma.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        isActive: true,
        createdAt: true,
        profile: {
          select: { firstName: true, lastName: true, phone: true, marketingConsent: true },
        },
        addresses: {
          where: { deletedAt: null },
          take: 1,
          orderBy: { isDefault: 'desc' },
          select: { city: true },
        },
        reservations: {
          where: {
            deletedAt: null,
            status: { notIn: [ReservationStatus.cancelada, ReservationStatus.rechazada] },
          },
          select: { id: true, createdAt: true },
        },
        orders: {
          where: {
            deletedAt: null,
            status: { not: OrderStatus.cancelado },
          },
          select: { id: true, createdAt: true },
        },
        payments: {
          where: { status: PaymentStatus.verificado },
          select: { amount: true },
        },
        crmNotesReceived: {
          where: { deletedAt: null },
          select: { id: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const mapped: CrmParticipantItem[] = users.map((u) => {
      const reservationsCount = u.reservations.length;
      const ordersCount = u.orders.length;
      const totalSpent = Number(
        u.payments.reduce((sum, p) => sum + Number(p.amount), 0).toFixed(2),
      );
      const segment = this.computeSegment(reservationsCount, ordersCount);

      const activityDates = [
        ...u.reservations.map((r) => r.createdAt.getTime()),
        ...u.orders.map((o) => o.createdAt.getTime()),
      ];
      const lastActivityAt =
        activityDates.length > 0 ? new Date(Math.max(...activityDates)).toISOString() : null;

      return {
        id: u.id,
        email: u.email,
        fullName: u.profile
          ? `${u.profile.firstName} ${u.profile.lastName}`.trim()
          : u.email,
        phone: u.profile?.phone ?? null,
        city: u.addresses[0]?.city ?? null,
        isActive: u.isActive,
        marketingConsent: u.profile?.marketingConsent ?? false,
        reservationsCount,
        ordersCount,
        totalSpent,
        notesCount: u.crmNotesReceived.length,
        segment,
        lastActivityAt,
        createdAt: u.createdAt.toISOString(),
      };
    });

    const filtered = query.segment
      ? mapped.filter((item) => item.segment === query.segment)
      : mapped;

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const pageItems = filtered.slice(start, start + query.limit);

    return {
      items: pageItems,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getSegmentsSummary(): Promise<CrmSegmentsSummary> {
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        profile: { select: { marketingConsent: true } },
        reservations: {
          where: {
            deletedAt: null,
            status: { notIn: [ReservationStatus.cancelada, ReservationStatus.rechazada] },
          },
          select: { id: true },
        },
        orders: {
          where: { deletedAt: null, status: { not: OrderStatus.cancelado } },
          select: { id: true },
        },
      },
    });

    const bySegment = { frecuente: 0, ceremonias: 0, tienda: 0, nuevo: 0 };
    let marketingOptInCount = 0;

    for (const u of users) {
      if (u.profile?.marketingConsent) marketingOptInCount += 1;
      const seg = this.computeSegment(u.reservations.length, u.orders.length);
      bySegment[seg] += 1;
    }

    return {
      totalParticipants: users.length,
      marketingOptInCount,
      bySegment,
    };
  }

  async listNotes(userId: string): Promise<CrmNoteItem[]> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Participante no encontrado.',
      });
    }

    const notes = await this.prisma.crmNote.findMany({
      where: { userId, deletedAt: null },
      include: { author: { select: { email: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return notes.map((n) => ({
      id: n.id,
      userId: n.userId,
      authorId: n.authorId,
      authorEmail: n.author.email,
      content: n.content,
      createdAt: n.createdAt.toISOString(),
    }));
  }

  async createNote(
    userId: string,
    input: CreateCrmNoteInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<CrmNoteItem> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Participante no encontrado.',
      });
    }

    const created = await this.prisma.crmNote.create({
      data: {
        userId,
        authorId: actor.id,
        content: input.content.trim(),
      },
      include: { author: { select: { email: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'crm',
      action: 'CRM_NOTE_CREATED',
      entityName: 'CrmNote',
      entityId: created.id,
      outcome: 'success',
      after: { targetUserId: userId },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      userId: created.userId,
      authorId: created.authorId,
      authorEmail: created.author.email,
      content: created.content,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async deleteNote(
    noteId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.crmNote.findFirst({
      where: { id: noteId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Nota CRM no encontrada.',
      });
    }

    await this.prisma.crmNote.update({
      where: { id: noteId },
      data: { deletedAt: new Date() },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'crm',
      action: 'CRM_NOTE_DELETED',
      entityName: 'CrmNote',
      entityId: noteId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Nota CRM eliminada.' };
  }

  private computeSegment(
    reservationsCount: number,
    ordersCount: number,
  ): 'frecuente' | 'ceremonias' | 'tienda' | 'nuevo' {
    if (reservationsCount + ordersCount >= 3) return 'frecuente';
    if (reservationsCount > 0) return 'ceremonias';
    if (ordersCount > 0) return 'tienda';
    return 'nuevo';
  }
}
