'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type RegisterInput } from '@suma-kaugsai/shared-validation';
import { Loader2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError } from '@/services/api-client';

export default function RegisterPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      marketingConsent: false,
    },
  });

  async function onSubmit(values: RegisterInput) {
    setErrorMessage(null);
    try {
      const payload: RegisterInput = {
        ...values,
        phone: values.phone?.trim() ? values.phone.trim() : undefined,
      };
      const session = await authApi.register(payload);
      setSession(session.accessToken, session.user);
      router.replace('/mi-cuenta');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo completar el registro. Verifica tus datos.',
      );
    }
  }

  return (
    <Card className="w-full max-w-lg border-brand-forest/20 shadow-md">
      <CardHeader className="space-y-2 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          <UserPlus className="h-5 w-5" />
        </div>
        <CardTitle className="text-3xl">Crear cuenta</CardTitle>
        <p className="text-sm text-brand-ink/70">
          Regístrate como participante de Suma Kaugsai para gestionar tus encuentros y pedidos.
        </p>
      </CardHeader>
      <CardContent>
        {errorMessage && (
          <Alert variant="error" className="mb-4">
            {errorMessage}
          </Alert>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="firstName">Nombre</Label>
              <Input id="firstName" autoComplete="given-name" {...register('firstName')} />
              {errors.firstName && (
                <p className="text-xs text-red-700">{errors.firstName.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lastName">Apellido</Label>
              <Input id="lastName" autoComplete="family-name" {...register('lastName')} />
              {errors.lastName && <p className="text-xs text-red-700">{errors.lastName.message}</p>}
            </div>
          </div>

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
            <Label htmlFor="phone">Teléfono / WhatsApp (opcional)</Label>
            <Input id="phone" placeholder="+57 300 000 0000" {...register('phone')} />
            {errors.phone && <p className="text-xs text-red-700">{errors.phone.message}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Contraseña segura</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 10 caracteres"
              {...register('password')}
            />
            <p className="text-xs text-brand-ink/60">
              Debe tener al menos 10 caracteres, mayúscula, minúscula, número y símbolo.
            </p>
            {errors.password && <p className="text-xs text-red-700">{errors.password.message}</p>}
          </div>

          <div className="space-y-3 rounded-lg border border-brand-forest/15 bg-brand-sand/40 p-4">
            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-brand-ink/85">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
                {...register('acceptedTerms')}
              />
              <span>
                <strong>Autorización obligatoria (Ley 1581 de 2012):</strong> Acepto los términos de
                uso y autorizo el tratamiento de mis datos personales básicos para la gestión de mi
                cuenta en Suma Kaugsai.
              </span>
            </label>
            {errors.acceptedTerms && (
              <p className="text-xs text-red-700">{errors.acceptedTerms.message}</p>
            )}

            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-brand-ink/75">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
                {...register('marketingConsent')}
              />
              <span>
                (Opcional) Deseo recibir información sobre futuras ceremonias y contenidos
                culturales.
              </span>
            </label>
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Crear cuenta
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-brand-ink/70">
          ¿Ya tienes cuenta?{' '}
          <Link href="/auth/login" className="font-medium text-brand-forest hover:underline">
            Inicia sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
