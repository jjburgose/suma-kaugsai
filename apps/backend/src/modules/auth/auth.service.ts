import {
  ConflictException,
  HttpException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConsentType, NotificationChannel, NotificationStatus } from '@prisma/client';
import {
  AuthSessionResponse,
  AuthUser,
  PermissionCode,
  ROLE_CODES,
} from '@suma-kaugsai/shared-types';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateOwnProfileInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { JwtAccessPayload } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from './password.service';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const ACCOUNT_LOCK_MINUTES = 15;
const PASSWORD_RESET_TTL_MINUTES = 30;
const TERMS_VERSION = '1.0.0';
const TERMS_DOCUMENT_HASH = crypto
  .createHash('sha256')
  .update('SUMA_KAUGSAI_TERMINOS_Y_PRIVACIDAD_LEY_1581_V1.0.0')
  .digest('hex');

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

export interface AuthSessionWithRefresh extends AuthSessionResponse {
  refreshToken: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const email = input.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Ya existe una cuenta registrada con este correo electrónico.',
      });
    }

    const participantRole = await this.prisma.role.findUnique({
      where: { code: ROLE_CODES.PARTICIPANT },
    });
    if (!participantRole) {
      throw new InternalServerErrorException({
        code: 'SYSTEM_ROLE_MISSING',
        message: 'El rol base PARTICIPANT no está configurado en el sistema.',
      });
    }

    const passwordHash = await this.passwordService.hash(input.password);

    const createdUserId = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          isActive: true,
          emailVerified: false,
          lastLoginAt: new Date(),
          profile: {
            create: {
              firstName: input.firstName,
              lastName: input.lastName,
              phone: input.phone || null,
              marketingConsent: Boolean(input.marketingConsent),
            },
          },
          userRoles: {
            create: {
              roleId: participantRole.id,
            },
          },
        },
        select: { id: true },
      });

      await tx.consent.create({
        data: {
          userId: user.id,
          type: ConsentType.terminos_y_privacidad,
          version: TERMS_VERSION,
          documentHash: TERMS_DOCUMENT_HASH,
          accepted: true,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
      });

      if (input.marketingConsent) {
        await tx.consent.create({
          data: {
            userId: user.id,
            type: ConsentType.comunicaciones_comerciales,
            version: TERMS_VERSION,
            documentHash: TERMS_DOCUMENT_HASH,
            accepted: true,
            ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
            userAgent: meta.userAgent?.slice(0, 255) ?? null,
          },
        });
      }

      return user.id;
    });

    const authUser = await this.loadAuthUserOrThrow(createdUserId);
    const session = await this.issueSession(authUser, meta);

    await this.auditService.record({
      userId: authUser.id,
      module: 'auth',
      action: 'REGISTER',
      entityName: 'User',
      entityId: authUser.id,
      outcome: 'success',
      after: { email: authUser.email, roles: authUser.roles.map((r) => r.code) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return session;
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const email = input.email.trim().toLowerCase();

    const user = await this.prisma.user.findFirst({
      where: {
        email,
        deletedAt: null,
      },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        isActive: true,
        failedLoginAttempts: true,
        lockedUntil: true,
      },
    });

    if (!user) {
      await this.auditService.record({
        module: 'auth',
        action: 'LOGIN_FAILED',
        entityName: 'User',
        outcome: 'failure',
        after: { email, reason: 'user_not_found' },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Correo electrónico o contraseña incorrectos.',
      });
    }

    if (!user.isActive) {
      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: 'LOGIN_FAILED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'denied',
        after: { reason: 'account_inactive' },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Esta cuenta se encuentra desactivada. Contacta al administrador.',
      });
    }

    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000);
      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: 'LOGIN_LOCKED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'denied',
        after: { lockedUntil: user.lockedUntil.toISOString() },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      throw new HttpException(
        {
          code: 'ACCOUNT_LOCKED',
          message: `Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta nuevamente en ${minutesLeft} minuto(s).`,
        },
        423,
      );
    }

    const isPasswordValid = await this.passwordService.verify(user.passwordHash, input.password);
    if (!isPasswordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const lockedUntil = shouldLock
        ? new Date(now.getTime() + ACCOUNT_LOCK_MINUTES * 60 * 1000)
        : null;

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
      });

      await this.auditService.record({
        userId: user.id,
        module: 'auth',
        action: shouldLock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED',
        entityName: 'User',
        entityId: user.id,
        outcome: 'failure',
        after: { failedLoginAttempts: nextAttempts, locked: shouldLock },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      if (shouldLock) {
        throw new HttpException(
          {
            code: 'ACCOUNT_LOCKED',
            message: `Demasiados intentos fallidos. Tu cuenta ha sido bloqueada temporalmente por ${ACCOUNT_LOCK_MINUTES} minutos.`,
          },
          423,
        );
      }

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Correo electrónico o contraseña incorrectos.',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
    });

    const authUser = await this.loadAuthUserOrThrow(user.id);
    const session = await this.issueSession(authUser, meta);

    await this.auditService.record({
      userId: authUser.id,
      module: 'auth',
      action: 'LOGIN_SUCCESS',
      entityName: 'User',
      entityId: authUser.id,
      outcome: 'success',
      after: { roles: authUser.roles.map((r) => r.code) },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return session;
  }

  async refresh(rawRefreshToken: string | undefined, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'No se encontró una sesión activa.',
      });
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!existing) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Token de actualización inválido.',
      });
    }

    const now = new Date();

    // Detección de reutilización de token revocado -> revocar toda la familia de sesión
    if (existing.revokedAt !== null) {
      await this.prisma.refreshToken.updateMany({
        where: {
          familyId: existing.familyId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await this.auditService.record({
        userId: existing.userId,
        module: 'auth',
        action: 'REFRESH_REUSE_DETECTED',
        entityName: 'RefreshToken',
        entityId: existing.familyId,
        outcome: 'denied',
        after: { familyId: existing.familyId, tokenId: existing.id },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });

      throw new UnauthorizedException({
        code: 'TOKEN_REUSE_DETECTED',
        message: 'Se detectó reutilización de sesión. Todas las sesiones de este dispositivo fueron cerradas por seguridad.',
      });
    }

    if (existing.expiresAt <= now) {
      await this.prisma.refreshToken.update({
        where: { id: existing.id },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Tu sesión ha expirado. Por favor inicia sesión nuevamente.',
      });
    }

    const authUser = await this.loadAuthUserOrNull(existing.userId);
    if (!authUser || !authUser.isActive) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now },
      });
      throw new UnauthorizedException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Tu cuenta no se encuentra activa.',
      });
    }

    const nextRawRefresh = this.generateOpaqueToken();
    const nextTokenHash = this.hashToken(nextRawRefresh);
    const expiresAt = this.computeRefreshExpiry();

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: authUser.id,
          familyId: existing.familyId,
          tokenHash: nextTokenHash,
          expiresAt,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
        },
        select: { id: true },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: now,
          replacedByTokenId: created.id,
        },
      });
    });

    const { accessToken, expiresIn } = await this.signAccessToken(authUser);

    return {
      accessToken,
      expiresIn,
      user: authUser,
      refreshToken: nextRawRefresh,
    };
  }

  async logout(userId: string, rawRefreshToken: string | undefined, meta: RequestMeta): Promise<{ message: string }> {
    const now = new Date();
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: {
          tokenHash,
          userId,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    }

    await this.auditService.record({
      userId,
      module: 'auth',
      action: 'LOGOUT',
      entityName: 'User',
      entityId: userId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Sesión cerrada correctamente.' };
  }

  async forgotPassword(input: ForgotPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    const email = input.email.trim().toLowerCase();
    const uniformResponse = {
      message:
        'Si el correo electrónico está registrado, recibirás instrucciones para restablecer tu contraseña en los próximos minutos.',
    };

    const user = await this.prisma.user.findFirst({
      where: { email, isActive: true, deletedAt: null },
      select: { id: true, email: true },
    });

    if (!user) {
      return uniformResponse;
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = this.hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: user.id,
          channel: NotificationChannel.email,
          eventType: 'PASSWORD_RESET',
          status: NotificationStatus.enviada,
          recipientAddress: user.email,
          subject: 'Recuperación de contraseña — Suma Kaugsai',
          bodyRendered: `Solicitud de recuperación de contraseña válida por ${PASSWORD_RESET_TTL_MINUTES} minutos.`,
          sentAt: new Date(),
        },
      });
    });

    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const emailProvider = this.configService.get<string>('EMAIL_PROVIDER', 'mock');
    if (nodeEnv === 'development' && emailProvider === 'mock') {
      this.logger.warn(
        `[MOCK EMAIL] Token de recuperación generado para ${user.email} (válido ${PASSWORD_RESET_TTL_MINUTES}m): /auth/reset-password?token=${rawToken}`,
      );
    }

    await this.auditService.record({
      userId: user.id,
      module: 'auth',
      action: 'PASSWORD_RESET_REQUESTED',
      entityName: 'User',
      entityId: user.id,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return uniformResponse;
  }

  async resetPassword(input: ResetPasswordInput, meta: RequestMeta): Promise<{ message: string }> {
    const tokenHash = this.hashToken(input.token.trim());
    const resetRecord = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: { id: true, isActive: true, deletedAt: true },
        },
      },
    });

    const now = new Date();
    if (
      !resetRecord ||
      resetRecord.usedAt !== null ||
      resetRecord.expiresAt <= now ||
      !resetRecord.user ||
      !resetRecord.user.isActive ||
      resetRecord.user.deletedAt !== null
    ) {
      throw new BadRequestException({
        code: 'INVALID_RESET_TOKEN',
        message: 'El enlace de recuperación es inválido o ha expirado.',
      });
    }

    const newPasswordHash = await this.passwordService.hash(input.newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: resetRecord.userId },
        data: {
          passwordHash: newPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    await this.auditService.record({
      userId: resetRecord.userId,
      module: 'auth',
      action: 'PASSWORD_RESET_COMPLETED',
      entityName: 'User',
      entityId: resetRecord.userId,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      message:
        'Tu contraseña ha sido actualizada correctamente. Todas las sesiones anteriores fueron cerradas.',
    };
  }

  async updateOwnProfile(
    userId: string,
    input: UpdateOwnProfileInput,
    meta: RequestMeta,
  ): Promise<AuthUser> {
    await this.prisma.profile.upsert({
      where: { userId },
      update: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        documentType: input.documentType || null,
        documentNumber: input.documentNumber || null,
        ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
        preferredChannel: input.preferredChannel,
        ...(input.marketingConsent !== undefined
          ? { marketingConsent: input.marketingConsent }
          : {}),
      },
      create: {
        userId,
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone || null,
        documentType: input.documentType || null,
        documentNumber: input.documentNumber || null,
        avatarUrl: input.avatarUrl || null,
        preferredChannel: input.preferredChannel,
        marketingConsent: Boolean(input.marketingConsent),
      },
    });

    await this.auditService.record({
      userId,
      module: 'auth',
      action: 'UPDATE_OWN_PROFILE',
      entityName: 'Profile',
      entityId: userId,
      outcome: 'success',
      after: {
        firstName: input.firstName,
        lastName: input.lastName,
        preferredChannel: input.preferredChannel,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.loadAuthUserOrThrow(userId);
  }

  async loadAuthUserOrNull(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      include: {
        profile: true,
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: {
                    permission: { select: { code: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) return null;

    const permissionSet = new Set<PermissionCode>();
    const roles = user.userRoles.map((ur) => {
      for (const rp of ur.role.rolePermissions) {
        permissionSet.add(rp.permission.code as PermissionCode);
      }
      return {
        id: ur.role.id,
        code: ur.role.code,
        name: ur.role.name,
        isSystem: ur.role.isSystem,
      };
    });

    return {
      id: user.id,
      email: user.email,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      profile: user.profile
        ? {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            documentType: user.profile.documentType,
            documentNumber: user.profile.documentNumber,
            phone: user.profile.phone,
            birthDate: user.profile.birthDate ? user.profile.birthDate.toISOString() : null,
            preferredChannel: user.profile.preferredChannel,
            marketingConsent: user.profile.marketingConsent,
            avatarUrl: user.profile.avatarUrl,
          }
        : null,
      roles,
      permissions: Array.from(permissionSet).sort(),
    };
  }

  private async loadAuthUserOrThrow(userId: string): Promise<AuthUser> {
    const authUser = await this.loadAuthUserOrNull(userId);
    if (!authUser) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'Usuario no encontrado.',
      });
    }
    return authUser;
  }

  private async issueSession(authUser: AuthUser, meta: RequestMeta): Promise<AuthSessionWithRefresh> {
    const rawRefresh = this.generateOpaqueToken();
    const tokenHash = this.hashToken(rawRefresh);
    const familyId = crypto.randomUUID();
    const expiresAt = this.computeRefreshExpiry();

    await this.prisma.refreshToken.create({
      data: {
        userId: authUser.id,
        familyId,
        tokenHash,
        expiresAt,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
      },
    });

    const { accessToken, expiresIn } = await this.signAccessToken(authUser);

    return {
      accessToken,
      expiresIn,
      user: authUser,
      refreshToken: rawRefresh,
    };
  }

  private async signAccessToken(authUser: AuthUser): Promise<{ accessToken: string; expiresIn: string }> {
    const expiresIn = this.configService.get<string>('JWT_ACCESS_EXPIRES_IN', '15m');
    const secret = this.configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const payload: JwtAccessPayload = {
      sub: authUser.id,
      email: authUser.email,
      type: 'access',
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as JwtSignOptions['expiresIn'],
    });

    return { accessToken, expiresIn };
  }

  private computeRefreshExpiry(): Date {
    const days = this.configService.get<number>('JWT_REFRESH_EXPIRES_DAYS', 14);
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private generateOpaqueToken(): string {
    return crypto.randomBytes(48).toString('base64url');
  }

  private hashToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
  }
}
