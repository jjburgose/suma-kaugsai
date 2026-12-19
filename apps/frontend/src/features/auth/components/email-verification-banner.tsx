'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Loader2,
  MailWarning,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError } from '@/services/api-client';

export function EmailVerificationBanner() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const statusQuery = useQuery({
    queryKey: ['auth', 'verification-status'],
    queryFn: () => authApi.getVerificationStatus(),
    enabled: Boolean(user && !user.emailVerified),
    staleTime: 30_000,
  });

  useEffect(() => {
    if (statusQuery.data?.canResendAt) {
      const diff = Math.ceil((new Date(statusQuery.data.canResendAt).getTime() - Date.now()) / 1000);
      if (diff > 0) setCooldownSeconds(diff);
    }
  }, [statusQuery.data?.canResendAt]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  if (!user || user.emailVerified) {
    return null;
  }

  const info = statusQuery.data;
  if (info?.isInternalStaff) {
    return null;
  }

  const mode = info?.mode ?? 'opcional';
  const isBlocking = mode === 'progresiva' || mode === 'estricta';

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setFeedback({ type: 'error', message: 'Ingresa los 6 dígitos de tu código de verificación.' });
      return;
    }

    setVerifying(true);
    setFeedback(null);
    try {
      const res = await authApi.verifyEmail({ code: cleaned, email: user?.email }, true);
      if (res.user) {
        setUser(res.user);
      } else {
        const refreshed = await authApi.me();
        setUser(refreshed);
      }
      void queryClient.invalidateQueries({ queryKey: ['auth', 'verification-status'] });
      setFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible validar el código ingresado.',
      });
    } finally {
      setVerifying(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setFeedback(null);
    try {
      const res = await authApi.resendVerification();
      setFeedback({ type: res.delivered ? 'success' : 'error', message: res.message });
      setCooldownSeconds(60);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError ? err.message : 'No fue posible reenviar el correo.',
      });
    } finally {
      setResending(false);
    }
  }

  return (
    <div
      className={`mb-6 rounded-2xl border p-4 shadow-sm ${
        isBlocking
          ? 'border-amber-300 bg-amber-50/90 text-amber-950'
          : 'border-brand-forest/20 bg-brand-sand/40 text-brand-ink'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
              isBlocking ? 'bg-amber-200/80 text-amber-900' : 'bg-brand-forest/10 text-brand-forest'
            }`}
          >
            {isBlocking ? <ShieldAlert className="h-5 w-5" /> : <MailWarning className="h-5 w-5" />}
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold">
                {mode === 'estricta'
                  ? 'Confirmación obligatoria de correo electrónico'
                  : mode === 'progresiva'
                    ? 'Verifica tu correo antes de reservar, pagar o publicar'
                    : 'Confirma tu correo electrónico'}
              </p>
              <Badge variant={isBlocking ? 'ochre' : 'muted'} className="text-[10px]">
                {mode === 'estricta'
                  ? 'Modo estricto'
                  : mode === 'progresiva'
                    ? 'Requerido para operar'
                    : 'Recomendado'}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed opacity-85">
              Enviamos un <strong>código de 6 dígitos</strong> (ideal en móvil) y un{' '}
              <strong>enlace de 1 clic</strong> a <strong>{user.email}</strong>.
              {info?.isPartner && isBlocking
                ? ' Como aliado, debes confirmar tu correo para publicar y recibir aprobación administrativa.'
                : isBlocking
                  ? ' Confirma tu correo para habilitar reservas, tamizaje de salud, pagos y compras.'
                  : ' Confirmar tu correo protege tu cuenta y asegura la entrega de comprobantes.'}
            </p>
          </div>
        </div>

        <Link
          href="/auth/verify-email"
          className="text-xs font-semibold text-brand-forest underline-offset-2 hover:underline"
        >
          Abrir pantalla completa →
        </Link>
      </div>

      {feedback && (
        <Alert variant={feedback.type} className="mt-3">
          {feedback.message}
        </Alert>
      )}

      <form onSubmit={handleVerify} className="mt-3 flex flex-wrap items-center gap-2">
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="Código 6 dígitos"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className="h-9 w-40 bg-white text-center font-mono text-sm tracking-[0.3em]"
        />
        <Button type="submit" size="sm" disabled={verifying || code.length !== 6}>
          {verifying ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
          )}
          Confirmar código
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={resending || cooldownSeconds > 0}
          onClick={handleResend}
          className="bg-white"
        >
          {resending ? (
            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          )}
          {cooldownSeconds > 0 ? `Reenviar en ${cooldownSeconds}s` : 'Reenviar correo'}
        </Button>
      </form>
    </div>
  );
}
