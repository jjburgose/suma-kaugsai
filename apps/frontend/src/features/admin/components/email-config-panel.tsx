'use client';

import {
  PERMISSIONS,
  type EmailVerificationMode,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Loader2,
  Mail,
  Save,
  Send,
  Server,
  ShieldCheck,
  ShieldQuestion,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError } from '@/services/api-client';

const MODE_OPTIONS: ReadonlyArray<{
  value: EmailVerificationMode;
  title: string;
  badge: string;
  description: string;
  rules: string[];
}> = [
  {
    value: 'opcional',
    title: 'Opcional (recordatorio suave)',
    badge: 'Sin bloqueos',
    description:
      'Ideal durante pruebas o mientras activas tu servidor SMTP real. Muestra recordatorio en Mi Cuenta sin bloquear operaciones.',
    rules: [
      'Clientes pueden reservar, comprar y subir comprobantes libremente.',
      'Aliados pueden operar y ser aprobados sin bloqueo técnico.',
      'Los usuarios igual pueden verificar su correo con código OTP o enlace 1 clic.',
    ],
  },
  {
    value: 'progresiva',
    title: 'Progresiva (Recomendado para producción)',
    badge: 'Equilibrio UX + Seguridad',
    description:
      'Permite explorar y registrarse sin fricción, exigiendo confirmación antes de acciones sensibles o de operación aliada.',
    rules: [
      'Clientes: obligatoria antes de reservar ceremonias/cabañas, llenar tamizaje, comprar o registrar pagos.',
      'Aliados (Tiendas, Cabañas, Eventos): obligatoria para publicar y para recibir aprobación administrativa.',
      'Equipo interno (Admin, Taita, Colaborador): acceso inmediato y creación con invitación por enlace.',
    ],
  },
  {
    value: 'estricta',
    title: 'Estricta (confirmación inmediata)',
    badge: 'Máximo control',
    description:
      'Guía inmediatamente tras el registro a la pantalla de verificación antes de operar en la plataforma.',
    rules: [
      'Clientes y Aliados deben confirmar su correo (OTP 6 dígitos o enlace 1 clic) apenas se registran.',
      'Todas las operaciones transaccionales y de aliado quedan bloqueadas hasta confirmar el correo.',
      'Equipo interno continúa operando mediante invitación administrativa.',
    ],
  },
];

