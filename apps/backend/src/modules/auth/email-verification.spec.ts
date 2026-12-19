import { BadRequestException, ConflictException, ForbiddenException, HttpException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Reflector } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import { NotificationChannel, NotificationStatus } from '@prisma/client';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import * as crypto from 'crypto';
import type { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import {
  EmailVerificationGuard,
  assertPartnerOwnerEmailVerifiedForApproval,
  invalidateEmailVerificationModeCache,
} from '../../common/auth/email-verification.guard';
import { MailService } from '../../common/mail/mail.service';
import type { PrismaService } from '../../common/prisma/prisma.service';
import {
  NotificationsService,
  resolveNotificationActionUrl,
} from '../notifications/notifications.service';
import { AuthService } from './auth.service';
import type { PasswordService } from './password.service';

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function makeConfigService(values: Record<string, unknown>): ConfigService {
  return {
    get: jest.fn((key: string, defaultVal?: unknown) =>
      key in values ? values[key] : defaultVal,
    ),
    getOrThrow: jest.fn((key: string) => {
      if (!(key in values)) throw new Error(`Missing config ${key}`);
      return values[key];
    }),
  } as unknown as ConfigService;
}

describe('MailService — SMTP transaccional y modo mock', () => {
  it('entrega en modo mock y resuelve APP_PUBLIC_URL desde CORS_ORIGINS si no se define', async () => {
    const config = makeConfigService({
      NODE_ENV: 'test',
      EMAIL_PROVIDER: 'mock',
      APP_PUBLIC_URL: '',
      CORS_ORIGINS: 'https://sumakaugsai.nexuscloud.com.co,http://localhost:3000',
      EMAIL_FROM: 'Suma Kaugsai <no-reply@sumakaugsai.nexuscloud.com.co>',
    });
    const mail = new MailService(config);

    expect(mail.getPublicAppUrl()).toBe('https://sumakaugsai.nexuscloud.com.co');
    const res = await mail.sendMail({
      to: 'cliente@example.com',
      subject: 'Bienvenido',
      text: 'Hola comunidad',
      tag: 'TEST',
    });

    expect(res.delivered).toBe(true);
    expect(res.provider).toBe('mock');
  });

  it('falla de forma controlada sin lanzar excepción cuando EMAIL_PROVIDER=smtp y falta SMTP_HOST', async () => {
    const config = makeConfigService({
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'smtp',
      SMTP_HOST: '',
      SMTP_PORT: 587,
    });
    const mail = new MailService(config);
    const snapshot = mail.getConfigSnapshot();

    expect(snapshot.provider).toBe('smtp');
    expect(snapshot.configured).toBe(false);

    const res = await mail.sendMail({
      to: 'cliente@example.com',
      subject: 'Prueba',
      text: 'Contenido',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toContain('SMTP_HOST');
  });

  it('escapa HTML en plantillas y renderiza código OTP y enlace de 1 clic', () => {
    const mail = new MailService(makeConfigService({ EMAIL_PROVIDER: 'mock' }));
    const html = mail.renderBrandedHtml({
      title: 'Verifica <script>alert(1)</script>',
      greeting: 'Hola <Ana>',
      paragraphs: ['Usa tu código'],
      otpCode: '482910',
      otpExpiresMinutes: 15,
      ctaLabel: 'Confirmar',
      ctaUrl: 'https://sumakaugsai.nexuscloud.com.co/auth/verify-email?token=abc',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('482910');
    expect(html).toContain('verify-email?token=abc');
  });
});

describe('AuthService — Verificación híbrida (OTP 6 dígitos + enlace 1 clic)', () => {
  const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  const jwtMock = { signAsync: jest.fn(), verifyAsync: jest.fn() } as unknown as JwtService;
  const passwordMock = { hash: jest.fn(), verify: jest.fn() } as unknown as PasswordService;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('emite correo híbrido almacenando únicamente hashes SHA-256 y respeta cooldown de 60s', async () => {
    let createdTokenData: Record<string, unknown> | null = null;
    const sentMails: Array<{ subject: string; text: string }> = [];

    const mailService = new MailService(
      makeConfigService({
        NODE_ENV: 'test',
        EMAIL_PROVIDER: 'mock',
        APP_PUBLIC_URL: 'https://sumakaugsai.nexuscloud.com.co',
      }),
    );
    jest.spyOn(mailService, 'sendMail').mockImplementation(async (opts) => {
      sentMails.push({ subject: opts.subject, text: opts.text });
      return { delivered: true, provider: 'mock', messageId: 'mock-1' };
    });

    const prismaMock = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u-1',
          email: 'cliente@example.com',
          emailVerified: false,
          profile: { firstName: 'Camila' },
        }),
      },
      emailVerificationToken: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
      setting: {
        findUnique: jest.fn().mockResolvedValue({ value: 15 }),
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          emailVerificationToken: {
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
            create: jest.fn().mockImplementation(async ({ data }) => {
              createdTokenData = data;
              return { id: 'tok-1' };
            }),
          },
          notification: {
            create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
          },
        }),
      ),
    } as unknown as PrismaService;

    const auth = new AuthService(
      prismaMock,
      jwtMock,
      makeConfigService({ NODE_ENV: 'test', EMAIL_PROVIDER: 'mock' }),
      passwordMock,
      auditMock,
      mailService,
    );

    const res = await auth.resendVerificationForUser('u-1', {});
    expect(res.delivered).toBe(true);
    expect(sentMails).toHaveLength(1);
    expect(sentMails[0].text).toMatch(/\b\d{6}\b/);
    expect(sentMails[0].text).toContain('/auth/verify-email?token=');

    const otpMatch = sentMails[0].text.match(/\b(\d{6})\b/);
    const tokenMatch = sentMails[0].text.match(/token=([a-f0-9]{64})/);
    expect(otpMatch).not.toBeNull();
    expect(tokenMatch).not.toBeNull();

    // Verifica que solo se almacenen hashes SHA-256 (nunca texto plano)
    expect(createdTokenData?.['otpHash']).toBe(sha256(otpMatch![1]));
    expect(createdTokenData?.['tokenHash']).toBe(sha256(tokenMatch![1]));
    expect(createdTokenData?.['otpHash']).not.toBe(otpMatch![1]);

    // Segundo intento inmediato debe bloquearse con 429 cooldown
    (prismaMock.emailVerificationToken.findFirst as jest.Mock).mockResolvedValueOnce({
      createdAt: new Date(),
    });
    await expect(auth.resendVerificationForUser('u-1', {})).rejects.toThrow(HttpException);
  });

  it('verifica por enlace de 1 clic y rechaza enlaces expirados', async () => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(rawToken);
    const updateUser = jest.fn().mockResolvedValue({});
    const updateTokens = jest.fn().mockResolvedValue({ count: 1 });

    const prismaMock = {
      emailVerificationToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'tok-1',
          userId: 'u-1',
          tokenHash,
          expiresAt: new Date(Date.now() + 60_000),
          usedAt: null,
          user: {
            id: 'u-1',
            email: 'cliente@example.com',
            isActive: true,
            deletedAt: null,
            emailVerified: false,
          },
        }),
        updateMany: updateTokens,
      },
      user: { update: updateUser },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const auth = new AuthService(
      prismaMock,
      jwtMock,
      makeConfigService({ NODE_ENV: 'test' }),
      passwordMock,
      auditMock,
    );

    const ok = await auth.verifyEmail({ token: rawToken }, null, {});
    expect(ok.emailVerified).toBe(true);
    expect(updateUser).toHaveBeenCalledWith({
      where: { id: 'u-1' },
      data: { emailVerified: true },
    });

    // Token expirado
    (prismaMock.emailVerificationToken.findUnique as jest.Mock).mockResolvedValueOnce({
      id: 'tok-2',
      userId: 'u-1',
      tokenHash,
      expiresAt: new Date(Date.now() - 10_000),
      usedAt: null,
      user: { id: 'u-1', email: 'cliente@example.com', isActive: true, deletedAt: null },
    });
    await expect(auth.verifyEmail({ token: rawToken }, null, {})).rejects.toThrow(
      BadRequestException,
    );
  });

  it('valida código OTP de 6 dígitos y quema el token tras agotar intentos fallidos', async () => {
    const otp = '654321';
    const tokenUpdate = jest.fn().mockResolvedValue({});
    const userUpdate = jest.fn().mockResolvedValue({});
    const tokenUpdateMany = jest.fn().mockResolvedValue({ count: 1 });

    const prismaMock = {
      user: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'u-2',
          email: 'aliado@example.com',
          isActive: true,
          deletedAt: null,
          emailVerified: false,
        }),
        update: userUpdate,
      },
      emailVerificationToken: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'tok-otp',
          userId: 'u-2',
          otpHash: sha256(otp),
          otpAttempts: 4,
          maxAttempts: 5,
          expiresAt: new Date(Date.now() + 60_000),
          usedAt: null,
        }),
        update: tokenUpdate,
        updateMany: tokenUpdateMany,
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const auth = new AuthService(
      prismaMock,
      jwtMock,
      makeConfigService({ NODE_ENV: 'test' }),
      passwordMock,
      auditMock,
    );

    // 5to intento fallido -> marca usedAt y rechaza
    await expect(
      auth.verifyEmail({ code: '000000', email: 'aliado@example.com' }, null, {}),
    ).rejects.toThrow(BadRequestException);
    expect(tokenUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tok-otp' },
        data: expect.objectContaining({ otpAttempts: 5, usedAt: expect.any(Date) }),
      }),
    );

    // Intento correcto con código activo
    (prismaMock.emailVerificationToken.findFirst as jest.Mock).mockResolvedValueOnce({
      id: 'tok-otp-2',
      userId: 'u-2',
      otpHash: sha256(otp),
      otpAttempts: 0,
      maxAttempts: 5,
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });
    const ok = await auth.verifyEmail({ code: otp, email: 'aliado@example.com' }, null, {});
    expect(ok.emailVerified).toBe(true);
    expect(userUpdate).toHaveBeenCalled();
  });
});

