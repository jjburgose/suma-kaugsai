import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createHealthScreeningSchema,
  updateHealthScreeningReviewSchema,
  type CreateHealthScreeningInput,
  type UpdateHealthScreeningReviewInput,
} from '@suma-kaugsai/shared-validation';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { HealthScreeningsService } from './health-screenings.service';

@ApiTags('Health Screenings (Segregated Sensitive Module)')
@ApiBearerAuth()
@Controller('health-screenings')
export class HealthScreeningsController {
  constructor(private readonly healthScreeningsService: HealthScreeningsService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.HEALTH_SCREENINGS_CREATE_OWN)
  @RequireVerifiedEmail('client_action')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  @ApiOperation({
    summary: 'Registra consentimiento Ley 1581 y cifra tamizaje de salud (AES-256-GCM)',
  })
  create(
    @Body(new ZodValidationPipe(createHealthScreeningSchema)) body: CreateHealthScreeningInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.healthScreeningsService.create(body, actor, this.extractMeta(req));
  }

  @Get(':reservationId')
  @RequireAnyPermission(
    PERMISSIONS.HEALTH_SCREENINGS_READ_OWN,
    PERMISSIONS.HEALTH_SCREENINGS_READ_ASSIGNED,
    PERMISSIONS.HEALTH_SCREENINGS_READ_ALL,
  )
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @Header('Expires', '0')
  @ApiOperation({
    summary:
      'Consulta descifrada en memoria bajo política ABAC y registro obligatorio en accesos_datos_sensibles',
  })
  readByReservation(
    @Param('reservationId', ParseUUIDPipe) reservationId: string,
    @Query('reason') reason: string | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.healthScreeningsService.readByReservationId(
      reservationId,
      actor,
      reason,
      this.extractMeta(req),
    );
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.HEALTH_SCREENINGS_UPDATE_REVIEW)
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({ summary: 'Actualiza indicador de riesgo del tamizaje (auditado)' })
  updateReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateHealthScreeningReviewSchema))
    body: UpdateHealthScreeningReviewInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.healthScreeningsService.updateReview(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/revoke-consent')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Revoca consentimiento de salud y ejecuta purga criptográfica (Ley 1581)',
  })
  revokeConsent(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.healthScreeningsService.revokeConsent(id, actor, this.extractMeta(req));
  }

  @Get(':id/access-logs')
  @RequirePermissions(PERMISSIONS.HEALTH_SCREENINGS_AUDIT_READ)
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({ summary: 'Consulta el historial de accesos sensibles del tamizaje' })
  listAccessLogs(@Param('id', ParseUUIDPipe) id: string) {
    return this.healthScreeningsService.listAccessLogs(id);
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
