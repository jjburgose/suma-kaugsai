import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CeremonyStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createCeremonySchema,
  publishCeremonySchema,
  updateCeremonySchema,
  type CreateCeremonyInput,
  type PublishCeremonyInput,
  type UpdateCeremonyInput,
} from '@suma-kaugsai/shared-validation';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CeremoniesService } from './ceremonies.service';

@ApiTags('Ceremonies')
@Controller('ceremonies')
export class CeremoniesController {
  constructor(private readonly ceremoniesService: CeremoniesService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Calendario público de ceremonias con cupos en tiempo real' })
  listPublic() {
    return this.ceremoniesService.listPublic();
  }

  @Public()
  @Get('public/:slugOrId')
  @ApiOperation({ summary: 'Detalle público de una ceremonia publicada' })
  findPublic(@Param('slugOrId') slugOrId: string) {
    return this.ceremoniesService.findPublicBySlugOrId(slugOrId);
  }

  @Get()
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED)
  @ApiOperation({ summary: 'Listado de ceremonias (administrativo o asignadas al Taita)' })
  listForActor(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('status') status?: CeremonyStatus,
  ) {
    return this.ceremoniesService.listForActor(actor, status);
  }

  @Get(':id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED)
  @ApiOperation({ summary: 'Detalle operativo de una ceremonia' })
  findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ceremoniesService.findByIdForActor(id, actor);
  }

  @Post()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_CREATE)
  @ApiOperation({ summary: 'Crea una ceremonia en estado borrador y asigna Taitas' })
  create(
    @Body(new ZodValidationPipe(createCeremonySchema)) body: CreateCeremonyInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ceremoniesService.create(body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_UPDATE)
  @ApiOperation({ summary: 'Actualiza datos y asignación de Taitas de una ceremonia' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCeremonySchema)) body: UpdateCeremonyInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ceremoniesService.update(id, body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch(':id/publish')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_PUBLISH)
  @ApiOperation({ summary: 'Publica o cambia estado operativo de una ceremonia' })
  publish(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(publishCeremonySchema)) body: PublishCeremonyInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ceremoniesService.publishStatus(id, body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Delete(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CEREMONIES_DELETE)
  @ApiOperation({ summary: 'Archivado lógico de ceremonia' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ceremoniesService.softDelete(id, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