describe('EmailVerificationGuard y aprobación de aliados por política global', () => {
  const auditMock = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;

  function makeContext(user: Partial<AuthenticatedUser>): ExecutionContext {
    return {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/api/reservations',
          ip: '127.0.0.1',
          headers: {},
          user,
        }),
      }),
    } as unknown as ExecutionContext;
  }

  function makeReflector(scope: 'client_action' | 'partner_operation' | undefined): Reflector {
    return {
      getAllAndOverride: jest.fn((key: string) => {
        if (key === 'isPublic') return false;
        if (key === 'requiredVerifiedEmail') return scope;
        return undefined;
      }),
    } as unknown as Reflector;
  }

  beforeEach(() => {
    invalidateEmailVerificationModeCache();
    jest.clearAllMocks();
  });

  it('permite operar en modo opcional aunque el correo no esté verificado', async () => {
    const prisma = {
      setting: { findUnique: jest.fn().mockResolvedValue({ value: 'opcional' }) },
    } as unknown as PrismaService;
    const guard = new EmailVerificationGuard(makeReflector('client_action'), prisma, auditMock);

    const allowed = await guard.canActivate(
      makeContext({
        id: 'u-1',
        emailVerified: false,
        roles: [{ id: 'r1', code: ROLE_CODES.PARTICIPANT, name: 'Cliente', isSystem: true }],
      }),
    );
    expect(allowed).toBe(true);
  });

  it('bloquea cliente y aliado sin verificar en modo progresiva y permite equipo interno', async () => {
    const prisma = {
      setting: { findUnique: jest.fn().mockResolvedValue({ value: 'progresiva' }) },
    } as unknown as PrismaService;
    const guard = new EmailVerificationGuard(makeReflector('client_action'), prisma, auditMock);

    await expect(
      guard.canActivate(
        makeContext({
          id: 'u-client',
          emailVerified: false,
          roles: [{ id: 'r1', code: ROLE_CODES.PARTICIPANT, name: 'Cliente', isSystem: true }],
        }),
      ),
    ).rejects.toThrow(ForbiddenException);

    // Equipo interno exento
    const staffAllowed = await guard.canActivate(
      makeContext({
        id: 'u-admin',
        emailVerified: false,
        roles: [{ id: 'r2', code: ROLE_CODES.ADMIN, name: 'Admin', isSystem: true }],
      }),
    );
    expect(staffAllowed).toBe(true);

    // Cliente verificado permitido
    const verifiedAllowed = await guard.canActivate(
      makeContext({
        id: 'u-ok',
        emailVerified: true,
        roles: [{ id: 'r1', code: ROLE_CODES.PARTICIPANT, name: 'Cliente', isSystem: true }],
      }),
    );
    expect(verifiedAllowed).toBe(true);
  });

  it('impide aprobar aliado sin correo verificado en modo progresiva/estricta', async () => {
    const prisma = {
      setting: { findUnique: jest.fn().mockResolvedValue({ value: 'progresiva' }) },
      user: {
        findUnique: jest.fn().mockResolvedValue({
          emailVerified: false,
          userRoles: [{ role: { code: ROLE_CODES.STORE_ADMIN } }],
        }),
      },
    } as unknown as PrismaService;

    await expect(
      assertPartnerOwnerEmailVerifiedForApproval(prisma, 'u-partner', 'la tienda "Arte Ancestral"'),
    ).rejects.toThrow(ConflictException);
  });
});

