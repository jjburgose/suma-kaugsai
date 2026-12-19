'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { PERMISSIONS, type PermissionCode } from '@suma-kaugsai/shared-types';
import { updateOwnProfileSchema, type UpdateOwnProfileInput } from '@suma-kaugsai/shared-validation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BedDouble,
  Bell,
  BookOpen,
  Calendar,
  ChevronRight,
  CreditCard,
  Download,
  FileText,
  Flame,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Music,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  UserCircle2,
  UserCog,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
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
import { QrCodeInline } from '@/components/ui/qr-code-card';
import { SocialLinksFields } from '@/components/ui/social-links-fields';
import { ActivatePartnerCard } from '@/features/auth/components/activate-partner-card';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { EmailVerificationBanner } from '@/features/auth/components/email-verification-banner';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { MyCabinBookingsPanel } from '@/features/cabins/components/my-cabin-bookings-panel';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { MyReservationsPanel } from '@/features/ceremonies/components/my-reservations-panel';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { culturalEventsApi } from '@/features/cultural-events/services/cultural-events-api';
import {
  buildEventTicketData,
  downloadEventTicketPng,
} from '@/features/cultural-events/utils/event-ticket';
import { MyPaymentsPanel } from '@/features/finance/components/my-payments-panel';
import { financeApi } from '@/features/finance/services/finance-api';
import { cleansingsApi } from '@/features/spiritual-cleansings/services/cleansings-api';
import { MyOrdersPanel } from '@/features/store/components/my-orders-panel';
import { storeApi } from '@/features/store/services/store-api';
import { cleanSocialLinksMap } from '@/lib/contact-links';
import { formatHumanDate, formatHumanDateTime } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';
import { cn } from '@/lib/utils';
import { ApiClientError } from '@/services/api-client';

type AccountSection =
  | 'resumen'
  | 'reservas'
  | 'limpias'
  | 'eventos'
  | 'cabanas'
  | 'pedidos'
  | 'pagos'
  | 'notificaciones'
  | 'perfil'
  | 'aliados';

interface SpecialPanelLink {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  anyPermissions: PermissionCode[];
  primary?: boolean;
}

const SPECIAL_PANEL_LINKS: SpecialPanelLink[] = [
  {
    label: 'Panel Administrador',
    href: '/admin',
    icon: LayoutDashboard,
    anyPermissions: [PERMISSIONS.DASHBOARD_ADMIN_READ],
    primary: true,
  },
  {
    label: 'Panel del Taita',
    href: '/admin/panel-taita',
    icon: Flame,
    anyPermissions: [PERMISSIONS.TAITAS_PANEL_ACCESS],
  },
  {
    label: 'Mis Tiendas y Locales',
    href: '/admin/tiendas',
    icon: Store,
    anyPermissions: [
      PERMISSIONS.STORES_READ_OWN,
      PERMISSIONS.STORES_MANAGE_ALL,
      PERMISSIONS.STORES_APPROVE,
    ],
  },
  {
    label: 'Gestión de Cabañas',
    href: '/admin/cabanas',
    icon: BedDouble,
    anyPermissions: [
      PERMISSIONS.CABINS_READ_OWN,
      PERMISSIONS.CABINS_READ,
      PERMISSIONS.CABINS_MANAGE_ALL,
    ],
  },
  {
    label: 'Eventos Culturales',
    href: '/admin/eventos-culturales',
    icon: Music,
    anyPermissions: [
      PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
      PERMISSIONS.CULTURAL_EVENTS_READ,
      PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
    ],
  },
  {
    label: 'Limpias Espirituales',
    href: '/admin/limpias-espirituales',
    icon: Sparkles,
    anyPermissions: [
      PERMISSIONS.CLEANSINGS_READ_ASSIGNED,
      PERMISSIONS.CLEANSINGS_READ_ALL,
      PERMISSIONS.CLEANSINGS_MANAGE_ALL,
    ],
  },
  {
    label: 'Memorias Suma Kaugsai',
    href: '/admin/memorias',
    icon: BookOpen,
    anyPermissions: [
      PERMISSIONS.MEMORIES_READ_ADMIN,
      PERMISSIONS.MEMORIES_CREATE,
      PERMISSIONS.MEMORIES_PUBLISH,
    ],
  },
  {
    label: 'Moderación de Reseñas',
    href: '/admin/resenas',
    icon: Star,
    anyPermissions: [PERMISSIONS.REVIEWS_MODERATE],
  },
  {
    label: 'Facturación y Cuentas',
    href: '/admin/facturacion',
    icon: FileText,
    anyPermissions: [
      PERMISSIONS.BILLING_READ_OWN,
      PERMISSIONS.BILLING_MANAGE_OWN,
      PERMISSIONS.BILLING_READ_ALL,
    ],
  },
];

