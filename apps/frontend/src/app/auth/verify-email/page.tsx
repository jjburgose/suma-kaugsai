'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { CheckCircle2, Loader2, MailCheck, RefreshCw, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError } from '@/services/api-client';

function VerifyEmailForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tokenParam = searchParams.get('token')?.trim() ?? '';
  const emailParam = searchParams.get('email')?.trim() ?? '';
  const fromParam = searchParams.get('from')?.trim() ?? '';

  const user = useAuthStore((s) => s.user);
  const status = useAuthStore((s) => s.status);
  const setUser = useAuthStore((s) => s.setUser);
  const isAuthenticated = status === 'authenticated' && Boolean(user);

  const [email, setEmail] = useState(emailParam || user?.email || '');
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(Boolean(user?.emailVerified));
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(
    null,
  );
  const autoVerifiedRef = useRef(false);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
    if (user?.emailVerified) {
      setVerified(true);
    }
  }, [user, email]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  // Auto-verificación en 1 clic cuando llega ?token=... desde el correo web
  useEffect(() => {
    if (!tokenParam || autoVerifiedRef.current) return;
    autoVerifiedRef.current = true;

    let cancelled = false;
    (async () => {
      setSubmitting(true);
      setFeedback({ type: 'info', message: 'Validando tu enlace seguro de verificación...' });
      try {
        const res = await authApi.verifyEmail({ token: tokenParam }, isAuthenticated);
        if (cancelled) return;
        setVerified(true);
        setFeedback({ type: 'success', message: res.message });
        if (res.user) {
          setUser(res.user);
        } else if (isAuthenticated) {
          try {
            const refreshed = await authApi.me();
            if (!cancelled) setUser(refreshed);
          } catch {
            // ignorar si sesión expiró
          }
        }
      } catch (err) {
        if (cancelled) return;
        setFeedback({
          type: 'error',
          message:
            err instanceof ApiClientError
              ? err.message
              : 'El enlace es inválido o expiró. Solicita un nuevo código de 6 dígitos.',
        });
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tokenParam, isAuthenticated, setUser]);

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanedCode = code.replace(/\D/g, '').slice(0, 6);
    if (cleanedCode.length !== 6) {
      setFeedback({
        type: 'error',
        message: 'Ingresa los 6 dígitos numéricos enviados a tu correo electrónico.',
      });
      return;
    }

    if (!isAuthenticated && !email.trim()) {
      setFeedback({
        type: 'error',
        message: 'Ingresa el correo electrónico con el que te registraste.',
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authApi.verifyEmail(
        {
          code: cleanedCode,
          ...(email.trim() ? { email: email.trim().toLowerCase() } : {}),
        },
        isAuthenticated,
      );
      setVerified(true);
      setFeedback({ type: 'success', message: res.message });
      if (res.user) {
        setUser(res.user);
      } else if (isAuthenticated) {
        try {
          const refreshed = await authApi.me();
          setUser(refreshed);
        } catch {
          // ignorar
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible verificar el código. Intenta nuevamente.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setFeedback(null);
    try {
      const res = isAuthenticated
        ? await authApi.resendVerification()
        : await authApi.requestVerification({
            email: email.trim().toLowerCase() || undefined,
          });
      setFeedback({ type: res.delivered ? 'success' : 'error', message: res.message });
      setCooldownSeconds(60);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible reenviar el código de verificación.',
      });
    } finally {
      setResending(false);
    }
  }

  const nextRoute =
    user?.permissions.includes(PERMISSIONS.DASHBOARD_ADMIN_READ) ? '/admin' : '/mi-cuenta';

  return (
    <Card className="w-full max-w-md border-brand-forest/20 shadow-md">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          {verified ? <CheckCircle2 className="h-6 w-6 text-emerald-700" /> : <MailCheck className="h-6 w-6" />}
        </div>
        <CardTitle className="text-3xl">
          {verified ? '¡Correo confirmado!' : 'Verifica tu correo'}
        </CardTitle>
        <p className="text-sm text-brand-ink/70">
          {verified
            ? 'Tu dirección de correo quedó verificada y protegida en Suma Kaugsai.'
            : fromParam === 'register'
              ? 'Te enviamos un código de 6 dígitos (ideal en móvil) y un enlace de 1 clic a tu correo.'
              : 'Ingresa el código de 6 dígitos que enviamos a tu bandeja o abre el enlace seguro desde tu correo.'}
        </p>
      </CardHeader>

      <CardContent className="space-y-4">
        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        {verified ? (
          <div className="space-y-3 pt-1">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Ya puedes realizar reservas, completar tamizajes, registrar pagos o gestionar tus
                espacios de aliado sin restricciones.
              </span>
            </div>
            {isAuthenticated ? (
              <Button className="w-full" onClick={() => router.replace(nextRoute)}>
                Continuar a {nextRoute === '/admin' ? 'Panel Administrativo' : 'Mi Cuenta'}
              </Button>
            ) : (
              <Button asChild className="w-full">
                <Link href="/auth/login">Iniciar sesión</Link>
              </Button>
            )}
          </div>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {!isAuthenticated && (
              <div className="space-y-1.5">
                <Label htmlFor="verify-email">Correo electrónico</Label>
                <Input
                  id="verify-email"
                  type="email"
                  autoComplete="email"
                  placeholder="tu@correo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            )}

            {isAuthenticated && user?.email && (
              <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/30 px-3.5 py-2.5 text-xs text-brand-ink/80">
                Cuenta actual: <strong className="text-brand-forest">{user.email}</strong>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="verify-otp">Código de verificación (6 dígitos)</Label>
              <Input
                id="verify-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="text-center font-mono text-2xl tracking-[0.45em]"
              />
              <p className="text-xs text-brand-ink/60">
                Funciona tanto en navegador web como en la aplicación móvil Suma Kaugsai.
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={submitting || code.length !== 6}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar correo electrónico
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/10 pt-3 text-xs">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resending || cooldownSeconds > 0 || (!isAuthenticated && !email.trim())}
                onClick={handleResend}
              >
                {resending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                )}
                {cooldownSeconds > 0
                  ? `Reenviar en ${cooldownSeconds}s`
                  : 'Reenviar código y enlace'}
              </Button>

              <Link
                href={isAuthenticated ? '/mi-cuenta' : '/auth/login'}
                className="font-medium text-brand-forest hover:underline"
              >
                {isAuthenticated ? 'Volver a Mi Cuenta' : 'Ir a iniciar sesión'}
              </Link>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando verificación...
        </div>
      }
    >
      <VerifyEmailForm />
    </Suspense>
  );
}
