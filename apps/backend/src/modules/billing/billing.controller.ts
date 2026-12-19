import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  assignEntityBillingSchema,
  createBankAccountSchema,
  createBillingProfileSchema,
  updateBillingProfileSchema,
  verifyBillingDocumentSchema,
  type AssignEntityBillingInput,
  type CreateBankAccountInput,
  type CreateBillingProfileInput,
  type UpdateBillingProfileInput,
  type VerifyBillingDocumentInput,
} from '@suma-kaugsai/shared-validation';
import type { Response } from 'express';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BillingService } from './billing.service';

@ApiTags('Billing & Bank Accounts')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('profiles')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.BILLING_READ_OWN,
    PERMISSIONS.BILLING_READ_ALL,
    PERMISSIONS.BILLING_VERIFY,
  )
  @ApiOperation({
    summary: 'Lista perfiles de facturación y cuentas bancarias enmascaradas (propios o todos para Admin)',
  })
  listProfiles(@CurrentUser() actor: AuthenticatedUser) {
    return this.billingService.listProfiles(actor);
  }

  @Post('profiles')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.BILLING_MANAGE_OWN, PERMISSIONS.BILLING_VERIFY)
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({ summary: 'Crea un nuevo perfil de facturación reutilizable' })
  createProfile(
    @Body(new ZodValidationPipe(createBillingProfileSchema)) body: CreateBillingProfileInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.createProfile(body, actor, this.extractMeta(req));
  }

  @Patch('profiles/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.BILLING_MANAGE_OWN, PERMISSIONS.BILLING_VERIFY)
  @ApiOperation({ summary: 'Actualiza un perfil de facturación propio' })
  updateProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateBillingProfileSchema)) body: UpdateBillingProfileInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.updateProfile(id, body, actor, this.extractMeta(req));
  }

  @Post('profiles/:id/documents/:docType')
  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @RequireAnyPermission(PERMISSIONS.BILLING_MANAGE_OWN, PERMISSIONS.BILLING_VERIFY)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  @ApiOperation({ summary: 'Carga soporte fiscal privado (RUT o Cámara de Comercio)' })
  uploadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docType') docType: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    if (docType !== 'rut' && docType !== 'chamber') {
      throw new BadRequestException({
        code: 'INVALID_DOC_TYPE',
        message: 'Tipo de documento inválido. Usa "rut" o "chamber".',
      });
    }
    return this.billingService.uploadProfileDocument(id, docType, file, actor, this.extractMeta(req));
  }

  @Get('profiles/:id/documents/:docType')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.BILLING_READ_OWN,
    PERMISSIONS.BILLING_READ_ALL,
    PERMISSIONS.BILLING_VERIFY,
  )
  @ApiOperation({ summary: 'Descarga soporte fiscal privado con verificación de propiedad/permisos' })
  async downloadDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docType') docType: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
    @Res() res: Response,
  ) {
    if (docType !== 'rut' && docType !== 'chamber') {
      throw new BadRequestException({
        code: 'INVALID_DOC_TYPE',
        message: 'Tipo de documento inválido.',
      });
    }
    const file = await this.billingService.getProfileDocumentFile(
      id,
      docType,
      actor,
      this.extractMeta(req),
    );
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Disposition', `inline; filename="${file.filename}"`);
    res.send(file.buffer);
  }

  @Patch('profiles/:id/verify')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.BILLING_VERIFY)
  @ApiOperation({ summary: 'Verifica o rechaza un perfil de facturación (Admin Suma Kaugsai)' })
  verifyProfile(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(verifyBillingDocumentSchema)) body: VerifyBillingDocumentInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.verifyProfile(id, body, actor, this.extractMeta(req));
  }

  @Post('profiles/:id/bank-accounts')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.BILLING_MANAGE_OWN, PERMISSIONS.BILLING_VERIFY)
  @RequireVerifiedEmail('partner_operation')
  @ApiOperation({
    summary: 'Registra una cuenta bancaria o billetera con cifrado AES-256-GCM en reposo',
  })
  addBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createBankAccountSchema)) body: CreateBankAccountInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.addBankAccount(id, body, actor, this.extractMeta(req));
  }

  @Delete('bank-accounts/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.BILLING_MANAGE_OWN, PERMISSIONS.BILLING_VERIFY)
  @ApiOperation({ summary: 'Retira una cuenta bancaria propia' })
  deleteBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.deleteBankAccount(id, actor, this.extractMeta(req));
  }

  @Patch('bank-accounts/:id/verify')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.BILLING_VERIFY)
  @ApiOperation({ summary: 'Verifica o rechaza una cuenta bancaria (Admin Suma Kaugsai)' })
  verifyBankAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(verifyBillingDocumentSchema)) body: VerifyBillingDocumentInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.verifyBankAccount(id, body, actor, this.extractMeta(req));
  }

  @Post('assign-entity')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.BILLING_MANAGE_OWN,
    PERMISSIONS.BILLING_VERIFY,
    PERMISSIONS.STORES_MANAGE_ALL,
    PERMISSIONS.CABINS_HOSTS_MANAGE,
  )
  @ApiOperation({
    summary: 'Vincula un perfil de facturación a una tienda o entidad de cabañas',
  })
  assignEntity(
    @Body(new ZodValidationPipe(assignEntityBillingSchema)) body: AssignEntityBillingInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.billingService.assignEntityBilling(body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