export function EmailConfigPanel() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));
  const currentUser = useAuthStore((s) => s.user);

  const [mode, setMode] = useState<EmailVerificationMode>('opcional');
  const [ttlMinutes, setTtlMinutes] = useState('15');
  const [testEmail, setTestEmail] = useState(currentUser?.email ?? '');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [testFeedback, setTestFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const mailStatusQuery = useQuery({
    queryKey: ['admin', 'settings', 'mail-status'],
    queryFn: () => adminAdvancedApi.getMailStatus(),
  });

  useEffect(() => {
    if (mailStatusQuery.data) {
      setMode(mailStatusQuery.data.verificationMode);
      setTtlMinutes(String(mailStatusQuery.data.tokenTtlMinutes));
    }
  }, [mailStatusQuery.data]);

  useEffect(() => {
    if (currentUser?.email && !testEmail) {
      setTestEmail(currentUser.email);
    }
  }, [currentUser?.email, testEmail]);

  const savePolicyMutation = useMutation({
    mutationFn: () => {
      const parsedTtl = Math.max(5, Math.min(1440, Math.round(Number(ttlMinutes) || 15)));
      return adminAdvancedApi.updateSettingsBatch({
        settings: [
          {
            key: 'auth.email_verification_mode',
            value: mode,
            groupName: 'security',
            description:
              'Política de verificación de correo por tipo de usuario: opcional | progresiva | estricta',
            isPublic: true,
          },
          {
            key: 'auth.email_verification_token_ttl_minutes',
            value: parsedTtl,
            groupName: 'security',
            description:
              'Vigencia en minutos de los códigos OTP y enlaces de verificación de correo electrónico',
            isPublic: false,
          },
        ],
      });
    },
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message: 'Política de verificación de correo actualizada correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'mail-status'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'verification-status'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const testSmtpMutation = useMutation({
    mutationFn: () => adminAdvancedApi.sendTestSmtpEmail({ toEmail: testEmail.trim() }),
    onSuccess: (res) => {
      setTestFeedback({
        type: !res.ok ? 'error' : res.provider === 'mock' ? 'info' : 'success',
        message: res.message,
      });
    },
    onError: (err) => {
      setTestFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const status = mailStatusQuery.data;

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Estado del transporte SMTP */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Server className="h-5 w-5 text-brand-forest" />
              Estado del Transporte de Correo (SMTP)
            </CardTitle>
            {status && (
              <Badge
                variant={
                  status.provider === 'smtp' && status.configured
                    ? 'success'
                    : status.provider === 'smtp'
                      ? 'danger'
                      : 'ochre'
                }
              >
                {status.provider === 'smtp' && status.configured
                  ? 'SMTP Productivo Activo'
                  : status.provider === 'smtp'
                    ? 'SMTP Incompleto (falta SMTP_HOST)'
                    : 'Modo Simulación (mock)'}
              </Badge>
            )}
          </div>
          <p className="text-xs text-brand-ink/70">
            Las credenciales SMTP se administran en las variables de entorno del servidor (`.env` /
            `apps/backend/.env`) para evitar exponer contraseñas en base de datos.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {mailStatusQuery.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando estado del correo...
            </div>
          ) : status ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                    Proveedor
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold text-brand-forest">
                    {status.provider}
                  </p>
                </div>
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                    Servidor SMTP
                  </p>
                  <p className="mt-1 truncate font-mono text-sm font-semibold text-brand-forest">
                    {status.smtpHost ? `${status.smtpHost}:${status.smtpPort}` : 'No definido'}
                  </p>
                </div>
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                    Remitente (`EMAIL_FROM`)
                  </p>
                  <p className="mt-1 truncate text-xs font-medium text-brand-ink">
                    {status.emailFrom}
                  </p>
                </div>
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                    URL Pública de Enlaces
                  </p>
                  <p className="mt-1 truncate font-mono text-xs text-brand-forest">
                    {status.appPublicUrl}
                  </p>
                </div>
              </div>

              {status.provider === 'mock' && (
                <Alert variant="info">
                  <strong>Recomendación antes de activar modo progresivo o estricto:</strong>{' '}
                  configura un proveedor SMTP transaccional (Resend, Brevo, Amazon SES o correo
                  corporativo con registros DNS <strong>SPF, DKIM y DMARC</strong>), define{' '}
                  <code>EMAIL_PROVIDER=smtp</code>, <code>SMTP_HOST</code>, <code>SMTP_PORT</code>,{' '}
                  <code>SMTP_USER</code>, <code>SMTP_PASSWORD</code>, <code>EMAIL_FROM</code> y{' '}
                  <code>APP_PUBLIC_URL</code> en el servidor, reinicia el backend y ejecuta la
                  prueba inferior.
                </Alert>
              )}

              {/* Prueba de envío SMTP */}
              {canManage && (
                <div className="rounded-2xl border border-brand-forest/15 bg-white p-4">
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-brand-forest">
                    <Mail className="h-4 w-4 text-brand-earth" />
                    Enviar correo de prueba
                  </p>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[240px] flex-1 space-y-1">
                      <Label htmlFor="smtp-test-email">Correo destino</Label>
                      <Input
                        id="smtp-test-email"
                        type="email"
                        value={testEmail}
                        onChange={(e) => setTestEmail(e.target.value)}
                        placeholder="admin@tudominio.com"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={testSmtpMutation.isPending || !testEmail.trim()}
                      onClick={() => {
                        setTestFeedback(null);
                        testSmtpMutation.mutate();
                      }}
                    >
                      {testSmtpMutation.isPending ? (
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="mr-1.5 h-4 w-4" />
                      )}
                      Probar conexión y enviar
                    </Button>
                  </div>
                  {testFeedback && (
                    <Alert variant={testFeedback.type} className="mt-3">
                      {testFeedback.message}
                    </Alert>
                  )}
                </div>
              )}
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Política global de verificación de correo por tipo de usuario */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <ShieldCheck className="h-5 w-5 text-brand-forest" />
                Política de Verificación de Correo por Tipo de Usuario
              </CardTitle>
              <p className="mt-1 text-xs text-brand-ink/70">
                Cada correo de confirmación es híbrido: incluye un{' '}
                <strong>código OTP de 6 dígitos</strong> (pensado para la app móvil / WebView) y un{' '}
                <strong>enlace de 1 clic</strong> (para navegador web), ambos protegidos con hash
                SHA-256 y expiración corta.
              </p>
            </div>
            {canManage && (
              <Button
                disabled={savePolicyMutation.isPending}
                onClick={() => {
                  setFeedback(null);
                  savePolicyMutation.mutate();
                }}
              >
                {savePolicyMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Guardar política
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            {MODE_OPTIONS.map((opt) => {
              const selected = mode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={!canManage}
                  onClick={() => setMode(opt.value)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all ${
                    selected
                      ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/20'
                      : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-base font-semibold text-brand-forest">
                        {opt.title}
                      </span>
                      {selected ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-forest" />
                      ) : (
                        <ShieldQuestion className="h-4 w-4 shrink-0 text-brand-ink/35" />
                      )}
                    </div>
                    <Badge variant={selected ? 'default' : 'muted'} className="mt-1.5 text-[10px]">
                      {opt.badge}
                    </Badge>
                    <p className="mt-2 text-xs leading-relaxed text-brand-ink/75">
                      {opt.description}
                    </p>
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-brand-forest/10 pt-3 text-[11px] text-brand-ink/80">
                    {opt.rules.map((rule) => (
                      <li key={rule} className="flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-earth" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-end gap-4 rounded-xl border border-brand-forest/15 bg-brand-sand/20 p-4">
            <div className="space-y-1">
              <Label htmlFor="email-ttl-minutes">
                Vigencia de código OTP y enlace (minutos, 5–1440)
              </Label>
              <Input
                id="email-ttl-minutes"
                type="number"
                min={5}
                max={1440}
                disabled={!canManage}
                value={ttlMinutes}
                onChange={(e) => setTtlMinutes(e.target.value)}
                className="w-36 bg-white"
              />
            </div>
            <p className="max-w-xl text-xs text-brand-ink/70">
              Valor recomendado: <strong>15 minutos</strong>. Cada código permite máximo 5 intentos
              erróneos antes de invalidarse automáticamente y exige un enfriamiento de 60 segundos
              entre reenvíos.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
