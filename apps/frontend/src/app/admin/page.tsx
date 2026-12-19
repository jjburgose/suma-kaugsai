'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { Activity, KeyRound, Loader2, Shield, Users } from 'lucide-react';
import Link from 'next/link';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminApi } from '@/features/admin/services/admin-api';
import { EmailVerificationBanner } from '@/features/auth/components/email-verification-banner';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { PartnerOnboardingAndPlanPanel } from '@/features/stores/components/partner-onboarding-plan-panel';

export default function AdminDashboardPage() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const isGlobalAdmin = hasPermission(PERMISSIONS.USERS_READ);
  const isPartner = hasAnyPermission([
    PERMISSIONS.STORES_READ_OWN,
    PERMISSIONS.CABINS_READ_OWN,
    PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
  ]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'dashboard-summary'],
    queryFn: () => adminApi.getDashboardSummary(),
    enabled: isGlobalAdmin,
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            {isGlobalAdmin ? 'Panel Administrativo · Suma Kaugsai' : 'Panel de Aliado · Suma Kaugsai'}
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            {isGlobalAdmin ? 'Dashboard General' : 'Mi Espacio de Aliado'}
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            {isGlobalAdmin
              ? 'Indicadores en tiempo real desde MariaDB y trazabilidad de seguridad.'
              : 'Estado de activación, tarifas vigentes y accesos rápidos a tus unidades.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPermission(PERMISSIONS.USERS_READ) && (
            <Button asChild variant="default" size="sm">
              <Link href="/admin/usuarios">Gestionar Usuarios</Link>
            </Button>
          )}
          {hasPermission(PERMISSIONS.ROLES_READ) && (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/roles">Roles y Permisos</Link>
            </Button>
          )}
        </div>
      </div>

      <EmailVerificationBanner />

      {isPartner && <PartnerOnboardingAndPlanPanel />}

      {isGlobalAdmin && isLoading && (
        <div className="flex items-center gap-2 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando métricas reales desde MariaDB...
        </div>
      )}

      {isGlobalAdmin && error && (
        <Alert variant="error">
          No fue posible cargar el resumen del dashboard: {(error as Error).message}
        </Alert>
      )}

      {isGlobalAdmin && data && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between text-brand-moss">
                  <span className="text-xs font-semibold uppercase tracking-wider">Usuarios</span>
                  <Users className="h-4 w-4" />
                </div>
                <CardTitle className="text-3xl">{data.metrics.totalUsers}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-brand-ink/65">
                {data.metrics.activeUsers} activo(s) en la plataforma
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between text-brand-earth">
                  <span className="text-xs font-semibold uppercase tracking-wider">Roles RBAC</span>
                  <Shield className="h-4 w-4" />
                </div>
                <CardTitle className="text-3xl">{data.metrics.rolesCount}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-brand-ink/65">
                Roles del sistema y personalizados
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between text-brand-forest">
                  <span className="text-xs font-semibold uppercase tracking-wider">Permisos</span>
                  <KeyRound className="h-4 w-4" />
                </div>
                <CardTitle className="text-3xl">{data.metrics.permissionsCount}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-brand-ink/65">
                Capacidades granulares evaluadas en servidor
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between text-brand-ochre">
                  <span className="text-xs font-semibold uppercase tracking-wider">
                    Auditoría (24h)
                  </span>
                  <Activity className="h-4 w-4" />
                </div>
                <CardTitle className="text-3xl">{data.metrics.auditEventsLast24h}</CardTitle>
              </CardHeader>
              <CardContent className="text-xs text-brand-ink/65">
                Eventos registrados en tabla append-only
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="text-xl">Distribución por Rol</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.usersByRole.map((item) => (
                  <div
                    key={item.roleCode}
                    className="flex items-center justify-between rounded-md border border-brand-forest/10 bg-brand-sand/35 px-3.5 py-2.5 text-sm"
                  >
                    <div>
                      <p className="font-medium text-brand-forest">{item.roleName}</p>
                      <p className="text-xs text-brand-ink/60">{item.roleCode}</p>
                    </div>
                    <Badge variant="default">{item.count}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle className="text-xl">Actividad Reciente de Auditoría</CardTitle>
              </CardHeader>
              <CardContent>
                {data.recentAudit.length === 0 ? (
                  <p className="text-sm text-brand-ink/65">
                    Aún no se registran eventos de auditoría.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                          <th className="py-2 pr-4">Módulo / Acción</th>
                          <th className="py-2 pr-4">Actor</th>
                          <th className="py-2 pr-4">Resultado</th>
                          <th className="py-2">Fecha</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-forest/10">
                        {data.recentAudit.map((evt) => (
                          <tr key={evt.id}>
                            <td className="py-2.5 pr-4">
                              <span className="font-medium text-brand-forest">{evt.module}</span>
                              <span className="text-brand-ink/50"> · </span>
                              <span className="text-xs font-mono text-brand-ink/80">
                                {evt.action}
                              </span>
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-brand-ink/75">
                              {evt.actorEmail ?? 'Sistema / Anónimo'}
                            </td>
                            <td className="py-2.5 pr-4">
                              <Badge
                                variant={
                                  evt.outcome === 'success'
                                    ? 'success'
                                    : evt.outcome === 'denied'
                                      ? 'danger'
                                      : 'ochre'
                                }
                              >
                                {evt.outcome}
                              </Badge>
                            </td>
                            <td className="py-2.5 text-xs text-brand-ink/60">
                              {new Date(evt.createdAt).toLocaleString('es-CO')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
