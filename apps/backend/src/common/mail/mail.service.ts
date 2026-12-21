import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  MailConfigSource,
  MailProvider,
  TestSmtpResponse,
} from '@suma-kaugsai/shared-types';
import { isValidPublicSmtpHost } from '@suma-kaugsai/shared-validation';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

export const MAIL_SETTING_KEYS = {
  PROVIDER: 'mail.provider',
  SMTP_HOST: 'mail.smtp_host',
  SMTP_PORT: 'mail.smtp_port',
  SMTP_SECURE: 'mail.smtp_secure',
  SMTP_USER: 'mail.smtp_user',
  EMAIL_FROM: 'mail.email_from',
  REPLY_TO: 'mail.reply_to',
  APP_PUBLIC_URL: 'mail.app_public_url',
} as const;

export const ALL_MAIL_SETTING_KEYS: readonly string[] = Object.values(MAIL_SETTING_KEYS);

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
  replyTo?: string;
  tag?: string;
}

export interface SendMailResult {
  delivered: boolean;
  provider: MailProvider;
  messageId?: string | null;
  error?: string | null;
}

export interface BrandedEmailTemplateInput {
  eyebrow?: string;
  title: string;
  greeting?: string;
  paragraphs: string[];
  otpCode?: string;
  otpExpiresMinutes?: number;
  ctaLabel?: string;
  ctaUrl?: string;
  footnote?: string;
}

export interface MailTransportConfigSnapshot {
  provider: MailProvider;
  configured: boolean;
  configSource: MailConfigSource;
  hasSmtpPassword: boolean;
  smtpHost: string | null;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string | null;
  emailFrom: string;
  replyTo: string | null;
  appPublicUrl: string;
  envAppPublicUrl: string;
}

const DEFAULT_EMAIL_FROM = 'Suma Kaugsai <no-reply@sumakaugsai.local>';
const MAIL_CONFIG_CACHE_TTL_MS = 15_000;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseSettingBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

