import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MemoryMediaKind,
  MemorySourceType,
  MemoryStatus,
  Prisma,
} from '@prisma/client';
import {
  PERMISSIONS,
  type MemoryItem,
  type MemoryMediaKind as SharedMemoryMediaKind,
} from '@suma-kaugsai/shared-types';
import type { CreateMemoryInput, UpdateMemoryInput } from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { MediaEmbedValidatorService } from './media-embed-validator.service';

function slugify(value: string, fallback = 'memoria'): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return clean || fallback;
}

const MEMORY_INCLUDE = {
  ceremony: { select: { id: true, slug: true, title: true, location: true, startAt: true } },
  culturalEvent: {
    select: { id: true, slug: true, title: true, locationName: true, city: true, startAt: true },
  },
  author: {
    select: {
      id: true,
      email: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  mediaItems: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
  },
};

@Injectable()
export class MemoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embedValidator: MediaEmbedValidatorService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================================
  // CONSULTA PÚBLICA (ÚNICAMENTE CEREMONIAS Y EVENTOS CON MEMORIAS PUBLICADAS)
  // ============================================================================

  async listPublicMemories(query: {
    sourceType?: string;
    ceremonyId?: string;
    culturalEventId?: string;
    search?: string;
  }): Promise<MemoryItem[]> {
    const where: Prisma.MemoryWhereInput = {
      status: MemoryStatus.publicada,
      deletedAt: null,
      OR: [
        { sourceType: MemorySourceType.ceremonia, ceremonyId: { not: null } },
        { sourceType: MemorySourceType.evento_cultural, culturalEventId: { not: null } },
      ],
    };

    if (query.sourceType === 'ceremonia') {
      where.sourceType = MemorySourceType.ceremonia;
      where.ceremonyId = { not: null };
      delete where.OR;
    } else if (query.sourceType === 'evento_cultural') {
      where.sourceType = MemorySourceType.evento_cultural;
      where.culturalEventId = { not: null };
      delete where.OR;
    }

    if (query.ceremonyId) {
      where.ceremonyId = query.ceremonyId;
    }
    if (query.culturalEventId) {
      where.culturalEventId = query.culturalEventId;
    }

    const rows = await this.prisma.memory.findMany({
      where,
      include: MEMORY_INCLUDE,
      orderBy: [{ isFeatured: 'desc' }, { eventDate: 'desc' }, { publishedAt: 'desc' }],
    });

    const mapped = rows
      .filter((m) => (m.sourceType === 'ceremonia' ? Boolean(m.ceremony) : Boolean(m.culturalEvent)))
      .map((m) => this.mapMemory(m));

    if (!query.search?.trim()) return mapped;

    const term = query.search
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    return mapped.filter((m) =>
      [m.title, m.summary ?? '', m.storyContent, m.sourceTitle, m.sourceLocation ?? '']
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(term),
    );
  }

  async getPublicMemoryBySlug(slug: string): Promise<MemoryItem> {
    const memory = await this.prisma.memory.findFirst({
      where: {
        slug,
        status: MemoryStatus.publicada,
        deletedAt: null,
      },
      include: MEMORY_INCLUDE,
    });

    if (!memory) {
      throw new NotFoundException({
        code: 'MEMORY_NOT_FOUND',
        message: 'Memoria no encontrada o aún no publicada.',
      });
    }

    return this.mapMemory(memory);
  }

  // ============================================================================
  // ADMINISTRACIÓN (SOLO ADMIN, COLABORADOR Y TAITA)
  // ============================================================================

  async listAdminMemories(): Promise<MemoryItem[]> {
    const rows = await this.prisma.memory.findMany({
      where: { deletedAt: null },
      include: MEMORY_INCLUDE,
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map((m) => this.mapMemory(m));
  }

  async listLinkableSources() {
    const [ceremonies, culturalEvents] = await Promise.all([
      this.prisma.ceremony.findMany({
        where: { deletedAt: null },
        select: { id: true, slug: true, title: true, startAt: true, status: true },
        orderBy: { startAt: 'desc' },
        take: 100,
      }),
      this.prisma.culturalEvent.findMany({
        where: { deletedAt: null },
        select: { id: true, slug: true, title: true, startAt: true, status: true },
        orderBy: { startAt: 'desc' },
        take: 100,
      }),
    ]);

    return {
      ceremonies: ceremonies.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        date: c.startAt.toISOString(),
        status: c.status,
      })),
      culturalEvents: culturalEvents.map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        date: e.startAt.toISOString(),
        status: e.status,
      })),
    };
  }

  async createMemory(
    input: CreateMemoryInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MemoryItem> {
    // Validación estricta de vínculo obligatorio XOR (Ceremonia o Evento Cultural)
    if (input.sourceType === 'ceremonia') {
      if (!input.ceremonyId || input.culturalEventId) {
        throw new BadRequestException({
          code: 'MEMORY_SOURCE_INVALID',
          message: 'Una memoria de ceremonia debe vincularse únicamente a una ceremonia existente.',
        });
      }
      const ceremony = await this.prisma.ceremony.findFirst({
        where: { id: input.ceremonyId, deletedAt: null },
        select: { id: true },
      });
      if (!ceremony) {
        throw new NotFoundException({
          code: 'CEREMONY_NOT_FOUND',
          message: 'La ceremonia seleccionada no existe.',
        });
      }
    } else {
      if (!input.culturalEventId || input.ceremonyId) {
        throw new BadRequestException({
          code: 'MEMORY_SOURCE_INVALID',
          message:
            'Una memoria de evento cultural debe vincularse únicamente a un evento cultural existente.',
        });
      }
      const event = await this.prisma.culturalEvent.findFirst({
        where: { id: input.culturalEventId, deletedAt: null },
        select: { id: true },
      });
      if (!event) {
        throw new NotFoundException({
          code: 'CULTURAL_EVENT_NOT_FOUND',
          message: 'El evento cultural seleccionado no existe.',
        });
      }
    }

    // Validar y normalizar todos los medios multimedia (local, Flickr, YouTube, SoundCloud)
    const validatedMedia = (input.mediaItems ?? []).map((item, idx) => {
      const normalized = this.embedValidator.validateAndNormalize(
        item.kind as SharedMemoryMediaKind,
        item.sourceUrl,
        item.thumbnailUrl,
      );
      return {
        kind: item.kind as MemoryMediaKind,
        title: item.title?.trim() || null,
        caption: item.caption?.trim() || null,
        sourceUrl: normalized.sourceUrl,
        embedUrl: normalized.embedUrl,
        thumbnailUrl: normalized.thumbnailUrl,
        sortOrder: item.sortOrder ?? idx,
      };
    });

    const canPublish = actor.permissionSet.has(PERMISSIONS.MEMORIES_PUBLISH);
    const resolvedStatus: MemoryStatus =
      input.status === 'publicada' && canPublish
        ? MemoryStatus.publicada
        : input.status === 'archivada' && canPublish
          ? MemoryStatus.archivada
          : MemoryStatus.borrador;

    const slug = await this.ensureUniqueSlug(slugify(input.title, 'memoria'));

    const created = await this.prisma.memory.create({
      data: {
        slug,
        sourceType: input.sourceType as MemorySourceType,
        ceremonyId: input.sourceType === 'ceremonia' ? input.ceremonyId! : null,
        culturalEventId: input.sourceType === 'evento_cultural' ? input.culturalEventId! : null,
        title: input.title.trim(),
        summary: input.summary?.trim() || null,
        storyContent: input.storyContent.trim(),
        eventDate: input.eventDate ? new Date(`${input.eventDate}T00:00:00.000Z`) : null,
        coverImageUrl: input.coverImageUrl?.trim() || null,
        status: resolvedStatus,
        isFeatured: canPublish ? Boolean(input.isFeatured) : false,
        authorUserId: actor.id,
        publishedAt: resolvedStatus === MemoryStatus.publicada ? new Date() : null,
        mediaItems: {
          create: validatedMedia,
        },
      },
      include: MEMORY_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'memories',
      action: 'memory_created',
      entityName: 'Memory',
      entityId: created.id,
      outcome: 'success',
      after: {
        title: created.title,
        sourceType: created.sourceType,
        status: created.status,
        mediaCount: validatedMedia.length,
      },
      ...meta,
    });

    return this.mapMemory(created);
  }

  async updateMemory(
    id: string,
    input: UpdateMemoryInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MemoryItem> {
    const existing = await this.prisma.memory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMORY_NOT_FOUND',
        message: 'Memoria no encontrada.',
      });
    }

    const canPublish = actor.permissionSet.has(PERMISSIONS.MEMORIES_PUBLISH);
    if (input.status === 'publicada' && !canPublish) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_MEMORY_PUBLISH',
        message: 'No tienes permiso para publicar memorias. Guárdala en borrador para revisión.',
      });
    }

    const validatedMedia =
      input.mediaItems !== undefined
        ? input.mediaItems.map((item, idx) => {
            const normalized = this.embedValidator.validateAndNormalize(
              item.kind as SharedMemoryMediaKind,
              item.sourceUrl,
              item.thumbnailUrl,
            );
            return {
              kind: item.kind as MemoryMediaKind,
              title: item.title?.trim() || null,
              caption: item.caption?.trim() || null,
              sourceUrl: normalized.sourceUrl,
              embedUrl: normalized.embedUrl,
              thumbnailUrl: normalized.thumbnailUrl,
              sortOrder: item.sortOrder ?? idx,
            };
          })
        : undefined;

    const updated = await this.prisma.$transaction(async (tx) => {
      if (validatedMedia !== undefined) {
        await tx.memoryMediaItem.deleteMany({ where: { memoryId: id } });
      }
      return tx.memory.update({
        where: { id },
        data: {
          title: input.title !== undefined ? input.title.trim() : undefined,
          summary: input.summary !== undefined ? input.summary.trim() || null : undefined,
          storyContent: input.storyContent !== undefined ? input.storyContent.trim() : undefined,
          eventDate:
            input.eventDate !== undefined
              ? input.eventDate
                ? new Date(`${input.eventDate}T00:00:00.000Z`)
                : null
              : undefined,
          coverImageUrl:
            input.coverImageUrl !== undefined ? input.coverImageUrl.trim() || null : undefined,
          status: input.status as MemoryStatus | undefined,
          publishedAt:
            input.status === 'publicada' && !existing.publishedAt ? new Date() : undefined,
          isFeatured: canPublish ? input.isFeatured : undefined,
          mediaItems: validatedMedia !== undefined ? { create: validatedMedia } : undefined,
        },
        include: MEMORY_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'memories',
      action: 'memory_updated',
      entityName: 'Memory',
      entityId: updated.id,
      outcome: 'success',
      after: { title: updated.title, status: updated.status },
      ...meta,
    });

    return this.mapMemory(updated);
  }

  async deleteMemory(id: string, actor: AuthenticatedUser, meta: RequestMeta): Promise<{ ok: true }> {
    const existing = await this.prisma.memory.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'MEMORY_NOT_FOUND',
        message: 'Memoria no encontrada.',
      });
    }

    await this.prisma.memory.update({
      where: { id },
      data: { deletedAt: new Date(), status: MemoryStatus.archivada },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'memories',
      action: 'memory_deleted',
      entityName: 'Memory',
      entityId: id,
      outcome: 'success',
      after: { title: existing.title },
      ...meta,
    });

    return { ok: true };
  }

  // ============================================================================
  // HELPERS
  // ============================================================================

  private async ensureUniqueSlug(base: string): Promise<string> {
    let candidate = base;
    let counter = 1;
    while (await this.prisma.memory.findUnique({ where: { slug: candidate } })) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    return candidate;
  }

  private mapMemory(m: Prisma.MemoryGetPayload<{ include: typeof MEMORY_INCLUDE }>): MemoryItem {
    const photos = m.mediaItems.filter((i) => i.kind === MemoryMediaKind.uploaded_image).length;
    const flickr = m.mediaItems.filter((i) => i.kind === MemoryMediaKind.flickr_embed).length;
    const videos = m.mediaItems.filter((i) => i.kind === MemoryMediaKind.youtube_video).length;
    const audios = m.mediaItems.filter((i) => i.kind === MemoryMediaKind.soundcloud_audio).length;

    const sourceTitle =
      m.sourceType === MemorySourceType.ceremonia
        ? m.ceremony?.title ?? 'Ceremonia Suma Kaugsai'
        : m.culturalEvent?.title ?? 'Evento Cultural Suma Kaugsai';
    const sourceSlug =
      m.sourceType === MemorySourceType.ceremonia
        ? m.ceremony?.slug ?? null
        : m.culturalEvent?.slug ?? null;
    const sourceLocation =
      m.sourceType === MemorySourceType.ceremonia
        ? m.ceremony?.location ?? null
        : m.culturalEvent
          ? `${m.culturalEvent.locationName} (${m.culturalEvent.city})`
          : null;

    const resolvedDate =
      m.eventDate ?? m.ceremony?.startAt ?? m.culturalEvent?.startAt ?? null;

    return {
      id: m.id,
      slug: m.slug,
      sourceType: m.sourceType,
      ceremonyId: m.ceremonyId,
      culturalEventId: m.culturalEventId,
      sourceTitle,
      sourceSlug,
      sourceLocation,
      title: m.title,
      summary: m.summary,
      storyContent: m.storyContent,
      eventDate: resolvedDate ? resolvedDate.toISOString().slice(0, 10) : null,
      coverImageUrl:
        m.coverImageUrl ??
        m.mediaItems.find((i) => i.kind === MemoryMediaKind.uploaded_image)?.embedUrl ??
        null,
      status: m.status,
      isFeatured: m.isFeatured,
      authorUserId: m.authorUserId,
      authorName: m.author.profile
        ? `${m.author.profile.firstName} ${m.author.profile.lastName}`.trim()
        : m.author.email,
      publishedAt: m.publishedAt ? m.publishedAt.toISOString() : null,
      mediaItems: m.mediaItems.map((item) => ({
        id: item.id,
        kind: item.kind,
        title: item.title,
        caption: item.caption,
        sourceUrl: item.sourceUrl,
        embedUrl: item.embedUrl,
        thumbnailUrl: item.thumbnailUrl,
        sortOrder: item.sortOrder,
      })),
      mediaCounts: { photos, flickr, videos, audios },
      createdAt: m.createdAt.toISOString(),
    };
  }
}
