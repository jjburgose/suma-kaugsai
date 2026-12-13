import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS, type MalocaItem } from '@suma-kaugsai/shared-types';
import {
  createMalocaSchema,
  updateMalocaSchema,
  type CreateMalocaInput,
  type UpdateMalocaInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';

function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
}

function normalizeGallery(raw: Prisma.JsonValue | null): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function normalizeSocialLinks(raw: Prisma.JsonValue | null): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string' && v.trim().length > 0) {
      out[k] = v.trim();
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

@ApiTags('Malocas')
@Controller('malocas')
export class MalocasController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Lista Malocas públicas y activas con fotografías y ubicación' })
  async listPublic(): Promise<MalocaItem[]> {
    const rows = await this.prisma.maloca.findMany({
      where: { isActive: true, isPublic: true, deletedAt: null },
      include: { _count: { select: { ceremonies: { where: { deletedAt: null } } } } },
      orderBy: [{ name: 'asc' }],
    });
    return rows.map((m) => this.mapMaloca(m, true));
  }

  @Get()
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED)
  @ApiOperation({ summary: 'Lista todas las Malocas para administración y creación de ceremonias' })
  async listAdmin(@Query('includeInactive') includeInactive?: string): Promise<MalocaItem[]> {
    const rows = await this.prisma.maloca.findMany({
      where: {
        deletedAt: null,
        ...(includeInactive === 'true' ? {} : { isActive: true }),
      },
      include: { _count: { select: { ceremonies: { where: { deletedAt: null } } } } },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return rows.map((m) => this.mapMaloca(m, false));
  }

  @Post()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_CREATE)
  @ApiOperation({ summary: 'Crea una nueva Maloca con fotografías, capacidad y ubicación' })
  async create(
    @Body(new ZodValidationPipe(createMalocaSchema)) body: CreateMalocaInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ): Promise<MalocaItem> {
    const baseSlug = body.slug?.trim() || slugify(body.name) || 'maloca';
    let slug = baseSlug;
    let counter = 1;
    while (await this.prisma.maloca.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const created = await this.prisma.maloca.create({
      data: {
        slug,
        name: body.name.trim(),
        shortDesc: body.shortDesc?.trim() || null,
        description: body.description.trim(),
        location: body.location.trim(),
        addressDetails: body.addressDetails?.trim() || null,
        maxCapacity: body.maxCapacity,
        amenities: body.amenities?.trim() || null,
        coverImageUrl: body.coverImageUrl?.trim() || null,
        galleryUrls: body.galleryUrls ?? [],
        mapUrl: body.mapUrl?.trim() || null,
        contactWhatsapp: body.contactWhatsapp?.trim() || null,
        socialLinks: body.socialLinks
          ? (normalizeSocialLinks(body.socialLinks as Prisma.JsonValue) ?? undefined)
          : undefined,
        showSocialLinksPublicly: Boolean(body.showSocialLinksPublicly),
        isActive: body.isActive,
        isPublic: body.isPublic,
      },
      include: { _count: { select: { ceremonies: { where: { deletedAt: null } } } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'malocas',
      action: 'MALOCA_CREATED',
      entityName: 'Maloca',
      entityId: created.id,
      outcome: 'success',
      after: { name: created.name, location: created.location, maxCapacity: created.maxCapacity },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return this.mapMaloca(created);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_UPDATE)
  @ApiOperation({ summary: 'Actualiza datos, fotografías o capacidad de una Maloca' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateMalocaSchema)) body: UpdateMalocaInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ): Promise<MalocaItem> {
    const existing = await this.prisma.maloca.findFirst({
      where: { id, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Maloca no encontrada.',
      });
    }

    const updated = await this.prisma.maloca.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.shortDesc !== undefined ? { shortDesc: body.shortDesc.trim() || null } : {}),
        ...(body.description !== undefined ? { description: body.description.trim() } : {}),
        ...(body.location !== undefined ? { location: body.location.trim() } : {}),
        ...(body.addressDetails !== undefined
          ? { addressDetails: body.addressDetails.trim() || null }
          : {}),
        ...(body.maxCapacity !== undefined ? { maxCapacity: body.maxCapacity } : {}),
        ...(body.amenities !== undefined ? { amenities: body.amenities.trim() || null } : {}),
        ...(body.coverImageUrl !== undefined
          ? { coverImageUrl: body.coverImageUrl.trim() || null }
          : {}),
        ...(body.galleryUrls !== undefined ? { galleryUrls: body.galleryUrls } : {}),
        ...(body.mapUrl !== undefined ? { mapUrl: body.mapUrl.trim() || null } : {}),
        ...(body.contactWhatsapp !== undefined
          ? { contactWhatsapp: body.contactWhatsapp.trim() || null }
          : {}),
        ...(body.socialLinks !== undefined
          ? {
              socialLinks:
                normalizeSocialLinks(body.socialLinks as Prisma.JsonValue) ?? Prisma.JsonNull,
            }
          : {}),
        ...(body.showSocialLinksPublicly !== undefined
          ? { showSocialLinksPublicly: body.showSocialLinksPublicly }
          : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
        ...(body.isPublic !== undefined ? { isPublic: body.isPublic } : {}),
      },
      include: { _count: { select: { ceremonies: { where: { deletedAt: null } } } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'malocas',
      action: 'MALOCA_UPDATED',
      entityName: 'Maloca',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, maxCapacity: updated.maxCapacity },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return this.mapMaloca(updated);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_DELETE)
  @ApiOperation({ summary: 'Archiva (soft delete) una Maloca' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.maloca.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Maloca no encontrada.',
      });
    }

    await this.prisma.maloca.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false, isPublic: false },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'malocas',
      action: 'MALOCA_DELETED',
      entityName: 'Maloca',
      entityId: id,
      outcome: 'success',
      before: { name: existing.name },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return { message: `Maloca "${existing.name}" archivada correctamente.` };
  }

  private mapMaloca(
    m: {
      id: string;
      slug: string;
      name: string;
      shortDesc: string | null;
      description: string;
      location: string;
      addressDetails: string | null;
      maxCapacity: number;
      amenities: string | null;
      coverImageUrl: string | null;
      galleryUrls: Prisma.JsonValue | null;
      mapUrl: string | null;
      contactWhatsapp: string | null;
      socialLinks: Prisma.JsonValue | null;
      showSocialLinksPublicly: boolean;
      isActive: boolean;
      isPublic: boolean;
      createdAt: Date;
      updatedAt: Date;
      _count: { ceremonies: number };
    },
    publicOnly = false,
  ): MalocaItem {
    const parsedLinks = normalizeSocialLinks(m.socialLinks);
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      shortDesc: m.shortDesc,
      description: m.description,
      location: m.location,
      addressDetails: m.addressDetails,
      maxCapacity: m.maxCapacity,
      amenities: m.amenities,
      coverImageUrl: m.coverImageUrl,
      galleryUrls: normalizeGallery(m.galleryUrls),
      mapUrl: m.mapUrl,
      contactWhatsapp: !publicOnly || m.showSocialLinksPublicly ? m.contactWhatsapp : null,
      socialLinks: !publicOnly || m.showSocialLinksPublicly ? parsedLinks : null,
      showSocialLinksPublicly: m.showSocialLinksPublicly,
      isActive: m.isActive,
      isPublic: m.isPublic,
      ceremoniesCount: m._count.ceremonies,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }
}
