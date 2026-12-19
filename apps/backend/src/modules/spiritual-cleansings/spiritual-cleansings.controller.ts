import { Body, Controller, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createCleansingRequestSchema,
  createCleansingServiceSchema,
  createCleansingTaitaNoteSchema,
  updateCleansingRequestStatusSchema,
  updateCleansingServiceSchema,
  updateTaitaCleansingProfileSchema,
  type CreateCleansingRequestInput,
  type CreateCleansingServiceInput,
  type CreateCleansingTaitaNoteInput,
  type UpdateCleansingRequestStatusInput,
  type UpdateCleansingServiceInput,
  type UpdateTaitaCleansingProfileInput,
} from '@suma-kaugsai/shared-validation';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SpiritualCleansingsService } from './spiritual-cleansings.service';

@ApiTags('Spiritual Cleansings')
@Controller('spiritual-cleansings')
export class SpiritualCleansingsController {
  constructor(private readonly service: SpiritualCleansingsService) {}

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: typeof req.id === 'string' ? req.id : undefined,
    };
  }

  // ============================================================================
  // RUTAS PÚBLICAS
  // ============================================================================

  @Public()
  @Get('public/services')
  @ApiOperation({ summary: 'Lista catálogo público de tipos de limpiezas espirituales' })
  listPublicServices() {
    return this.service.listPublicServices();
  }

  @Public()
  @Get('public/taitas')
  @ApiOperation({ summary: 'Lista Taitas disponibles para realizar limpiezas espirituales' })
  listPublicTaitas() {
    return this.service.listPublicCleansingTaitas();
  }

  // ============================================================================
  // RUTAS CLIENTE
  // ============================================================================

  @ApiBearerAuth()
  @Post('requests')
  @RequirePermissions(PERMISSIONS.CLEANSINGS_CREATE_OWN)
  @RequireVerifiedEmail('client_action')
  @ApiOperation({
    summary: 'Crea solicitud de limpia espiritual con el Taita seleccionado (motivo cifrado)',
  })
  createRequest(
    @Body(new ZodValidationPipe(createCleansingRequestSchema)) body: CreateCleansingRequestInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createRequest(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('my-requests')
  @RequirePermissions(PERMISSIONS.CLEANSINGS_READ_OWN)
  @ApiOperation({ summary: 'Lista solicitudes de limpia espiritual del Cliente autenticado' })
  listMyRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listMyRequests(user);
  }

  // ============================================================================
  // RUTAS ADMINISTRACIÓN Y TAITA
  // ============================================================================

  @ApiBearerAuth()
  @Get('admin/services')
  @RequireAnyPermission(
    PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
    PERMISSIONS.CLEANSINGS_READ_ALL,
    PERMISSIONS.CLEANSINGS_MANAGE_ALL,
  )
  listAdminServices() {
    return this.service.listAdminServices();
  }

  @ApiBearerAuth()
  @Post('admin/services')
  @RequirePermissions(PERMISSIONS.CLEANSINGS_SERVICES_MANAGE)
  createService(
    @Body(new ZodValidationPipe(createCleansingServiceSchema)) body: CreateCleansingServiceInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createService(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/services/:id')
  @RequirePermissions(PERMISSIONS.CLEANSINGS_SERVICES_MANAGE)
  updateService(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCleansingServiceSchema)) body: UpdateCleansingServiceInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateService(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin/taitas')
  @RequireAnyPermission(
    PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
    PERMISSIONS.CLEANSINGS_MANAGE_ALL,
    PERMISSIONS.TAITAS_READ,
  )
  listTaitasConfig() {
    return this.service.listTaitasConfig();
  }

  @ApiBearerAuth()
  @Patch('admin/taitas/:taitaId/profile')
  @RequireAnyPermission(
    PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
    PERMISSIONS.CLEANSINGS_MANAGE_ALL,
    PERMISSIONS.TAITAS_UPDATE,
    PERMISSIONS.CLEANSINGS_MANAGE_ASSIGNED,
  )
  updateTaitaCleansingProfile(
    @Param('taitaId') taitaId: string,
    @Body(new ZodValidationPipe(updateTaitaCleansingProfileSchema))
    body: UpdateTaitaCleansingProfileInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateTaitaCleansingProfile(taitaId, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin/requests')
  @RequireAnyPermission(
    PERMISSIONS.CLEANSINGS_READ_ALL,
    PERMISSIONS.CLEANSINGS_MANAGE_ALL,
    PERMISSIONS.CLEANSINGS_READ_ASSIGNED,
  )
  listAdminOrTaitaRequests(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listAdminOrTaitaRequests(user);
  }

  @ApiBearerAuth()
  @Patch('admin/requests/:id/status')
  @RequireAnyPermission(
    PERMISSIONS.CLEANSINGS_MANAGE_ALL,
    PERMISSIONS.CLEANSINGS_MANAGE_ASSIGNED,
  )
  updateRequestStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCleansingRequestStatusSchema))
    body: UpdateCleansingRequestStatusInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateRequestStatus(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin/requests/:id/notes')
  @RequireAnyPermission(PERMISSIONS.CLEANSINGS_NOTES_OWN, PERMISSIONS.CLEANSINGS_MANAGE_ALL)
  listNotes(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.listNotes(id, user);
  }

  @ApiBearerAuth()
  @Post('admin/requests/:id/notes')
  @RequirePermissions(PERMISSIONS.CLEANSINGS_NOTES_OWN)
  addNote(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(createCleansingTaitaNoteSchema)) body: CreateCleansingTaitaNoteInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.addNote(id, body, user, this.extractMeta(req));
  }
}
