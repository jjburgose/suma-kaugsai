import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createTaitaObservationSchema,
  type CreateTaitaObservationInput,
} from '@suma-kaugsai/shared-validation';
import { CurrentUser, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TaitaPanelService } from './taita-panel.service';

@ApiTags('Taita Panel')
@ApiBearerAuth()
@Controller('taita-panel')
export class TaitaPanelController {
  constructor(private readonly taitaPanelService: TaitaPanelService) {}

  @Get('ceremonies')
  @RequirePermissions(PERMISSIONS.TAITAS_PANEL_ACCESS)
  @ApiOperation({ summary: 'Lista ceremonias asignadas al Taita autenticado' })
  listCeremonies(@CurrentUser() actor: AuthenticatedUser) {
    return this.taitaPanelService.listAssignedCeremonies(actor);
  }

  @Get('ceremonies/:ceremonyId/participants')
  @RequirePermissions(PERMISSIONS.TAITAS_PANEL_ACCESS)
  @ApiOperation({
    summary: 'Lista participantes de una ceremonia asignada al Taita (bloquea 403 si no está asignado)',
  })
  listParticipants(
    @Param('ceremonyId', ParseUUIDPipe) ceremonyId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitaPanelService.listCeremonyParticipants(ceremonyId, actor, this.extractMeta(req));
  }

  @Get('reservations/:reservationId/observations')
  @RequirePermissions(PERMISSIONS.TAITA_NOTES_READ_ASSIGNED)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Lee observaciones privadas del Taita (descifradas AES-256-GCM en memoria, sin caché)',
  })
  listObservations(
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitaPanelService.listObservations(reservationId, actor, this.extractMeta(req));
  }

  @Post('reservations/:reservationId/observations')
  @RequirePermissions(PERMISSIONS.TAITA_NOTES_CREATE_ASSIGNED)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Registra observación privada del Taita cifrada con AES-256-GCM + AAD' })
  createObservation(
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
    @Body(new ZodValidationPipe(createTaitaObservationSchema)) body: CreateTaitaObservationInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitaPanelService.createObservation(
      reservationId,
      body,
      actor,
      this.extractMeta(req),
    );
  }

  @Patch('observations/:id')
  @RequirePermissions(PERMISSIONS.TAITA_NOTES_UPDATE_OWN)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Actualiza observación privada propia del Taita' })
  updateObservation(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createTaitaObservationSchema)) body: CreateTaitaObservationInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.taitaPanelService.updateObservation(id, body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
