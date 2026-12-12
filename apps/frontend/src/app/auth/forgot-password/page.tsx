'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@suma-kaugsai/shared-validation';
import { KeyRound, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/features/auth/services/auth-api';
import { ApiClientError } from '@/services/api-client';

export default function ForgotPasswordPage() {
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setFeedback(null);
    try {
      const res = await authApi.forgotPassword(values);
      setFeedback({ type: 'success', message: res.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible procesar la solicitud.',
      });
    }
  }

  return (
    <Card className="w-full max-w-md border-brand-forest/20 shadow-md">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          <KeyRound className="h-5 w-5" />
        </div>
        <CardTitle className="text-3xl">Recuperar contraseña</CardTitle>
        <p className="text-sm text-brand-ink/70">
          Ingresa tu correo electrónico y te enviaremos un enlace temporal válido por 30 minutos.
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
            <Label htmlFor="email">Correo electrónico</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="tu@correo.com"
              {...register('email')}
            />
            {errors.email && <p className="text-xs text-red-700">{errors.email.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Enviar instrucciones
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-brand-ink/70">
          <Link href="/auth/login" className="font-medium text-brand-forest hover:underline">
            Volver a iniciar sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
