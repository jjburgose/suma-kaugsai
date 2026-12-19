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
import { CeremonyServiceCategory } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createCabinBookingSchema,
  createCabinHostSchema,
  createCabinReviewSchema,
  createCabinSchema,
  requestEntityAddonsSchema,
  updateCabinAvailabilitySchema,
  updateCabinHostGovernanceSchema,
  updateCabinHostSchema,
  updateCabinSchema,
  type CreateCabinBookingInput,
  type CreateCabinHostInput,
  type CreateCabinInput,
  type CreateCabinReviewInput,
  type RequestEntityAddonsInput,
  type UpdateCabinAvailabilityInput,
  type UpdateCabinHostGovernanceInput,
  type UpdateCabinHostInput,
  type UpdateCabinInput,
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
import { CabinsService } from './cabins.service';

@ApiTags('Cabins')
@Controller('cabins')
export class CabinsController {
  constructor(private readonly cabinsService: CabinsService) {}

  // --- Público (sin dirección exacta ni contactos del anfitrión) ---
  @Public()
  @Get('public')
  @ApiOperation({
    summary:
      'Catálogo público de cabañas con búsqueda por ciudad, nombre o entidad (sin contacto ni dirección exacta)',
  })
  listPublic(
    @Query('search') search?: string,
    @Query('city') city?: string,
    @Query('host') host?: string,
    @Query('minGuests') minGuests?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('minRating') minRating?: string,
    @Query('onlyAvailable') onlyAvailable?: string,
    @Query('serviceCategory') serviceCategory?: CeremonyServiceCategory,
  ) {
    return this.cabinsService.listPublicCabins({
      search,
      city,
      host,
      minGuests: minGuests ? Number(minGuests) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      minRating: minRating ? Number(minRating) : undefined,
      onlyAvailable: onlyAvailable === 'true',
      serviceCategory,
    });
  }

  @Public()
  @Get('public/:slug')
  @ApiOperation({
    summary: 'Detalle público de una cabaña con fotografías, reseñas y descripción breve de la entidad',
  })
  getPublicBySlug(@Param('slug') slug: string) {
    return this.cabinsService.getPublicCabinBySlug(slug);
  }

  @Public()
  @Get('hosts/public/:slug')
  @ApiOperation({
    summary:
      'Vitrina pública condicionada de una entidad anfitriona de cabañas (solo si tiene marca pública habilitada)',
  })
  getPublicHostBySlug(@Param('slug') slug: string) {
    return this.cabinsService.getPublicHostBySlug(slug);
  }

