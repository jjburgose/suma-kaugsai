import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  RawBodyRequest,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaymentStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createPaymentSchema,
  modifyPaymentSchema,
  paginationQuerySchema,
  verifyPaymentSchema,
  type CreatePaymentInput,
  type ModifyPaymentInput,
  type VerifyPaymentInput,
} from '@suma-kaugsai/shared-validation';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
  RequireVerifiedEmail,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { PaymentsService } from './payments.service';

const listPaymentsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(PaymentStatus).optional(),
  reconciled: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  scope: z.enum(['mine', 'all']).optional(),
  reservationId: z.string().uuid().optional(),
  orderId: z.string().uuid().optional(),
  cabinBookingId: z.string().uuid().optional(),
});

type ListPaymentsQueryInput = z.infer<typeof listPaymentsQuerySchema>;

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get()
  @RequireAnyPermission(PERMISSIONS.PAYMENTS_READ, PERMISSIONS.PAYMENTS_CREATE_OWN)
  @ApiOperation({ summary: 'Lista pagos (todos para Admin, propios para Participante)' })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listPaymentsQuerySchema)) query: ListPaymentsQueryInput,
  ) {
    return this.paymentsService.list(actor, query);
  }

  @Get(':id')
  @RequireAnyPermission(PERMISSIONS.PAYMENTS_READ, PERMISSIONS.PAYMENTS_CREATE_OWN)
  @ApiOperation({ summary: 'Obtiene detalle de un pago y sus comprobantes' })
  findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.paymentsService.findById(id, actor);
  }

  @Post()
  @RequireAnyPermission(PERMISSIONS.PAYMENTS_CREATE_OWN, PERMISSIONS.PAYMENTS_VERIFY)
  @RequireVerifiedEmail('client_action')
  @ApiOperation({
    summary:
      'Crea intención o registro de pago (total o anticipo permitido) para reserva o pedido',
  })
  create(
    @Body(new ZodValidationPipe(createPaymentSchema)) body: CreatePaymentInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.paymentsService.create(body, actor, this.extractMeta(req));
  }

  @Post(':id/proof')
  @RequireAnyPermission(PERMISSIONS.PAYMENTS_UPLOAD_PROOF_OWN, PERMISSIONS.PAYMENTS_VERIFY)
  @RequireVerifiedEmail('client_action')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'Sube comprobante de pago privado (PDF/JPEG/PNG/WebP) con validación de magic bytes fuera de webroot',
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 6 * 1024 * 1024 },
    }),
  )
  uploadProof(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.paymentsService.uploadProof(id, file, actor, this.extractMeta(req));
  }

  @Get(':id/proof/:proofId')
  @RequireAnyPermission(
    PERMISSIONS.PAYMENTS_READ,
    PERMISSIONS.PAYMENTS_UPLOAD_PROOF_OWN,
    PERMISSIONS.PAYMENTS_CREATE_OWN,
  )
  @ApiOperation({
    summary:
      'Descarga autenticada de comprobante privado con Content-Disposition: attachment y no-store',
  })
  async downloadProof(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proofId', ParseUUIDPipe) proofId: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
    @Res() res: Response,
  ) {
    const { buffer, mimeType, originalName } = await this.paymentsService.readProof(
      id,
      proofId,
      actor,
      this.extractMeta(req),
    );
    const safeFilename = originalName.replace(/"/g, '');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(buffer);
  }

  @Post(':id/verify')
  @RequirePermissions(PERMISSIONS.PAYMENTS_VERIFY)
  @ApiOperation({
    summary:
      'Aprueba o rechaza un pago; si aprueba, crea Ingreso contable y confirma reserva/pedido',
  })
  verify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(verifyPaymentSchema)) body: VerifyPaymentInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.paymentsService.verify(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/reconcile')
  @RequirePermissions(PERMISSIONS.PAYMENTS_RECONCILE)
  @ApiOperation({ summary: 'Concilia un pago verificado bloqueando futuras modificaciones' })
  reconcile(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.paymentsService.reconcile(id, actor, this.extractMeta(req));
  }

  @Patch(':id')
  @RequireAnyPermission(
    PERMISSIONS.PAYMENTS_VERIFY,
    PERMISSIONS.PAYMENTS_RECONCILE,
    PERMISSIONS.PAYMENTS_MODIFY_RECONCILED,
  )
  @ApiOperation({
    summary:
      'Modifica un pago aplicando PaymentReconciliationPolicy (bloquea conciliados salvo permiso especial + justificación)',
  })
  modify(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(modifyPaymentSchema)) body: ModifyPaymentInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.paymentsService.modify(id, body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}

@ApiTags('Webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Public()
  @Post(':provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Webhook de pasarela de pago con verificación HMAC-SHA256 sobre rawBody e idempotencia estricta',
  })
  handleWebhook(
    @Param('provider') provider: string,
    @Headers('x-webhook-signature') signatureHeader: string | undefined,
    @Headers('x-signature') altSignatureHeader: string | undefined,
    @Body() body: Record<string, unknown>,
    @Req() req: RawBodyRequest<Request>,
  ) {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(body ?? {}));
    const signature = signatureHeader ?? altSignatureHeader;
    return this.paymentsService.handleWebhook(provider, rawBody, signature, body ?? {}, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: (req as unknown as { id?: string }).id
        ? String((req as unknown as { id?: string }).id)
        : undefined,
    });
  }
}
