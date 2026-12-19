import {
  CanActivate,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  EMAIL_VERIFICATION_MODES,
  ROLE_CODES,
  type EmailVerificationMode,
} from '@suma-kaugsai/shared-types';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  IS_PUBLIC_KEY,
  REQUIRED_VERIFIED_EMAIL_KEY,
  type VerifiedEmailScope,
} from './auth.decorators';
import type { RequestWithAuth } from './auth.types';

export const INTERNAL_STAFF_ROLE_CODES = new Set<string>([
  ROLE_CODES.SUPER_ADMIN,
  ROLE_CODES.ADMIN,
  ROLE_CODES.TAITA,
  ROLE_CODES.COLLABORATOR,
]);

export const PARTNER_ROLE_CODES = new Set<string>([
  ROLE_CODES.STORE_ADMIN,
  ROLE_CODES.CABIN_ADMIN,
  ROLE_CODES.EVENT_ORGANIZER,
]);

export function parseEmailVerificationMode(raw: unknown): EmailVerificationMode {
  if (typeof raw === 'string' && (EMAIL_VERIFICATION_MODES as readonly string[]).includes(raw)) {
    return raw as EmailVerificationMode;
  }
  return 'opcional';
}

const MODE_CACHE_TTL_MS = 5_000;
let cachedMode: EmailVerificationMode | null = null;
let cachedModeExpiresAt = 0;

export function invalidateEmailVerificationModeCache(): void {
  cachedMode = null;
  cachedModeExpiresAt = 0;
}

export async function resolveEmailVerificationMode(
  prisma: Pick<PrismaService, 'setting'>,
  options?: { skipCache?: boolean },
): Promise<EmailVerificationMode> {
  const now = Date.now();
  if (!options?.skipCache && cachedMode !== null && now < cachedModeExpiresAt) {
    return cachedMode;
  }

  try {
    const row = await prisma.setting.findUnique({
      where: { key: 'auth.email_verification_mode' },
      select: { value: true },
    });
    const mode = parseEmailVerificationMode(row?.value);
    cachedMode = mode;
    cachedModeExpiresAt = now + MODE_CACHE_TTL_MS;
    return mode;
  } catch {
    return 'opcional';
  }
}

/**
 * En modos 'progresiva' y 'estricta', exige que la cuenta aliada haya verificado
 * su correo antes de aprobar su tienda, entidad de cabañas u organizador cultural.
 */
export async function assertPartnerOwnerEmailVerifiedForApproval(
  prisma: Pick<PrismaService, 'setting' | 'user'>,
  ownerUserId: string | null | undefined,
  entityLabel: string,
): Promise<void> {
  if (!ownerUserId) return;
  const mode = await resolveEmailVerificationMode(prisma);
  if (mode === 'opcional') return;

  const owner = await prisma.user.findUnique({
    where: { id: ownerUserId },
    select: {
      emailVerified: true,
      userRoles: {
        select: { role: { select: { code: true } } },
      },
    },
  });

  if (!owner || owner.emailVerified) return;
  const isInternalStaff = owner.userRoles.some((ur) =>
    INTERNAL_STAFF_ROLE_CODES.has(ur.role.code),
  );
  if (isInternalStaff) return;

  throw new ConflictException({
    code: 'PARTNER_EMAIL_NOT_VERIFIED',
    message: `No se puede aprobar ${entityLabel} porque la cuenta aliada aún no ha verificado su correo electrónico. El aliado debe confirmar su correo o un administrador puede marcarlo como verificado en Usuarios.`,
  });
}

@Injectable()
export class EmailVerificationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredScope = this.reflector.getAllAndOverride<VerifiedEmailScope | undefined>(
      REQUIRED_VERIFIED_EMAIL_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredScope) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;
    if (!user) {
      return true;
    }

    if (user.emailVerified) {
      return true;
    }

    // Los roles internos (equipo administrativo/Taitas) son creados y validados por administración
    const isInternalStaff = user.roles.some((r) => INTERNAL_STAFF_ROLE_CODES.has(r.code));
    if (isInternalStaff) {
      return true;
    }

    const mode = await resolveEmailVerificationMode(this.prisma);
    if (mode === 'opcional') {
      return true;
    }

    await this.auditService.record({
      userId: user.id,
      module: 'auth',
      action: 'EMAIL_VERIFICATION_BLOCKED',
      entityName: 'Endpoint',
      entityId: `${request.method} ${request.path}`.slice(0, 60),
      outcome: 'denied',
      after: {
        verificationMode: mode,
        scope: requiredScope,
        roles: user.roles.map((r) => r.code),
      },
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.id ? String(request.id) : undefined,
    });

    const scopeLabel =
      requiredScope === 'partner_operation'
        ? 'operar como aliado (publicar productos, cabañas, eventos o gestionar facturación)'
        : 'completar reservas, tamizajes, pagos o solicitudes';

    throw new ForbiddenException({
      code: 'EMAIL_VERIFICATION_REQUIRED',
      message: `Debes verificar tu correo electrónico antes de ${scopeLabel}. Revisa tu bandeja de entrada o solicita un nuevo código en /auth/verify-email.`,
      details: {
        verificationMode: mode,
        scope: requiredScope,
      },
    });
  }
}