const VALID_SECTIONS: AccountSection[] = [
  'resumen',
  'reservas',
  'limpias',
  'eventos',
  'cabanas',
  'pedidos',
  'pagos',
  'notificaciones',
  'perfil',
  'aliados',
];

function MyAccountContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isNewPartnerSignup = searchParams.get('registro') === 'aliado';
  const querySection = searchParams.get('seccion') as AccountSection | null;

  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);

  const [activeSection, setActiveSection] = useState<AccountSection>(() => {
    if (querySection && VALID_SECTIONS.includes(querySection)) return querySection;
    if (isNewPartnerSignup) return 'aliados';
    return 'resumen';
  });

  useEffect(() => {
    if (querySection && VALID_SECTIONS.includes(querySection)) {
      setActiveSection(querySection);
    }
  }, [querySection]);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Contadores en vivo (comparten caché con los paneles internos vía React Query)
  const reservationsQuery = useQuery({
    queryKey: ['my', 'reservations'],
    queryFn: () => ceremoniesApi.listReservations({ page: 1, limit: 20, scope: 'mine' }),
    enabled: Boolean(user),
  });

  const notificationsQuery = useQuery({
    queryKey: ['my', 'notifications'],
    queryFn: () => ceremoniesApi.listOwnNotifications(),
    enabled: Boolean(user),
  });

  const cabinBookingsQuery = useQuery({
    queryKey: ['my', 'cabin-bookings'],
    queryFn: () => cabinsApi.listBookings('mine'),
    enabled: Boolean(user),
  });

  const ordersQuery = useQuery({
    queryKey: ['my', 'orders'],
    queryFn: () => storeApi.listOrders({ page: 1, limit: 15, scope: 'mine' }),
    enabled: Boolean(user),
  });

  const myEventsQuery = useQuery({
    queryKey: ['my', 'cultural-events'],
    queryFn: () => culturalEventsApi.listMyRegistrations(),
    enabled: Boolean(user),
  });

  const myCleansingsQuery = useQuery({
    queryKey: ['my', 'cleansings'],
    queryFn: () => cleansingsApi.listMyRequests(),
    enabled: Boolean(user),
  });

  const canListOwnPayments = hasAnyPermission([
    PERMISSIONS.PAYMENTS_CREATE_OWN,
    PERMISSIONS.PAYMENTS_READ,
  ]);

  const myPaymentsQuery = useQuery({
    queryKey: ['my', 'payments', 'mine', ''],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 50, scope: 'mine' }),
    enabled: Boolean(user) && canListOwnPayments,
  });

  const reservationsCount = reservationsQuery.data?.items?.length ?? 0;
  const cabinsCount = cabinBookingsQuery.data?.length ?? 0;
  const ordersCount = ordersQuery.data?.items?.length ?? 0;
  const paymentsCount = myPaymentsQuery.data?.pagination.total ?? myPaymentsQuery.data?.items.length ?? 0;
  const eventsCount = myEventsQuery.data?.length ?? 0;
  const cleansingsCount = myCleansingsQuery.data?.length ?? 0;
  const notifications = notificationsQuery.data ?? [];
  const unreadNotificationsCount = notifications.filter((n) => n.status !== 'leida').length;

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
      socialLinks: user?.profile?.socialLinks ?? {},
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
      socialLinks: user.profile?.socialLinks ?? {},
    });
  }, [user, reset]);

  function selectSection(section: AccountSection) {
    setActiveSection(section);
  }

  async function onSubmit(values: UpdateOwnProfileInput) {
    setFeedback(null);
    try {
      const updated = await authApi.updateOwnProfile({
        ...values,
        socialLinks: cleanSocialLinksMap(values.socialLinks),
      });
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

  const visibleSpecialPanels = SPECIAL_PANEL_LINKS.filter((item) =>
    hasAnyPermission(item.anyPermissions),
  );
  const primarySpecialPanel = visibleSpecialPanels[0] ?? null;

  const menuItems: Array<{
    id: AccountSection;
    label: string;
    icon: typeof Calendar;
    count?: number;
    highlightBadge?: boolean;
  }> = [
    { id: 'resumen', label: 'Resumen general', icon: LayoutDashboard },
    { id: 'reservas', label: 'Reservas y Tamizaje', icon: Calendar, count: reservationsCount },
    { id: 'limpias', label: 'Limpias Espirituales', icon: Flame, count: cleansingsCount },
    { id: 'eventos', label: 'Eventos Culturales', icon: Music, count: eventsCount },
    { id: 'cabanas', label: 'Alquiler de Cabañas', icon: BedDouble, count: cabinsCount },
    { id: 'pedidos', label: 'Pedidos de Tienda', icon: ShoppingBag, count: ordersCount },
    { id: 'pagos', label: 'Pagos y Comprobantes', icon: CreditCard, count: paymentsCount },
    {
      id: 'notificaciones',
      label: 'Notificaciones',
      icon: Bell,
      count: unreadNotificationsCount > 0 ? unreadNotificationsCount : notifications.length,
      highlightBadge: unreadNotificationsCount > 0,
    },
    { id: 'perfil', label: 'Datos y Preferencias', icon: UserCog },
    { id: 'aliados', label: 'Vender o Alquilar', icon: Sparkles },
  ];

  const fullName = user.profile
    ? `${user.profile.firstName} ${user.profile.lastName}`.trim()
    : user.email;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
      {/* Encabezado compacto */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Espacio personal
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Mi Cuenta</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {primarySpecialPanel && (
            <Button
              asChild
              className="bg-brand-ochre text-brand-ink hover:bg-brand-earth hover:text-white"
            >
              <Link href={primarySpecialPanel.href} className="gap-2">
                <primarySpecialPanel.icon className="h-4 w-4" />
                Ir al {primarySpecialPanel.label}
              </Link>
            </Button>
          )}
          <Button variant="ghost" onClick={handleLogout} className="gap-2">
            <LogOut className="h-4 w-4" />
            Cerrar sesión
          </Button>
        </div>
      </div>

      {isNewPartnerSignup && (
        <Alert variant="success" className="mb-6">
          <strong>¡Bienvenido como aliado de Suma Kaugsai!</strong> Tu cuenta fue creada y tu
          solicitud de tienda artesanal / entidad de cabañas quedó en estado{' '}
          <strong>Pendiente de revisión</strong>. El administrador revisará tu propuesta cultural,
          confirmará tus tarifas y habilitará tu publicación.
        </Alert>
      )}

      <EmailVerificationBanner />

      {/* Layout con menú vertical izquierdo + área de contenido */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Menú lateral izquierdo */}
        <aside className="space-y-4 lg:col-span-4 xl:col-span-3">
          {/* Tarjeta del usuario */}
          <Card className="border-brand-forest/15">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-brand-cream ring-2 ring-brand-ochre/30">
                  {resolveMediaUrl(user.profile?.avatarUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={resolveMediaUrl(user.profile?.avatarUrl)!}
                      alt={fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <UserCircle2 className="h-6 w-6" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate font-serif text-lg font-semibold leading-tight text-brand-forest">
                    {fullName}
                  </p>
                  <p className="truncate text-xs text-brand-ink/65">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {user.roles.map((role) => (
                  <Badge key={role.id} variant="default" className="text-[11px]">
                    {role.name}
                  </Badge>
                ))}
              </div>

              <div className="flex items-center justify-between gap-1.5 rounded-lg bg-brand-sand/50 px-2.5 py-1.5 text-xs font-medium text-brand-forest">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand-earth" />
                  <span>Permisos: {user.permissions.length}</span>
                </span>
                <Badge variant={user.emailVerified ? 'success' : 'ochre'} className="text-[10px]">
                  {user.emailVerified ? 'Correo verificado' : 'Sin verificar'}
                </Badge>
              </div>
            </CardContent>
          </Card>

          {/* Navegación vertical interna */}
          <Card className="border-brand-forest/15">
            <CardContent className="p-2.5">
              <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Mi Espacio
              </p>
              <nav className="space-y-1" aria-label="Menú interno de Mi Cuenta">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSection(item.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-all',
                        active
                          ? 'bg-brand-forest text-brand-cream shadow-sm'
                          : 'text-brand-ink/80 hover:bg-brand-sand/60 hover:text-brand-forest',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            active ? 'text-brand-gold' : 'text-brand-earth',
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold',
                            item.highlightBadge
                              ? 'bg-brand-gold text-brand-ink'
                              : active
                                ? 'bg-white/20 text-brand-cream'
                                : 'bg-brand-sand text-brand-forest',
                          )}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Accesos a paneles especiales según permisos */}
              {visibleSpecialPanels.length > 0 && (
                <div className="mt-3 border-t border-brand-forest/10 pt-3">
                  <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-brand-earth">
                    Paneles con Permisos Especiales
                  </p>
                  <div className="space-y-1">
                    {visibleSpecialPanels.map((panel) => {
                      const Icon = panel.icon;
                      return (
                        <Link
                          key={panel.href}
                          href={panel.href}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                            panel.primary
                              ? 'bg-brand-ochre/20 text-brand-forest ring-1 ring-brand-ochre/40 hover:bg-brand-ochre/35'
                              : 'text-brand-ink/80 hover:bg-brand-sand/60 hover:text-brand-forest',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0 text-brand-earth" />
                            <span className="truncate">{panel.label}</span>
                          </span>
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </aside>

        {/* Contenido dinámico de la sección seleccionada */}
        <section className="min-w-0 space-y-6 lg:col-span-8 xl:col-span-9">
          {activeSection === 'resumen' && (
            <div className="space-y-6">
              {/* Tarjetas de acceso rápido */}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => selectSection('reservas')}
                  className="group rounded-xl border border-brand-forest/15 bg-white p-4 text-left transition-all hover:border-brand-forest/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <Calendar className="h-5 w-5 text-brand-moss" />
                    <ArrowRight className="h-4 w-4 text-brand-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-forest" />
                  </div>
                  <p className="mt-3 font-serif text-3xl font-semibold text-brand-forest">
                    {reservationsCount}
                  </p>
                  <p className="text-xs font-medium text-brand-ink/70">Reservas de Ceremonias</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectSection('cabanas')}
                  className="group rounded-xl border border-brand-forest/15 bg-white p-4 text-left transition-all hover:border-brand-forest/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <BedDouble className="h-5 w-5 text-brand-earth" />
                    <ArrowRight className="h-4 w-4 text-brand-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-forest" />
                  </div>
                  <p className="mt-3 font-serif text-3xl font-semibold text-brand-forest">
                    {cabinsCount}
                  </p>
                  <p className="text-xs font-medium text-brand-ink/70">Alquileres de Cabañas</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectSection('pedidos')}
                  className="group rounded-xl border border-brand-forest/15 bg-white p-4 text-left transition-all hover:border-brand-forest/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <ShoppingBag className="h-5 w-5 text-brand-ochre" />
                    <ArrowRight className="h-4 w-4 text-brand-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-forest" />
                  </div>
                  <p className="mt-3 font-serif text-3xl font-semibold text-brand-forest">
                    {ordersCount}
                  </p>
                  <p className="text-xs font-medium text-brand-ink/70">Pedidos de Tienda</p>
                </button>

                <button
                  type="button"
                  onClick={() => selectSection('notificaciones')}
                  className="group rounded-xl border border-brand-forest/15 bg-white p-4 text-left transition-all hover:border-brand-forest/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <Bell className="h-5 w-5 text-brand-forest" />
                    <ArrowRight className="h-4 w-4 text-brand-ink/30 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-forest" />
                  </div>
                  <p className="mt-3 font-serif text-3xl font-semibold text-brand-forest">
                    {unreadNotificationsCount}
                  </p>
                  <p className="text-xs font-medium text-brand-ink/70">
                    Notificaciones sin leer
                  </p>
                </button>
              </div>

              {/* Resumen de actividad principal */}
              <MyReservationsPanel mode="reservations" />

              {unreadNotificationsCount > 0 && <MyReservationsPanel mode="notifications" />}
            </div>
          )}

          {activeSection === 'reservas' && <MyReservationsPanel mode="reservations" />}

          {activeSection === 'limpias' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Mis Limpias Espirituales</CardTitle>
                <Button asChild size="sm">
                  <Link href="/limpias-espirituales">Nueva solicitud</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {(myCleansingsQuery.data?.length ?? 0) === 0 ? (
                  <p className="text-sm text-brand-ink/70">
                    Aún no tienes solicitudes de limpiezas espirituales registradas.
                  </p>
                ) : (
                  myCleansingsQuery.data?.map((r) => (
                    <div
                      key={r.id}
                      className="space-y-2.5 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-brand-earth">{r.code}</span>
                        <Badge variant={r.status === 'realizada' ? 'success' : 'ochre'}>
                          {r.status}
                        </Badge>
                      </div>
                      <p className="font-serif text-lg font-semibold text-brand-forest">
                        {r.serviceName}
                      </p>
                      <p className="text-brand-ink/75">
                        Fecha preferida: <strong>{formatHumanDate(r.preferredDate)}</strong> (
                        {r.preferredTimeSlot})
                        {r.scheduledAt
                          ? ` · Cita confirmada: ${formatHumanDateTime(r.scheduledAt)}`
                          : ''}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-ochre/35 bg-brand-sand/45 px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Flame className="h-4 w-4 shrink-0 text-brand-earth" />
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-earth">
                              Taita asignado
                            </p>
                            <p className="font-serif text-sm font-semibold text-brand-forest">
                              {/^\s*taita\b/i.test(r.taitaName)
                                ? r.taitaName
                                : `Taita ${r.taitaName}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          {r.taitaPhone && (
                            <a
                              href={`tel:${r.taitaPhone}`}
                              className="inline-flex items-center gap-1 font-semibold text-brand-forest hover:underline"
                            >
                              <Phone className="h-3.5 w-3.5 text-brand-earth" />
                              {r.taitaPhone}
                            </a>
                          )}
                          {r.taitaEmail && (
                            <a
                              href={`mailto:${r.taitaEmail}`}
                              className="inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"
                            >
                              <Mail className="h-3.5 w-3.5 text-brand-earth" />
                              {r.taitaEmail}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {activeSection === 'eventos' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Mis Inscripciones a Eventos Culturales</CardTitle>
                <Button asChild size="sm" variant="outline">
                  <Link href="/eventos-culturales">Explorar agenda</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {(myEventsQuery.data?.length ?? 0) === 0 ? (
                  <p className="text-sm text-brand-ink/70">
                    Aún no tienes inscripciones a eventos culturales.
                  </p>
                ) : (
                  myEventsQuery.data?.map((reg) => (
                    <div
                      key={reg.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-brand-earth">{reg.code}</span>
                        <p className="mt-0.5 font-serif text-base font-semibold text-brand-forest">
                          {reg.eventTitle}
                        </p>
                        <p className="text-brand-ink/70">
                          {formatHumanDateTime(reg.eventStartAt)} · {reg.attendeesCount} cupo(s)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        {(reg.status === 'confirmada' || reg.status === 'asistio') && (
                          <QrCodeInline
                            value={`SUMA:EVT:${reg.code}`}
                            label="QR ingreso"
                            displayCode={reg.code}
                            size={84}
                          />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              reg.status === 'confirmada' || reg.status === 'asistio'
                                ? 'success'
                                : reg.status === 'cancelada'
                                  ? 'danger'
                                  : 'ochre'
                            }
                          >
                            {reg.status}
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            className="gap-1.5"
                            onClick={async () => {
                              try {
                                const fullEvent = await culturalEventsApi.getPublicEventBySlug(
                                  reg.eventSlug,
                                );
                                await downloadEventTicketPng(buildEventTicketData(reg, fullEvent));
                              } catch {
                                await downloadEventTicketPng(buildEventTicketData(reg, null));
                              }
                            }}
                          >
                            <Download className="h-3.5 w-3.5" />
                            Ticket
                          </Button>
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/eventos-culturales/${reg.eventSlug}`}>Ver evento</Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {activeSection === 'cabanas' && <MyCabinBookingsPanel />}

          {activeSection === 'pedidos' && <MyOrdersPanel />}

          {activeSection === 'pagos' && <MyPaymentsPanel />}

          {activeSection === 'notificaciones' && <MyReservationsPanel mode="notifications" />}

          {activeSection === 'aliados' && <ActivatePartnerCard />}

          {activeSection === 'perfil' && (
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

                  <SocialLinksFields
                    compact
                    title="Página web y redes sociales personales (opcional)"
                    helperText="Información privada para referencia de tu cuenta o proyecto cultural."
                    value={watch('socialLinks') ?? {}}
                    onChange={(links) => setValue('socialLinks', links, { shouldDirty: true })}
                  />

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
          )}
        </section>
      </div>
    </main>
  );
}

export default function MyAccountPage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <AuthGuard>
        <Suspense fallback={null}>
          <MyAccountContent />
        </Suspense>
      </AuthGuard>
      <SiteFooter />
    </div>
  );
}
