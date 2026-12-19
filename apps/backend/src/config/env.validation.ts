import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  BACKEND_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().trim().default('api'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  SWAGGER_ENABLED: z
    .string()
    .transform((v) => v === 'true')
    .default('true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET debe tener al menos 16 caracteres'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET debe tener al menos 16 caracteres'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  HEALTH_DATA_KEK_VERSION: z.string().default('v1'),
  HEALTH_DATA_KEK_V1: z.string().min(32, 'HEALTH_DATA_KEK_V1 es obligatoria (32 bytes base64)'),
  PRIVATE_STORAGE_PATH: z.string().default('./storage/private'),
  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).max(25).default(5),
  PAYMENT_GATEWAY_MODE: z.enum(['sandbox', 'production']).default('sandbox'),
  WEBHOOK_HMAC_SECRET: z.string().min(16).default('dev_suma_kaugsai_webhook_hmac_secret_2026'),
  APP_PUBLIC_URL: z.string().trim().optional().default(''),
  EMAIL_PROVIDER: z.enum(['mock', 'smtp']).default('mock'),
  SMTP_HOST: z.string().trim().optional().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().trim().optional().default(''),
  SMTP_PASSWORD: z.string().optional().default(''),
  EMAIL_FROM: z
    .string()
    .trim()
    .optional()
    .default('Suma Kaugsai <no-reply@sumakaugsai.local>'),
  WHATSAPP_PROVIDER: z.enum(['mock', 'cloud_api']).default('mock'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración de entorno inválida: ${formatted}`);
  }
  return parsed.data;
}
