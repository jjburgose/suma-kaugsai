import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createMemorySchema,
  updateMemorySchema,
  type CreateMemoryInput,
  type UpdateMemoryInput,
} from '@suma-kaugsai/shared-validation';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { MemoriesService } from './memories.service';

@ApiTags('Memories')
@Controller('memories')
export class MemoriesController {
  constructor(private readonly service: MemoriesService) {}

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: typeof req.id === 'string' ? req.id : undefined,
    };
  }

  // ============================================================================
  // RUTAS PÚBLICAS (SOLO CEREMONIAS Y EVENTOS CON MEMORIAS PUBLICADAS)
  // ============================================================================

  @Public()
  @Get('public')
  @ApiOperation({
    summary: 'Lista únicamente memorias publicadas vinculadas a Ceremonias o Eventos Culturales',
  })
  listPublicMemories(
    @Query('sourceType') sourceType?: string,
    @Query('ceremonyId') ceremonyId?: string,
    @Query('culturalEventId') culturalEventId?: string,
    @Query('search') search?: string,
  ) {
    return this.service.listPublicMemories({ sourceType, ceremonyId, culturalEventId, search });
  }

  @Public()
  @Get('public/:slug')
  @ApiOperation({ summary: 'Detalle público de una Memoria multimedia de Suma Kaugsai' })
  getPublicMemory(@Param('slug') slug: string) {
    return this.service.getPublicMemoryBySlug(slug);
  }

  // ============================================================================
  // RUTAS DE GESTIÓN (ADMIN, COLABORADOR Y TAITA)
  // ============================================================================

  @ApiBearerAuth()
  @Get('admin')
  @RequireAnyPermission(
    PERMISSIONS.MEMORIES_READ_ADMIN,
    PERMISSIONS.MEMORIES_CREATE,
    PERMISSIONS.MEMORIES_PUBLISH,
  )
  @ApiOperation({ summary: 'Lista memorias en panel de gestión' })
  listAdminMemories() {
    return this.service.listAdminMemories();
  }

  @ApiBearerAuth()
  @Get('admin/sources')
  @RequireAnyPermission(
    PERMISSIONS.MEMORIES_READ_ADMIN,
    PERMISSIONS.MEMORIES_CREATE,
    PERMISSIONS.MEMORIES_UPDATE,
  )
  @ApiOperation({ summary: 'Lista ceremonias y eventos culturales vinculables a memorias' })
  listLinkableSources() {
    return this.service.listLinkableSources();
  }

  @ApiBearerAuth()
  @Post('admin')
  @RequirePermissions(PERMISSIONS.MEMORIES_CREATE)
  @ApiOperation({ summary: 'Crea una memoria vinculada a una ceremonia o evento cultural' })
  createMemory(
    @Body(new ZodValidationPipe(createMemorySchema)) body: CreateMemoryInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createMemory(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/:id')
  @RequireAnyPermission(PERMISSIONS.MEMORIES_UPDATE, PERMISSIONS.MEMORIES_PUBLISH)
  @ApiOperation({ summary: 'Actualiza contenido, medios o publicación de una memoria' })
  updateMemory(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMemorySchema)) body: UpdateMemoryInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateMemory(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Delete('admin/:id')
  @RequirePermissions(PERMISSIONS.MEMORIES_DELETE)
  @ApiOperation({ summary: 'Archiva y elimina lógicamente una memoria' })
  deleteMemory(
    @Param('id') id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.deleteMemory(id, user, this.extractMeta(req));
  }
}