  // --- Entidades Anfitrionas ---
  @Get('hosts')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CABINS_HOSTS_MANAGE,
    PERMISSIONS.CABINS_MANAGE_ALL,
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_READ,
  )
  @ApiOperation({ summary: 'Lista entidades administradoras de cabañas (propias para CABIN_ADMIN)' })
  listHosts(@CurrentUser() actor: AuthenticatedUser) {
    return this.cabinsService.listHosts(actor);
  }

  @Post('hosts')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_HOSTS_MANAGE, PERMISSIONS.CABINS_HOSTS_CREATE_OWN)
  @ApiOperation({
    summary:
      'Crea una entidad administradora de cabañas (soporta múltiples entidades por usuario anfitrión)',
  })
  createHost(
    @Body(new ZodValidationPipe(createCabinHostSchema)) body: CreateCabinHostInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.createHost(body, actor, this.extractMeta(req));
  }

  @Patch('hosts/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_HOSTS_MANAGE, PERMISSIONS.CABINS_HOSTS_UPDATE_OWN)
  @ApiOperation({
    summary: 'Actualiza una entidad administradora de cabañas (propia para CABIN_ADMIN)',
  })
  updateHost(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCabinHostSchema)) body: UpdateCabinHostInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.updateHost(id, body, actor, this.extractMeta(req));
  }

  @Post('hosts/:id/addons/request')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_HOSTS_MANAGE, PERMISSIONS.CABINS_HOSTS_UPDATE_OWN)
  @ApiOperation({
    summary: 'Solicita servicios adicionales mensuales para una entidad de cabañas',
  })
  requestHostAddons(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(requestEntityAddonsSchema)) body: RequestEntityAddonsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.requestHostAddons(id, body, actor, this.extractMeta(req));
  }

  @Patch('hosts/:id/governance')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CABINS_HOSTS_MANAGE)
  @ApiOperation({
    summary:
      'Aprobación, tarifas independientes, servicios mensuales, visibilidad y matriz de capacidades de una entidad de cabañas',
  })
  updateHostGovernance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCabinHostGovernanceSchema))
    body: UpdateCabinHostGovernanceInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.updateHostGovernance(id, body, actor, this.extractMeta(req));
  }

  // --- Reservas de Cabañas ---
  @Get('bookings')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CABINS_BOOKINGS_CREATE,
    PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
    PERMISSIONS.CABINS_READ,
    PERMISSIONS.CABINS_MANAGE_ALL,
  )
  @ApiOperation({
    summary:
      'Lista reservas de cabañas (revela dirección exacta y contacto únicamente cuando el pago está confirmado)',
  })
  listBookings(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('scope') scope?: string,
  ) {
    return this.cabinsService.listBookings(actor, scope === 'mine' ? 'mine' : 'all');
  }

  @Post('bookings')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_BOOKINGS_CREATE, PERMISSIONS.CABINS_MANAGE_ALL)
  @RequireVerifiedEmail('client_action')
  @ApiOperation({ summary: 'Crea una reserva de cabaña por fechas en estado pendiente_pago' })
  createBooking(
    @Body(new ZodValidationPipe(createCabinBookingSchema)) body: CreateCabinBookingInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.createBooking(body, actor, this.extractMeta(req));
  }

  @Post('bookings/:id/cancel')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CABINS_BOOKINGS_CREATE,
    PERMISSIONS.CABINS_BOOKINGS_READ_OWN,
    PERMISSIONS.CABINS_MANAGE_ALL,
  )
  @ApiOperation({ summary: 'Cancela una reserva de cabaña' })
  cancelBooking(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.cancelBooking(id, actor, this.extractMeta(req));
  }

  // --- Gestión Admin / CABIN_ADMIN de Cabañas ---
  @Get()
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.CABINS_READ,
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_MANAGE_ALL,
  )
  @ApiOperation({ summary: 'Lista cabañas para gestión (propias para CABIN_ADMIN, todas para Admin)' })
  listAdmin(@CurrentUser() actor: AuthenticatedUser) {
    return this.cabinsService.listAdminCabins(actor);
  }

  @Post()
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_CREATE, PERMISSIONS.CABINS_MANAGE_ALL)
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({ summary: 'Crea una cabaña con fotografías, tarifa y servicios clasificados' })
  create(
    @Body(new ZodValidationPipe(createCabinSchema)) body: CreateCabinInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.createCabin(body, actor, this.extractMeta(req));
  }

  @Patch(':id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_UPDATE_OWN, PERMISSIONS.CABINS_MANAGE_ALL)
  @ApiOperation({ summary: 'Actualiza una cabaña (validando propiedad ABAC para CABIN_ADMIN)' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCabinSchema)) body: UpdateCabinInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.updateCabin(id, body, actor, this.extractMeta(req));
  }

  @Patch(':id/availability')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_MANAGE_AVAILABILITY, PERMISSIONS.CABINS_MANAGE_ALL)
  @ApiOperation({
    summary: 'Cambia disponibilidad de una cabaña (disponible / ocupada / no_disponible / inactiva)',
  })
  updateAvailability(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCabinAvailabilitySchema)) body: UpdateCabinAvailabilityInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.updateAvailability(id, body, actor, this.extractMeta(req));
  }

  @Delete(':id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.CABINS_MANAGE_ALL)
  @ApiOperation({
    summary: 'Archiva una cabaña (exclusivo de Admin/SuperAdmin; CABIN_ADMIN solo puede inactivar)',
  })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.deleteCabin(id, actor, this.extractMeta(req));
  }

  // --- Reseñas Verificadas ---
  @Post(':id/reviews')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.CABINS_BOOKINGS_CREATE, PERMISSIONS.CABINS_MANAGE_ALL)
  @ApiOperation({ summary: 'Registra calificación (1–5 ★) solo tras reserva confirmada de la cabaña' })
  createReview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createCabinReviewSchema)) body: CreateCabinReviewInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.cabinsService.createReview(id, body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
