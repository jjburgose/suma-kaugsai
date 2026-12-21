import { BadRequestException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import {
  isValidEmailFromHeader,
  isValidPublicSmtpHost,
  updateMailTransportConfigSchema,
} from '@suma-kaugsai/shared-validation';
import type { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../auth/auth.types';
import type { PrismaService } from '../prisma/prisma.service';
import { GovernanceService } from '../../modules/governance/governance.service';
import { MAIL_SETTING_KEYS, MailService } from './mail.service';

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

describe('Validación de configuración SMTP híbrida (Zod)', () => {
  it('acepta configuración válida de Resend/Brevo sin campos secretos', () => {
    const parsed = updateMailTransportConfigSchema.safeParse({
      provider: 'smtp',
      smtpHost: 'SMTP.RESEND.COM',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: 'resend',
      emailFrom: 'Suma Kaugsai <no-reply@sumakaugsai.nexuscloud.com.co>',
      replyTo: 'contacto@sumakaugsai.org',
      appPublicUrl: 'https://sumakaugsai.nexuscloud.com.co',
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.smtpHost).toBe('smtp.resend.com');
      expect(parsed.data.smtpPort).toBe(465);
      expect(parsed.data.smtpSecure).toBe(true);
    }
  });

  it('rechaza cualquier intento de enviar smtpPassword o campos no permitidos (.strict)', () => {
    const parsed = updateMailTransportConfigSchema.safeParse({
      provider: 'smtp',
      smtpHost: 'smtp.resend.com',
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: 'resend',
      smtpPassword: 're_secret_should_never_be_accepted',
      emailFrom: 'no-reply@sumakaugsai.nexuscloud.com.co',
    });

    expect(parsed.success).toBe(false);
  });

  it('bloquea hosts locales, IPs privadas/metadata (anti-SSRF) e inyección de cabeceras', () => {
    expect(isValidPublicSmtpHost('smtp.resend.com')).toBe(true);
    expect(isValidPublicSmtpHost('email-smtp.us-east-1.amazonaws.com')).toBe(true);

    expect(isValidPublicSmtpHost('localhost')).toBe(false);
    expect(isValidPublicSmtpHost('127.0.0.1')).toBe(false);
    expect(isValidPublicSmtpHost('169.254.169.254')).toBe(false);
    expect(isValidPublicSmtpHost('192.168.1.10')).toBe(false);
    expect(isValidPublicSmtpHost('mail.internal')).toBe(false);
    expect(isValidPublicSmtpHost('smtp.local')).toBe(false);

    expect(isValidEmailFromHeader('Suma Kaugsai <no-reply@sumakaugsai.org>')).toBe(true);
    expect(isValidEmailFromHeader('no-reply@sumakaugsai.org')).toBe(true);
    expect(isValidEmailFromHeader('no-reply@sumakaugsai.org\r\nBcc: evil@attacker.com')).toBe(
      false,
    );
  });

  it('exige host y remitente en modo smtp, pero permite dejar host vacío en modo mock', () => {
    const mockParsed = updateMailTransportConfigSchema.safeParse({
      provider: 'mock',
      smtpHost: '',
      smtpPort: 587,
      smtpSecure: false,
      smtpUser: '',
      emailFrom: 'Suma Kaugsai <no-reply@sumakaugsai.local>',
      replyTo: '',
      appPublicUrl: '',
    });
    expect(mockParsed.success).toBe(true);

    const smtpMissingHost = updateMailTransportConfigSchema.safeParse({
      provider: 'smtp',
      smtpHost: '',
      smtpPort: 587,
      smtpSecure: false,
      smtpUser: 'resend',
      emailFrom: 'no-reply@sumakaugsai.org',
    });
    expect(smtpMissingHost.success).toBe(false);
  });
});

describe('MailService — configuración híbrida (BD + SMTP_PASSWORD exclusivo en .env)', () => {
  it('combina parámetros no secretos de BD con SMTP_PASSWORD reservado únicamente en .env', async () => {
    const config = makeConfigService({
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'mock',
      SMTP_HOST: '',
      SMTP_PORT: 587,
      SMTP_USER: '',
      SMTP_PASSWORD: 're_live_secret_only_in_env',
      EMAIL_FROM: 'Suma Kaugsai <no-reply@sumakaugsai.local>',
      APP_PUBLIC_URL: 'https://sumakaugsai.nexuscloud.com.co',
    });

    const prisma = {
      setting: {
        findMany: jest.fn().mockResolvedValue([
          { key: MAIL_SETTING_KEYS.PROVIDER, value: 'smtp' },
          { key: MAIL_SETTING_KEYS.SMTP_HOST, value: 'smtp.resend.com' },
          { key: MAIL_SETTING_KEYS.SMTP_PORT, value: 465 },
          { key: MAIL_SETTING_KEYS.SMTP_SECURE, value: false },
          { key: MAIL_SETTING_KEYS.SMTP_USER, value: 'resend' },
          {
            key: MAIL_SETTING_KEYS.EMAIL_FROM,
            value: 'Suma Kaugsai <no-reply@sumakaugsai.nexuscloud.com.co>',
          },
          { key: MAIL_SETTING_KEYS.REPLY_TO, value: 'hola@sumakaugsai.org' },
          { key: MAIL_SETTING_KEYS.APP_PUBLIC_URL, value: '' },
        ]),
      },
    } as unknown as PrismaService;

    const mail = new MailService(config, prisma);
    const snapshot = await mail.resolveConfigSnapshot({ skipCache: true });

    expect(snapshot.configSource).toBe('database');
    expect(snapshot.provider).toBe('smtp');
    expect(snapshot.configured).toBe(true);
    expect(snapshot.hasSmtpPassword).toBe(true);
    expect(snapshot.smtpHost).toBe('smtp.resend.com');
    expect(snapshot.smtpPort).toBe(465);
    expect(snapshot.smtpSecure).toBe(true);
    expect(snapshot.smtpUser).toBe('resend');
    expect(snapshot.replyTo).toBe('hola@sumakaugsai.org');
    expect(snapshot.appPublicUrl).toBe('https://sumakaugsai.nexuscloud.com.co');
  });

  it('marca configured=false y falla controladamente si falta SMTP_PASSWORD en .env con usuario SMTP activo', async () => {
    const config = makeConfigService({
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'mock',
      SMTP_PASSWORD: '',
      APP_PUBLIC_URL: 'https://sumakaugsai.nexuscloud.com.co',
    });

    const prisma = {
      setting: {
        findMany: jest.fn().mockResolvedValue([
          { key: MAIL_SETTING_KEYS.PROVIDER, value: 'smtp' },
          { key: MAIL_SETTING_KEYS.SMTP_HOST, value: 'smtp.resend.com' },
          { key: MAIL_SETTING_KEYS.SMTP_PORT, value: 465 },
          { key: MAIL_SETTING_KEYS.SMTP_SECURE, value: true },
          { key: MAIL_SETTING_KEYS.SMTP_USER, value: 'resend' },
          { key: MAIL_SETTING_KEYS.EMAIL_FROM, value: 'no-reply@sumakaugsai.org' },
        ]),
      },
    } as unknown as PrismaService;

    const mail = new MailService(config, prisma);
    const snapshot = await mail.resolveConfigSnapshot({ skipCache: true });

    expect(snapshot.configured).toBe(false);
    expect(snapshot.hasSmtpPassword).toBe(false);

    const res = await mail.sendMail({
      to: 'destino@example.com',
      subject: 'Prueba',
      text: 'Contenido',
    });
    expect(res.delivered).toBe(false);
    expect(res.error).toContain('SMTP_PASSWORD');
  });

  it('bloquea en tiempo de envío un host no permitido inyectado directamente en BD', async () => {
    const config = makeConfigService({
      NODE_ENV: 'production',
      SMTP_PASSWORD: 're_live_secret_only_in_env',
    });

    const prisma = {
      setting: {
        findMany: jest.fn().mockResolvedValue([
          { key: MAIL_SETTING_KEYS.PROVIDER, value: 'smtp' },
          { key: MAIL_SETTING_KEYS.SMTP_HOST, value: '169.254.169.254' },
          { key: MAIL_SETTING_KEYS.SMTP_PORT, value: 587 },
          { key: MAIL_SETTING_KEYS.SMTP_SECURE, value: false },
          { key: MAIL_SETTING_KEYS.SMTP_USER, value: 'resend' },
          { key: MAIL_SETTING_KEYS.EMAIL_FROM, value: 'no-reply@sumakaugsai.org' },
        ]),
      },
    } as unknown as PrismaService;

    const mail = new MailService(config, prisma);
    const res = await mail.sendMail({
      to: 'destino@example.com',
      subject: 'Prueba',
      text: 'Contenido',
    });

    expect(res.delivered).toBe(false);
    expect(res.error).toContain('dominio público permitido');
  });
});

describe('GovernanceService — endpoints dedicados y aislamiento de mail.*', () => {
  const actor = {
    id: 'superadmin-1',
    email: 'admin@sumakaugsai.org',
    roles: [{ code: 'SUPER_ADMIN', name: 'Superadministrador' }],
    permissions: ['settings:read', 'settings:manage'],
  } as unknown as AuthenticatedUser;

  it('bloquea escritura de llaves mail.* por el lote genérico updateSettingsBatch', async () => {
    const prisma = {
      $transaction: jest.fn(),
    } as unknown as PrismaService;
    const audit = { record: jest.fn() } as unknown as AuditService;

    const governance = new GovernanceService(prisma, audit);

    await expect(
      governance.updateSettingsBatch(
        {
          settings: [
            {
              key: 'mail.smtp_host',
              value: 'smtp.resend.com',
              isPublic: true,
            },
          ],
        },
        actor,
        {},
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('persiste configuración SMTP con isPublic=false, invalida caché y restablece a .env', async () => {
    const stored = new Map<string, { key: string; value: unknown; isPublic: boolean; groupName: string }>();

    const prisma = {
      setting: {
        upsert: jest.fn((args: { where: { key: string }; create: { key: string; value: unknown; isPublic: boolean; groupName: string } }) => {
          stored.set(args.where.key, {
            key: args.where.key,
            value: args.create.value,
            isPublic: args.create.isPublic,
            groupName: args.create.groupName,
          });
          return Promise.resolve(stored.get(args.where.key));
        }),
        deleteMany: jest.fn((args: { where: { key: { in: string[] } } }) => {
          for (const key of args.where.key.in) {
            stored.delete(key);
          }
          return Promise.resolve({ count: args.where.key.in.length });
        }),
        findMany: jest.fn((args: { where: { key: { in: string[] } } }) => {
          const rows = args.where.key.in
            .map((key) => stored.get(key))
            .filter((row): row is NonNullable<typeof row> => Boolean(row))
            .map((row) => ({ key: row.key, value: row.value }));
          return Promise.resolve(rows);
        }),
      },
      $transaction: jest.fn(async (ops: Array<Promise<unknown>>) => Promise.all(ops)),
    } as unknown as PrismaService;

    const audit = { record: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
    const config = makeConfigService({
      NODE_ENV: 'production',
      EMAIL_PROVIDER: 'mock',
      SMTP_HOST: '',
      SMTP_PORT: 587,
      SMTP_USER: '',
      SMTP_PASSWORD: 're_live_secret_only_in_env',
      EMAIL_FROM: 'Suma Kaugsai <no-reply@sumakaugsai.local>',
      APP_PUBLIC_URL: 'https://sumakaugsai.nexuscloud.com.co',
    });

    const mailService = new MailService(config, prisma);
    const invalidateSpy = jest.spyOn(mailService, 'invalidateConfigCache');
    const governance = new GovernanceService(prisma, audit, mailService);

    const updated = await governance.updateMailConfig(
      {
        provider: 'smtp',
        smtpHost: 'smtp.resend.com',
        smtpPort: 465,
        smtpSecure: true,
        smtpUser: 'resend',
        emailFrom: 'Suma Kaugsai <no-reply@sumakaugsai.nexuscloud.com.co>',
        replyTo: 'soporte@sumakaugsai.org',
        appPublicUrl: '',
      },
      actor,
      {},
    );

    expect(invalidateSpy).toHaveBeenCalledTimes(1);
    expect(updated.configSource).toBe('database');
    expect(updated.provider).toBe('smtp');
    expect(updated.configured).toBe(true);
    expect(updated.hasSmtpPassword).toBe(true);

    // Todas las llaves mail.* deben persistirse privadas
    for (const entry of stored.values()) {
      expect(entry.isPublic).toBe(false);
      expect(entry.groupName).toBe('mail');
    }

    const reverted = await governance.resetMailConfigToEnv(actor, {});
    expect(reverted.configSource).toBe('env');
    expect(reverted.provider).toBe('mock');
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });
});
