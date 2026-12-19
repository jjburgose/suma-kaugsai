'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Circle,
  ExternalLink,
  FileText,
  Loader2,
  Percent,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { billingApi } from '@/features/billing/services/billing-api';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storesApi } from '@/features/stores/services/stores-api';

const APPROVAL_BADGE: Record<
  string,
  { label: string; variant: 'success' | 'ochre' | 'danger' | 'muted' }
> = {
  aprobada: { label: 'Aprobada', variant: 'success' },
  pendiente_revision: { label: 'Pendiente revisión', variant: 'ochre' },
  borrador: { label: 'Borrador', variant: 'muted' },
  rechazada: { label: 'Rechazada', variant: 'danger' },
  suspendida: { label: 'Suspendida', variant: 'danger' },
};

export function PartnerOnboardingAndPlanPanel() {
  const user = useAuthStore((s) => s.user);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);

  const canReadStores = hasAnyPermission([
    PERMISSIONS.STORES_READ_OWN,
    PERMISSIONS.STORES_MANAGE_ALL,
  ]);
  const canReadCabins = hasAnyPermission([
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
    PERMISSIONS.CABINS_HOSTS_UPDATE_OWN,
    PERMISSIONS.CABINS_HOSTS_MANAGE,
  ]);
  const canReadBilling = hasAnyPermission([
    PERMISSIONS.BILLING_READ_OWN,
    PERMISSIONS.BILLING_MANAGE_OWN,
    PERMISSIONS.BILLING_READ_ALL,
  ]);

  const storesQuery = useQuery({
    queryKey: ['admin', 'stores', 'onboarding'],
    queryFn: () => storesApi.listAdminStores(),
    enabled: canReadStores,
  });

  const hostsQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts', 'onboarding'],
    queryFn: () => cabinsApi.listHosts(),
    enabled: canReadCabins,
  });

  const billingQuery = useQuery({
    queryKey: ['admin', 'billing-profiles', 'onboarding'],
    queryFn: () => billingApi.listProfiles(),
    enabled: canReadBilling,
  });

  const ownStores = (storesQuery.data ?? []).filter((s) => !user || s.userId === user.id);
  const ownHosts = (hostsQuery.data ?? []).filter((h) => !user || h.userId === user.id);
  const ownBillingProfiles = (billingQuery.data ?? []).filter((b) => !user || b.userId === user.id);

  const isLoading = storesQuery.isLoading || hostsQuery.isLoading || billingQuery.isLoading;

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando estado de activación y tarifas del aliado...
      </div>
    );
  }

  if (ownStores.length === 0 && ownHosts.length === 0) {
    return null;
  }

  const hasAnyUnit = ownStores.length > 0 || ownHosts.length > 0;
  const hasApprovedUnit =
    ownStores.some((s) => s.approvalStatus === 'aprobada') ||
    ownHosts.some((h) => h.approvalStatus === 'aprobada');
  const hasBillingAndBank = ownBillingProfiles.some((b) => b.bankAccounts.length > 0);
  const hasVerifiedBilling = ownBillingProfiles.some(
    (b) =>
      b.verificationStatus === 'verificado' &&
      b.bankAccounts.some((acc) => acc.verificationStatus === 'verificado'),
  );
  const hasPublishedItems =
    ownStores.some((s) => s.productsCount > 0) || ownHosts.some((h) => h.cabinsCount > 0);

  const checklist = [
    {
      id: 'unit',
      done: hasAnyUnit,
      title: 'Unidad registrada (Tienda Artesanal o Entidad de Cabañas)',
      detail: `${ownStores.length} tienda(s) · ${ownHosts.length} entidad(es) de cabañas registradas.`,
      href: ownStores.length > 0 ? '/admin/tiendas' : '/admin/cabanas/entidades',
      cta: 'Ver unidades',
    },
    {
      id: 'approval',
      done: hasApprovedUnit,
      title: 'Aprobación cultural de Suma Kaugsai',
      detail: hasApprovedUnit
        ? 'Cuentas con al menos una unidad aprobada y activa para operar.'
        : 'Tu solicitud está en revisión cultural y de tarifas por el administrador.',
      href: ownStores.length > 0 ? '/admin/tiendas' : '/admin/cabanas/entidades',
      cta: 'Revisar estado',
    },
    {
      id: 'billing',
      done: hasBillingAndBank,
      title: 'Datos de facturación y cuenta bancaria registrados',
      detail: hasVerifiedBilling
        ? 'Perfil fiscal y cuenta bancaria verificados para liquidaciones.'
        : hasBillingAndBank
          ? 'Datos registrados; pendientes de verificación documental.'
          : 'Registra tu RUT/NIT y cuenta bancaria para futuros giros.',
      href: '/admin/facturacion',
      cta: 'Ir a Facturación',
    },
    {
      id: 'catalog',
      done: hasPublishedItems,
      title: 'Primer producto o cabaña publicado',
      detail: hasPublishedItems
        ? 'Ya tienes oferta cargada en el catálogo de Suma Kaugsai.'
        : 'Carga tu primer producto artesanal o cabaña para empezar a recibir ventas/reservas.',
      href: ownStores.length > 0 ? '/admin/productos' : '/admin/cabanas',
      cta: ownStores.length > 0 ? 'Gestionar productos' : 'Gestionar cabañas',
    },
  ];

  const completedCount = checklist.filter((c) => c.done).length;
  const progressPercent = Math.round((completedCount / checklist.length) * 100);

  return (
    <div className="space-y-6">
      {/* Checklist de Activación */}
      <Card className="border-brand-forest/20">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
              Onboarding del Aliado
            </p>
            <CardTitle className="mt-1 flex items-center gap-2 text-2xl">
              <Sparkles className="h-5 w-5 text-brand-ochre" />
              Checklist de Activación
            </CardTitle>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="font-serif text-2xl font-semibold text-brand-forest">
                {progressPercent}%
              </p>
              <p className="text-[11px] text-brand-ink/60">
                {completedCount} de {checklist.length} pasos
              </p>
            </div>
            <div className="h-2.5 w-28 overflow-hidden rounded-full bg-brand-sand">
              <div
                className="h-full rounded-full bg-brand-forest transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {checklist.map((step) => (
            <div
              key={step.id}
              className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 ${
                step.done
                  ? 'border-emerald-200 bg-emerald-50/40'
                  : 'border-brand-forest/15 bg-brand-sand/20'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {step.done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-brand-ink/35" />
                )}
                <div>
                  <p className="text-sm font-semibold text-brand-forest">{step.title}</p>
                  <p className="mt-0.5 text-xs text-brand-ink/70">{step.detail}</p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline" className="shrink-0">
                <Link href={step.href}>
                  {step.cta}
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Mi Plan, Tarifas y Visibilidad */}
      <Card className="border-brand-forest/20">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
              Condiciones Comerciales Vigentes
            </p>
            <CardTitle className="mt-1 flex items-center gap-2 text-2xl">
              <Percent className="h-5 w-5 text-brand-forest" />
              Mi Plan y Tarifas
            </CardTitle>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/facturacion" className="gap-1.5">
                <FileText className="h-4 w-4" />
                Facturación
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/admin/finanzas" className="gap-1.5">
                <Wallet className="h-4 w-4" />
                Balances y Liquidación
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          {ownStores.map((st) => {
            const activeAddons = st.addons.filter((a) => a.status === 'activo');
            const monthlyTotal = activeAddons.reduce((sum, a) => sum + a.effectiveMonthlyPrice, 0);
            const approval = APPROVAL_BADGE[st.approvalStatus] ?? {
              label: st.approvalStatus,
              variant: 'muted' as const,
            };

            return (
              <div
                key={`store-${st.id}`}
                className="flex flex-col justify-between space-y-3 rounded-xl border border-brand-forest/15 bg-white p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Store className="h-4 w-4 text-brand-ochre" />
                      <h3 className="font-serif text-lg font-semibold text-brand-forest">
                        {st.name}
                      </h3>
                    </div>
                    <Badge variant={approval.variant}>{approval.label}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-brand-sand/35 p-3 text-xs">
                    <div>
                      <p className="text-brand-ink/60">Comisión por venta</p>
                      <p className="font-semibold text-brand-forest">
                        {st.effectiveCommissionPercent}%
                        {st.effectiveFixedFee > 0
                          ? ` + ${formatCurrencyCOP(st.effectiveFixedFee)}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-brand-ink/55">
                        {st.useGlobalCommission ? 'Tarifa global' : 'Tarifa personalizada'}
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-ink/60">Servicios mensuales</p>
                      <p className="font-semibold text-brand-forest">
                        {monthlyTotal > 0 ? `${formatCurrencyCOP(monthlyTotal)}/mes` : '$0 / mes'}
                      </p>
                      <p className="text-[11px] text-brand-ink/55">
                        {activeAddons.length > 0
                          ? `${activeAddons.length} activo(s)`
                          : 'Solo tarifa por venta'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <Badge
                      variant={
                        (st.effectiveVisibility?.showBrandPublicly ?? st.showBrandPublicly)
                          ? 'success'
                          : 'muted'
                      }
                    >
                      {(st.effectiveVisibility?.showBrandPublicly ?? st.showBrandPublicly)
                        ? st.inheritedFromGlobal?.showBrandPublicly
                          ? 'Vitrina pública (Global)'
                          : 'Vitrina pública activa'
                        : 'Marca oculta'}
                    </Badge>
                    <Badge
                      variant={
                        (st.effectiveVisibility?.showContactPublicly ?? st.showContactPublicly)
                          ? 'success'
                          : 'muted'
                      }
                    >
                      {(st.effectiveVisibility?.showContactPublicly ?? st.showContactPublicly)
                        ? st.inheritedFromGlobal?.showContactPublicly
                          ? 'Contactos visibles (Global)'
                          : 'Contactos visibles'
                        : 'Contactos protegidos'}
                    </Badge>
                    <Badge
                      variant={
                        (st.effectiveVisibility?.showSocialLinksPublicly ??
                          st.showSocialLinksPublicly)
                          ? 'success'
                          : 'muted'
                      }
                    >
                      {(st.effectiveVisibility?.showSocialLinksPublicly ??
                      st.showSocialLinksPublicly)
                        ? st.inheritedFromGlobal?.showSocialLinksPublicly
                          ? 'Redes visibles (Global)'
                          : 'Redes visibles'
                        : 'Redes privadas'}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/10 pt-3">
                  <Link
                    href="/admin/tiendas"
                    className="text-xs font-semibold text-brand-forest hover:underline"
                  >
                    Administrar tienda y servicios →
                  </Link>
                  {st.approvalStatus === 'aprobada' &&
                    (st.effectiveVisibility?.showBrandPublicly ?? st.showBrandPublicly) && (
                    <Link
                      href={`/tiendas/${st.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-earth hover:underline"
                    >
                      Ver vitrina pública
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}

          {ownHosts.map((host) => {
            const activeAddons = host.addons.filter((a) => a.status === 'activo');
            const monthlyTotal = activeAddons.reduce((sum, a) => sum + a.effectiveMonthlyPrice, 0);
            const approval = APPROVAL_BADGE[host.approvalStatus] ?? {
              label: host.approvalStatus,
              variant: 'muted' as const,
            };

            return (
              <div
                key={`host-${host.id}`}
                className="flex flex-col justify-between space-y-3 rounded-xl border border-brand-forest/15 bg-white p-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <BedDouble className="h-4 w-4 text-brand-moss" />
                      <h3 className="font-serif text-lg font-semibold text-brand-forest">
                        {host.name}
                      </h3>
                    </div>
                    <Badge variant={approval.variant}>{approval.label}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-brand-sand/35 p-3 text-xs">
                    <div>
                      <p className="text-brand-ink/60">Comisión por reserva</p>
                      <p className="font-semibold text-brand-forest">
                        {host.effectiveCommissionPercent}%
                        {host.effectiveFixedFee > 0
                          ? ` + ${formatCurrencyCOP(host.effectiveFixedFee)}`
                          : ''}
                      </p>
                      <p className="text-[11px] text-brand-ink/55">
                        {host.useGlobalCommission ? 'Tarifa global' : 'Tarifa personalizada'}
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-ink/60">Servicios mensuales</p>
                      <p className="font-semibold text-brand-forest">
                        {monthlyTotal > 0 ? `${formatCurrencyCOP(monthlyTotal)}/mes` : '$0 / mes'}
                      </p>
                      <p className="text-[11px] text-brand-ink/55">
                        {activeAddons.length > 0
                          ? `${activeAddons.length} activo(s)`
                          : 'Solo tarifa por reserva'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <Badge variant={host.showBrandPublicly ? 'success' : 'muted'}>
                      {host.showBrandPublicly ? 'Vitrina pública activa' : 'Perfil oculto'}
                    </Badge>
                    <Badge variant={host.showContactPublicly ? 'success' : 'muted'}>
                      {host.showContactPublicly ? 'Contactos visibles' : 'Contactos protegidos'}
                    </Badge>
                    <Badge variant={host.showSocialLinksPublicly ? 'success' : 'muted'}>
                      {host.showSocialLinksPublicly ? 'Redes visibles' : 'Redes privadas'}
                    </Badge>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/10 pt-3">
                  <Link
                    href="/admin/cabanas/entidades"
                    className="text-xs font-semibold text-brand-forest hover:underline"
                  >
                    Administrar entidad y servicios →
                  </Link>
                  {host.approvalStatus === 'aprobada' && host.showBrandPublicly && (
                    <Link
                      href={`/cabanas/anfitriones/${host.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 text-xs font-medium text-brand-earth hover:underline"
                    >
                      Ver vitrina pública
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
