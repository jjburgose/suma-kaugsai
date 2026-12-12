import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createTaitaSchema,
  updateTaitaSchema,
  type CreateTaitaInput,
  type UpdateTaitaInput,
} from '@suma-kaugsai/shared-validation';
import { CurrentUser, Public, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TaitasService } from './taitas.service';

@ApiTags('Taitas')
@Controller('taitas')
export class TaitasController {
  constructor(private readonly taitasService: TaitasService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Listado público de Taitas activos (oculta linaje sin consentimiento)' })
  listPublic() {
    return this.taitasService.listPublic();
  }

  @Get()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAITAS_READ)
  @ApiOperation({ summary: 'Listado administrativo de Taitas' })
  listAdmin() {
    return this.taitasService.listAdmin();
  }

  @Post()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAITAS_CREATE)
  @ApiOperation({ summary: 'Registra un perfil de Taita y vincula su rol' })
  create(
    @Body(new ZodValidationPipe(createTaitaSchema)) body: CreateTaitaInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitasService.create(body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAITAS_UPDATE)
  @ApiOperation({ summary: 'Actualiza datos y consentimiento de linaje de un Taita' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTaitaSchema)) body: UpdateTaitaInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitasService.update(id, body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Delete(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TAITAS_DELETE)
  @ApiOperation({ summary: 'Eliminación lógica de un perfil de Taita' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitasService.softDelete(id, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
