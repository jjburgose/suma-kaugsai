import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

export const SUPPORTED_WEBHOOK_PROVIDERS = [
  'wompi',
  'mercado_pago',
  'stripe',
  'sandbox_mock',
] as const;

export type WebhookProvider = (typeof SUPPORTED_WEBHOOK_PROVIDERS)[number];

export interface NormalizedWebhookEvent {
  externalEventId: string;
  externalTxId: string | null;
  referenceCode: string;
  rawStatus: string;
  isApproved: boolean;
  isRejected: boolean;
  sanitizedPayload: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN = /(card|cvv|cvc|pan|secret|password|token|signature|auth)/i;

@Injectable()
export class PaymentGatewayAdapter {
  isSupportedProvider(provider: string): provider is WebhookProvider {
    return SUPPORTED_WEBHOOK_PROVIDERS.includes(provider as WebhookProvider);
  }

  /**
   * Verifica firma HMAC-SHA256 sobre el cuerpo crudo del webhook usando comparación
   * en tiempo constante para evitar ataques de temporización.
   */
  verifyHmacSignature(
    rawBody: Buffer | string | undefined,
    signatureHeader: string | undefined,
    secret: string,
  ): boolean {
    if (!rawBody || !signatureHeader || !secret) {
      return false;
    }

    const normalizedHeader = signatureHeader
      .trim()
      .replace(/^sha256=/i, '')
      .toLowerCase();

    if (!/^[0-9a-f]{64}$/.test(normalizedHeader)) {
      return false;
    }

    const expectedHex = crypto
      .createHmac('sha256', secret)
      .update(rawBody)
      .digest('hex')
      .toLowerCase();

    const providedBuf = Buffer.from(normalizedHeader, 'hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');

    if (providedBuf.length !== expectedBuf.length) {
      return false;
    }

    return crypto.timingSafeEqual(providedBuf, expectedBuf);
  }

  /**
   * Normaliza payloads de distintas pasarelas (Wompi, Mercado Pago, Stripe o sandbox_mock)
   * hacia un formato uniforme y sanitizado.
   */
  normalizePayload(
    provider: WebhookProvider,
    payload: Record<string, unknown>,
  ): NormalizedWebhookEvent | null {
    const dataObj =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : {};
    const txObj =
      dataObj.transaction && typeof dataObj.transaction === 'object'
        ? (dataObj.transaction as Record<string, unknown>)
        : dataObj.object && typeof dataObj.object === 'object'
          ? (dataObj.object as Record<string, unknown>)
          : {};

    const externalEventId = this.pickString(
      payload.eventId,
      payload.event_id,
      payload.id,
      dataObj.eventId,
    );

    const externalTxId = this.pickString(
      payload.transactionId,
      payload.externalTxId,
      payload.txId,
      txObj.id,
      dataObj.id,
    );

    const referenceCode = this.pickString(
      payload.referenceCode,
      payload.reference,
      txObj.reference,
      txObj.client_reference_id,
      dataObj.reference,
      dataObj.external_reference,
    );

    const rawStatus = (
      this.pickString(
        payload.status,
        txObj.status,
        dataObj.status,
        payload.event,
        payload.type,
      ) ?? 'UNKNOWN'
    ).toUpperCase();

    if (!externalEventId || !referenceCode) {
      return null;
    }

    const approvedStatuses = new Set([
      'APPROVED',
      'PAID',
      'SUCCEEDED',
      'VERIFICADO',
      'PAYMENT_INTENT.SUCCEEDED',
      'TRANSACTION.UPDATED_APPROVED',
    ]);

    const rejectedStatuses = new Set([
      'DECLINED',
      'REJECTED',
      'FAILED',
      'VOIDED',
      'ERROR',
      'RECHAZADO',
      'CANCELLED',
    ]);

    return {
      externalEventId,
      externalTxId: externalTxId ?? null,
      referenceCode,
      rawStatus,
      isApproved: approvedStatuses.has(rawStatus),
      isRejected: rejectedStatuses.has(rawStatus),
      sanitizedPayload: {
        provider,
        ...(this.sanitizeValue(payload) as Record<string, unknown>),
      },
    };
  }

  private pickString(...candidates: unknown[]): string | null {
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim().length > 0) {
        return c.trim();
      }
      if (typeof c === 'number' && Number.isFinite(c)) {
        return String(c);
      }
    }
    return null;
  }

  private sanitizeValue(value: unknown): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitizeValue(item));
    }
    if (value && typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEY_PATTERN.test(key)) {
          result[key] = '[REDACTED]';
        } else {
          result[key] = this.sanitizeValue(val);
        }
      }
      return result;
    }
    return value;
  }
}
