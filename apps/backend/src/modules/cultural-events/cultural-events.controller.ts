import { Body, Controller, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  approveCulturalEventSchema,
  createCulturalEventCategorySchema,
  createCulturalEventSchema,
  createCulturalOrganizerSchema,
  registerCulturalEventSchema,
  updateCulturalEventCategorySchema,
  updateCulturalEventRegistrationStatusSchema,
  updateCulturalEventSchema,
  updateCulturalOrganizerGovernanceSchema,
  updateCulturalOrganizerSchema,
  type ApproveCulturalEventInput,
  type CreateCulturalEventCategoryInput,
  type CreateCulturalEventInput,
  type CreateCulturalOrganizerInput,
  type RegisterCulturalEventInput,
  type UpdateCulturalEventCategoryInput,
  type UpdateCulturalEventInput,
  type UpdateCulturalEventRegistrationStatusInput,
  type UpdateCulturalOrganizerGovernanceInput,
  type UpdateCulturalOrganizerInput,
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
import { CulturalEventsService } from './cultural-events.service';

@ApiTags('Cultural Events')
@Controller('cultural-events')
export class CulturalEventsController {
  constructor(private readonly service: CulturalEventsService) {}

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
  @Get('public/categories')
  @ApiOperation({ summary: 'Lista categorías curadas de eventos culturales' })
  listPublicCategories() {
    return this.service.listPublicCategories();
  }

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Lista agenda pública de eventos culturales aprobados' })
  listPublicEvents(
    @Query('category') categorySlug?: string,
    @Query('modality') modality?: string,
    @Query('isFree') isFree?: string,
    @Query('search') search?: string,
    @Query('includePast') includePast?: string,
  ) {
    return this.service.listPublicEvents({
      categorySlug,
      modality,
      isFree,
      search,
      includePast: includePast === 'true',
    });
  }

  @Public()
  @Get('public/:slug')
  @ApiOperation({ summary: 'Detalle público de un evento cultural' })
  getPublicEvent(@Param('slug') slug: string) {
    return this.service.getPublicEventBySlug(slug);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('public/:slug/register')
  @ApiOperation({
    summary: 'Inscripción abierta a evento cultural (sin necesidad de registro previo)',
  })
  registerAsGuest(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(registerCulturalEventSchema)) body: RegisterCulturalEventInput,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.registerForEvent(slug, body, null, this.extractMeta(req));
  }

  // ============================================================================
  // RUTAS CLIENTE AUTENTICADO
  // ============================================================================

  @ApiBearerAuth()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @Post(':slug/register')
  @ApiOperation({ summary: 'Inscripción a evento cultural como Cliente autenticado' })
  registerAsAuthenticated(
    @Param('slug') slug: string,
    @Body(new ZodValidationPipe(registerCulturalEventSchema)) body: RegisterCulturalEventInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.registerForEvent(slug, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('my-registrations')
  @ApiOperation({ summary: 'Lista las inscripciones a eventos culturales del Cliente actual' })
  listMyRegistrations(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listMyRegistrations(user);
  }

  // ============================================================================
  // RUTAS ADMINISTRATIVAS Y DE ORGANIZADORES CULTURALES (ABAC)
  // ============================================================================

  @ApiBearerAuth()
  @Get('admin/categories')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_CATEGORIES_MANAGE,
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_READ,
    PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
  )
  @ApiOperation({ summary: 'Lista categorías culturales para administración' })
  listAdminCategories() {
    return this.service.listAdminCategories();
  }

  @ApiBearerAuth()
  @Post('admin/categories')
  @RequirePermissions(PERMISSIONS.CULTURAL_EVENTS_CATEGORIES_MANAGE)
  @ApiOperation({ summary: 'Crea una categoría cultural curada' })
  createCategory(
    @Body(new ZodValidationPipe(createCulturalEventCategorySchema))
    body: CreateCulturalEventCategoryInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createCategory(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/categories/:id')
  @RequirePermissions(PERMISSIONS.CULTURAL_EVENTS_CATEGORIES_MANAGE)
  @ApiOperation({ summary: 'Actualiza una categoría cultural curada' })
  updateCategory(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCulturalEventCategorySchema))
    body: UpdateCulturalEventCategoryInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateCategory(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin/organizers')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE,
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN,
    PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
  )
  @ApiOperation({ summary: 'Lista organizadores culturales (global para admin, propios para aliado)' })
  listOrganizers(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listOrganizers(user);
  }

  @ApiBearerAuth()
  @Post('admin/organizers')
  @ApiOperation({ summary: 'Crea un perfil de organizador cultural (cliente o admin)' })
  createOrganizer(
    @Body(new ZodValidationPipe(createCulturalOrganizerSchema)) body: CreateCulturalOrganizerInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createOrganizer(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/organizers/:id')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE,
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_ORGANIZER_MANAGE_OWN,
  )
  @ApiOperation({ summary: 'Actualiza datos básicos del organizador cultural' })
  updateOrganizer(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCulturalOrganizerSchema)) body: UpdateCulturalOrganizerInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateOrganizer(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/organizers/:id/governance')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE,
    PERMISSIONS.CULTURAL_EVENTS_APPROVE,
  )
  @ApiOperation({ summary: 'Aprueba y configura tarifas, privacidad y capacidades de un organizador' })
  updateOrganizerGovernance(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCulturalOrganizerGovernanceSchema))
    body: UpdateCulturalOrganizerGovernanceInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateOrganizerGovernance(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_READ,
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
  )
  @ApiOperation({ summary: 'Lista eventos culturales en panel administrativo (ABAC)' })
  listAdminEvents(@CurrentUser() user: AuthenticatedUser) {
    return this.service.listAdminEvents(user);
  }

  @ApiBearerAuth()
  @Post('admin')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_CREATE_OWN,
  )
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({ summary: 'Crea un evento cultural en categoría curada' })
  createEvent(
    @Body(new ZodValidationPipe(createCulturalEventSchema)) body: CreateCulturalEventInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.createEvent(body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/:id')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_UPDATE_OWN,
  )
  @ApiOperation({ summary: 'Edita un evento cultural (ABAC)' })
  updateEvent(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateCulturalEventSchema)) body: UpdateCulturalEventInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateEvent(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/:id/approval')
  @RequirePermissions(PERMISSIONS.CULTURAL_EVENTS_APPROVE)
  @ApiOperation({ summary: 'Aprueba o rechaza culturalmente un evento' })
  approveEvent(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(approveCulturalEventSchema)) body: ApproveCulturalEventInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.approveEvent(id, body, user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Get('admin/:id/registrations')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_READ,
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_REGISTRATIONS_READ_OWN,
  )
  @ApiOperation({ summary: 'Lista los inscritos de un evento cultural (ABAC)' })
  listEventRegistrations(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.listEventRegistrations(id, user);
  }

  @ApiBearerAuth()
  @Post('admin/:id/check-in-qr')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_ATTENDANCE_OWN,
  )
  @ApiOperation({ summary: 'Valida código QR / ticket de entrada y registra asistencia (anti-duplicado)' })
  checkInByQr(
    @Param('id') id: string,
    @Body() body: { code?: string },
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.checkInByQrCode(id, body?.code ?? '', user, this.extractMeta(req));
  }

  @ApiBearerAuth()
  @Patch('admin/registrations/:registrationId/status')
  @RequireAnyPermission(
    PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    PERMISSIONS.CULTURAL_EVENTS_ATTENDANCE_OWN,
  )
  @ApiOperation({ summary: 'Actualiza estado / asistencia de una inscripción' })
  updateRegistrationStatus(
    @Param('registrationId') registrationId: string,
    @Body(new ZodValidationPipe(updateCulturalEventRegistrationStatusSchema))
    body: UpdateCulturalEventRegistrationStatusInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.service.updateRegistrationStatus(registrationId, body, user, this.extractMeta(req));
  }
}
