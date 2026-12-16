import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CabinBookingStatus,
  FinancialEntryStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  ProofReviewStatus,
  ReservationStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  type PaginatedResult,
  type PaymentItem,
  type PaymentProofItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreatePaymentInput,
  ModifyPaymentInput,
  VerifyPaymentInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { PartnerFinanceService } from '../finance/partner-finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentGatewayAdapter } from './payment-gateway.adapter';

interface DetectedProofType {
  ext: 'jpg' | 'png' | 'webp' | 'pdf';
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
}

const GATEWAY_METHODS = new Set<PaymentMethod>([
  PaymentMethod.wompi,
  PaymentMethod.mercado_pago,
  PaymentMethod.stripe,
  PaymentMethod.sandbox_mock,
]);

const PAYMENT_INCLUDE = {
  reservation: {
    select: {
      id: true,
      code: true,
      ceremonyId: true,
      status: true,
      amount: true,
      currency: true,
      ceremony: {
        select: {
          title: true,
          allowPartialPayment: true,
          minDepositPercent: true,
        },
      },
      user: {
        select: {
          id: true,
          email: true,
          profile: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
  order: {
    select: {
      id: true,
      code: true,
      status: true,
      total: true,
      currency: true,
      user: {
        select: {
          id: true,
          email: true,
          profile: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
  cabinBooking: {
    select: {
      id: true,
      code: true,
      status: true,
      totalAmount: true,
      currency: true,
      cabin: { select: { name: true } },
      user: {
        select: {
          id: true,
          email: true,
          profile: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
  user: {
    select: {
      id: true,
      email: true,
      profile: { select: { firstName: true, lastName: true } },
    },
  },
  proofs: {
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.PaymentInclude;

type PaymentWithRelations = Prisma.PaymentGetPayload<{ include: typeof PAYMENT_INCLUDE }>;

export interface ListPaymentsQuery {
  page: number;
  limit: number;
  status?: PaymentStatus;
  reconciled?: boolean;
  scope?: 'mine' | 'all';
  reservationId?: string;
  orderId?: string;
  cabinBookingId?: string;
  search?: string;
}

interface VerifiedSideEffectNotification {
  userId: string;
  recipientEmail: string;
  firstName: string;
  reservationCode: string;
  ceremonyTitle: string;
}

@Injectable()
export class PaymentsService {
  private readonly proofsStorageDir: string;
  private readonly maxBytes: number;
  private readonly webhookSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly gatewayAdapter: PaymentGatewayAdapter,
    private readonly partnerFinanceService: PartnerFinanceService,
  ) {
    const privatePath = this.configService.get<string>(
      'PRIVATE_STORAGE_PATH',
      './storage/private',
    );
    this.proofsStorageDir = path.resolve(privatePath, 'proofs');
    const maxMb = this.configService.get<number>('MAX_UPLOAD_SIZE_MB', 5);
    this.maxBytes = maxMb * 1024 * 1024;
    this.webhookSecret = this.configService.get<string>(
      'WEBHOOK_HMAC_SECRET',
      'dev-webhook-hmac-secret-change-in-production-32chars',
    );
  }

  async list(
    actor: AuthenticatedUser,
    query: ListPaymentsQuery,
  ): Promise<PaginatedResult<PaymentItem>> {
    const canReadAll = query.scope !== 'mine' && actor.permissionSet.has(PERMISSIONS.PAYMENTS_READ);
    const where: Prisma.PaymentWhereInput = {};

    if (!canReadAll) {
      where.userId = actor.id;
    }
    if (query.status) {
      where.status = query.status;
    }
    if (typeof query.reconciled === 'boolean') {
      where.reconciled = query.reconciled;
    }
    if (query.reservationId) {
      where.reservationId = query.reservationId;
    }
    if (query.orderId) {
      where.orderId = query.orderId;
    }
    if (query.cabinBookingId) {
      where.cabinBookingId = query.cabinBookingId;
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { referenceCode: { contains: term } },
        { user: { email: { contains: term } } },
        { reservation: { code: { contains: term } } },
        { order: { code: { contains: term } } },
        { cabinBooking: { code: { contains: term } } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        include: PAYMENT_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: rows.map((row) => this.mapPayment(row)),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findById(id: string, actor: AuthenticatedUser): Promise<PaymentItem> {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: PAYMENT_INCLUDE,
    });
    if (!payment) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pago no encontrado.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.PAYMENTS_READ);
    if (!canReadAll && payment.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_RESOURCE',
        message: 'No tienes autorización para consultar este pago.',
      });
    }

    return this.mapPayment(payment);
  }

  async create(
    input: CreatePaymentInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PaymentItem> {
    const canManageAny = actor.permissionSet.has(PERMISSIONS.PAYMENTS_VERIFY);

    let ownerUserId = actor.id;
    let amountToCharge = 0;
    let currency = 'COP';

    if (input.reservationId) {
      const reservation = await this.prisma.reservation.findFirst({
        where: { id: input.reservationId, deletedAt: null },
        include: {
          ceremony: {
            select: {
              allowPartialPayment: true,
              minDepositPercent: true,
            },
          },
          payments: {
            where: { status: PaymentStatus.verificado },
            select: { amount: true },
          },
        },
      });

      if (!reservation) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reserva no encontrada.',
        });
      }

      if (!canManageAny && reservation.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_RESOURCE',
          message: 'No puedes registrar pagos para la reserva de otro participante.',
        });
      }

      const total = Number(reservation.amount);
      const alreadyPaid = reservation.payments.reduce((acc, p) => acc + Number(p.amount), 0);
      const balanceDue = Math.max(0, Number((total - alreadyPaid).toFixed(2)));

      if (balanceDue <= 0) {
        throw new ConflictException({
          code: 'ALREADY_PAID',
          message: 'Esta reserva ya se encuentra pagada en su totalidad.',
        });
      }

      const canPayStatus =
        reservation.status === ReservationStatus.pendiente_pago ||
        (reservation.status === ReservationStatus.confirmada && balanceDue > 0);

      if (!canPayStatus) {
        throw new BadRequestException({
          code: 'INVALID_RESERVATION_STATE',
          message: `La reserva debe estar en estado "pendiente_pago" (o "confirmada" con saldo pendiente) para registrar pagos. Estado actual: ${reservation.status}.`,
        });
      }

      const requestedAmount = input.amount ?? balanceDue;
      if (requestedAmount > balanceDue + 0.01) {
        throw new BadRequestException({
          code: 'AMOUNT_EXCEEDS_BALANCE',
          message: `El monto ingresado excede el saldo pendiente de la reserva (${balanceDue} ${reservation.currency}).`,
        });
      }

      if (reservation.status === ReservationStatus.pendiente_pago) {
        if (!reservation.ceremony.allowPartialPayment && requestedAmount < balanceDue - 0.01) {
          throw new BadRequestException({
            code: 'PARTIAL_PAYMENT_NOT_ALLOWED',
            message: 'Esta ceremonia requiere pago completo y no admite abonos parciales.',
          });
        }

        if (reservation.ceremony.allowPartialPayment) {
          const minDeposit = Math.ceil((total * reservation.ceremony.minDepositPercent) / 100);
          if (alreadyPaid + requestedAmount < minDeposit - 0.01 && requestedAmount < balanceDue - 0.01) {
            throw new BadRequestException({
              code: 'BELOW_MIN_DEPOSIT',
              message: `El anticipo mínimo para confirmar esta ceremonia es del ${reservation.ceremony.minDepositPercent}% (${minDeposit} ${reservation.currency}).`,
            });
          }
        }
      }

      ownerUserId = reservation.userId;
      amountToCharge = Number(requestedAmount.toFixed(2));
      currency = reservation.currency;
    } else if (input.orderId) {
      const order = await this.prisma.order.findFirst({
        where: { id: input.orderId, deletedAt: null },
        include: {
          payments: {
            where: { status: PaymentStatus.verificado },
            select: { amount: true },
          },
        },
      });

      if (!order) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pedido no encontrado.',
        });
      }

      if (!canManageAny && order.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_RESOURCE',
          message: 'No puedes registrar pagos para el pedido de otro usuario.',
        });
      }

      if (
        order.status !== OrderStatus.pendiente_pago &&
        order.status !== OrderStatus.pendiente
      ) {
        throw new BadRequestException({
          code: 'INVALID_ORDER_STATE',
          message: `El pedido no admite pagos en estado "${order.status}".`,
        });
      }

      const total = Number(order.total);
      const alreadyPaid = order.payments.reduce((acc, p) => acc + Number(p.amount), 0);
      const balanceDue = Math.max(0, Number((total - alreadyPaid).toFixed(2)));

      if (balanceDue <= 0) {
        throw new ConflictException({
          code: 'ALREADY_PAID',
          message: 'Este pedido ya fue pagado en su totalidad.',
        });
      }

      const requestedAmount = input.amount ?? balanceDue;
      if (requestedAmount > balanceDue + 0.01) {
        throw new BadRequestException({
          code: 'AMOUNT_EXCEEDS_BALANCE',
          message: `El monto excede el saldo pendiente del pedido (${balanceDue} ${order.currency}).`,
        });
      }

      ownerUserId = order.userId;
      amountToCharge = Number(requestedAmount.toFixed(2));
      currency = order.currency;
    } else if (input.cabinBookingId) {
      const booking = await this.prisma.cabinBooking.findUnique({
        where: { id: input.cabinBookingId },
        include: {
          payments: {
            where: { status: PaymentStatus.verificado },
            select: { amount: true },
          },
        },
      });

      if (!booking) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Reserva de cabaña no encontrada.',
        });
      }

      if (!canManageAny && booking.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_RESOURCE',
          message: 'No puedes registrar pagos para la reserva de cabaña de otro usuario.',
        });
      }

      if (booking.status !== CabinBookingStatus.pendiente_pago) {
        throw new BadRequestException({
          code: 'INVALID_BOOKING_STATE',
          message: `La reserva de cabaña no admite pagos en estado "${booking.status}".`,
        });
      }

      const total = Number(booking.totalAmount);
      const alreadyPaid = booking.payments.reduce((acc, p) => acc + Number(p.amount), 0);
      const balanceDue = Math.max(0, Number((total - alreadyPaid).toFixed(2)));

      if (balanceDue <= 0) {
        throw new ConflictException({
          code: 'ALREADY_PAID',
          message: 'Esta reserva de cabaña ya se encuentra pagada en su totalidad.',
        });
      }

      const requestedAmount = input.amount ?? balanceDue;
      if (requestedAmount > balanceDue + 0.01) {
        throw new BadRequestException({
          code: 'AMOUNT_EXCEEDS_BALANCE',
          message: `El monto excede el saldo pendiente de la cabaña (${balanceDue} ${booking.currency}).`,
        });
      }

      ownerUserId = booking.userId;
      amountToCharge = Number(requestedAmount.toFixed(2));
      currency = booking.currency;
    }

    const referenceCode = this.generateReferenceCode();
    const method = input.method as PaymentMethod;
    const provider = GATEWAY_METHODS.has(method) ? method : null;

    const created = await this.prisma.payment.create({
      data: {
        referenceCode,
        reservationId: input.reservationId ?? null,
        orderId: input.orderId ?? null,
        cabinBookingId: input.cabinBookingId ?? null,
        userId: ownerUserId,
        method,
        provider,
        status: PaymentStatus.pendiente,
        amount: new Prisma.Decimal(amountToCharge),
        currency,
        notes: input.notes?.trim() || null,
      },
      include: PAYMENT_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'payments',
      action: 'PAYMENT_CREATED',
      entityName: 'Payment',
      entityId: created.id,
      outcome: 'success',
      after: {
        referenceCode: created.referenceCode,
        method: created.method,
        amount: amountToCharge,
        reservationId: created.reservationId,
        orderId: created.orderId,
        cabinBookingId: created.cabinBookingId,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPayment(created);
  }

  async uploadProof(
    paymentId: string,
    file: Express.Multer.File | undefined,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PaymentItem> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { id: true, userId: true, status: true, reconciled: true },
    });

    if (!payment) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pago no encontrado.',
      });
    }

    const canManageAny = actor.permissionSet.has(PERMISSIONS.PAYMENTS_VERIFY);
    if (!canManageAny && payment.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_RESOURCE',
        message: 'No puedes subir comprobantes para el pago de otro usuario.',
      });
    }

    if (
      payment.status === PaymentStatus.verificado ||
      payment.status === PaymentStatus.cancelado ||
      payment.status === PaymentStatus.reembolsado ||
      payment.reconciled
    ) {
      throw new BadRequestException({
        code: 'PAYMENT_CLOSED_FOR_PROOFS',
        message: 'Este pago ya fue cerrado o verificado y no admite nuevos comprobantes.',
      });
    }

    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        code: 'FILE_REQUIRED',
        message: 'Debes adjuntar un archivo de comprobante válido (PDF, JPEG, PNG o WebP).',
      });
    }

    if (file.size > this.maxBytes || file.buffer.length > this.maxBytes) {
      const maxMb = Math.round(this.maxBytes / (1024 * 1024));
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: `El comprobante excede el tamaño máximo permitido de ${maxMb} MB.`,
      });
    }

    const detected = this.detectProofByMagicBytes(file.buffer);
    if (!detected) {
      throw new BadRequestException({
        code: 'INVALID_PROOF_FILE',
        message:
          'Archivo rechazado por seguridad: solo se permiten comprobantes reales en formato PDF, JPEG, PNG o WebP.',
      });
    }

    const storageKey = `${crypto.randomUUID()}.${detected.ext}`;
    await fs.mkdir(this.proofsStorageDir, { recursive: true });
    const fullPath = path.join(this.proofsStorageDir, storageKey);
    await fs.writeFile(fullPath, file.buffer);

    const sanitizedOriginalName = path
      .basename(file.originalname || `comprobante.${detected.ext}`)
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 200);

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.paymentProof.create({
        data: {
          paymentId: payment.id,
          storageKey,
          originalName: sanitizedOriginalName,
          mimeType: detected.mimeType,
          sizeBytes: file.buffer.length,
          reviewStatus: ProofReviewStatus.pendiente,
        },
      });

      return tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.en_verificacion,
        },
        include: PAYMENT_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'payments',
      action: 'PAYMENT_PROOF_UPLOADED',
      entityName: 'Payment',
      entityId: payment.id,
      outcome: 'success',
      after: {
        storageKey,
        mimeType: detected.mimeType,
        sizeBytes: file.buffer.length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPayment(updated);
  }

  async readProof(
    paymentId: string,
    proofId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ buffer: Buffer; mimeType: string; originalName: string }> {
    const proof = await this.prisma.paymentProof.findFirst({
      where: { id: proofId, paymentId },
      include: {
        payment: { select: { id: true, userId: true } },
      },
    });

    if (!proof) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Comprobante de pago no encontrado.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.PAYMENTS_READ);
    if (!canReadAll && proof.payment.userId !== actor.id) {
      await this.auditService.record({
        userId: actor.id,
        module: 'payments',
        action: 'PAYMENT_PROOF_DOWNLOAD_DENIED',
        entityName: 'PaymentProof',
        entityId: proof.id,
        outcome: 'denied',
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new ForbiddenException({
        code: 'FORBIDDEN_RESOURCE',
        message: 'No tienes autorización para descargar este comprobante.',
      });
    }

    const safeName = path.basename(proof.storageKey);
    const resolvedFile = path.resolve(this.proofsStorageDir, safeName);
    if (!resolvedFile.startsWith(this.proofsStorageDir + path.sep)) {
      throw new BadRequestException({
        code: 'INVALID_STORAGE_KEY',
        message: 'Ruta de comprobante inválida.',
      });
    }

    let buffer: Buffer;
    try {
      buffer = await fs.readFile(resolvedFile);
    } catch {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Archivo de comprobante no disponible en almacenamiento privado.',
      });
    }

    return {
      buffer,
      mimeType: proof.mimeType,
      originalName: proof.originalName,
    };
  }

  async verify(
    paymentId: string,
    input: VerifyPaymentInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PaymentItem> {
    let confirmationNotice: VerifiedSideEffectNotification | null = null;

    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM pagos WHERE id = ${paymentId} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pago no encontrado.',
        });
      }

      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        include: PAYMENT_INCLUDE,
      });
      if (!payment) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pago no encontrado.',
        });
      }

      if (payment.reconciled) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_POLICY',
          message: 'Este pago ya fue conciliado y no puede volver a verificarse.',
        });
      }

      if (payment.status === PaymentStatus.verificado) {
        throw new ConflictException({
          code: 'ALREADY_VERIFIED',
          message: 'Este pago ya fue verificado previamente.',
        });
      }

      const now = new Date();
      const reviewNote = input.notes?.trim() || null;

      if (input.approve) {
        await tx.paymentProof.updateMany({
          where: { paymentId: payment.id, reviewStatus: ProofReviewStatus.pendiente },
          data: {
            reviewStatus: ProofReviewStatus.aprobado,
            reviewNotes: reviewNote,
            reviewedById: actor.id,
            reviewedAt: now,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.verificado,
            verifiedById: actor.id,
            verifiedAt: now,
            notes: reviewNote ? [payment.notes, reviewNote].filter(Boolean).join(' | ') : payment.notes,
          },
        });

        confirmationNotice = await this.applyVerifiedPaymentSideEffects(tx, payment, actor.id);
      } else {
        await tx.paymentProof.updateMany({
          where: { paymentId: payment.id, reviewStatus: ProofReviewStatus.pendiente },
          data: {
            reviewStatus: ProofReviewStatus.rechazado,
            reviewNotes: reviewNote ?? 'Comprobante rechazado en verificación',
            reviewedById: actor.id,
            reviewedAt: now,
          },
        });

        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.rechazado,
            verifiedById: actor.id,
            verifiedAt: now,
            notes: reviewNote ? [payment.notes, reviewNote].filter(Boolean).join(' | ') : payment.notes,
          },
        });
      }

      return tx.payment.findUniqueOrThrow({
        where: { id: payment.id },
        include: PAYMENT_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'payments',
      action: input.approve ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
      entityName: 'Payment',
      entityId: paymentId,
      outcome: 'success',
      after: {
        status: updated.status,
        notes: input.notes ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (confirmationNotice) {
      await this.dispatchReservationConfirmedNotice(confirmationNotice);
    }

    return this.mapPayment(updated);
  }

  async reconcile(
    paymentId: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PaymentItem> {
    const existing = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: PAYMENT_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pago no encontrado.',
      });
    }

    if (existing.status !== PaymentStatus.verificado) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_VERIFIED',
        message: 'Solo se pueden conciliar pagos que ya estén en estado "verificado".',
      });
    }

    if (existing.reconciled) {
      return this.mapPayment(existing);
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        reconciled: true,
        reconciledAt: new Date(),
      },
      include: PAYMENT_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'payments',
      action: 'PAYMENT_RECONCILED',
      entityName: 'Payment',
      entityId: paymentId,
      outcome: 'success',
      after: { reconciled: true, reconciledAt: updated.reconciledAt },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPayment(updated);
  }

  /**
   * Política PaymentReconciliationPolicy (Prueba crítica #6):
   * Ningún rol sin `payments:modify_reconciled` puede modificar un pago conciliado (403 FORBIDDEN_POLICY).
   * Incluso con el permiso especial (SUPER_ADMIN), se exige justificación explícita >= 10 caracteres.
   */
  async modify(
    paymentId: string,
    input: ModifyPaymentInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PaymentItem> {
    const existing = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: PAYMENT_INCLUDE,
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pago no encontrado.',
      });
    }

    if (existing.reconciled) {
      const canModifyReconciled = actor.permissionSet.has(
        PERMISSIONS.PAYMENTS_MODIFY_RECONCILED,
      );

      if (!canModifyReconciled) {
        await this.auditService.record({
          userId: actor.id,
          module: 'payments',
          action: 'RECONCILED_PAYMENT_MODIFY_DENIED',
          entityName: 'Payment',
          entityId: paymentId,
          outcome: 'denied',
          before: {
            reconciled: true,
            status: existing.status,
            amount: Number(existing.amount),
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          requestId: meta.requestId,
        });

        throw new ForbiddenException({
          code: 'FORBIDDEN_POLICY',
          message:
            'Este pago ya está conciliado y bloqueado por política financiera (PaymentReconciliationPolicy). Requiere permiso payments:modify_reconciled.',
        });
      }

      const justification = input.justification?.trim() ?? '';
      if (justification.length < 10) {
        throw new UnprocessableEntityException({
          code: 'JUSTIFICATION_REQUIRED',
          message:
            'Modificar un pago conciliado exige una justificación auditada de al menos 10 caracteres.',
        });
      }
    }

    const updated = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        ...(input.amount !== undefined
          ? { amount: new Prisma.Decimal(Number(input.amount.toFixed(2))) }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
        ...(input.status !== undefined ? { status: input.status as PaymentStatus } : {}),
      },
      include: PAYMENT_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'payments',
      action: existing.reconciled ? 'RECONCILED_PAYMENT_MODIFIED' : 'PAYMENT_MODIFIED',
      entityName: 'Payment',
      entityId: paymentId,
      outcome: 'success',
      before: {
        amount: Number(existing.amount),
        status: existing.status,
        notes: existing.notes,
        reconciled: existing.reconciled,
      },
      after: {
        amount: Number(updated.amount),
        status: updated.status,
        notes: updated.notes,
        justification: input.justification?.trim() ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPayment(updated);
  }

  /**
   * Webhook de pasarela con validación HMAC-SHA256 sobre rawBody e idempotencia estricta
   * por UNIQUE(provider, external_event_id) en `transacciones_pasarela` (Prueba crítica #8).
   */
  async handleWebhook(
    provider: string,
    rawBody: Buffer | string | undefined,
    signatureHeader: string | undefined,
    payload: Record<string, unknown>,
    meta: RequestMeta,
  ): Promise<{
    received: boolean;
    idempotent: boolean;
    processed: boolean;
    paymentId: string;
    eventId: string;
    status: string;
  }> {
    const normalizedProvider = provider.trim().toLowerCase();
    if (!this.gatewayAdapter.isSupportedProvider(normalizedProvider)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_WEBHOOK_PROVIDER',
        message: `Proveedor de webhook no soportado: ${provider}`,
      });
    }

    const validSignature = this.gatewayAdapter.verifyHmacSignature(
      rawBody,
      signatureHeader,
      this.webhookSecret,
    );

    if (!validSignature) {
      await this.auditService.record({
        userId: null,
        module: 'payments',
        action: 'WEBHOOK_SIGNATURE_INVALID',
        entityName: 'GatewayTransaction',
        entityId: normalizedProvider,
        outcome: 'denied',
        after: { provider: normalizedProvider, hasSignature: Boolean(signatureHeader) },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      throw new UnauthorizedException({
        code: 'INVALID_WEBHOOK_SIGNATURE',
        message: 'Firma HMAC-SHA256 del webhook inválida o ausente.',
      });
    }

    const event = this.gatewayAdapter.normalizePayload(normalizedProvider, payload ?? {});
    if (!event) {
      throw new BadRequestException({
        code: 'INVALID_WEBHOOK_PAYLOAD',
        message: 'El webhook debe incluir identificador de evento (eventId) y referencia de pago (referenceCode).',
      });
    }

    let confirmationNotice: VerifiedSideEffectNotification | null = null;

    const result = await this.prisma.$transaction(async (tx) => {
      const existingTx = await tx.gatewayTransaction.findUnique({
        where: {
          provider_externalEventId: {
            provider: normalizedProvider,
            externalEventId: event.externalEventId,
          },
        },
        select: { id: true, paymentId: true, status: true },
      });

      if (existingTx) {
        return {
          received: true,
          idempotent: true,
          processed: false,
          paymentId: existingTx.paymentId,
          eventId: event.externalEventId,
          status: existingTx.status,
        };
      }

      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM pagos WHERE reference_code = ${event.referenceCode} FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new NotFoundException({
          code: 'PAYMENT_NOT_FOUND',
          message: `No se encontró un pago con referencia ${event.referenceCode}.`,
        });
      }

      const payment = await tx.payment.findUniqueOrThrow({
        where: { id: locked[0].id },
        include: PAYMENT_INCLUDE,
      });

      try {
        await tx.gatewayTransaction.create({
          data: {
            paymentId: payment.id,
            provider: normalizedProvider,
            externalTxId: event.externalTxId,
            externalEventId: event.externalEventId,
            status: event.rawStatus,
            rawPayloadSanitized: event.sanitizedPayload as Prisma.InputJsonValue,
            signatureVerified: true,
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          return {
            received: true,
            idempotent: true,
            processed: false,
            paymentId: payment.id,
            eventId: event.externalEventId,
            status: payment.status,
          };
        }
        throw err;
      }

      let resultingStatus: PaymentStatus = payment.status;
      if (event.isApproved && payment.status !== PaymentStatus.verificado) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.verificado,
            provider: normalizedProvider,
            verifiedAt: new Date(),
          },
        });
        resultingStatus = PaymentStatus.verificado;
        confirmationNotice = await this.applyVerifiedPaymentSideEffects(
          tx,
          payment,
          payment.userId,
        );
      } else if (event.isRejected && payment.status !== PaymentStatus.verificado) {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.rechazado,
            provider: normalizedProvider,
          },
        });
        resultingStatus = PaymentStatus.rechazado;
      }

      return {
        received: true,
        idempotent: false,
        processed: true,
        paymentId: payment.id,
        eventId: event.externalEventId,
        status: resultingStatus,
      };
    });

    await this.auditService.record({
      userId: null,
      module: 'payments',
      action: result.idempotent ? 'WEBHOOK_DUPLICATE_IGNORED' : 'WEBHOOK_PROCESSED',
      entityName: 'Payment',
      entityId: result.paymentId,
      outcome: 'success',
      after: {
        provider: normalizedProvider,
        eventId: event.externalEventId,
        idempotent: result.idempotent,
        status: result.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (confirmationNotice) {
      await this.dispatchReservationConfirmedNotice(confirmationNotice);
    }

    return result;
  }

  private async applyVerifiedPaymentSideEffects(
    tx: Prisma.TransactionClient,
    payment: PaymentWithRelations,
    recordedById: string,
  ): Promise<VerifiedSideEffectNotification | null> {
    const now = new Date();

    // 1. Registrar Ingreso contable único (idempotente por paymentId @unique)
    const existingIncome = await tx.income.findUnique({
      where: { paymentId: payment.id },
      select: { id: true },
    });

    if (!existingIncome) {
      const preferredCode = payment.reservationId
        ? 'ING_CEREMONIAS'
        : payment.cabinBookingId
          ? 'ING_CABANAS'
          : payment.orderId
            ? 'ING_TIENDA'
            : 'ING_OTROS';

      const category =
        (await tx.financialCategory.findUnique({ where: { code: preferredCode } })) ??
        (await tx.financialCategory.findFirst({ where: { type: 'ingreso', isActive: true } }));

      if (category) {
        const concept = payment.reservation
          ? `Pago reserva ${payment.reservation.code} — ${payment.reservation.ceremony.title}`
          : payment.cabinBooking
            ? `Pago alquiler cabaña ${payment.cabinBooking.code} — ${payment.cabinBooking.cabin.name}`
            : payment.order
              ? `Pago pedido ${payment.order.code} — Tienda Artesanal`
              : `Pago verificado ${payment.referenceCode}`;

        await tx.income.create({
          data: {
            categoryId: category.id,
            paymentId: payment.id,
            ceremonyId: payment.reservation?.ceremonyId ?? null,
            sourceType: payment.reservationId
              ? 'reserva_ceremonia'
              : payment.cabinBookingId
                ? 'alquiler_cabana'
                : 'pedido_tienda',
            concept,
            amount: payment.amount,
            currency: payment.currency,
            paymentMethod: payment.method,
            status: FinancialEntryStatus.pagado,
            occurredAt: now,
            recordedById,
            notes: `Ref: ${payment.referenceCode}`,
          },
        });
      }
    }

    // 1.5. Registrar desglose de comisión Suma Kaugsai y neto por girar (tiendas terceros / cabañas)
    await this.partnerFinanceService.recordLedgerForVerifiedPaymentInTx(tx, {
      id: payment.id,
      orderId: payment.orderId,
      cabinBookingId: payment.cabinBookingId,
      amount: payment.amount,
      currency: payment.currency,
      referenceCode: payment.referenceCode,
    });

    // 2. Si es reserva de ceremonia: confirmar si cubre el mínimo (total o anticipo permitido)
    if (payment.reservation) {
      const verifiedPayments = await tx.payment.findMany({
        where: {
          reservationId: payment.reservation.id,
          status: PaymentStatus.verificado,
        },
        select: { amount: true },
      });

      const totalPaid = verifiedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
      const reservationTotal = Number(payment.reservation.amount);
      const requiredToConfirm = payment.reservation.ceremony.allowPartialPayment
        ? Math.ceil((reservationTotal * payment.reservation.ceremony.minDepositPercent) / 100)
        : reservationTotal;

      if (
        payment.reservation.status === ReservationStatus.pendiente_pago &&
        totalPaid >= requiredToConfirm - 0.01
      ) {
        await tx.reservation.update({
          where: { id: payment.reservation.id },
          data: {
            status: ReservationStatus.confirmada,
            confirmedAt: now,
          },
        });

        await tx.reservationHistory.create({
          data: {
            reservationId: payment.reservation.id,
            previousStatus: ReservationStatus.pendiente_pago,
            newStatus: ReservationStatus.confirmada,
            changedById: recordedById,
            justification: `Pago ${payment.referenceCode} verificado (${totalPaid} / ${reservationTotal} ${payment.currency}).`,
          },
        });

        return {
          userId: payment.reservation.user.id,
          recipientEmail: payment.reservation.user.email,
          firstName: payment.reservation.user.profile?.firstName ?? 'Participante',
          reservationCode: payment.reservation.code,
          ceremonyTitle: payment.reservation.ceremony.title,
        };
      }
    }

    // 3. Si es pedido de tienda: marcar como pagado si se cubrió el total
    if (payment.order) {
      const verifiedPayments = await tx.payment.findMany({
        where: {
          orderId: payment.order.id,
          status: PaymentStatus.verificado,
        },
        select: { amount: true },
      });

      const totalPaid = verifiedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
      const orderTotal = Number(payment.order.total);

      if (
        (payment.order.status === OrderStatus.pendiente_pago ||
          payment.order.status === OrderStatus.pendiente) &&
        totalPaid >= orderTotal - 0.01
      ) {
        await tx.order.update({
          where: { id: payment.order.id },
          data: {
            status: OrderStatus.pagado,
            paidAt: now,
          },
        });
      }
    }

    // 4. Si es reserva de cabaña: confirmar si se cubrió el total (desbloquea dirección y contacto)
    if (payment.cabinBooking) {
      const verifiedPayments = await tx.payment.findMany({
        where: {
          cabinBookingId: payment.cabinBooking.id,
          status: PaymentStatus.verificado,
        },
        select: { amount: true },
      });

      const totalPaid = verifiedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
      const bookingTotal = Number(payment.cabinBooking.totalAmount);

      if (
        payment.cabinBooking.status === CabinBookingStatus.pendiente_pago &&
        totalPaid >= bookingTotal - 0.01
      ) {
        await tx.cabinBooking.update({
          where: { id: payment.cabinBooking.id },
          data: {
            status: CabinBookingStatus.confirmada,
            confirmedAt: now,
          },
        });
      }
    }

    return null;
  }

  private async dispatchReservationConfirmedNotice(
    notice: VerifiedSideEffectNotification,
  ): Promise<void> {
    try {
      await this.notificationsService.sendFromTemplate({
        userId: notice.userId,
        recipientEmail: notice.recipientEmail,
        templateCode: 'RESERVATION_CONFIRMED_EMAIL',
        eventType: 'RESERVATION_CONFIRMED',
        variables: {
          firstName: notice.firstName,
          reservationCode: notice.reservationCode,
          ceremonyTitle: notice.ceremonyTitle,
        },
      });
    } catch {
      // No fallar la verificación del pago por un error secundario de notificación
    }
  }

  private detectProofByMagicBytes(buf: Buffer): DetectedProofType | null {
    if (buf.length < 5) return null;

    // PDF: %PDF- (25 50 44 46 2D)
    if (
      buf[0] === 0x25 &&
      buf[1] === 0x50 &&
      buf[2] === 0x44 &&
      buf[3] === 0x46 &&
      buf[4] === 0x2d
    ) {
      return { ext: 'pdf', mimeType: 'application/pdf' };
    }

    if (buf.length < 12) return null;

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return { ext: 'png', mimeType: 'image/png' };
    }

    // WebP: RIFF....WEBP
    if (
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    ) {
      return { ext: 'webp', mimeType: 'image/webp' };
    }

    return null;
  }

  private generateReferenceCode(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `PAY-${y}${m}${d}-${rnd}`;
  }

  private mapPayment(row: PaymentWithRelations): PaymentItem {
    const fullName = row.user.profile
      ? `${row.user.profile.firstName} ${row.user.profile.lastName}`.trim()
      : row.user.email;

    const proofs: PaymentProofItem[] = row.proofs.map((pr) => ({
      id: pr.id,
      originalName: pr.originalName,
      mimeType: pr.mimeType,
      sizeBytes: pr.sizeBytes,
      reviewStatus: pr.reviewStatus,
      reviewNotes: pr.reviewNotes,
      reviewedAt: pr.reviewedAt ? pr.reviewedAt.toISOString() : null,
      createdAt: pr.createdAt.toISOString(),
    }));

    return {
      id: row.id,
      referenceCode: row.referenceCode,
      reservationId: row.reservationId,
      reservationCode: row.reservation?.code ?? null,
      orderId: row.orderId,
      orderCode: row.order?.code ?? null,
      cabinBookingId: row.cabinBookingId,
      cabinBookingCode: row.cabinBooking?.code ?? null,
      userId: row.userId,
      userName: fullName,
      userEmail: row.user.email,
      method: row.method,
      provider: row.provider,
      status: row.status,
      amount: Number(row.amount),
      currency: row.currency,
      reconciled: row.reconciled,
      reconciledAt: row.reconciledAt ? row.reconciledAt.toISOString() : null,
      verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
      notes: row.notes,
      proofs,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
