import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ROLE_CODES,
  type TaitaAdminItem,
  type TaitaPublicItem,
} from '@suma-kaugsai/shared-types';
import type { CreateTaitaInput, UpdateTaitaInput } from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

@Injectable()
export class TaitasService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPublic(): Promise<TaitaPublicItem[]> {
    const rows = await this.prisma.taita.findMany({
      where: { isPublic: true, deletedAt: null },
      orderBy: { publicName: 'asc' },
      include: {
        user: {
          select: {
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });

    return rows.map((t) => ({
      id: t.id,
      publicName: t.publicName,
      slug: t.slug,
      photoUrl: t.photoUrl ?? t.user.profile?.avatarUrl ?? null,
      authorizedBio: t.authorizedBio,
      trajectory: t.trajectory,
      experience: t.experience,
      // El linaje solo se expone públicamente si existe consentimiento expreso
      lineage: t.lineageConsent ? t.lineage : null,
      lineageConsent: t.lineageConsent,
    }));
  }

  async listAdmin(): Promise<TaitaAdminItem[]> {
    const rows = await this.prisma.taita.findMany({
      where: { deletedAt: null },
      orderBy: { publicName: 'asc' },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        _count: { select: { ceremonies: true } },
      },
    });

    return rows.map((t) => ({
      id: t.id,
      userId: t.userId,
      userEmail: t.user.email,
      publicName: t.publicName,
      slug: t.slug,
      photoUrl: t.photoUrl ?? t.user.profile?.avatarUrl ?? null,
      authorizedBio: t.authorizedBio,
      trajectory: t.trajectory,
      experience: t.experience,
      lineage: t.lineage,
      lineageConsent: t.lineageConsent,
      isPublic: t.isPublic,
      ceremoniesCount: t._count.ceremonies,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    }));
  }

  async create(
    input: CreateTaitaInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<TaitaAdminItem> {
    const user = await this.prisma.user.findFirst({
      where: { id: input.userId, deletedAt: null },
      select: { id: true, email: true },
    });

    if (!user) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'El usuario asociado no existe.',
      });
    }

    const existingForUser = await this.prisma.taita.findUnique({
      where: { userId: input.userId },
    });
    if (existingForUser && !existingForUser.deletedAt) {
      throw new ConflictException({
        code: 'TAITA_ALREADY_EXISTS',
        message: 'Este usuario ya tiene un perfil de Taita registrado.',
      });
    }

    const slug = input.slug?.trim() || `${slugify(input.publicName)}-${Date.now().toString(36).slice(-4)}`;
    const existingSlug = await this.prisma.taita.findUnique({ where: { slug } });
    if (existingSlug) {
      throw new ConflictException({
        code: 'SLUG_ALREADY_EXISTS',
        message: `El slug "${slug}" ya está en uso.`,
      });
    }

    const taitaRole = await this.prisma.role.findUnique({
      where: { code: ROLE_CODES.TAITA },
      select: { id: true },
    });

    const created = await this.prisma.$transaction(async (tx) => {
      const taita = await tx.taita.create({
        data: {
          userId: input.userId,
          publicName: input.publicName,
          slug,
          photoUrl: input.photoUrl || null,
          authorizedBio: input.authorizedBio || null,
          trajectory: input.trajectory || null,
          experience: input.experience || null,
          lineage: input.lineage || null,
          lineageConsent: input.lineageConsent,
          isPublic: input.isPublic,
        },
        include: {
          user: {
            select: {
              email: true,
              profile: { select: { avatarUrl: true } },
            },
          },
          _count: { select: { ceremonies: true } },
        },
      });

      if (taitaRole) {
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: input.userId, roleId: taitaRole.id } },
          update: {},
          create: { userId: input.userId, roleId: taitaRole.id },
        });
      }

      return taita;
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'taitas',
      action: 'TAITA_CREATED',
      entityName: 'Taita',
      entityId: created.id,
      outcome: 'success',
      after: {
        publicName: created.publicName,
        lineageConsent: created.lineageConsent,
        isPublic: created.isPublic,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      userId: created.userId,
      userEmail: created.user.email,
      publicName: created.publicName,
      slug: created.slug,
      photoUrl: created.photoUrl ?? created.user.profile?.avatarUrl ?? null,
      authorizedBio: created.authorizedBio,
      trajectory: created.trajectory,
      experience: created.experience,
      lineage: created.lineage,
      lineageConsent: created.lineageConsent,
      isPublic: created.isPublic,
      ceremoniesCount: created._count.ceremonies,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async update(
    id: string,
    input: UpdateTaitaInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<TaitaAdminItem> {
    const existing = await this.prisma.taita.findFirst({
      where: { id, deletedAt: null },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de Taita no encontrado.',
      });
    }

    if (input.slug && input.slug !== existing.slug) {
      const dup = await this.prisma.taita.findUnique({ where: { slug: input.slug } });
      if (dup) {
        throw new ConflictException({
          code: 'SLUG_ALREADY_EXISTS',
          message: `El slug "${input.slug}" ya está en uso.`,
        });
      }
    }

    const updated = await this.prisma.taita.update({
      where: { id },
      data: {
        ...(input.publicName !== undefined ? { publicName: input.publicName } : {}),
        ...(input.slug !== undefined ? { slug: input.slug } : {}),
        ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl || null } : {}),
        ...(input.authorizedBio !== undefined
          ? { authorizedBio: input.authorizedBio || null }
          : {}),
        ...(input.trajectory !== undefined ? { trajectory: input.trajectory || null } : {}),
        ...(input.experience !== undefined ? { experience: input.experience || null } : {}),
        ...(input.lineage !== undefined ? { lineage: input.lineage || null } : {}),
        ...(input.lineageConsent !== undefined ? { lineageConsent: input.lineageConsent } : {}),
        ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
      },
      include: {
        user: {
          select: {
            email: true,
            profile: { select: { avatarUrl: true } },
          },
        },
        _count: { select: { ceremonies: true } },
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'taitas',
      action: 'TAITA_UPDATED',
      entityName: 'Taita',
      entityId: id,
      outcome: 'success',
      before: {
        lineageConsent: existing.lineageConsent,
        isPublic: existing.isPublic,
      },
      after: {
        lineageConsent: updated.lineageConsent,
        isPublic: updated.isPublic,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      userId: updated.userId,
      userEmail: updated.user.email,
      publicName: updated.publicName,
      slug: updated.slug,
      photoUrl: updated.photoUrl ?? updated.user.profile?.avatarUrl ?? null,
      authorizedBio: updated.authorizedBio,
      trajectory: updated.trajectory,
      experience: updated.experience,
      lineage: updated.lineage,
      lineageConsent: updated.lineageConsent,
      isPublic: updated.isPublic,
      ceremoniesCount: updated._count.ceremonies,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async softDelete(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.taita.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Perfil de Taita no encontrado.',
      });
    }

    await this.prisma.taita.update({
      where: { id },
      data: {
        isPublic: false,
        deletedAt: new Date(),
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'taitas',
      action: 'TAITA_DELETED',
      entityName: 'Taita',
      entityId: id,
      outcome: 'success',
      before: { publicName: existing.publicName },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Perfil de Taita archivado correctamente.' };
  }
}
