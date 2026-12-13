'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Search, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import {
  formatCurrencyCOP,
  RESERVATION_STATUS_LABELS,
} from '@/features/ceremonies/utils/status-labels';
import { useClientPagination } from '@/hooks/use-table-tools';

function AdminAuditReportsContent() {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canReports = hasPermission(PERMISSIONS.REPORTS_READ);
  const canAudit = hasPermission(PERMISSIONS.AUDIT_READ);
  const canSensitiveAudit = hasPermission(PERMISSIONS.HEALTH_SCREENINGS_AUDIT_READ);

  const [tab, setTab] = useState<'reports' | 'audit' | 'sensitive'>(
    canReports ? 'reports' : canAudit ? 'audit' : 'sensitive',
  );
  const [search, setSearch] = useState('');
  const [outcome, setOutcome] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPageSize, setAuditPageSize] = useState(20);

  const reportsQuery = useQuery({
    queryKey: ['admin', 'reports', 'summary'],
    queryFn: () => adminAdvancedApi.getReportsSummary(),
    enabled: canReports,
  });

  const auditQuery = useQuery({
    queryKey: ['admin', 'audit', search, outcome, auditPage, auditPageSize],
    queryFn: () =>
      adminAdvancedApi.listAuditLogs({
        page: auditPage,
        limit: auditPageSize,
        search: search.trim() || undefined,
        outcome: outcome || undefined,
      }),
    enabled: canAudit,
  });

  const sensitiveQuery = useQuery({
    queryKey: ['admin', 'audit', 'sensitive'],
    queryFn: () => adminAdvancedApi.listSensitiveAccessLogs(),
    enabled: canSensitiveAudit,
  });

  const rep = reportsQuery.data;
  const logs = auditQuery.data?.items ?? [];
  const sensitiveLogs = sensitiveQuery.data ?? [];
  const sensitivePagination = useClientPagination(sensitiveLogs, 15);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
          Transparencia y Control
        </p>
        <h1 className="font-serif text-4xl font-semibold text-brand-forest">
          Reportes Reales y Auditoría
        </h1>
        <p className="mt-1 text-sm text-brand-ink/70">
          Indicadores consolidados desde MariaDB y bitácora append-only de seguridad y accesos a
          datos sensibles.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15">
        {canReports && (
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'reports'
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65'
            }`}
          >
            Reportes Ejecutivos
          </button>
        )}
        {canAudit && (
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'audit'
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65'
            }`}
          >
            Auditoría General ({auditQuery.data?.pagination.total ?? 0})
          </button>
        )}
        {canSensitiveAudit && (
          <button
            type="button"
            onClick={() => setTab('sensitive')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm font-medium ${
              tab === 'sensitive'
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65'
            }`}
          >
            <ShieldAlert className="h-4 w-4 text-brand-earth" />
            Accesos Datos Sensibles ({sensitiveLogs.length})
          </button>
        )}
      </div>

      {tab === 'reports' && rep && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-brand-ink/60">Ocupación Ceremonias</p>
                <p className="mt-1 font-serif text-2xl font-semibold text-brand-forest">
                  {rep.ceremonies.occupancyRatePercent}%
                </p>
                <p className="text-[11px] text-brand-ink/60">
                  {rep.ceremonies.totalOccupied}/{rep.ceremonies.totalCapacity} cupos ·{' '}
                  {rep.ceremonies.published} publicadas
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-brand-ink/60">Ventas Tienda Pagadas</p>
                <p className="mt-1 font-serif text-2xl font-semibold text-brand-forest">
                  {formatCurrencyCOP(rep.store.ordersRevenuePaid)}
                </p>
                <p className="text-[11px] text-brand-ink/60">
                  {rep.store.ordersCount} pedidos · {rep.store.lowStockItems} alertas stock bajo
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-brand-ink/60">Flujo Neto Financiero</p>
                <p className="mt-1 font-serif text-2xl font-semibold text-emerald-800">
                  {formatCurrencyCOP(rep.finance.netCashflow)}
                </p>
                <p className="text-[11px] text-brand-ink/60">
                  Ingresos: {formatCurrencyCOP(rep.finance.incomesPaid)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-5">
                <p className="text-xs text-brand-ink/60">Comunidad y Contacto</p>
                <p className="mt-1 font-serif text-2xl font-semibold text-brand-forest">
                  {rep.crm.totalUsers} usuarios
                </p>
                <p className="text-[11px] text-brand-ink/60">
                  {rep.crm.unreadContacts} mensajes nuevos · {rep.crm.marketingOptIn} opt-in
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Reservas por Estado</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {rep.reservationsByStatus.map((row) => (
                  <div
                    key={row.status}
                    className="flex items-center justify-between border-b border-brand-forest/10 py-1.5"
                  >
                    <span>{RESERVATION_STATUS_LABELS[row.status]}</span>
                    <span className="font-semibold text-brand-forest">{row.count}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Productos Más Vendidos</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {rep.store.topProducts.length === 0 ? (
                  <p className="text-brand-ink/60">Sin ventas registradas aún.</p>
                ) : (
                  rep.store.topProducts.map((p) => (
                    <div
                      key={p.productName}
                      className="flex items-center justify-between border-b border-brand-forest/10 py-1.5"
                    >
                      <span className="font-medium text-brand-forest">{p.productName}</span>
                      <span>
                        {p.unitsSold} uds · {formatCurrencyCOP(p.revenue)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <Card>
          <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
            <CardTitle className="text-xl">Bitácora Append-Only</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <TableExportButton
                fileName="auditoria_general"
                sheetName="Auditoría"
                fetchRows={async () => {
                  const res = await adminAdvancedApi.listAuditLogs({
                    page: 1,
                    limit: 100,
                    search: search.trim() || undefined,
                    outcome: outcome || undefined,
                  });
                  return res.items;
                }}
                columns={[
                  { header: 'Fecha', value: (l) => new Date(l.createdAt).toLocaleString('es-CO') },
                  { header: 'Usuario', value: (l) => l.userEmail ?? 'Sistema / Webhook' },
                  { header: 'Módulo', value: (l) => l.module },
                  { header: 'Acción', value: (l) => l.action },
                  { header: 'Entidad', value: (l) => l.entityName },
                  { header: 'Resultado', value: (l) => l.outcome },
                ]}
              />
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setAuditPage(1);
                  }}
                  placeholder="Módulo, acción, usuario..."
                  className="h-9 w-full pl-8 text-xs sm:w-56"
                />
              </div>
              <select
                value={outcome}
                onChange={(e) => {
                  setOutcome(e.target.value);
                  setAuditPage(1);
                }}
                className="h-9 rounded-md border border-brand-forest/20 bg-white px-2.5 text-xs"
              >
                <option value="">Todos</option>
                <option value="success">Exitoso</option>
                <option value="denied">Denegado (403/401)</option>
              </select>
            </div>
          </CardHeader>
          <CardContent>
            {auditQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando auditoría...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-forest/15 uppercase text-brand-ink/60">
                      <th className="py-2.5 pr-3">Fecha</th>
                      <th className="py-2.5 pr-3">Usuario</th>
                      <th className="py-2.5 pr-3">Módulo / Acción</th>
                      <th className="py-2.5 pr-3">Entidad</th>
                      <th className="py-2.5">Resultado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 text-brand-ink/65">
                          {new Date(l.createdAt).toLocaleString('es-CO')}
                        </td>
                        <td className="py-2 pr-3">{l.userEmail ?? 'Sistema / Webhook'}</td>
                        <td className="py-2 pr-3 font-mono text-[11px] text-brand-forest">
                          {l.module} · {l.action}
                        </td>
                        <td className="py-2 pr-3 text-brand-ink/70">
                          {l.entityName}
                          {l.entityId ? ` (${l.entityId.slice(0, 8)})` : ''}
                        </td>
                        <td className="py-2">
                          <Badge variant={l.outcome === 'denied' ? 'earth' : 'success'}>
                            {l.outcome}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={auditQuery.data?.pagination.page ?? auditPage}
              totalPages={auditQuery.data?.pagination.totalPages ?? 1}
              totalItems={auditQuery.data?.pagination.total ?? logs.length}
              pageSize={auditPageSize}
              onPageChange={setAuditPage}
              onPageSizeChange={(next) => {
                setAuditPageSize(next);
                setAuditPage(1);
              }}
              itemLabel="eventos"
            />
          </CardContent>
        </Card>
      )}

      {tab === 'sensitive' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">Accesos a Tamizajes de Salud</CardTitle>
            <TableExportButton
              fileName="auditoria_datos_sensibles"
              sheetName="Accesos Sensibles"
              rows={sensitiveLogs}
              columns={[
                { header: 'Fecha', value: (s) => new Date(s.createdAt).toLocaleString('es-CO') },
                { header: 'Actor', value: (s) => s.actorEmail },
                { header: 'Acción', value: (s) => s.action },
                { header: 'Motivo', value: (s) => s.reason ?? '' },
                { header: 'Autorizado', value: (s) => s.granted },
              ]}
            />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-brand-forest/15 uppercase text-brand-ink/60">
                    <th className="py-2.5 pr-3">Fecha</th>
                    <th className="py-2.5 pr-3">Actor</th>
                    <th className="py-2.5 pr-3">Acción</th>
                    <th className="py-2.5 pr-3">Motivo</th>
                    <th className="py-2.5">Autorizado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {sensitivePagination.paginatedItems.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 text-brand-ink/65">
                        {new Date(s.createdAt).toLocaleString('es-CO')}
                      </td>
                      <td className="py-2 pr-3">{s.actorEmail}</td>
                      <td className="py-2 pr-3 font-mono text-[11px]">{s.action}</td>
                      <td className="py-2 pr-3 text-brand-ink/75">{s.reason ?? '—'}</td>
                      <td className="py-2">
                        <Badge variant={s.granted ? 'success' : 'earth'}>
                          {s.granted ? 'Permitido' : 'Denegado'}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={sensitivePagination.page}
              totalPages={sensitivePagination.totalPages}
              totalItems={sensitivePagination.total}
              pageSize={sensitivePagination.pageSize}
              onPageChange={sensitivePagination.setPage}
              onPageSizeChange={sensitivePagination.setPageSize}
              itemLabel="accesos"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function AdminAuditReportsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.REPORTS_READ,
        PERMISSIONS.AUDIT_READ,
        PERMISSIONS.HEALTH_SCREENINGS_AUDIT_READ,
      ]}
    >
      <AdminAuditReportsContent />
    </AuthGuard>
  );
}
