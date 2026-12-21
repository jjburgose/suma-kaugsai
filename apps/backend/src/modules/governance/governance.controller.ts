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
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createFaqSchema,
  createTestimonialSchema,
  paginationQuerySchema,
  testSmtpEmailSchema,
  updateContactMessageStatusSchema,
  updateFaqSchema,
  updateMailTransportConfigSchema,
  updateSettingBatchSchema,
  updateTestimonialSchema,
  type CreateFaqInput,
  type CreateTestimonialInput,
  type TestSmtpEmailInput,
  type UpdateContactMessageStatusInput,
  type UpdateFaqInput,
  type UpdateMailTransportConfigInput,
  type UpdateSettingBatchInput,
  type UpdateTestimonialInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import { CurrentUser, Public, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { GovernanceService } from './governance.service';

const listAuditQuerySchema = paginationQuerySchema.extend({
  module: z.string().trim().max(60).optional(),
  action: z.string().trim().max(80).optional(),
  outcome: z.string().trim().max(30).optional(),
});

type ListAuditQueryInput = z.infer<typeof listAuditQuerySchema>;

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  @ApiOperation({ summary: 'Consulta bitácora de auditoría general (append-only, solo lectura)' })
  list(@Query(new ZodValidationPipe(listAuditQuerySchema)) query: ListAuditQueryInput) {
    return this.governanceService.listAuditLogs(query);
  }

  @Get('sensitive-access')
  @RequirePermissions(PERMISSIONS.HEALTH_SCREENINGS_AUDIT_READ)
  @ApiOperation({ summary: 'Consulta registro de accesos a datos sensibles de salud' })
  listSensitive(@Query('limit') limit?: string) {
    return this.governanceService.listSensitiveAccessLogs(limit ? Number(limit) : 50);
  }
}

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Obtiene configuraciones públicas del sitio (branding, moneda, políticas)' })
  listPublic() {
    return this.governanceService.listPublicSettings();
  }

  @Get()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({ summary: 'Lista todas las configuraciones del sistema' })
  listAll() {
    return this.governanceService.listAllSettings();
  }

  @Patch()
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Actualiza configuraciones del sistema en lote (auditado)' })
  updateBatch(
    @Body(new ZodValidationPipe(updateSettingBatchSchema)) body: UpdateSettingBatchInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.updateSettingsBatch(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Get('mail-status')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_READ)
  @ApiOperation({
    summary: 'Consulta estado del transporte SMTP y política global de verificación de correo',
  })
  getMailStatus() {
    return this.governanceService.getMailStatus();
  }

  @Patch('mail-config')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({
    summary:
      'Actualiza parámetros no secretos del transporte SMTP en base de datos (la clave SMTP_PASSWORD permanece en .env)',
  })
  updateMailConfig(
    @Body(new ZodValidationPipe(updateMailTransportConfigSchema))
    body: UpdateMailTransportConfigInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.updateMailConfig(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Delete('mail-config')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({
    summary: 'Restablece la configuración de correo para usar los valores del archivo .env del servidor',
  })
  resetMailConfig(
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.resetMailConfigToEnv(actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Post('mail-test')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.SETTINGS_MANAGE)
  @ApiOperation({ summary: 'Envía un correo de prueba para verificar credenciales SMTP reales' })
  sendTestMail(
    @Body(new ZodValidationPipe(testSmtpEmailSchema)) body: TestSmtpEmailInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.sendTestSmtpEmail(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}

@ApiTags('Content')
@ApiBearerAuth()
@Controller('content')
export class ContentController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Get('testimonials')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  listTestimonials() {
    return this.governanceService.listTestimonials();
  }

  @Post('testimonials')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  createTestimonial(
    @Body(new ZodValidationPipe(createTestimonialSchema)) body: CreateTestimonialInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.createTestimonial(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch('testimonials/:id')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  updateTestimonial(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTestimonialSchema)) body: UpdateTestimonialInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.governanceService.updateTestimonial(id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Delete('testimonials/:id')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  deleteTestimonial(@Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.deleteTestimonial(id);
  }

  @Get('faqs')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  listFaqs() {
    return this.governanceService.listFaqs();
  }

  @Post('faqs')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  createFaq(@Body(new ZodValidationPipe(createFaqSchema)) body: CreateFaqInput) {
    return this.governanceService.createFaq(body);
  }

  @Patch('faqs/:id')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  updateFaq(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateFaqSchema)) body: UpdateFaqInput,
  ) {
    return this.governanceService.updateFaq(id, body);
  }

  @Delete('faqs/:id')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  deleteFaq(@Param('id', ParseUUIDPipe) id: string) {
    return this.governanceService.deleteFaq(id);
  }

  @Get('contact-messages')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  listContactMessages(@Query('status') status?: string) {
    return this.governanceService.listContactMessages(status);
  }

  @Patch('contact-messages/:id')
  @RequirePermissions(PERMISSIONS.CONTENT_MANAGE)
  updateContactMessageStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateContactMessageStatusSchema))
    body: UpdateContactMessageStatusInput,
  ) {
    return this.governanceService.updateContactMessageStatus(id, body);
  }
}

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly governanceService: GovernanceService) {}

  @Get('summary')
  @RequirePermissions(PERMISSIONS.REPORTS_READ)
  @ApiOperation({ summary: 'Resumen ejecutivo de reportes reales agregados desde MariaDB' })
  getSummary() {
    return this.governanceService.getReportsSummary();
  }
}
