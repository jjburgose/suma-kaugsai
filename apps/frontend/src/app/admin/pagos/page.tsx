'use client';

import { PERMISSIONS, type PaymentItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  XCircle,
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
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { financeApi } from '@/features/finance/services/finance-api';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_VARIANTS,
} from '@/features/finance/utils/finance-labels';
import { ApiClientError } from '@/services/api-client';

function AdminPaymentsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canVerify = hasPermission(PERMISSIONS.PAYMENTS_VERIFY);
  const canReconcile = hasPermission(PERMISSIONS.PAYMENTS_RECONCILE);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: PaymentItem;
    approve: boolean;
  } | null>(null);
  const [verifyNotes, setVerifyNotes] = useState('');

  const paymentsQuery = useQuery({
    queryKey: ['admin', 'payments', { statusFilter, search, page, pageSize }],
    queryFn: () =>
      financeApi.listPayments({
        page,
        limit: pageSize,
        status: statusFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const verifyMutation = useMutation({
    mutationFn: () => {
      if (!verifyTarget) throw new Error('Sin pago seleccionado');
      return financeApi.verifyPayment(verifyTarget.payment.id, {
        approve: verifyTarget.approve,
        notes: verifyNotes.trim() || undefined,
      });
    },
    onSuccess: (updated) => {
      setVerifyTarget(null);
      setVerifyNotes('');
      setFeedback({
        type: 'success',
        message:
          updated.status === 'verificado'
            ? `Pago ${updated.referenceCode} verificado. Ingreso registrado y reserva/pedido actualizado.`
            : `Pago ${updated.referenceCode} marcado como rechazado.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const reconcileMutation = useMutation({
    mutationFn: (id: string) => financeApi.reconcilePayment(id),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Pago ${updated.referenceCode} conciliado y bloqueado contablemente.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  async function handleDownloadProof(paymentId: string, proofId: string, filename: string) {
    try {
      await financeApi.downloadProof(paymentId, proofId, filename);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'Error descargando comprobante.',
      });
    }
  }

  const payments = paymentsQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Control Financiero y Recaudo
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Pagos y Comprobantes Privados
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Verifica comprobantes privados, confirma reservas/pedidos automáticamente y concilia pagos
            cerrados.
          </p>
        </div>
        <TableExportButton
          fileName="pagos_y_recaudo"
          sheetName="Pagos"
          fetchRows={async () => {
            const res = await financeApi.listPayments({
              page: 1,
              limit: 100,
              status: statusFilter || undefined,
              search: search.trim() || undefined,
            });
            return res.items;
          }}
          columns={[
            { header: 'Referencia', value: (p) => p.referenceCode },
            {
              header: 'Origen',
              value: (p) =>
                p.reservationCode
                  ? `Reserva ${p.reservationCode}`
                  : p.cabinBookingCode
                    ? `Cabaña ${p.cabinBookingCode}`
                    : p.orderCode
                      ? `Pedido ${p.orderCode}`
                      : 'Directo',
            },
            { header: 'Participante', value: (p) => p.userName },
            { header: 'Correo', value: (p) => p.userEmail },
            { header: 'Método', value: (p) => PAYMENT_METHOD_LABELS[p.method] },
            { header: 'Monto (COP)', value: (p) => p.amount },
            { header: 'Estado', value: (p) => PAYMENT_STATUS_LABELS[p.status] },
            { header: 'Conciliado', value: (p) => p.reconciled },
            { header: 'Fecha', value: (p) => new Date(p.createdAt).toLocaleString('es-CO') },
          ]}
        />
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <CardTitle className="text-xl">Listado de Pagos ({payments.length})</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Referencia, email, código..."
                className="h-9 w-full pl-8 text-xs sm:w-56"
              />
            </div>
            <div className="w-44">
              <SearchableSelect
                size="sm"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                searchPlaceholder="Buscar estado..."
                options={[
                  { value: '', label: 'Todos los estados' },
                  { value: 'pendiente', label: 'Pendiente' },
                  { value: 'en_verificacion', label: 'En verificación' },
                  { value: 'verificado', label: 'Verificado' },
                  { value: 'rechazado', label: 'Rechazado' },
                ]}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando pagos...
            </div>
          ) : payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              No se encontraron pagos con los filtros seleccionados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Referencia / Origen</th>
                    <th className="py-3 pr-4">Participante</th>
                    <th className="py-3 pr-4">Método y Monto</th>
                    <th className="py-3 pr-4">Comprobantes</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <p className="font-mono text-xs font-semibold text-brand-forest">
                          {p.referenceCode}
                        </p>
                        <p className="text-xs text-brand-ink/65">
                          {p.reservationCode
                            ? `Reserva ${p.reservationCode}`
                            : p.cabinBookingCode
                              ? `Cabaña ${p.cabinBookingCode}`
                              : p.orderCode
                                ? `Pedido ${p.orderCode}`
                                : 'Directo'}
                        </p>
                        <p className="text-[11px] text-brand-ink/50">
                          {new Date(p.createdAt).toLocaleString('es-CO')}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-brand-forest">{p.userName}</p>
                        <p className="text-brand-ink/65">{p.userEmail}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-semibold text-brand-forest">
                          {formatCurrencyCOP(p.amount, p.currency)}
                        </p>
                        <p className="text-brand-ink/65">{PAYMENT_METHOD_LABELS[p.method]}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        {p.proofs.length === 0 ? (
                          <span className="text-brand-ink/45">Sin adjunto</span>
                        ) : (
                          <div className="space-y-1">
                            {p.proofs.map((pr) => (
                              <button
                                key={pr.id}
                                type="button"
                                onClick={() =>
                                  handleDownloadProof(p.id, pr.id, pr.originalName)
                                }
                                className="inline-flex items-center gap-1 rounded border border-brand-forest/20 bg-brand-sand/40 px-2 py-0.5 text-[11px] text-brand-forest hover:bg-brand-forest hover:text-white"
                              >
                                <Download className="h-3 w-3" />
                                <span className="max-w-[130px] truncate">{pr.originalName}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge variant={PAYMENT_STATUS_VARIANTS[p.status]}>
                            {PAYMENT_STATUS_LABELS[p.status]}
                          </Badge>
                          {p.reconciled && (
                            <Badge variant="default" className="gap-1">
                              <Lock className="h-3 w-3" />
                              Conciliado
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {canVerify &&
                            (p.status === 'pendiente' || p.status === 'en_verificacion') && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setVerifyNotes('');
                                    setVerifyTarget({ payment: p, approve: true });
                                  }}
                                  className="text-emerald-800 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                  Aprobar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setVerifyNotes('');
                                    setVerifyTarget({ payment: p, approve: false });
                                  }}
                                  className="text-red-700 hover:bg-red-50"
                                >
                                  <XCircle className="h-4 w-4" />
                                </Button>
                              </>
                            )}
                          {canReconcile && p.status === 'verificado' && !p.reconciled && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={reconcileMutation.isPending}
                              onClick={() => reconcileMutation.mutate(p.id)}
                            >
                              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                              Conciliar
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={paymentsQuery.data?.pagination.page ?? page}
            totalPages={paymentsQuery.data?.pagination.totalPages ?? 1}
            totalItems={paymentsQuery.data?.pagination.total ?? payments.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            itemLabel="pagos"
          />
        </CardContent>
      </Card>

      <Modal
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        title={
          verifyTarget?.approve
            ? `Aprobar pago ${verifyTarget.payment.referenceCode}`
            : `Rechazar pago ${verifyTarget?.payment.referenceCode ?? ''}`
        }
        description={
          verifyTarget?.approve
            ? 'Al aprobar se registrará automáticamente el Ingreso contable y se confirmará la reserva o pedido.'
            : 'Indica el motivo del rechazo para trazabilidad administrativa.'
        }
        maxWidthClassName="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Nota de verificación (opcional)</Label>
            <Input
              value={verifyNotes}
              onChange={(e) => setVerifyNotes(e.target.value)}
              placeholder={
                verifyTarget?.approve
                  ? 'Ej: Confirmado en extracto Bancolombia'
                  : 'Ej: Comprobante ilegible o monto incompleto'
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setVerifyTarget(null)}>
              Cancelar
            </Button>
            <Button
              variant={verifyTarget?.approve ? 'default' : 'earth'}
              disabled={verifyMutation.isPending}
              onClick={() => verifyMutation.mutate()}
            >
              {verifyMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {verifyTarget?.approve ? 'Confirmar aprobación' : 'Confirmar rechazo'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminPaymentsPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.PAYMENTS_READ}>
      <AdminPaymentsContent />
    </AuthGuard>
  );
}
