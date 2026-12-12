'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { updateOwnProfileSchema, type UpdateOwnProfileInput } from '@suma-kaugsai/shared-validation';
import { LayoutDashboard, Loader2, LogOut, ShieldCheck, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { MyCabinBookingsPanel } from '@/features/cabins/components/my-cabin-bookings-panel';
import { MyReservationsPanel } from '@/features/ceremonies/components/my-reservations-panel';
import { MyOrdersPanel } from '@/features/store/components/my-orders-panel';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function MyAccountContent() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<UpdateOwnProfileInput>({
    resolver: zodResolver(updateOwnProfileSchema),
    defaultValues: {
      firstName: user?.profile?.firstName ?? '',
      lastName: user?.profile?.lastName ?? '',
      phone: user?.profile?.phone ?? '',
      documentType: user?.profile?.documentType ?? '',
      documentNumber: user?.profile?.documentNumber ?? '',
      avatarUrl: user?.profile?.avatarUrl ?? '',
      preferredChannel:
        user?.profile?.preferredChannel === 'whatsapp' ? 'whatsapp' : 'email',
      marketingConsent: user?.profile?.marketingConsent ?? false,
    },
  });

  useEffect(() => {
    if (!user) return;
    reset({
      firstName: user.profile?.firstName ?? '',
      lastName: user.profile?.lastName ?? '',
      phone: user.profile?.phone ?? '',
      documentType: user.profile?.documentType ?? '',
      documentNumber: user.profile?.documentNumber ?? '',
      avatarUrl: user.profile?.avatarUrl ?? '',
      preferredChannel: user.profile?.preferredChannel === 'whatsapp' ? 'whatsapp' : 'email',
      marketingConsent: user.profile?.marketingConsent ?? false,
    });
  }, [user, reset]);

  async function onSubmit(values: UpdateOwnProfileInput) {
    setFeedback(null);
    try {
      const updated = await authApi.updateOwnProfile(values);
      setUser(updated);
      setFeedback({ type: 'success', message: 'Tu perfil ha sido actualizado correctamente.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible actualizar tu perfil.',
      });
    }
  }

  async function handleLogout() {
    try {
      await authApi.logout();
    } finally {
      clearSession();
      router.push('/');
    }
  }

  if (!user) return null;

  return (
    <main className="mx-auto max-w-5xl flex-1 px-6 py-12">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Espacio personal
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Mi Cuenta</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasPermission(PERMISSIONS.DASHBOARD_ADMIN_READ) && (
            <Button asChild variant="outline">
              <Link href="/admin" className="gap-2">
                <LayoutDashboard className="h-4 w-4" />
                Ir al Panel Admin
              </Link>
            </Button>
          )}
          <Button variant="ghost" onClick={handleLogout} className="gap-2">
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-brand-cream">
                  {resolveMediaUrl(user.profile?.avatarUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveMediaUrl(user.profile?.avatarUrl)!}
                      alt={user.profile?.firstName || user.email}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserCircle2 className="h-6 w-6" />
                  )}
                </span>
                <div className="min-w-0">
                  <CardTitle className="truncate text-xl">
                    {user.profile
                      ? `${user.profile.firstName} ${user.profile.lastName}`
                      : user.email}
                  </CardTitle>
                  <p className="truncate text-xs text-brand-ink/65">{user.email}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-brand-ink/60">
                  Roles asignados
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {user.roles.map((role) => (
                    <Badge key={role.id} variant="default">
                      {role.name}
                    </Badge>
                  ))}
                </div>
              </div>
              <div className="rounded-lg bg-brand-sand/50 p-3 text-xs text-brand-ink/75">
                <div className="mb-1 flex items-center gap-1.5 font-medium text-brand-forest">
                  <ShieldCheck className="h-4 w-4" />
                  Permisos activos: {user.permissions.length}
                </div>
                <p>
                  Aquí encuentras tus reservas de ceremonias, alquileres de cabañas (con datos de
                  llegada tras confirmar el pago), pedidos de tienda y preferencias personales.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-8">
          <MyReservationsPanel />
          <MyCabinBookingsPanel />
          <MyOrdersPanel />
          <Card>
            <CardHeader>
              <CardTitle>Datos personales y preferencias</CardTitle>
            </CardHeader>
            <CardContent>
              {feedback && (
                <Alert variant={feedback.type} className="mb-5">
                  {feedback.message}
                </Alert>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <ImageUploadField
                  label="Foto de perfil (Avatar)"
                  category="avatars"
                  shape="circle"
                  value={watch('avatarUrl')}
                  onChange={(url) => setValue('avatarUrl', url, { shouldDirty: true })}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="firstName">Nombre</Label>
                    <Input id="firstName" {...register('firstName')} />
                    {errors.firstName && (
                      <p className="text-xs text-red-700">{errors.firstName.message}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lastName">Apellido</Label>
                    <Input id="lastName" {...register('lastName')} />
                    {errors.lastName && (
                      <p className="text-xs text-red-700">{errors.lastName.message}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">Teléfono / WhatsApp</Label>
                    <Input id="phone" placeholder="+57 300 000 0000" {...register('phone')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="documentType">Tipo de documento</Label>
                    <select
                      id="documentType"
                      {...register('documentType')}
                      className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/50"
                    >
                      <option value="">Sin especificar</option>
                      <option value="CC">Cédula de Ciudadanía (CC)</option>
                      <option value="CE">Cédula de Extranjería (CE)</option>
                      <option value="PA">Pasaporte</option>
                      <option value="NIT">NIT</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="documentNumber">Número de documento</Label>
                    <Input id="documentNumber" {...register('documentNumber')} />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="preferredChannel">Canal preferido de contacto</Label>
                    <select
                      id="preferredChannel"
                      {...register('preferredChannel')}
                      className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/50"
                    >
                      <option value="email">Correo electrónico</option>
                      <option value="whatsapp">WhatsApp</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-2 text-sm text-brand-ink/80">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
                    {...register('marketingConsent')}
                  />
                  <span>
                    Autorizo recibir novedades sobre nuevas ceremonias y contenidos culturales
                    (consentimiento independiente de datos sensibles).
                  </span>
                </label>

                <div className="pt-2">
                  <Button type="submit" disabled={isSubmitting}>
                    {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Guardar cambios
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  );
}

export default function MyAccountPage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <AuthGuard>
        <MyAccountContent />
      </AuthGuard>
      <SiteFooter />
    </div>
  );
}
