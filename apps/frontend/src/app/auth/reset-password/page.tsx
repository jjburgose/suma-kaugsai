'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema, type ResetPasswordInput } from '@suma-kaugsai/shared-validation';
import { KeyRound, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/features/auth/services/auth-api';
import { ApiClientError } from '@/services/api-client';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: initialToken,
      newPassword: '',
    },
  });

  async function onSubmit(values: ResetPasswordInput) {
    setFeedback(null);
    try {
      const res = await authApi.resetPassword(values);
      setFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible actualizar tu contraseña.',
      });
    }
  }

  return (
    <Card className="w-full max-w-md border-brand-forest/20 shadow-md">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          <KeyRound className="h-5 w-5" />
        </div>
        <CardTitle className="text-3xl">Restablecer contraseña</CardTitle>
        <p className="text-sm text-brand-ink/70">
          Define una nueva contraseña segura. Todas las sesiones anteriores serán cerradas.
        </p>
      </CardHeader>
      <CardContent>
        {feedback && (
          <Alert variant={feedback.type} className="mb-4">
            {feedback.message}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="token">Token de recuperación</Label>
            <Input id="token" placeholder="Pega aquí tu token" {...register('token')} />
            {errors.token && <p className="text-xs text-red-700">{errors.token.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="newPassword">Nueva contraseña</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 10 caracteres"
              {...register('newPassword')}
            />
            <p className="text-xs text-brand-ink/60">
              Al menos 10 caracteres, mayúscula, minúscula, número y carácter especial.
            </p>
            {errors.newPassword && (
              <p className="text-xs text-red-700">{errors.newPassword.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Actualizar contraseña
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-brand-ink/70">
          <Link href="/auth/login" className="font-medium text-brand-forest hover:underline">
            Ir a iniciar sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando...
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
