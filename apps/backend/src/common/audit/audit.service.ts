import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'token',
  'tokenhash',
  'refreshtoken',
  'accesstoken',
  'encryptedpayload',
  'encrypteddek',
  'medicalhistory',
  'allergies',
  'medications',
  'conditions',
  'healthscreening',
  'intention',
  'encryptedintention',
  'encryptednote',
]);

export interface AuditRecordInput {
  userId?: string | null;
  module: string;
  action: string;
  entityName: string;
  entityId?: string | null;
  outcome: 'success' | 'denied' | 'failure';
  before?: unknown;
  after?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(input: AuditRecordInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: input.userId ?? null,
          module: input.module.slice(0, 60),
          action: input.action.slice(0, 80),
          entityName: input.entityName.slice(0, 80),
          entityId: input.entityId ? input.entityId.slice(0, 60) : null,
          outcome: input.outcome.slice(0, 30),
          beforeRedacted:
            input.before !== undefined
              ? (this.redact(input.before) as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          afterRedacted:
            input.after !== undefined
              ? (this.redact(input.after) as Prisma.InputJsonValue)
              : Prisma.JsonNull,
          ipAddress: input.ipAddress ? input.ipAddress.slice(0, 64) : null,
          userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
          requestId: input.requestId ? input.requestId.slice(0, 64) : null,
        },
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar evento de auditoría (${input.module}.${input.action}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private redact(value: unknown, depth = 0): unknown {
    if (depth > 6) return '[TRUNCATED]';
    if (value === null || value === undefined) return value;
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) {
      return value.map((item) => this.redact(item, depth + 1));
    }
    if (typeof value === 'object') {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
        if (SENSITIVE_KEYS.has(key.toLowerCase())) {
          result[key] = '[REDACTED]';
        } else {
          result[key] = this.redact(val, depth + 1);
        }
      }
      return result;
    }
    return value;
  }
}
