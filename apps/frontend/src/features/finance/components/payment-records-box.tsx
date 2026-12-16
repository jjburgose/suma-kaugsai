'use client';

import type { PaymentItem, PaymentProofItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Loader2,
  ShieldAlert,
  Upload,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { formatHumanDateTime } from '@/lib/date-format';
import { ApiClientError } from '@/services/api-client';
import { financeApi } from '../services/finance-api';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_VARIANTS,
} from '../utils/finance-labels';
import { ProofPreviewModal, type ProofPreviewTarget } from './proof-preview-modal';

export function PaymentProofChips({
  paymentId,
  referenceCode,
  proofs,
  onPreview,
  onError,
}: {
  paymentId: string;
  referenceCode?: string;
  proofs: PaymentProofItem[];
  onPreview: (target: ProofPreviewTarget) => void;
  onError?: (message: string) => void;
}) {
  if (proofs.length === 0) {
    return <span className="text-[11px] text-brand-ink/50">Sin documento adjunto</span>;
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {proofs.map((pr) => (
        <div
          key={pr.id}
          className="inline-flex items-center overflow-hidden rounded-md border border-brand-forest/20 bg-white text-[11px]"
        >
          <button
            type="button"
            onClick={() => onPreview({ paymentId, referenceCode, proof: pr })}
            title={`Ver ${pr.originalName}`}
            className="inline-flex items-center gap-1 px-2 py-1 text-brand-forest hover:bg-brand-sand/50"
          >
            <Eye className="h-3 w-3 shrink-0" />
            <span className="max-w-[140px] truncate font-medium">{pr.originalName}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void financeApi
                .downloadProof(paymentId, pr.id, pr.originalName)
                .catch((err) =>
                  onError?.(
                    err instanceof ApiClientError
                      ? err.message
                      : 'No fue posible descargar el comprobante.',
                  ),
                );
            }}
            title="Descargar comprobante"
            className="border-l border-brand-forest/15 px-1.5 py-1 text-brand-ink/70 hover:bg-brand-forest hover:text-white"
          >
            <Download className="h-3 w-3" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function TargetPaymentsBox({
  payments,
  currency,
  allowProofUpload = true,
  onUploaded,
  title = 'Pagos y comprobantes registrados',
}: {
  payments: PaymentItem[];
  currency: string;
  allowProofUpload?: boolean;
  onUploaded?: () => void;
  title?: string;
}) {
  const queryClient = useQueryClient();
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [uploadingPaymentId, setUploadingPaymentId] = useState<string | null>(null);
  const [localMsg, setLocalMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  if (payments.length === 0) return null;

  const inVerificationAmount = payments
    .filter((p) => p.status === 'en_verificacion')
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingOnlyAmount = payments
    .filter((p) => p.status === 'pendiente')
    .reduce((sum, p) => sum + p.amount, 0);

  async function handleAttachFile(paymentId: string, file: File | undefined) {
    if (!file) return;
    setLocalMsg(null);
    setUploadingPaymentId(paymentId);
    try {
      await financeApi.uploadProof(paymentId, file);
      setLocalMsg({
        type: 'success',
        text: `Comprobante "${file.name}" cargado correctamente. Quedó en verificación administrativa.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order', 'detail'] }),
      ]);
      onUploaded?.();
    } catch (err) {
      setLocalMsg({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cargar el comprobante de pago.',
      });
    } finally {
      setUploadingPaymentId(null);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-brand-forest/15 bg-white/85 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-semibold text-brand-forest">
          <FileText className="h-3.5 w-3.5 text-brand-earth" />
          {title} ({payments.length})
        </p>
        {inVerificationAmount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-900">
            <Clock className="h-3 w-3" />
            En verificación: {formatCurrencyCOP(inVerificationAmount, currency)}
          </span>
        )}
        {inVerificationAmount === 0 && pendingOnlyAmount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900">
            <ShieldAlert className="h-3 w-3" />
            Pendiente de adjuntar soporte ({formatCurrencyCOP(pendingOnlyAmount, currency)})
          </span>
        )}
      </div>

      {localMsg && <Alert variant={localMsg.type}>{localMsg.text}</Alert>}

      <div className="divide-y divide-brand-forest/10">
        {payments.map((p) => {
          const canAttachProof =
            allowProofUpload &&
            (p.status === 'pendiente' || p.status === 'en_verificacion' || p.status === 'rechazado') &&
            !p.reconciled;
          const isUploading = uploadingPaymentId === p.id;

          return (
            <div key={p.id} className="space-y-1.5 py-2 first:pt-1 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-brand-earth">
                    {p.referenceCode}
                  </span>
                  <Badge variant={PAYMENT_STATUS_VARIANTS[p.status]}>
                    {PAYMENT_STATUS_LABELS[p.status]}
                  </Badge>
                  <span className="font-semibold text-brand-forest">
                    {formatCurrencyCOP(p.amount, p.currency)}
                  </span>
                  <span className="text-brand-ink/65">· {PAYMENT_METHOD_LABELS[p.method]}</span>
                </div>
                <span className="text-[11px] text-brand-ink/55">
                  {formatHumanDateTime(p.createdAt)}
                </span>
              </div>

              {p.notes && (
                <p className="text-[11px] text-brand-ink/75">
                  <strong>Nota:</strong> {p.notes}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <PaymentProofChips
                  paymentId={p.id}
                  referenceCode={p.referenceCode}
                  proofs={p.proofs}
                  onPreview={setPreviewTarget}
                  onError={(msg) => setLocalMsg({ type: 'error', text: msg })}
                />

                {canAttachProof && (
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-brand-forest/25 bg-brand-sand/40 px-2.5 py-1 text-[11px] font-medium text-brand-forest hover:bg-brand-forest hover:text-white">
                    {isUploading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Upload className="h-3 w-3" />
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
                        void handleAttachFile(p.id, file);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export function QuickVerifyPaymentModal({
  target,
  onClose,
  onSuccess,
}: {
  target: { payment: PaymentItem; approve: boolean } | null;
  onClose: () => void;
  onSuccess?: (updated: PaymentItem) => void;
}) {
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);

  const verifyMutation = useMutation({
    mutationFn: () => {
      if (!target) throw new Error('Sin pago seleccionado');
      return financeApi.verifyPayment(target.payment.id, {
        approve: target.approve,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: (updated) => {
      setNotes('');
      setErrorMsg(null);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order', 'detail'] }),
      ]);
      onSuccess?.(updated);
      onClose();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  function handleClose() {
    setNotes('');
    setErrorMsg(null);
    onClose();
  }

  return (
    <>
      <Modal
        open={Boolean(target)}
        onClose={handleClose}
        title={
          target?.approve
            ? `Aprobar pago ${target.payment.referenceCode}`
            : `Rechazar pago ${target?.payment.referenceCode ?? ''}`
        }
        description={
          target?.approve
            ? 'Al aprobar se registrará automáticamente el Ingreso contable y se confirmará la reserva o pedido.'
            : 'Indica el motivo del rechazo para trazabilidad administrativa.'
        }
        maxWidthClassName="max-w-lg"
      >
        {target && (
          <div className="space-y-4">
            {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

            <div className="space-y-2 rounded-lg border border-brand-forest/15 bg-brand-sand/35 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-brand-forest">{target.payment.userName}</span>
                <span className="font-semibold text-brand-earth">
                  {formatCurrencyCOP(target.payment.amount, target.payment.currency)}
                </span>
              </div>
              <p className="text-brand-ink/70">
                {PAYMENT_METHOD_LABELS[target.payment.method]} · {target.payment.userEmail}
              </p>
              {target.payment.notes && (
                <p className="text-brand-ink/80">
                  <strong>Nota cliente:</strong> {target.payment.notes}
                </p>
              )}
              <div className="pt-1">
                <p className="mb-1 font-medium text-brand-forest">Comprobantes cargados:</p>
                <PaymentProofChips
                  paymentId={target.payment.id}
                  referenceCode={target.payment.referenceCode}
                  proofs={target.payment.proofs}
                  onPreview={setPreviewTarget}
                  onError={setErrorMsg}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Nota de verificación (opcional)</Label>
              <Input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={
                  target.approve
                    ? 'Ej: Confirmado en extracto Bancolombia'
                    : 'Ej: Comprobante ilegible o monto incompleto'
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={handleClose}>
                Cancelar
              </Button>
              <Button
                variant={target.approve ? 'default' : 'earth'}
                disabled={verifyMutation.isPending}
                onClick={() => verifyMutation.mutate()}
              >
                {verifyMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : target.approve ? (
                  <CheckCircle2 className="mr-1.5 h-4 w-4" />
                ) : (
                  <XCircle className="mr-1.5 h-4 w-4" />
                )}
                {target.approve ? 'Confirmar aprobación' : 'Confirmar rechazo'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </>
  );
}

export function AdminRowPaymentsCell({
  payments,
  canVerify,
  onPreview,
  onVerify,
  onError,
}: {
  payments: PaymentItem[];
  canVerify: boolean;
  onPreview: (target: ProofPreviewTarget) => void;
  onVerify: (target: { payment: PaymentItem; approve: boolean }) => void;
  onError?: (message: string) => void;
}) {
  if (payments.length === 0) {
    return <span className="text-[11px] text-brand-ink/45">Sin pagos registrados</span>;
  }

  return (
    <div className="space-y-1.5 text-xs">
      {payments.map((p) => (
        <div
          key={p.id}
          className="space-y-1 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[11px] font-semibold text-brand-forest">
              {p.referenceCode}
            </span>
            <Badge variant={PAYMENT_STATUS_VARIANTS[p.status]} className="text-[10px]">
              {PAYMENT_STATUS_LABELS[p.status]}
            </Badge>
            <span className="font-semibold text-brand-earth">
              {formatCurrencyCOP(p.amount, p.currency)}
            </span>
          </div>

          <PaymentProofChips
            paymentId={p.id}
            referenceCode={p.referenceCode}
            proofs={p.proofs}
            onPreview={onPreview}
            onError={onError}
          />

          {canVerify && (p.status === 'pendiente' || p.status === 'en_verificacion') && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              <Button
                size="sm"
                variant="outline"
                onClick={() => onVerify({ payment: p, approve: true })}
                className="h-6 px-2 text-[11px] text-emerald-800 hover:bg-emerald-50"
              >
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Aprobar pago
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onVerify({ payment: p, approve: false })}
                className="h-6 px-2 text-[11px] text-red-700 hover:bg-red-50"
              >
                <XCircle className="mr-1 h-3 w-3" />
                Rechazar
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
