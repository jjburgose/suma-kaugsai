'use client';

import {
  PERMISSIONS,
  type EmailTransportStatus,
  type EmailVerificationMode,
  type MailProvider,
} from '@suma-kaugsai/shared-types';
import { updateMailTransportConfigSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RotateCcw,
  Save,
  Send,
  Server,
  ShieldCheck,
  ShieldQuestion,
  Sparkles,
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

interface SmtpPreset {
  id: string;
  label: string;
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  secretHint: string;
}

const SMTP_PRESETS: readonly SmtpPreset[] = [
  {
    id: 'resend',
    label: 'Resend (SMTP)',
    host: 'smtp.resend.com',
    port: 465,
    secure: true,
    user: 'resend',
    secretHint:
      'En el servidor (.env) agrega solo SMTP_PASSWORD=re_tu_api_key (creada en Resend). El usuario fijo es "resend".',
  },
  {
    id: 'brevo',
    label: 'Brevo (SMTP)',
    host: 'smtp-relay.brevo.com',
    port: 587,
    secure: false,
    secretHint:
      'Usa tu login SMTP de Brevo en "Usuario SMTP" y guarda tu SMTP Key (xsmtpsib-...) en SMTP_PASSWORD dentro de .env.',
  },
  {
    id: 'ses',
    label: 'Amazon SES',
    host: 'email-smtp.us-east-1.amazonaws.com',
    port: 587,
    secure: false,
    secretHint:
      'Ajusta la región del host si corresponde, coloca tu SMTP Username aquí y la clave IAM SMTP en SMTP_PASSWORD dentro de .env.',
  },
  {
    id: 'google',
    label: 'Google Workspace / Gmail',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    secretHint:
      'Coloca tu correo completo en "Usuario SMTP" y guarda la Contraseña de aplicación (16 caracteres) en SMTP_PASSWORD dentro de .env.',
  },
];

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

function hydrateAppPublicUrlInput(status: EmailTransportStatus): string {
  if (status.configSource !== 'database') return '';
  return status.appPublicUrl === status.envAppPublicUrl ? '' : status.appPublicUrl;
}

export function EmailConfigPanel() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));
  const currentUser = useAuthStore((s) => s.user);

  // Estado del formulario de transporte SMTP
  const [provider, setProvider] = useState<MailProvider>('mock');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUser, setSmtpUser] = useState('');
  const [emailFrom, setEmailFrom] = useState('');
  const [replyTo, setReplyTo] = useState('');
  const [appPublicUrl, setAppPublicUrl] = useState('');
  const [selectedPresetHint, setSelectedPresetHint] = useState<string | null>(null);

  // Estado de política de verificación y prueba
  const [mode, setMode] = useState<EmailVerificationMode>('opcional');
  const [ttlMinutes, setTtlMinutes] = useState('15');
  const [testEmail, setTestEmail] = useState(currentUser?.email ?? '');

  // Mensajes de feedback
  const [transportFeedback, setTransportFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [policyFeedback, setPolicyFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [testFeedback, setTestFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const mailStatusQuery = useQuery({
    queryKey: ['admin', 'settings', 'mail-status'],
    queryFn: () => adminAdvancedApi.getMailStatus(),
  });

  const hydrateFromStatus = (data: EmailTransportStatus) => {
    setProvider(data.provider);
    setSmtpHost(data.smtpHost ?? '');
    setSmtpPort(String(data.smtpPort));
    setSmtpSecure(Boolean(data.smtpSecure));
    setSmtpUser(data.smtpUser ?? '');
    setEmailFrom(data.emailFrom);
    setReplyTo(data.replyTo ?? '');
    setAppPublicUrl(hydrateAppPublicUrlInput(data));
    setMode(data.verificationMode);
    setTtlMinutes(String(data.tokenTtlMinutes));
  };

  useEffect(() => {
    if (mailStatusQuery.data) {
      hydrateFromStatus(mailStatusQuery.data);
    }
  }, [mailStatusQuery.data]);

  useEffect(() => {
    if (currentUser?.email && !testEmail) {
      setTestEmail(currentUser.email);
    }
  }, [currentUser?.email, testEmail]);

  const saveTransportMutation = useMutation({
    mutationFn: () => {
      const parsed = updateMailTransportConfigSchema.safeParse({
        provider,
        smtpHost,
        smtpPort: Number(smtpPort),
        smtpSecure,
        smtpUser,
        emailFrom,
        replyTo,
        appPublicUrl,
      });

      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw new Error(firstIssue?.message ?? 'Revisa los campos de configuración SMTP.');
      }

      return adminAdvancedApi.updateMailConfig(parsed.data);
    },
    onSuccess: (updated) => {
      hydrateFromStatus(updated);
      setTransportFeedback({
        type:
          updated.provider === 'smtp' && !updated.configured
            ? 'info'
            : 'success',
        message:
          updated.provider === 'smtp' && updated.smtpUser && !updated.hasSmtpPassword
            ? 'Configuración SMTP guardada en caliente. Solo falta definir SMTP_PASSWORD en el archivo .env del servidor y recargar el backend para autenticar.'
            : 'Configuración de transporte de correo guardada y aplicada inmediatamente sin reiniciar el servidor.',
      });
      void queryClient.setQueryData(['admin', 'settings', 'mail-status'], updated);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      setTransportFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const resetTransportMutation = useMutation({
    mutationFn: () => adminAdvancedApi.resetMailConfig(),
    onSuccess: (updated) => {
      hydrateFromStatus(updated);
      setSelectedPresetHint(null);
      setTransportFeedback({
        type: 'info',
        message:
          'Se restableció la configuración de correo para usar los valores definidos en el archivo .env del servidor.',
      });
      void queryClient.setQueryData(['admin', 'settings', 'mail-status'], updated);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      setTransportFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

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
      setPolicyFeedback({
        type: 'success',
        message: 'Política de verificación de correo actualizada correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings', 'mail-status'] });
      void queryClient.invalidateQueries({ queryKey: ['auth', 'verification-status'] });
    },
    onError: (err) => {
      setPolicyFeedback({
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

  const isTransportDirty = Boolean(
    status &&
      (provider !== status.provider ||
        smtpHost.trim().toLowerCase() !== (status.smtpHost ?? '') ||
        String(smtpPort).trim() !== String(status.smtpPort) ||
        smtpSecure !== Boolean(status.smtpSecure) ||
        smtpUser.trim() !== (status.smtpUser ?? '') ||
        emailFrom.trim() !== status.emailFrom ||
        replyTo.trim().toLowerCase() !== (status.replyTo ?? '') ||
        appPublicUrl.trim().replace(/\/+$/, '') !== hydrateAppPublicUrlInput(status)),
  );

  const applyPreset = (preset: SmtpPreset) => {
    setProvider('smtp');
    setSmtpHost(preset.host);
    setSmtpPort(String(preset.port));
    setSmtpSecure(preset.secure);
    if (preset.user !== undefined) {
      setSmtpUser(preset.user);
    }
    setSelectedPresetHint(preset.secretHint);
    setTransportFeedback(null);
  };

  const handlePortChange = (nextPort: string) => {
    setSmtpPort(nextPort);
    const parsed = Number(nextPort);
    if (parsed === 465) {
      setSmtpSecure(true);
    } else if (parsed === 587 || parsed === 2587) {
      setSmtpSecure(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Configuración del transporte de correo (híbrido: formulario + clave en .env) */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Server className="h-5 w-5 text-brand-forest" />
                Configuración del Transporte de Correo (SMTP)
              </CardTitle>
              <p className="mt-1 text-xs text-brand-ink/70">
                Configura aquí el servidor, puerto, usuario y remitente en caliente. Por seguridad,
                únicamente la <strong>clave secreta o API key</strong> se reserva en el archivo{' '}
                <code>.env</code> del servidor (<code>SMTP_PASSWORD</code>).
              </p>
            </div>
            {status && (
              <div className="flex flex-wrap items-center gap-2">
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
                      ? 'SMTP Incompleto'
                      : 'Modo Simulación (mock)'}
                </Badge>
                <Badge variant={status.hasSmtpPassword ? 'success' : 'muted'}>
                  <KeyRound className="mr-1 h-3 w-3" />
                  {status.hasSmtpPassword
                    ? 'SMTP_PASSWORD lista en .env'
                    : 'SMTP_PASSWORD pendiente en .env'}
                </Badge>
                <Badge variant="muted">
                  {status.configSource === 'database' ? 'Origen: Panel' : 'Origen: .env'}
                </Badge>
              </div>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {transportFeedback && (
            <Alert variant={transportFeedback.type}>{transportFeedback.message}</Alert>
          )}

          {mailStatusQuery.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando configuración de correo...
            </div>
          ) : status ? (
            <>
              {/* Selector de modo de transporte */}
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    setProvider('mock');
                    setTransportFeedback(null);
                  }}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    provider === 'mock'
                      ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/20'
                      : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-semibold text-brand-forest">
                      Modo Simulación (mock)
                    </span>
                    <Badge variant={provider === 'mock' ? 'ochre' : 'muted'}>Desarrollo / Pruebas</Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-brand-ink/75">
                    Genera las plantillas y registra el envío sin conectar con un servidor externo.
                    Útil mientras configuras tu dominio DNS (SPF/DKIM/DMARC).
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!canManage}
                  onClick={() => {
                    setProvider('smtp');
                    setTransportFeedback(null);
                  }}
                  className={`rounded-2xl border p-4 text-left transition-all ${
                    provider === 'smtp'
                      ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/20'
                      : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-serif text-base font-semibold text-brand-forest">
                      SMTP Real (Producción)
                    </span>
                    <Badge variant={provider === 'smtp' ? 'success' : 'muted'}>Envío real</Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-brand-ink/75">
                    Envía correos reales de verificación (OTP + enlace), recuperación y avisos con
                    Resend, Brevo, Amazon SES, Google Workspace o tu propio servidor SMTP.
                  </p>
                </button>
              </div>

              {/* Presets rápidos de proveedores SMTP */}
              {canManage && provider === 'smtp' && (
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3.5">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-earth">
                    <Sparkles className="h-3.5 w-3.5" />
                    Plantillas rápidas de inicio (1 clic)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {SMTP_PRESETS.map((preset) => {
                      const active = smtpHost.trim().toLowerCase() === preset.host;
                      return (
                        <Button
                          key={preset.id}
                          type="button"
                          size="sm"
                          variant={active ? 'default' : 'outline'}
                          onClick={() => applyPreset(preset)}
                        >
                          {preset.label}
                        </Button>
                      );
                    })}
                  </div>
                  {selectedPresetHint && (
                    <p className="mt-2.5 text-xs text-brand-forest">{selectedPresetHint}</p>
                  )}
                </div>
              )}

              {/* Campos del formulario SMTP */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
                <div className="space-y-1 lg:col-span-5">
                  <Label htmlFor="mail-smtp-host">
                    Servidor SMTP (Host) {provider === 'smtp' ? '*' : '(opcional en mock)'}
                  </Label>
                  <Input
                    id="mail-smtp-host"
                    disabled={!canManage}
                    value={smtpHost}
                    onChange={(e) => setSmtpHost(e.target.value)}
                    placeholder="smtp.resend.com"
                  />
                </div>

                <div className="space-y-1 lg:col-span-2">
                  <Label htmlFor="mail-smtp-port">Puerto</Label>
                  <Input
                    id="mail-smtp-port"
                    type="number"
                    min={1}
                    max={65535}
                    disabled={!canManage}
                    value={smtpPort}
                    onChange={(e) => handlePortChange(e.target.value)}
                    placeholder="465"
                  />
                </div>

                <div className="space-y-1 lg:col-span-5">
                  <Label htmlFor="mail-smtp-security">Cifrado de conexión</Label>
                  <select
                    id="mail-smtp-security"
                    disabled={!canManage}
                    value={smtpSecure ? 'tls' : 'starttls'}
                    onChange={(e) => setSmtpSecure(e.target.value === 'tls')}
                    className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm text-brand-ink focus:border-brand-forest focus:outline-none disabled:opacity-60"
                  >
                    <option value="starttls">STARTTLS (recomendado puerto 587)</option>
                    <option value="tls">SSL/TLS directo (recomendado puerto 465)</option>
                  </select>
                </div>

                <div className="space-y-1 lg:col-span-4">
                  <Label htmlFor="mail-smtp-user">Usuario SMTP</Label>
                  <Input
                    id="mail-smtp-user"
                    disabled={!canManage}
                    value={smtpUser}
                    onChange={(e) => setSmtpUser(e.target.value)}
                    placeholder="resend"
                  />
                </div>

                <div className="space-y-1 lg:col-span-4">
                  <Label htmlFor="mail-email-from">
                    Remitente (From) {provider === 'smtp' ? '*' : ''}
                  </Label>
                  <Input
                    id="mail-email-from"
                    disabled={!canManage}
                    value={emailFrom}
                    onChange={(e) => setEmailFrom(e.target.value)}
                    placeholder="Suma Kaugsai <no-reply@sumakaugsai.nexuscloud.com.co>"
                  />
                </div>

                <div className="space-y-1 lg:col-span-4">
                  <Label htmlFor="mail-reply-to">Responder a (Reply-To, opcional)</Label>
                  <Input
                    id="mail-reply-to"
                    type="email"
                    disabled={!canManage}
                    value={replyTo}
                    onChange={(e) => setReplyTo(e.target.value)}
                    placeholder="contacto@sumakaugsai.org"
                  />
                </div>

                <div className="space-y-1 lg:col-span-12">
                  <Label htmlFor="mail-app-public-url">
                    URL pública para enlaces de correo (opcional)
                  </Label>
                  <Input
                    id="mail-app-public-url"
                    type="url"
                    disabled={!canManage}
                    value={appPublicUrl}
                    onChange={(e) => setAppPublicUrl(e.target.value)}
                    placeholder={status.envAppPublicUrl}
                  />
                  <p className="text-[11px] text-brand-ink/65">
                    Si la dejas vacía, se usará automáticamente el valor del servidor:{' '}
                    <code>{status.envAppPublicUrl}</code>.
                  </p>
                </div>
              </div>

              {/* Bloque informativo de seguridad sobre SMTP_PASSWORD en .env */}
              <div className="flex items-start gap-3 rounded-xl border border-brand-forest/15 bg-brand-sand/20 p-3.5">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                <div className="space-y-1 text-xs leading-relaxed text-brand-ink/80">
                  <p className="font-semibold text-brand-forest">
                    Clave secreta reservada únicamente en <code>.env</code> (nunca en base de datos)
                  </p>
                  <p>
                    Coloca tu contraseña SMTP o API Key del proveedor únicamente en{' '}
                    <code>apps/backend/.env</code> bajo la variable <code>SMTP_PASSWORD=...</code> y
                    recarga el backend (<code>pm2 reload suma-kaugsai-backend</code>). Los demás
                    parámetros de este formulario se guardan con auditoría y se aplican al instante
                    sin reiniciar el servidor.
                  </p>
                </div>
              </div>

              {/* Botones de acción del formulario */}
              {canManage && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-forest/10 pt-4">
                  <div>
                    {status.configSource === 'database' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={resetTransportMutation.isPending || saveTransportMutation.isPending}
                        onClick={() => {
                          setTransportFeedback(null);
                          resetTransportMutation.mutate();
                        }}
                      >
                        {resetTransportMutation.isPending ? (
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        ) : (
                          <RotateCcw className="mr-1.5 h-4 w-4" />
                        )}
                        Restablecer a valores del .env
                      </Button>
                    )}
                  </div>
                  <Button
                    type="button"
                    disabled={saveTransportMutation.isPending || resetTransportMutation.isPending}
                    onClick={() => {
                      setTransportFeedback(null);
                      saveTransportMutation.mutate();
                    }}
                  >
                    {saveTransportMutation.isPending ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="mr-1.5 h-4 w-4" />
                    )}
                    Guardar configuración de correo
                  </Button>
                </div>
              )}

              {/* Prueba de envío SMTP */}
              {canManage && (
                <div className="rounded-2xl border border-brand-forest/15 bg-white p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 text-sm font-semibold text-brand-forest">
                      <Mail className="h-4 w-4 text-brand-earth" />
                      Enviar correo de prueba
                    </p>
                    {isTransportDirty && (
                      <span className="text-xs font-medium text-amber-800">
                        Tienes cambios sin guardar — guarda primero para probarlos.
                      </span>
                    )}
                  </div>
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
                  setPolicyFeedback(null);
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
          {policyFeedback && (
            <Alert variant={policyFeedback.type}>{policyFeedback.message}</Alert>
          )}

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
