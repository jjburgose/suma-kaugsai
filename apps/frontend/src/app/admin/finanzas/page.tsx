'use client';

import {
  PERMISSIONS,
  type FinancialEntryStatus,
  type PaymentMethod,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Download,
  Loader2,
  Plus,
  Scale,
  TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { MarketplaceFinancePanel } from '@/features/finance/components/marketplace-finance-panel';
import { financeApi } from '@/features/finance/services/finance-api';
import {
  FINANCIAL_STATUS_LABELS,
  FINANCIAL_STATUS_VARIANTS,
} from '@/features/finance/utils/finance-labels';
import { useClientPagination } from '@/hooks/use-table-tools';
import { ApiClientError } from '@/services/api-client';

function AdminFinanceContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canReadGlobalFinance = hasPermission(PERMISSIONS.FINANCE_READ);
  const canManageIncomes = hasPermission(PERMISSIONS.FINANCE_INCOMES_MANAGE);
  const canManageExpenses = hasPermission(PERMISSIONS.FINANCE_EXPENSES_MANAGE);
  const canExport = hasPermission(PERMISSIONS.FINANCE_EXPORT);

  const [tab, setTab] = useState<'overview' | 'incomes' | 'expenses' | 'partners' | 'monthly'>(
    canReadGlobalFinance ? 'overview' : 'partners',
  );
  const [incomesPage, setIncomesPage] = useState(1);
  const [incomesPageSize, setIncomesPageSize] = useState(15);
  const [expensesPage, setExpensesPage] = useState(1);
  const [expensesPageSize, setExpensesPageSize] = useState(15);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [exporting, setExporting] = useState(false);

  const [entryModal, setEntryModal] = useState<'income' | 'expense' | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entryForm, setEntryForm] = useState({
    categoryId: '',
    ceremonyId: '',
    concept: '',
    amount: 0,
    paymentMethod: 'transferencia_bancaria' as PaymentMethod,
    status: 'pagado' as FinancialEntryStatus,
    notes: '',
  });

  const cashflowQuery = useQuery({
    queryKey: ['admin', 'finance', 'cashflow'],
    queryFn: () => financeApi.getCashflow(),
    enabled: canReadGlobalFinance,
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'finance', 'categories'],
    queryFn: () => financeApi.listCategories(),
    enabled: canReadGlobalFinance,
  });

  const ceremoniesQuery = useQuery({
    queryKey: ['admin', 'ceremonies', 'finance-select'],
    queryFn: () => ceremoniesApi.listAdminCeremonies(),
    enabled: canReadGlobalFinance,
  });

  const incomesQuery = useQuery({
    queryKey: ['admin', 'finance', 'incomes', incomesPage, incomesPageSize],
    queryFn: () => financeApi.listIncomes({ page: incomesPage, limit: incomesPageSize }),
    enabled: canReadGlobalFinance,
  });

  const expensesQuery = useQuery({
    queryKey: ['admin', 'finance', 'expenses', expensesPage, expensesPageSize],
    queryFn: () => financeApi.listExpenses({ page: expensesPage, limit: expensesPageSize }),
    enabled: canReadGlobalFinance,
  });

  const createEntryMutation = useMutation({
    mutationFn: async (): Promise<unknown> => {
      if (!entryForm.categoryId) throw new Error('Selecciona una categoría financiera.');
      if (entryForm.concept.trim().length < 3) throw new Error('Ingresa un concepto descriptivo.');
      if (Number(entryForm.amount) <= 0) throw new Error('El monto debe ser mayor a 0.');

      if (entryModal === 'income') {
        return financeApi.createIncome({
          categoryId: entryForm.categoryId,
          ceremonyId: entryForm.ceremonyId || null,
          sourceType: entryForm.ceremonyId ? 'ceremonia_manual' : 'manual',
          concept: entryForm.concept.trim(),
          amount: Number(entryForm.amount),
          currency: 'COP',
          paymentMethod: entryForm.paymentMethod,
          status: entryForm.status,
          notes: entryForm.notes.trim(),
        });
      }

      return financeApi.createExpense({
        categoryId: entryForm.categoryId,
        ceremonyId: entryForm.ceremonyId || null,
        concept: entryForm.concept.trim(),
        amount: Number(entryForm.amount),
        currency: 'COP',
        paymentMethod: entryForm.paymentMethod,
        status: entryForm.status,
        notes: entryForm.notes.trim(),
      });
    },
    onSuccess: () => {
      const kind = entryModal === 'income' ? 'Ingreso' : 'Egreso';
      setEntryModal(null);
      setEntryError(null);
      setFeedback({ type: 'success', message: `${kind} registrado correctamente.` });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
    onError: (err) => {
      setEntryError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const markIncomePaidMutation = useMutation({
    mutationFn: (id: string) => financeApi.updateIncomeStatus(id, { status: 'pagado' }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Ingreso marcado como pagado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
  });

  const markExpensePaidMutation = useMutation({
    mutationFn: (id: string) => financeApi.updateExpenseStatus(id, { status: 'pagado' }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Egreso marcado como pagado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
  });

  function openEntryModal(kind: 'income' | 'expense') {
    const cats = (categoriesQuery.data ?? []).filter(
      (c) => c.type === (kind === 'income' ? 'ingreso' : 'egreso'),
    );
    setEntryError(null);
    setEntryForm({
      categoryId: cats[0]?.id ?? '',
      ceremonyId: '',
      concept: '',
      amount: 0,
      paymentMethod: 'transferencia_bancaria',
      status: 'pagado',
      notes: '',
    });
    setEntryModal(kind);
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      await financeApi.exportCsv();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'No fue posible exportar el CSV.',
      });
    } finally {
      setExporting(false);
    }
  }

  const cashflow = cashflowQuery.data;
  const categories = categoriesQuery.data ?? [];
  const ceremonies = ceremoniesQuery.data ?? [];
  const incomes = incomesQuery.data?.items ?? [];
  const expenses = expensesQuery.data?.items ?? [];
  const ceremonyBalancesPagination = useClientPagination(cashflow?.ceremonyBalances ?? [], 10);

  const modalCategories = categories.filter(
    (c) => c.type === (entryModal === 'income' ? 'ingreso' : 'egreso'),
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Contabilidad Operativa
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Finanzas y Balance por Ceremonia
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Flujo de caja real, cuentas por cobrar/pagar y rentabilidad individual de cada ceremonia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManageIncomes && (
            <Button variant="outline" size="sm" onClick={() => openEntryModal('income')}>
              <Plus className="mr-1 h-4 w-4" />
              Nuevo ingreso
            </Button>
          )}
          {canManageExpenses && (
            <Button size="sm" onClick={() => openEntryModal('expense')}>
              <Plus className="mr-1 h-4 w-4" />
              Nuevo egreso
            </Button>
          )}
          {canExport && (
            <Button
              variant="outline"
              size="sm"
              disabled={exporting}
              onClick={handleExportCsv}
            >
              {exporting ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-1.5 h-4 w-4" />
              )}
              Exportar CSV
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* KPIs de flujo de caja (solo administración central) */}
      {canReadGlobalFinance && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-brand-ink/65">
                <span>Ingresos cobrados</span>
                <ArrowUpCircle className="h-4 w-4 text-emerald-700" />
              </div>
              <p className="mt-2 font-serif text-2xl font-semibold text-brand-forest">
                {formatCurrencyCOP(cashflow?.totals.totalIncomesPaid ?? 0)}
              </p>
              <p className="mt-1 text-[11px] text-brand-ink/60">
                CxC pendiente: {formatCurrencyCOP(cashflow?.totals.receivablesPending ?? 0)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-brand-ink/65">
                <span>Egresos pagados</span>
                <ArrowDownCircle className="h-4 w-4 text-brand-earth" />
              </div>
              <p className="mt-2 font-serif text-2xl font-semibold text-brand-earth">
                {formatCurrencyCOP(cashflow?.totals.totalExpensesPaid ?? 0)}
              </p>
              <p className="mt-1 text-[11px] text-brand-ink/60">
                CxP pendiente: {formatCurrencyCOP(cashflow?.totals.payablesPending ?? 0)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-brand-ink/65">
                <span>Flujo neto</span>
                <TrendingUp className="h-4 w-4 text-brand-forest" />
              </div>
              <p
                className={`mt-2 font-serif text-2xl font-semibold ${
                  (cashflow?.totals.netCashflow ?? 0) >= 0 ? 'text-emerald-800' : 'text-red-700'
                }`}
              >
                {formatCurrencyCOP(cashflow?.totals.netCashflow ?? 0)}
              </p>
              <p className="mt-1 text-[11px] text-brand-ink/60">Ingresos pagados - Egresos pagados</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-brand-ink/65">
                <span>Ceremonias con balance</span>
                <Scale className="h-4 w-4 text-brand-ochre" />
              </div>
              <p className="mt-2 font-serif text-2xl font-semibold text-brand-forest">
                {cashflow?.ceremonyBalances.length ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-brand-ink/60">
                Ingresos de reservas vs gastos operativos
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15">
        {(
          [
            ...(canReadGlobalFinance
              ? ([
                  ['overview', 'Balance por Ceremonia'],
                  ['incomes', `Ingresos (${incomes.length})`],
                  ['expenses', `Egresos (${expenses.length})`],
                ] as const)
              : []),
            ['partners', 'Comisiones y Saldos por Girar'],
            ['monthly', 'Servicios Mensuales'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === key
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65 hover:text-brand-forest'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">Rentabilidad y Balance por Ceremonia</CardTitle>
            <TableExportButton
              fileName="balance_por_ceremonia"
              sheetName="Balance Ceremonias"
              rows={cashflow?.ceremonyBalances ?? []}
              columns={[
                { header: 'Ceremonia', value: (cb) => cb.ceremonyTitle },
                { header: 'Fecha', value: (cb) => new Date(cb.ceremonyStartAt).toLocaleDateString('es-CO') },
                { header: 'Reservas', value: (cb) => cb.reservationsCount },
                { header: 'Ingresos (COP)', value: (cb) => cb.totalIncomes },
                { header: 'Egresos (COP)', value: (cb) => cb.totalExpenses },
                { header: 'Balance Neto (COP)', value: (cb) => cb.netBalance },
              ]}
            />
          </CardHeader>
          <CardContent>
            {cashflowQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Calculando balances...
              </div>
            ) : (cashflow?.ceremonyBalances.length ?? 0) === 0 ? (
              <p className="py-6 text-center text-sm text-brand-ink/65">
                Aún no hay ceremonias con movimientos registrados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Ceremonia</th>
                      <th className="py-3 pr-4">Reservas</th>
                      <th className="py-3 pr-4 text-right">Ingresos</th>
                      <th className="py-3 pr-4 text-right">Egresos</th>
                      <th className="py-3 text-right">Balance Neto</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {ceremonyBalancesPagination.paginatedItems.map((cb) => (
                      <tr key={cb.ceremonyId}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-brand-forest">{cb.ceremonyTitle}</p>
                          <p className="text-xs text-brand-ink/55">
                            {new Date(cb.ceremonyStartAt).toLocaleDateString('es-CO')}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">
                          {cb.reservationsCount}
                        </td>
                        <td className="py-3 pr-4 text-right text-xs font-medium text-emerald-800">
                          {formatCurrencyCOP(cb.totalIncomes)}
                        </td>
                        <td className="py-3 pr-4 text-right text-xs font-medium text-brand-earth">
                          {formatCurrencyCOP(cb.totalExpenses)}
                        </td>
                        <td
                          className={`py-3 text-right text-xs font-semibold ${
                            cb.netBalance >= 0 ? 'text-brand-forest' : 'text-red-700'
                          }`}
                        >
                          {formatCurrencyCOP(cb.netBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={ceremonyBalancesPagination.page}
              totalPages={ceremonyBalancesPagination.totalPages}
              totalItems={ceremonyBalancesPagination.total}
              pageSize={ceremonyBalancesPagination.pageSize}
              onPageChange={ceremonyBalancesPagination.setPage}
              onPageSizeChange={ceremonyBalancesPagination.setPageSize}
              itemLabel="ceremonias"
            />
          </CardContent>
        </Card>
      )}

      {tab === 'incomes' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">Libro de Ingresos</CardTitle>
            <TableExportButton
              fileName="libro_ingresos"
              sheetName="Ingresos"
              fetchRows={async () => {
                const res = await financeApi.listIncomes({ page: 1, limit: 100 });
                return res.items;
              }}
              columns={[
                { header: 'Concepto', value: (i) => i.concept },
                { header: 'Ceremonia', value: (i) => i.ceremonyTitle ?? '' },
                { header: 'Categoría', value: (i) => i.categoryName },
                { header: 'Fecha', value: (i) => new Date(i.occurredAt).toLocaleDateString('es-CO') },
                { header: 'Estado', value: (i) => FINANCIAL_STATUS_LABELS[i.status] },
                { header: 'Monto (COP)', value: (i) => i.amount },
              ]}
            />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Concepto / Ceremonia</th>
                    <th className="py-3 pr-4">Categoría</th>
                    <th className="py-3 pr-4">Fecha</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 pr-4 text-right">Monto</th>
                    <th className="py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {incomes.map((inc) => (
                    <tr key={inc.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-brand-forest">{inc.concept}</p>
                        {inc.ceremonyTitle && (
                          <p className="text-xs text-brand-moss">Ceremonia: {inc.ceremonyTitle}</p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs">{inc.categoryName}</td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/70">
                        {new Date(inc.occurredAt).toLocaleDateString('es-CO')}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={FINANCIAL_STATUS_VARIANTS[inc.status]}>
                          {FINANCIAL_STATUS_LABELS[inc.status]}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-right text-xs font-semibold text-emerald-800">
                        {formatCurrencyCOP(inc.amount, inc.currency)}
                      </td>
                      <td className="py-3 text-right">
                        {canManageIncomes && inc.status !== 'pagado' && inc.status !== 'anulado' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => markIncomePaidMutation.mutate(inc.id)}
                          >
                            Marcar pagado
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={incomesQuery.data?.pagination.page ?? incomesPage}
              totalPages={incomesQuery.data?.pagination.totalPages ?? 1}
              totalItems={incomesQuery.data?.pagination.total ?? incomes.length}
              pageSize={incomesPageSize}
              onPageChange={setIncomesPage}
              onPageSizeChange={(next) => {
                setIncomesPageSize(next);
                setIncomesPage(1);
              }}
              itemLabel="ingresos"
            />
          </CardContent>
        </Card>
      )}

      {tab === 'expenses' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle className="text-xl">Libro de Egresos</CardTitle>
            <TableExportButton
              fileName="libro_egresos"
              sheetName="Egresos"
              fetchRows={async () => {
                const res = await financeApi.listExpenses({ page: 1, limit: 100 });
                return res.items;
              }}
              columns={[
                { header: 'Concepto', value: (e) => e.concept },
                { header: 'Ceremonia', value: (e) => e.ceremonyTitle ?? '' },
                { header: 'Categoría', value: (e) => e.categoryName },
                { header: 'Fecha', value: (e) => new Date(e.paidAt ?? e.createdAt).toLocaleDateString('es-CO') },
                { header: 'Estado', value: (e) => FINANCIAL_STATUS_LABELS[e.status] },
                { header: 'Monto (COP)', value: (e) => e.amount },
              ]}
            />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Concepto / Ceremonia</th>
                    <th className="py-3 pr-4">Categoría</th>
                    <th className="py-3 pr-4">Fecha</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 pr-4 text-right">Monto</th>
                    <th className="py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-brand-forest">{exp.concept}</p>
                        {exp.ceremonyTitle && (
                          <p className="text-xs text-brand-earth">Ceremonia: {exp.ceremonyTitle}</p>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs">{exp.categoryName}</td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/70">
                        {new Date(exp.paidAt ?? exp.createdAt).toLocaleDateString('es-CO')}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={FINANCIAL_STATUS_VARIANTS[exp.status]}>
                          {FINANCIAL_STATUS_LABELS[exp.status]}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 text-right text-xs font-semibold text-brand-earth">
                        {formatCurrencyCOP(exp.amount, exp.currency)}
                      </td>
                      <td className="py-3 text-right">
                        {canManageExpenses &&
                          exp.status !== 'pagado' &&
                          exp.status !== 'anulado' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => markExpensePaidMutation.mutate(exp.id)}
                            >
                              Marcar pagado
                            </Button>
                          )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={expensesQuery.data?.pagination.page ?? expensesPage}
              totalPages={expensesQuery.data?.pagination.totalPages ?? 1}
              totalItems={expensesQuery.data?.pagination.total ?? expenses.length}
              pageSize={expensesPageSize}
              onPageChange={setExpensesPage}
              onPageSizeChange={(next) => {
                setExpensesPageSize(next);
                setExpensesPage(1);
              }}
              itemLabel="egresos"
            />
          </CardContent>
        </Card>
      )}

      {tab === 'partners' && <MarketplaceFinancePanel mode="partners" />}
      {tab === 'monthly' && <MarketplaceFinancePanel mode="monthly" />}

      {/* Modal Nuevo Ingreso / Egreso */}
      <Modal
        open={Boolean(entryModal)}
        onClose={() => setEntryModal(null)}
        title={entryModal === 'income' ? 'Registrar ingreso manual' : 'Registrar egreso operativo'}
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4">
          {entryError && <Alert variant="error">{entryError}</Alert>}
          <div className="space-y-1">
            <Label>Categoría</Label>
            <SearchableSelect
              value={entryForm.categoryId}
              onChange={(val) => setEntryForm((f) => ({ ...f, categoryId: val }))}
              placeholder="Selecciona categoría financiera..."
              searchPlaceholder="Buscar categoría..."
              options={modalCategories.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>

          <div className="space-y-1">
            <Label>Vincular a una ceremonia (opcional — para balance individual)</Label>
            <SearchableSelect
              value={entryForm.ceremonyId}
              onChange={(val) => setEntryForm((f) => ({ ...f, ceremonyId: val }))}
              placeholder="General (sin ceremonia específica)"
              searchPlaceholder="Buscar ceremonia..."
              options={[
                { value: '', label: 'General (sin ceremonia específica)' },
                ...ceremonies.map((c) => ({
                  value: c.id,
                  label: c.title,
                  description: new Date(c.startAt).toLocaleDateString('es-CO'),
                })),
              ]}
            />
          </div>

          <div className="space-y-1">
            <Label>Concepto</Label>
            <Input
              value={entryForm.concept}
              onChange={(e) => setEntryForm((f) => ({ ...f, concept: e.target.value }))}
              placeholder={
                entryModal === 'expense'
                  ? 'Ej: Mercado alimentación dieta y transporte taita'
                  : 'Ej: Aporte adicional en efectivo'
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Monto (COP)</Label>
              <Input
                type="number"
                min={1}
                value={entryForm.amount}
                onChange={(e) => setEntryForm((f) => ({ ...f, amount: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Estado</Label>
              <select
                value={entryForm.status}
                onChange={(e) =>
                  setEntryForm((f) => ({
                    ...f,
                    status: e.target.value as FinancialEntryStatus,
                  }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="pagado">Pagado</option>
                <option value="pendiente">Pendiente (CxC / CxP)</option>
                <option value="parcial">Parcial</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label>Notas (opcional)</Label>
            <Input
              value={entryForm.notes}
              onChange={(e) => setEntryForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setEntryModal(null)}>
              Cancelar
            </Button>
            <Button
              disabled={createEntryMutation.isPending}
              onClick={() => createEntryMutation.mutate()}
            >
              {createEntryMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar registro
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminFinancePage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.FINANCE_READ,
        PERMISSIONS.PARTNER_FINANCE_MANAGE,
        PERMISSIONS.PARTNER_FINANCE_READ_OWN,
      ]}
    >
      <AdminFinanceContent />
    </AuthGuard>
  );
}
