'use client';

import { PERMISSIONS, type PaymentItem } from '@suma-kaugsai/shared-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Loader2, Upload } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { formatHumanDateTime } from '@/lib/date-format';
import { ApiClientError } from '@/services/api-client';
import { financeApi } from '../services/finance-api';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_VARIANTS,
} from '../utils/finance-labels';
import { PaymentProofChips } from './payment-records-box';
import { ProofPreviewModal, type ProofPreviewTarget } from './proof-preview-modal';

function getOriginLabel(p: PaymentItem): string {
  if (p.cabinBookingCode) return `Cabaña ${p.cabinBookingCode}`;
  if (p.reservationCode) return `Ceremonia ${p.reservationCode}`;
  if (p.orderCode) return `Pedido ${p.orderCode}`;
  return 'Pago directo';
}

export function MyPaymentsPanel() {
  const queryClient = useQueryClient();
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const canListPayments = hasAnyPermission([
    PERMISSIONS.PAYMENTS_CREATE_OWN,
    PERMISSIONS.PAYMENTS_READ,
  ]);

  const [statusFilter, setStatusFilter] = useState<string>('');
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const paymentsQuery = useQuery({
    queryKey: ['my', 'payments', 'mine', statusFilter],
    queryFn: () =>
      financeApi.listPayments({
        page: 1,
        limit: 50,
        scope: 'mine',
        status: statusFilter || undefined,
      }),
    enabled: canListPayments,
  });

  async function handleAttachProof(paymentId: string, file: File | undefined) {
    if (!file) return;
    setFeedback(null);
    setUploadingId(paymentId);
    try {
      await financeApi.uploadProof(paymentId, file);
      setFeedback({
        type: 'success',
        message: `Comprobante "${file.name}" cargado correctamente. Tu pago pasó a verificación.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'orders'] }),
      ]);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof ApiClientError
            ? err.message
            : 'No fue posible adjuntar el comprobante.',
      });
    } finally {
      setUploadingId(null);
    }
  }

  const payments = paymentsQuery.data?.items ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <CreditCard className="h-5 w-5 text-brand-forest" />
            Mis Pagos y Comprobantes ({payments.length})
          </CardTitle>
          <p className="text-xs text-brand-ink/65">
            Consulta el estado de cada pago registrado, visualiza o descarga los documentos cargados
            y adjunta soportes pendientes.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { value: '', label: 'Todos' },
            { value: 'en_verificacion', label: 'En verificación' },
            { value: 'pendiente', label: 'Pendiente' },
            { value: 'verificado', label: 'Verificado' },
            { value: 'rechazado', label: 'Rechazado' },
          ].map((opt) => (
            <Button
              key={opt.value || 'all'}
              size="sm"
              variant={statusFilter === opt.value ? 'default' : 'outline'}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        {!canListPayments ? (
          <Alert variant="info">
            Tu cuenta no tiene habilitado el historial de pagos personales.
          </Alert>
        ) : paymentsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando tus pagos y comprobantes...
          </div>
        ) : paymentsQuery.isError ? (
          <Alert variant="error">
            No se pudieron cargar tus pagos:{' '}
            {paymentsQuery.error instanceof ApiClientError
              ? paymentsQuery.error.message
              : 'Error inesperado'}
          </Alert>
        ) : payments.length === 0 ? (
          <p className="py-6 text-sm text-brand-ink/70">
            No tienes pagos registrados con el filtro seleccionado.
          </p>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => {
              const canAttach =
                (p.status === 'pendiente' ||
                  p.status === 'en_verificacion' ||
                  p.status === 'rechazado') &&
                !p.reconciled;
              const isUploading = uploadingId === p.id;

              return (
                <div
                  key={p.id}
                  className="space-y-2.5 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-brand-earth">
                          {p.referenceCode}
                        </span>
                        <Badge variant={PAYMENT_STATUS_VARIANTS[p.status]}>
                          {PAYMENT_STATUS_LABELS[p.status]}
                        </Badge>
                        <Badge variant="muted">{getOriginLabel(p)}</Badge>
                      </div>
                      <p className="text-brand-ink/75">
                        {PAYMENT_METHOD_LABELS[p.method]} · Registrado el{' '}
                        {formatHumanDateTime(p.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-base font-semibold text-brand-forest">
                        {formatCurrencyCOP(p.amount, p.currency)}
                      </p>
                      {p.verifiedAt && (
                        <p className="text-[11px] text-emerald-800">
                          Verificado: {formatHumanDateTime(p.verifiedAt)}
                        </p>
                      )}
                    </div>
                  </div>

                  {p.notes && (
                    <p className="rounded-md bg-white/70 px-2.5 py-1.5 text-brand-ink/80">
                      <strong>Notas:</strong> {p.notes}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/10 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-brand-forest">Documento(s):</span>
                      <PaymentProofChips
                        paymentId={p.id}
                        referenceCode={p.referenceCode}
                        proofs={p.proofs}
                        onPreview={setPreviewTarget}
                        onError={(message) => setFeedback({ type: 'error', message })}
                      />
                    </div>

                    {canAttach && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-brand-forest/25 bg-white px-2.5 py-1 text-[11px] font-medium text-brand-forest hover:bg-brand-forest hover:text-white">
                        {isUploading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5" />
                        )}
                        {p.proofs.length === 0 ? 'Adjuntar comprobante' : 'Subir otro soporte'}
                        <input
                          type="file"
                          accept="application/pdf,image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            void handleAttachProof(p.id, file);
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </Card>
  );
}