describe('NotificationsService — rutas corregidas, aislamiento médico y fallo SMTP controlado', () => {
  it('resuelve rutas válidas para organizadores culturales y pagos propios', () => {
    expect(resolveNotificationActionUrl('CULTURAL_ORGANIZER_APPROVED')).toBe(
      '/admin/eventos-culturales',
    );
    expect(resolveNotificationActionUrl('PAYMENT_VERIFIED')).toBe('/mi-cuenta?seccion=pagos');
  });

  it('bloquea variables médicas y registra fallo SMTP sin lanzar error al llamador', async () => {
    const createdRecords: Array<Record<string, unknown>> = [];
    const prisma = {
      notificationTemplate: { findUnique: jest.fn().mockResolvedValue(null) },
      notification: {
        create: jest.fn((args) => {
          createdRecords.push(args.data);
          return Promise.resolve(args.data);
        }),
      },
      $transaction: jest.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    } as unknown as PrismaService;

    const failingMail = {
      sendMail: jest.fn().mockResolvedValue({
        delivered: false,
        provider: 'smtp',
        error: 'SMTP timeout',
      }),
    } as unknown as MailService;

    const svc = new NotificationsService(prisma, failingMail);

    await expect(
      svc.sendFromTemplate({
        userId: 'u-1',
        recipientEmail: 'a@b.com',
        templateCode: 'RESERVATION_CONFIRMED_EMAIL',
        eventType: 'RESERVATION_CONFIRMED',
        variables: { medicalHistory: 'prohibido' },
      }),
    ).rejects.toThrow(BadRequestException);

    await svc.sendFromTemplate({
      userId: 'u-1',
      recipientEmail: 'a@b.com',
      templateCode: 'RESERVATION_CONFIRMED_EMAIL',
      eventType: 'RESERVATION_CONFIRMED',
      variables: { firstName: 'Ana' },
    });

    const emailRecord = createdRecords.find((r) => r.channel === NotificationChannel.email);
    expect(emailRecord?.status).toBe(NotificationStatus.fallida);
    expect(emailRecord?.errorMessage).toBe('SMTP timeout');
  });
});
