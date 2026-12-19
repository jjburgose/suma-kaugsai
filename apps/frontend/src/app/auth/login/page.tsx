'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { loginSchema, type LoginInput } from '@suma-kaugsai/shared-validation';
import { Loader2, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError } from '@/services/api-client';

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setSession = useAuthStore((s) => s.setSession);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginInput) {
    setErrorMessage(null);
    try {
      const session = await authApi.login(values);
      setSession(session.accessToken, session.user);

      if (!session.user.emailVerified) {
        try {
          const verification = await authApi.getVerificationStatus();
          if (verification.requiresImmediateVerification) {
            router.replace('/auth/verify-email');
            return;
          }
        } catch {
          // continuar al flujo normal si falla consulta auxiliar
        }
      }

      const nextPath = searchParams.get('next');
      if (nextPath && nextPath.startsWith('/')) {
        router.replace(nextPath);
        return;
      }

      if (session.user.permissions.includes(PERMISSIONS.DASHBOARD_ADMIN_READ)) {
        router.replace('/admin');
      } else {
        router.replace('/mi-cuenta');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo iniciar sesión. Intenta nuevamente.',
      );
    }
  }

  return (
    <Card className="w-full max-w-md border-brand-forest/20 shadow-md">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          <Lock className="h-5 w-5" />
        </div>
        <CardTitle className="text-3xl">Iniciar sesión</CardTitle>
        <p className="text-sm text-brand-ink/70">
          Accede a tu cuenta de cliente o al panel de Suma Kaugsai.
        </p>
      </CardHeader>
      <CardContent>
        {errorMessage && (
          <Alert variant="error" className="mb-4">
            {errorMessage}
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Contraseña</Label>
              <Link
                href="/auth/forgot-password"
                className="text-xs font-medium text-brand-earth hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </Link>
            </div>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••••"
              {...register('password')}
            />
            {errors.password && <p className="text-xs text-red-700">{errors.password.message}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Ingresar
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-brand-ink/70">
          ¿Aún no tienes cuenta?{' '}
          <Link href="/auth/register" className="font-medium text-brand-forest hover:underline">
            Regístrate aquí
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
