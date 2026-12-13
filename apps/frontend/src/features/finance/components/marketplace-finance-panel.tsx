'use client';

import {
  PERMISSIONS,
  type MonthlyChargeStatus,
  type SettlementStatus,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Coins,
  Loader2,
  Percent,
  Sparkles,
  Store,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { financeApi } from '@/features/finance/services/finance-api';
import { useClientPagination } from '@/hooks/use-table-tools';
import { ApiClientError } from '@/services/api-client';

const SETTLEMENT_LABELS: Record<SettlementStatus, string> = {
  pendiente_liquidacion: 'Pendiente de giro',
  incluido_en_corte: 'En corte',
  girado: 'Girado',
  anulado: 'Anulado',
};

const CHARGE_STATUS_LABELS: Record<MonthlyChargeStatus, string> = {
  pendiente: 'Pendiente',
  pagado: 'Pagado',
  descontado_de_liquidacion: 'Descontado de saldo',
  anulado: 'Anulado',
};

const CHARGE_STATUS_VARIANTS: Record<
  MonthlyChargeStatus,
  'success' | 'ochre' | 'earth' | 'muted'
> = {
  pendiente: 'ochre',
  pagado: 'success',
  descontado_de_liquidacion: 'success',
  anulado: 'muted',
};

export function MarketplaceFinancePanel({ mode }: { mode: 'partners' | 'monthly' }) {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManagePartnerFinance =
    hasPermission(PERMISSIONS.PARTNER_FINANCE_MANAGE) ||
    hasPermission(PERMISSIONS.FINANCE_INCOMES_MANAGE);

  const [period, setPeriod] = useState(() => new Date().toISOString().slice(0, 7));
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const overviewQuery = useQuery({
    queryKey: ['admin', 'finance', 'marketplace-overview'],
    queryFn: () => financeApi.getMarketplaceOverview(),
  });

  const generateMutation = useMutation({
    mutationFn: () => financeApi.generateMonthlyCharges({ billingPeriod: period }),
    onSuccess: (res) => {
      setFeedback({
        type: 'success',
        message: `Periodo ${res.billingPeriod}: ${res.createdCount} cargo(s) mensual(es) generado(s), ${res.skippedCount} omitido(s) (ya existentes o en $0).`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const updateChargeMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: MonthlyChargeStatus }) =>
      financeApi.updateMonthlyChargeStatus(id, { status }),
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message:
          'Estado del cargo mensual actualizado. Si fue marcado como pagado/descontado, se registró automáticamente en Ingresos.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const balancesList = overviewQuery.data?.balances ?? [];
  const ledgerList = overviewQuery.data?.recentLedger ?? [];
  const chargesList = overviewQuery.data?.monthlyCharges ?? [];

  const balancesPagination = useClientPagination(balancesList, 10);
  const ledgerPagination = useClientPagination(ledgerList, 10);
  const chargesPagination = useClientPagination(chargesList, 10);

  if (overviewQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando balances del marketplace...
      </div>
    );
  }

  const data = overviewQuery.data;
  if (!data) return null;

  const { summary, balances, recentLedger, monthlyCharges, currency, isGlobalView } = data;

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* KPIs Separación Contable: Plataforma vs Fondos de Terceros */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-brand-ink/65">
              <span>{isGlobalView ? 'Volumen bruto aliados' : 'Tus ventas / reservas brutas'}</span>
              <Coins className="h-4 w-4 text-brand-forest" />
            </div>
            <p className="mt-2 font-serif text-2xl font-semibold text-brand-forest">
              {formatCurrencyCOP(summary.grossPartnerVolume, currency)}
            </p>
            <p className="mt-1 text-[11px] text-brand-ink/60">
              Recaudado centralmente en Suma Kaugsai
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-brand-ink/65">
              <span>{isGlobalView ? 'Comisiones Suma Kaugsai' : 'Tarifas aplicadas'}</span>
              <Percent className="h-4 w-4 text-brand-ochre" />
            </div>
            <p className="mt-2 font-serif text-2xl font-semibold text-brand-ochre">
              {formatCurrencyCOP(summary.platformCommissionsEarned, currency)}
            </p>
            <p className="mt-1 text-[11px] text-brand-ink/60">
              Calculado con snapshot de tarifa por empresa
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-brand-ink/65">
              <span>
                {isGlobalView ? 'Fondos de terceros por girar' : 'Tu saldo pendiente por girar'}
              </span>
              <Wallet className="h-4 w-4 text-brand-moss" />
            </div>
            <p className="mt-2 font-serif text-2xl font-semibold text-emerald-800">
              {formatCurrencyCOP(summary.thirdPartyPendingPayout, currency)}
            </p>
            <p className="mt-1 text-[11px] text-brand-ink/60">
              Ya girado: {formatCurrencyCOP(summary.thirdPartySettledPayout, currency)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-brand-ink/65">
              <span>Servicios mensuales</span>
              <Sparkles className="h-4 w-4 text-brand-earth" />
            </div>
            <p className="mt-2 font-serif text-2xl font-semibold text-brand-forest">
              {formatCurrencyCOP(summary.monthlyAddonsCollected, currency)}
            </p>
            <p className="mt-1 text-[11px] text-brand-ink/60">
              Pendiente de cobro: {formatCurrencyCOP(summary.monthlyAddonsPending, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {mode === 'partners' ? (
        <>
          {/* Estado de Cuenta por Aliado */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-xl">
                {isGlobalView
                  ? `Estado de Cuenta y Saldos por Girar (${balances.length} empresas)`
                  : `Balance de tus Tiendas y Entidades (${balances.length})`}
              </CardTitle>
              <TableExportButton
                fileName="saldos_aliados_marketplace"
                sheetName="Saldos Aliados"
                rows={balances}
                columns={[
                  { header: 'Empresa', value: (r) => r.entityName },
                  { header: 'Tipo', value: (r) => (r.entityType === 'tienda' ? 'Tienda' : 'Cabañas') },
                  { header: 'Responsable', value: (r) => r.ownerName },
                  { header: 'Comisión (%)', value: (r) => r.effectiveCommissionPercent },
                  { header: 'Mensualidades activas (COP)', value: (r) => r.activeMonthlyAddonsTotal },
                  { header: 'Ventas / Reservas Brutas (COP)', value: (r) => r.grossSalesTotal },
                  { header: 'Comisión Suma Kaugsai (COP)', value: (r) => r.platformCommissionTotal },
                  { header: 'Mensualidades pend. (COP)', value: (r) => r.pendingMonthlyCharges },
                  { header: 'Neto por girar (COP)', value: (r) => r.netAfterPendingCharges },
                  { header: 'Estado fiscal', value: (r) => r.billingStatus },
                  { header: 'Cuenta principal', value: (r) => r.primaryBankSummary ?? '' },
                ]}
              />
            </CardHeader>
            <CardContent>
              {balances.length === 0 ? (
                <p className="py-6 text-center text-sm text-brand-ink/65">
                  Aún no hay empresas de terceros o movimientos registrados.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                        <th className="py-3 pr-4">Empresa / Tipo</th>
                        <th className="py-3 pr-4">Tarifa</th>
                        <th className="py-3 pr-4">Bruto</th>
                        <th className="py-3 pr-4">Comisión</th>
                        <th className="py-3 pr-4">Mensualidades pend.</th>
                        <th className="py-3 pr-4">Neto por girar</th>
                        <th className="py-3">Facturación / Cuenta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-forest/10">
                      {balancesPagination.paginatedItems.map((row) => (
                        <tr key={`${row.entityType}:${row.entityId}`}>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              {row.entityType === 'tienda' ? (
                                <Store className="h-4 w-4 text-brand-ochre" />
                              ) : (
                                <Building2 className="h-4 w-4 text-brand-moss" />
                              )}
                              <div>
                                <p className="font-medium text-brand-forest">{row.entityName}</p>
                                <p className="text-[11px] text-brand-ink/60">{row.ownerName}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            <p className="font-semibold text-brand-forest">
                              {row.effectiveCommissionPercent}%
                            </p>
                            {row.activeMonthlyAddonsTotal > 0 && (
                              <p className="text-[11px] text-brand-earth">
                                +{formatCurrencyCOP(row.activeMonthlyAddonsTotal, currency)}/mes
                              </p>
                            )}
                          </td>
                          <td className="py-3 pr-4 font-medium">
                            {formatCurrencyCOP(row.grossSalesTotal, currency)}
                          </td>
                          <td className="py-3 pr-4 text-brand-ochre font-medium">
                            {formatCurrencyCOP(row.platformCommissionTotal, currency)}
                          </td>
                          <td className="py-3 pr-4 text-brand-earth">
                            {formatCurrencyCOP(row.pendingMonthlyCharges, currency)}
                          </td>
                          <td className="py-3 pr-4 font-semibold text-emerald-800">
                            {formatCurrencyCOP(row.netAfterPendingCharges, currency)}
                          </td>
                          <td className="py-3 text-[11px]">
                            <Badge
                              variant={
                                row.billingStatus === 'verificado'
                                  ? 'success'
                                  : row.billingStatus === 'sin_perfil'
                                    ? 'muted'
                                    : 'ochre'
                              }
                            >
                              {row.billingStatus === 'sin_perfil'
                                ? 'Sin perfil fiscal'
                                : row.billingStatus}
                            </Badge>
                            {row.primaryBankSummary && (
                              <p className="mt-1 text-brand-ink/70">{row.primaryBankSummary}</p>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <TablePagination
                page={balancesPagination.page}
                totalPages={balancesPagination.totalPages}
                totalItems={balancesPagination.total}
                pageSize={balancesPagination.pageSize}
                onPageChange={balancesPagination.setPage}
                onPageSizeChange={balancesPagination.setPageSize}
                itemLabel="empresas"
              />
            </CardContent>
          </Card>

          {/* Libro Inmutable de Comisiones */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-xl">
                Libro de Comisiones por Operación ({recentLedger.length})
              </CardTitle>
              <TableExportButton
                fileName="libro_comisiones_operaciones"
                sheetName="Comisiones"
                rows={recentLedger}
                columns={[
                  { header: 'Fecha', value: (e) => new Date(e.createdAt).toLocaleString('es-CO') },
                  { header: 'Empresa', value: (e) => e.entityName },
                  { header: 'Referencia', value: (e) => e.orderCode ?? e.cabinBookingCode ?? e.paymentReference },
                  { header: 'Bruto (COP)', value: (e) => e.grossAmount },
                  { header: 'Comisión (%)', value: (e) => e.commissionPercentSnapshot },
                  { header: 'Tarifa fija (COP)', value: (e) => e.fixedFeeSnapshot },
                  { header: 'Comisión retenida (COP)', value: (e) => e.platformFeeAmount },
                  { header: 'Neto aliado (COP)', value: (e) => e.netPartnerAmount },
                  { header: 'Estado giro', value: (e) => SETTLEMENT_LABELS[e.settlementStatus] },
                ]}
              />
            </CardHeader>
            <CardContent>
              {recentLedger.length === 0 ? (
                <p className="py-6 text-center text-sm text-brand-ink/65">
                  Cada vez que se verifique un pago de tienda externa o reserva de cabaña, aquí se
                  registrará automáticamente la comisión retenida y el neto pendiente de giro.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-brand-forest/15 uppercase text-brand-ink/60">
                        <th className="py-2.5 pr-3">Fecha</th>
                        <th className="py-2.5 pr-3">Empresa</th>
                        <th className="py-2.5 pr-3">Operación</th>
                        <th className="py-2.5 pr-3">Bruto</th>
                        <th className="py-2.5 pr-3">Tarifa aplicada</th>
                        <th className="py-2.5 pr-3">Comisión</th>
                        <th className="py-2.5 pr-3">Neto aliado</th>
                        <th className="py-2.5">Estado giro</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-forest/10">
                      {ledgerPagination.paginatedItems.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-2.5 pr-3 text-brand-ink/70">
                            {new Date(entry.createdAt).toLocaleDateString('es-CO')}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-brand-forest">
                            {entry.entityName}
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-brand-ink/75">
                            {entry.orderCode ?? entry.cabinBookingCode ?? entry.paymentReference}
                          </td>
                          <td className="py-2.5 pr-3">
                            {formatCurrencyCOP(entry.grossAmount, entry.currency)}
                          </td>
                          <td className="py-2.5 pr-3">
                            {entry.commissionPercentSnapshot}%
                            {entry.fixedFeeSnapshot > 0
                              ? ` + ${formatCurrencyCOP(entry.fixedFeeSnapshot, entry.currency)}`
                              : ''}
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-brand-ochre">
                            {formatCurrencyCOP(entry.platformFeeAmount, entry.currency)}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-emerald-800">
                            {formatCurrencyCOP(entry.netPartnerAmount, entry.currency)}
                          </td>
                          <td className="py-2.5">
                            <Badge variant={entry.settlementStatus === 'girado' ? 'success' : 'ochre'}>
                              {SETTLEMENT_LABELS[entry.settlementStatus]}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <TablePagination
                page={ledgerPagination.page}
                totalPages={ledgerPagination.totalPages}
                totalItems={ledgerPagination.total}
                pageSize={ledgerPagination.pageSize}
                onPageChange={ledgerPagination.setPage}
                onPageSizeChange={ledgerPagination.setPageSize}
                itemLabel="movimientos"
              />
            </CardContent>
          </Card>
        </>
      ) : (
        /* Pestaña Servicios Adicionales Mensuales (Cobros por Periodo) */
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <CalendarClock className="h-5 w-5 text-brand-ochre" />
                Cobros Mensuales de Servicios Adicionales ({monthlyCharges.length})
              </CardTitle>
              <p className="mt-1 text-xs text-brand-ink/70">
                Genera y controla los cobros mensuales de todas las tiendas y entidades con
                servicios adicionales activos.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TableExportButton
                fileName="cobros_mensuales_servicios"
                sheetName="Cobros Mensuales"
                rows={monthlyCharges}
                columns={[
                  { header: 'Periodo', value: (c) => c.billingPeriod },
                  { header: 'Empresa', value: (c) => c.entityName },
                  { header: 'Concepto', value: (c) => c.concept },
                  { header: 'Monto (COP)', value: (c) => c.amount },
                  { header: 'Estado', value: (c) => CHARGE_STATUS_LABELS[c.status] },
                ]}
              />
              {canManagePartnerFinance && (
                <>
                  <Input
                    type="month"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="h-9 w-40 text-xs"
                  />
                  <Button
                    size="sm"
                    disabled={generateMutation.isPending}
                    onClick={() => generateMutation.mutate()}
                  >
                    {generateMutation.isPending && (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    )}
                    Generar cargos del mes
                  </Button>
                </>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {monthlyCharges.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                No hay cargos mensuales generados aún. Selecciona un mes y haz clic en{' '}
                <em>Generar cargos del mes</em> cuando haya servicios adicionales activos.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Periodo</th>
                      <th className="py-3 pr-4">Empresa / Concepto</th>
                      <th className="py-3 pr-4">Monto</th>
                      <th className="py-3 pr-4">Estado</th>
                      {canManagePartnerFinance && <th className="py-3 text-right">Acciones</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {chargesPagination.paginatedItems.map((charge) => (
                      <tr key={charge.id}>
                        <td className="py-3 pr-4 font-mono text-xs font-semibold text-brand-forest">
                          {charge.billingPeriod}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-brand-forest">{charge.entityName}</p>
                          <p className="text-xs text-brand-ink/65">{charge.concept}</p>
                        </td>
                        <td className="py-3 pr-4 font-semibold text-brand-forest">
                          {formatCurrencyCOP(charge.amount, charge.currency)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={CHARGE_STATUS_VARIANTS[charge.status]}>
                            {CHARGE_STATUS_LABELS[charge.status]}
                          </Badge>
                        </td>
                        {canManagePartnerFinance && (
                          <td className="py-3 text-right">
                            {charge.status === 'pendiente' && (
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    updateChargeMutation.mutate({
                                      id: charge.id,
                                      status: 'pagado',
                                    })
                                  }
                                >
                                  <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-brand-moss" />
                                  Pagado
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() =>
                                    updateChargeMutation.mutate({
                                      id: charge.id,
                                      status: 'descontado_de_liquidacion',
                                    })
                                  }
                                >
                                  Descontar
                                </Button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={chargesPagination.page}
              totalPages={chargesPagination.totalPages}
              totalItems={chargesPagination.total}
              pageSize={chargesPagination.pageSize}
              onPageChange={chargesPagination.setPage}
              onPageSizeChange={chargesPagination.setPageSize}
              itemLabel="cobros"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