function parseSettingString(value: unknown): string | null {
  if (typeof value === 'string') return value.trim();
  return null;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;
  private transporterFingerprint: string | null = null;
  private cachedSnapshot: MailTransportConfigSnapshot | null = null;
  private cachedSnapshotExpiresAt = 0;

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  invalidateConfigCache(): void {
    this.cachedSnapshot = null;
    this.cachedSnapshotExpiresAt = 0;
    if (this.transporter) {
      try {
        this.transporter.close();
      } catch {
        // Transporte sin pool activo que cerrar
      }
    }
    this.transporter = null;
    this.transporterFingerprint = null;
  }

  getEnvPublicAppUrl(): string {
    const explicit = this.configService.get<string>('APP_PUBLIC_URL', '').trim();
    if (explicit) {
      return explicit.replace(/\/+$/, '');
    }
    const corsOrigins = this.configService.get<string>('CORS_ORIGINS', 'http://localhost:3000');
    const firstOrigin = corsOrigins
      .split(',')
      .map((s) => s.trim())
      .find((s) => s.length > 0);
    return (firstOrigin || 'http://localhost:3000').replace(/\/+$/, '');
  }

  private buildEnvSnapshot(): MailTransportConfigSnapshot {
    const rawProvider = this.configService.get<string>('EMAIL_PROVIDER', 'mock');
    const provider: MailProvider = rawProvider === 'smtp' ? 'smtp' : 'mock';
    const smtpHost = this.configService.get<string>('SMTP_HOST', '').trim();
    const rawPort = Number(this.configService.get<number>('SMTP_PORT', 587));
    const smtpPort =
      Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : 587;
    const smtpSecureRaw = this.configService.get<boolean>('SMTP_SECURE', false);
    const smtpSecure = Boolean(smtpSecureRaw) || smtpPort === 465;
    const smtpUser = this.configService.get<string>('SMTP_USER', '').trim();
    const hasSmtpPassword = Boolean(this.configService.get<string>('SMTP_PASSWORD', ''));
    const emailFrom =
      this.configService.get<string>('EMAIL_FROM', DEFAULT_EMAIL_FROM).trim() || DEFAULT_EMAIL_FROM;
    const envAppPublicUrl = this.getEnvPublicAppUrl();
    const configured =
      provider === 'smtp' ? Boolean(smtpHost) && (!smtpUser || hasSmtpPassword) : true;

    return {
      provider,
      configured,
      configSource: 'env',
      hasSmtpPassword,
      smtpHost: smtpHost || null,
      smtpPort,
      smtpSecure,
      smtpUser: smtpUser || null,
      emailFrom,
      replyTo: null,
      appPublicUrl: envAppPublicUrl,
      envAppPublicUrl,
    };
  }

  getProvider(): MailProvider {
    if (this.cachedSnapshot && Date.now() < this.cachedSnapshotExpiresAt) {
      return this.cachedSnapshot.provider;
    }
    return this.buildEnvSnapshot().provider;
  }

  getPublicAppUrl(): string {
    if (this.cachedSnapshot && Date.now() < this.cachedSnapshotExpiresAt) {
      return this.cachedSnapshot.appPublicUrl;
    }
    return this.getEnvPublicAppUrl();
  }

  getConfigSnapshot(): MailTransportConfigSnapshot {
    if (this.cachedSnapshot && Date.now() < this.cachedSnapshotExpiresAt) {
      return this.cachedSnapshot;
    }
    return this.buildEnvSnapshot();
  }

  async resolveConfigSnapshot(options?: {
    skipCache?: boolean;
  }): Promise<MailTransportConfigSnapshot> {
    const now = Date.now();
    if (!options?.skipCache && this.cachedSnapshot && now < this.cachedSnapshotExpiresAt) {
      return this.cachedSnapshot;
    }

    const envSnapshot = this.buildEnvSnapshot();

    if (!this.prisma?.setting?.findMany) {
      return envSnapshot;
    }

    try {
      const rows = await this.prisma.setting.findMany({
        where: { key: { in: [...ALL_MAIL_SETTING_KEYS] } },
        select: { key: true, value: true },
      });

      if (rows.length === 0) {
        this.cachedSnapshot = envSnapshot;
        this.cachedSnapshotExpiresAt = now + MAIL_CONFIG_CACHE_TTL_MS;
        return envSnapshot;
      }

      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      const hasDbTransport =
        MAIL_SETTING_KEYS.PROVIDER in map ||
        MAIL_SETTING_KEYS.SMTP_HOST in map ||
        MAIL_SETTING_KEYS.EMAIL_FROM in map ||
        MAIL_SETTING_KEYS.SMTP_PORT in map ||
        MAIL_SETTING_KEYS.SMTP_USER in map ||
        MAIL_SETTING_KEYS.REPLY_TO in map ||
        MAIL_SETTING_KEYS.APP_PUBLIC_URL in map;

      if (!hasDbTransport) {
        this.cachedSnapshot = envSnapshot;
        this.cachedSnapshotExpiresAt = now + MAIL_CONFIG_CACHE_TTL_MS;
        return envSnapshot;
      }

      const rawDbProvider = parseSettingString(map[MAIL_SETTING_KEYS.PROVIDER]);
      const provider: MailProvider =
        rawDbProvider === 'smtp' || rawDbProvider === 'mock'
          ? rawDbProvider
          : envSnapshot.provider;

      const smtpHost =
        MAIL_SETTING_KEYS.SMTP_HOST in map
          ? (parseSettingString(map[MAIL_SETTING_KEYS.SMTP_HOST]) ?? '').toLowerCase()
          : (envSnapshot.smtpHost ?? '');

      const rawDbPort = Number(map[MAIL_SETTING_KEYS.SMTP_PORT]);
      const smtpPort =
        Number.isInteger(rawDbPort) && rawDbPort >= 1 && rawDbPort <= 65535
          ? rawDbPort
          : envSnapshot.smtpPort;

      const smtpSecureRaw =
        MAIL_SETTING_KEYS.SMTP_SECURE in map
          ? parseSettingBool(map[MAIL_SETTING_KEYS.SMTP_SECURE], envSnapshot.smtpSecure)
          : envSnapshot.smtpSecure;
      const smtpSecure = smtpPort === 465 ? true : smtpSecureRaw;

      const smtpUser =
        MAIL_SETTING_KEYS.SMTP_USER in map
          ? (parseSettingString(map[MAIL_SETTING_KEYS.SMTP_USER]) ?? '')
          : (envSnapshot.smtpUser ?? '');

      const dbEmailFrom = parseSettingString(map[MAIL_SETTING_KEYS.EMAIL_FROM]);
      const emailFrom = dbEmailFrom && dbEmailFrom.length > 0 ? dbEmailFrom : envSnapshot.emailFrom;

      const dbReplyTo = parseSettingString(map[MAIL_SETTING_KEYS.REPLY_TO]);
      const replyTo = dbReplyTo && dbReplyTo.length > 0 ? dbReplyTo : null;

      const dbAppPublicUrl = parseSettingString(map[MAIL_SETTING_KEYS.APP_PUBLIC_URL]);
      const appPublicUrl =
        dbAppPublicUrl && dbAppPublicUrl.length > 0
          ? dbAppPublicUrl.replace(/\/+$/, '')
          : envSnapshot.envAppPublicUrl;

      const hasSmtpPassword = envSnapshot.hasSmtpPassword;
      const hostAllowed = Boolean(smtpHost) && isValidPublicSmtpHost(smtpHost);
      const secretReady = !smtpUser || hasSmtpPassword;
      const configured = provider === 'smtp' ? hostAllowed && secretReady : true;

      const resolved: MailTransportConfigSnapshot = {
        provider,
        configured,
        configSource: 'database',
        hasSmtpPassword,
        smtpHost: smtpHost || null,
        smtpPort,
        smtpSecure,
        smtpUser: smtpUser || null,
        emailFrom,
        replyTo,
        appPublicUrl,
        envAppPublicUrl: envSnapshot.envAppPublicUrl,
      };

      this.cachedSnapshot = resolved;
      this.cachedSnapshotExpiresAt = now + MAIL_CONFIG_CACHE_TTL_MS;
      return resolved;
    } catch (error) {
      this.logger.warn(
        `No se pudo leer configuración mail.* desde BD; usando .env como respaldo: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return envSnapshot;
    }
  }

  async resolveProvider(): Promise<MailProvider> {
    const snapshot = await this.resolveConfigSnapshot();
    return snapshot.provider;
  }

  async resolvePublicAppUrl(): Promise<string> {
    const snapshot = await this.resolveConfigSnapshot();
    return snapshot.appPublicUrl;
  }

  renderBrandedHtml(input: BrandedEmailTemplateInput): string {
    const eyebrow = escapeHtml(input.eyebrow ?? 'Suma Kaugsai · Vivir Bonito');
    const title = escapeHtml(input.title);
    const greeting = input.greeting ? `<p style="margin:0 0 14px;font-size:15px;color:#27312B;">${escapeHtml(input.greeting)}</p>` : '';
    const paragraphsHtml = input.paragraphs
      .map(
        (p) =>
          `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#354039;">${escapeHtml(p)}</p>`,
      )
      .join('');

    const otpBlock = input.otpCode
      ? `<div style="margin:20px 0;padding:18px;border-radius:12px;background:#F8F5EF;border:1px solid #D9CEBF;text-align:center;">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#8C5A3C;">Código de verificación (App móvil y Web)</p>
          <p style="margin:0;font-family:Consolas,Menlo,Monaco,monospace;font-size:30px;font-weight:700;letter-spacing:8px;color:#214231;">${escapeHtml(input.otpCode)}</p>
          ${
            input.otpExpiresMinutes
              ? `<p style="margin:8px 0 0;font-size:12px;color:#5D6961;">Válido por ${input.otpExpiresMinutes} minutos.</p>`
              : ''
          }
        </div>`
      : '';

    const ctaBlock =
      input.ctaLabel && input.ctaUrl
        ? `<div style="margin:22px 0;text-align:center;">
            <a href="${escapeHtml(input.ctaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 26px;border-radius:999px;background:#214231;color:#FFFFFF;font-size:14px;font-weight:600;text-decoration:none;">
              ${escapeHtml(input.ctaLabel)}
            </a>
            <p style="margin:10px 0 0;font-size:11px;color:#6E7871;word-break:break-all;">
              Si el botón no abre, copia y pega este enlace: ${escapeHtml(input.ctaUrl)}
            </p>
          </div>`
        : '';

    const footnote = input.footnote
      ? `<p style="margin:16px 0 0;font-size:12px;line-height:1.5;color:#6E7871;">${escapeHtml(input.footnote)}</p>`
      : '';

    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#F3EFE7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;margin:0 auto;background:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E5DDD0;">
    <tr>
      <td style="padding:22px 28px;background:#214231;color:#F8F5EF;">
        <p style="margin:0;font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#D6C4A8;">${eyebrow}</p>
        <h1 style="margin:6px 0 0;font-size:21px;font-weight:700;line-height:1.3;color:#FFFFFF;">${title}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        ${greeting}
        ${paragraphsHtml}
        ${otpBlock}
        ${ctaBlock}
        ${footnote}
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#F8F5EF;border-top:1px solid #EAE2D5;">
        <p style="margin:0;font-size:11px;line-height:1.5;color:#6E7871;">
          Este mensaje fue enviado automáticamente por <strong>Suma Kaugsai — Vivir Bonito</strong>. Por tu privacidad (Ley 1581 de 2012), nunca respondas este correo con información médica o datos sensibles de salud.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
  }

  async sendMail(options: SendMailOptions): Promise<SendMailResult> {
    const snapshot = await this.resolveConfigSnapshot();
    const to = options.to.trim();
    if (!to) {
      return {
        delivered: false,
        provider: snapshot.provider,
        error: 'Dirección de correo destino vacía.',
      };
    }

    const html =
      options.html ??
      this.renderBrandedHtml({
        title: options.subject,
        paragraphs: options.text.split(/\n+/).filter((line) => line.trim().length > 0),
      });

    if (snapshot.provider !== 'smtp') {
      const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
      if (nodeEnv === 'development') {
        this.logger.log(
          `[MOCK EMAIL${options.tag ? `:${options.tag}` : ''}] Para=${to} | Asunto="${options.subject}"`,
        );
      } else {
        this.logger.debug(
          `[MOCK EMAIL${options.tag ? `:${options.tag}` : ''}] Simulado para ${to}`,
        );
      }
      return {
        delivered: true,
        provider: 'mock',
        messageId: `mock-${Date.now()}`,
      };
    }

    if (!snapshot.smtpHost) {
      const msg =
        'El proveedor de correo está en modo SMTP pero falta configurar el servidor SMTP (SMTP_HOST en .env o desde /admin/configuracion).';
      this.logger.error(msg);
      return {
        delivered: false,
        provider: 'smtp',
        error: msg,
      };
    }

    if (snapshot.configSource === 'database' && !isValidPublicSmtpHost(snapshot.smtpHost)) {
      const msg =
        'El servidor SMTP configurado en base de datos no es un dominio público permitido.';
      this.logger.error(msg);
      return {
        delivered: false,
        provider: 'smtp',
        error: msg,
      };
    }

    if (snapshot.smtpUser && !snapshot.hasSmtpPassword) {
      const msg =
        'Falta configurar la clave secreta SMTP_PASSWORD en el archivo .env del servidor para autenticar el envío SMTP.';
      this.logger.error(msg);
      return {
        delivered: false,
        provider: 'smtp',
        error: msg,
      };
    }

    const effectiveReplyTo = options.replyTo?.trim() || snapshot.replyTo || undefined;

    try {
      const transporter = this.getOrCreateTransporter(snapshot);
      const info = await transporter.sendMail({
        from: snapshot.emailFrom,
        to,
        subject: options.subject,
        text: options.text,
        html,
        ...(effectiveReplyTo ? { replyTo: effectiveReplyTo } : {}),
      });

      this.logger.log(
        `Correo SMTP enviado (${options.tag ?? 'general'}) a ${to} [messageId=${info.messageId}]`,
      );
      return {
        delivered: true,
        provider: 'smtp',
        messageId: info.messageId ?? null,
      };
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error enviando correo SMTP (${options.tag ?? 'general'}) a ${to}: ${errMsg}`,
      );
      return {
        delivered: false,
        provider: 'smtp',
        error: errMsg.slice(0, 480),
      };
    }
  }

  async sendTestEmail(toEmail: string): Promise<TestSmtpResponse> {
    const snapshot = await this.resolveConfigSnapshot({ skipCache: true });
    if (snapshot.provider !== 'smtp') {
      return {
        ok: true,
        provider: 'mock',
        message:
          'El transporte está en modo simulación (mock). El sistema de plantillas está operativo, pero no saldrán correos reales hasta activar SMTP en el formulario y definir SMTP_PASSWORD en el servidor (.env).',
        messageId: null,
      };
    }

    if (!snapshot.smtpHost) {
      return {
        ok: false,
        provider: 'smtp',
        message:
          'Falta configurar el servidor SMTP (host) en el formulario o en SMTP_HOST dentro del archivo .env del backend.',
      };
    }

    if (snapshot.configSource === 'database' && !isValidPublicSmtpHost(snapshot.smtpHost)) {
      return {
        ok: false,
        provider: 'smtp',
        message:
          'El servidor SMTP configurado no es un dominio público válido. Corrige el host en el formulario y vuelve a guardar.',
      };
    }

    if (snapshot.smtpUser && !snapshot.hasSmtpPassword) {
      return {
        ok: false,
        provider: 'smtp',
        message:
          'Falta definir la clave secreta SMTP_PASSWORD en el archivo .env del backend (y recargar PM2) para autenticar con el usuario SMTP configurado.',
      };
    }

    try {
      const transporter = this.getOrCreateTransporter(snapshot);
      await transporter.verify();
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Fallo de conexión SMTP en prueba: ${errMsg}`);
      return {
        ok: false,
        provider: 'smtp',
        message: `No se pudo autenticar o conectar al servidor SMTP (${snapshot.smtpHost}:${snapshot.smtpPort}): ${errMsg}`,
      };
    }

    const result = await this.sendMail({
      to: toEmail,
      subject: 'Prueba de correo transaccional SMTP — Suma Kaugsai',
      text: [
        '¡Hola!',
        '',
        'Este es un correo de verificación técnica enviado desde el panel de configuración de Suma Kaugsai — Vivir Bonito.',
        `Servidor SMTP: ${snapshot.smtpHost}:${snapshot.smtpPort}`,
        `URL pública configurada: ${snapshot.appPublicUrl}`,
      ].join('\n'),
      html: this.renderBrandedHtml({
        eyebrow: 'Prueba de Infraestructura SMTP',
        title: 'Correo transaccional conectado correctamente',
        greeting: 'Hola,',
        paragraphs: [
          'La conexión con tu servidor SMTP transaccional fue verificada exitosamente desde Suma Kaugsai — Vivir Bonito.',
          `Servidor configurado: ${snapshot.smtpHost}:${snapshot.smtpPort} (${snapshot.smtpSecure ? 'SSL/TLS directo' : 'STARTTLS'}).`,
          'Ya puedes activar la verificación de correo electrónico en modo progresivo o estricto cuando lo desees.',
        ],
        ctaLabel: 'Abrir Suma Kaugsai',
        ctaUrl: snapshot.appPublicUrl,
      }),
      tag: 'SMTP_TEST',
    });

    if (!result.delivered) {
      return {
        ok: false,
        provider: 'smtp',
        message: result.error ?? 'No se pudo entregar el correo de prueba.',
      };
    }

    return {
      ok: true,
      provider: 'smtp',
      message: `Correo de prueba enviado correctamente a ${toEmail}.`,
      messageId: result.messageId ?? null,
    };
  }

  private getOrCreateTransporter(snapshot: MailTransportConfigSnapshot): Transporter {
    const smtpUser = snapshot.smtpUser?.trim() ?? '';
    const smtpPassword = this.configService.get<string>('SMTP_PASSWORD', '');
    const fingerprint = `${snapshot.smtpHost}:${snapshot.smtpPort}:${snapshot.smtpSecure}:${smtpUser}`;

    if (this.transporter && this.transporterFingerprint === fingerprint) {
      return this.transporter;
    }

    this.transporter = nodemailer.createTransport({
      host: snapshot.smtpHost ?? undefined,
      port: snapshot.smtpPort,
      secure: snapshot.smtpSecure,
      ...(smtpUser
        ? {
            auth: {
              user: smtpUser,
              pass: smtpPassword,
            },
          }
        : {}),
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
    this.transporterFingerprint = fingerprint;
    return this.transporter;
  }
}
