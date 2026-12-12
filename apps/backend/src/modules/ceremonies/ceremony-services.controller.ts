import {
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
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
import { CeremonyServiceCategory, ServiceScope } from '@prisma/client';
import { PERMISSIONS, type ServiceCatalogItem } from '@suma-kaugsai/shared-types';
import {
  createServiceCatalogSchema,
  updateServiceCatalogSchema,
  type CreateServiceCatalogInput,
  type UpdateServiceCatalogInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, RequireAnyPermission, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Ceremony Services Catalog')
@ApiBearerAuth()
@Controller('ceremony-services/catalog')
export class CeremonyServicesCatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequireAnyPermission(
    PERMISSIONS.CEREMONIES_READ,
    PERMISSIONS.CEREMONIES_CREATE,
    PERMISSIONS.CABINS_READ,
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_CREATE,
  )
  @ApiOperation({
    summary: 'Lista el catálogo global clasificado de servicios (ceremonia, cabaña o ambos)',
  })
  async list(@Query('scope') scope?: ServiceScope): Promise<ServiceCatalogItem[]> {
    const whereScope =
      scope === ServiceScope.ceremonia
        ? { scope: { in: [ServiceScope.ceremonia, ServiceScope.ambos] } }
        : scope === ServiceScope.cabana
          ? { scope: { in: [ServiceScope.cabana, ServiceScope.ambos] } }
          : {};

    const rows = await this.prisma.serviceCatalog.findMany({
      where: { deletedAt: null, ...whereScope },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      scope: r.scope,
      description: r.description,
      defaultPrice: Number(r.defaultPrice),
      defaultCapacity: r.defaultCapacity,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  @Post()
  @RequireAnyPermission(
    PERMISSIONS.CEREMONIES_CREATE,
    PERMISSIONS.CABINS_CREATE,
    PERMISSIONS.CABINS_MANAGE_ALL,
  )
  @ApiOperation({ summary: 'Crea un servicio reutilizable clasificado por ámbito (ceremonia, cabaña o ambos)' })
  async create(
    @Body(new ZodValidationPipe(createServiceCatalogSchema)) body: CreateServiceCatalogInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ): Promise<ServiceCatalogItem> {
    const canManageGlobal =
      actor.permissionSet.has(PERMISSIONS.CEREMONIES_CREATE) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    const resolvedScope = canManageGlobal
      ? (body.scope as ServiceScope)
      : ServiceScope.cabana;

    const code =
      body.code?.trim().toUpperCase() ||
      `SRV_${body.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .slice(0, 36)}_${Date.now().toString(36).slice(-4).toUpperCase()}`;

    const dup = await this.prisma.serviceCatalog.findUnique({ where: { code } });
    if (dup) {
      throw new ConflictException({
        code: 'SERVICE_CODE_EXISTS',
        message: `Ya existe un servicio con el código "${code}".`,
      });
    }

    const created = await this.prisma.serviceCatalog.create({
      data: {
        code,
        name: body.name,
        category: body.category as CeremonyServiceCategory,
        scope: resolvedScope,
        description: body.description || null,
        defaultPrice: body.defaultPrice,
        defaultCapacity: body.defaultCapacity ?? null,
        isActive: body.isActive,
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'ceremonies',
      action: 'SERVICE_CATALOG_CREATED',
      entityName: 'ServiceCatalog',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, name: created.name, defaultPrice: Number(created.defaultPrice) },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return {
      id: created.id,
      code: created.code,
      name: created.name,
      category: created.category,
      scope: created.scope,
      description: created.description,
      defaultPrice: Number(created.defaultPrice),
      defaultCapacity: created.defaultCapacity,
      isActive: created.isActive,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  @Patch(':id')
  @RequireAnyPermission(
    PERMISSIONS.CEREMONIES_UPDATE,
    PERMISSIONS.CABINS_UPDATE_OWN,
    PERMISSIONS.CABINS_MANAGE_ALL,
  )
  @ApiOperation({ summary: 'Actualiza un servicio del catálogo global' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateServiceCatalogSchema)) body: UpdateServiceCatalogInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ): Promise<ServiceCatalogItem> {
    const existing = await this.prisma.serviceCatalog.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Servicio del catálogo no encontrado.',
      });
    }

    const canManageGlobal =
      actor.permissionSet.has(PERMISSIONS.CEREMONIES_UPDATE) ||
      actor.permissionSet.has(PERMISSIONS.CABINS_MANAGE_ALL);

    if (!canManageGlobal && existing.scope !== ServiceScope.cabana) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_SCOPE',
        message: 'Solo puedes modificar servicios exclusivos del ámbito de cabañas.',
      });
    }

    const nextScope =
      body.scope !== undefined
        ? canManageGlobal
          ? (body.scope as ServiceScope)
          : ServiceScope.cabana
        : undefined;

    const updated = await this.prisma.serviceCatalog.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.category !== undefined ? { category: body.category as CeremonyServiceCategory } : {}),
        ...(nextScope !== undefined ? { scope: nextScope } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(body.defaultPrice !== undefined ? { defaultPrice: body.defaultPrice } : {}),
        ...(body.defaultCapacity !== undefined ? { defaultCapacity: body.defaultCapacity } : {}),
        ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'ceremonies',
      action: 'SERVICE_CATALOG_UPDATED',
      entityName: 'ServiceCatalog',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, defaultPrice: Number(updated.defaultPrice), isActive: updated.isActive },
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      category: updated.category,
      scope: updated.scope,
      description: updated.description,
      defaultPrice: Number(updated.defaultPrice),
      defaultCapacity: updated.defaultCapacity,
      isActive: updated.isActive,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  @Delete(':id')
  @RequireAnyPermission(PERMISSIONS.CEREMONIES_UPDATE, PERMISSIONS.CABINS_MANAGE_ALL)
  @ApiOperation({ summary: 'Archiva lógicamente un servicio del catálogo global' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    const existing = await this.prisma.serviceCatalog.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Servicio del catálogo no encontrado.',
      });
    }

    await this.prisma.serviceCatalog.update({
      where: { id },
      data: { isActive: false, deletedAt: new Date() },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'ceremonies',
      action: 'SERVICE_CATALOG_DELETED',
      entityName: 'ServiceCatalog',
      entityId: id,
      outcome: 'success',
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });

    return { message: 'Servicio archivado del catálogo.' };
  }
}
