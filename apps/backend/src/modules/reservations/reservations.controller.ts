import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReservationStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  attendanceSchema,
  cancelReservationSchema,
  createReservationSchema,
  paginationQuerySchema,
  reviewDecisionSchema,
  transitionReservationStatusSchema,
  type AttendanceInput,
  type CancelReservationInput,
  type CreateReservationInput,
  type ReviewDecisionInput,
  type TransitionReservationStatusInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { ReservationsService } from './reservations.service';

const listReservationsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(ReservationStatus).optional(),
  ceremonyId: z.string().uuid().optional(),
  scope: z.enum(['mine', 'all']).optional(),
});

type ListReservationsQueryInput = z.infer<typeof listReservationsQuerySchema>;

@ApiTags('Reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Get()
  @RequireAnyPermission(
    PERMISSIONS.RESERVATIONS_READ,
    PERMISSIONS.RESERVATIONS_READ_ASSIGNED,
    PERMISSIONS.RESERVATIONS_READ_OWN,
  )
  @ApiOperation({ summary: 'Listado de reservas filtrado por alcance (nunca incluye datos médicos)' })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listReservationsQuerySchema)) query: ListReservationsQueryInput,
  ) {
    return this.reservationsService.listForActor(actor, query);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.RESERVATIONS_CREATE)
  @RequireVerifiedEmail('client_action')
  @ApiOperation({ summary: 'Crea una reserva atómica con bloqueo FOR UPDATE sobre cupos' })
  create(
    @Body(new ZodValidationPipe(createReservationSchema)) body: CreateReservationInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.create(body, actor, this.extractMeta(req));
  }

  @Get(':id')
  @RequireAnyPermission(
    PERMISSIONS.RESERVATIONS_READ,
    PERMISSIONS.RESERVATIONS_READ_ASSIGNED,
    PERMISSIONS.RESERVATIONS_READ_OWN,
  )
  @ApiOperation({ summary: 'Detalle de una reserva con historial de estados' })
  findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.reservationsService.findByIdForActor(id, actor);
  }

  @Post(':id/start-review')
  @RequirePermissions(PERMISSIONS.RESERVATIONS_REVIEW)
  @ApiOperation({ summary: 'Pasa una reserva de pendiente_revision a en_revision' })
  startReview(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.startReview(id, actor, this.extractMeta(req));
  }

  @Post(':id/approve')
  @RequirePermissions(PERMISSIONS.RESERVATIONS_APPROVE)
  @ApiOperation({ summary: 'Aprueba una reserva con justificación y habilita pendiente_pago' })
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewDecisionSchema)) body: ReviewDecisionInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.approve(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/reject')
  @RequirePermissions(PERMISSIONS.RESERVATIONS_REJECT)
  @ApiOperation({ summary: 'Rechaza una reserva, libera cupo y promueve lista de espera' })
  reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(reviewDecisionSchema)) body: ReviewDecisionInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.reject(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancela una reserva (propietario o admin), libera cupo y promueve lista de espera' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(cancelReservationSchema)) body: CancelReservationInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.cancel(id, body, actor, this.extractMeta(req));
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.RESERVATIONS_UPDATE)
  @ApiOperation({ summary: 'Transición controlada por máquina de 11 estados e invariantes' })
  transitionStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(transitionReservationStatusSchema))
    body: TransitionReservationStatusInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.transitionStatus(id, body, actor, this.extractMeta(req));
  }

  @Patch(':id/attendance')
  @RequirePermissions(PERMISSIONS.RESERVATIONS_ATTENDANCE)
  @ApiOperation({ summary: 'Registra asistencia o inasistencia en reserva confirmada' })
  markAttendance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(attendanceSchema)) body: AttendanceInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.reservationsService.markAttendance(id, body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
