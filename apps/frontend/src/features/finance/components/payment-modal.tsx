'use client';

import type { PaymentMethod } from '@suma-kaugsai/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { ApiClientError } from '@/services/api-client';
import { financeApi } from '../services/finance-api';

interface PaymentModalProps {
  open: boolean;
  onClose: () => void;
  targetType: 'reservation' | 'order' | 'cabin_booking';
  targetId: string;
  targetCode: string;
  targetTitle: string;
  totalAmount: number;
  balanceDue: number;
  currency: string;
  allowPartialPayment?: boolean;
  minDepositPercent?: number;
  onSuccess: () => void;
}

export function PaymentModal({
  open,
  onClose,
  targetType,
  targetId,
  targetCode,
  targetTitle,
  totalAmount,
  balanceDue,
  currency,
  allowPartialPayment = false,
  minDepositPercent = 100,
  onSuccess,
}: PaymentModalProps) {
  const queryClient = useQueryClient();
  const minDepositAmount = allowPartialPayment
    ? Math.min(balanceDue, Math.ceil((totalAmount * minDepositPercent) / 100))
    : balanceDue;

  const [method, setMethod] = useState<PaymentMethod>('transferencia_bancaria');
  const [amount, setAmount] = useState<number>(balanceDue);
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [doneRef, setDoneRef] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAmount(balanceDue);
    }
  }, [open, targetId, balanceDue]);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const payment = await financeApi.createPayment({
        ...(targetType === 'reservation'
          ? { reservationId: targetId }
          : targetType === 'cabin_booking'
            ? { cabinBookingId: targetId }
            : { orderId: targetId }),
        method,
        amount: Number(amount),
        notes: notes.trim() || undefined,
      });

      if (file) {
        return financeApi.uploadProof(payment.id, file);
      }

      return payment;
    },
    onSuccess: (payment) => {
      setErrorMsg(null);
      setUploadedFileName(file?.name ?? null);
      setDoneRef(payment.referenceCode);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] }),
        queryClient.invalidateQueries({ queryKey: ['my', 'orders'] }),
        queryClient.invalidateQueries({ queryKey: ['order', 'detail'] }),
      ]);
      onSuccess();
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'No fue posible registrar el pago. Intenta nuevamente.',
      );
    },
  });

  function handleClose() {
    setDoneRef(null);
    setUploadedFileName(null);
    setErrorMsg(null);
    setFile(null);
    setNotes('');
    setAmount(balanceDue);
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Registrar pago · ${targetCode}`}
      description={targetTitle}
      maxWidthClassName="max-w-lg"
    >
      {doneRef ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
            <p className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-5 w-5 text-emerald-700" />
              Pago registrado ({doneRef})
            </p>
            <p className="mt-1.5 text-xs leading-relaxed">
              {uploadedFileName
                ? `Tu comprobante (${uploadedFileName}) fue almacenado de forma privada y quedó visible en tu historial. El equipo administrativo lo verificará pronto para confirmar tu solicitud.`
                : 'Tu intención de pago quedó registrada en tu historial. Puedes adjuntar el comprobante desde allí o completar la pasarela cuando estés listo.'}
            </p>
          </div>
          <div className="flex justify-end">
            <Button onClick={handleClose}>Cerrar</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

          <div className="rounded-lg border border-brand-forest/15 bg-brand-sand/40 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-brand-ink/75">Total:</span>
              <span className="font-semibold text-brand-forest">
                {formatCurrencyCOP(totalAmount, currency)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-brand-ink/75">Saldo pendiente:</span>
              <span className="font-semibold text-brand-earth">
                {formatCurrencyCOP(balanceDue, currency)}
              </span>
            </div>
            {allowPartialPayment && minDepositAmount < balanceDue && (
              <p className="mt-1.5 text-[11px] text-brand-moss">
                Esta ceremonia permite abono parcial desde el {minDepositPercent}% (mínimo{' '}
                {formatCurrencyCOP(minDepositAmount, currency)}).
              </p>
            )}
          </div>

          <div className="space-y-1">
            <Label>Método de pago</Label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink"
            >
              <option value="transferencia_bancaria">Transferencia bancaria (Nequi / Bancolombia / PSE)</option>
              <option value="consignacion">Consignación bancaria</option>
              <option value="efectivo">Efectivo en Maloca</option>
              <option value="wompi">Wompi (Pasarela en línea)</option>
              <option value="mercado_pago">Mercado Pago</option>
              <option value="sandbox_mock">Pasarela Sandbox (Pruebas)</option>
            </select>
          </div>

          <div className="space-y-1">
            <Label>Monto a pagar ({currency})</Label>
            <Input
              type="number"
              min={minDepositAmount}
              max={balanceDue}
              disabled={!allowPartialPayment}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
            {allowPartialPayment && minDepositAmount < balanceDue && (
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAmount(minDepositAmount)}
                  className="rounded border border-brand-forest/20 px-2 py-0.5 text-[11px] text-brand-forest hover:bg-brand-sand"
                >
                  Anticipo {minDepositPercent}% ({formatCurrencyCOP(minDepositAmount, currency)})
                </button>
                <button
                  type="button"
                  onClick={() => setAmount(balanceDue)}
                  className="rounded border border-brand-forest/20 px-2 py-0.5 text-[11px] text-brand-forest hover:bg-brand-sand"
                >
                  Total ({formatCurrencyCOP(balanceDue, currency)})
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label>Comprobante de transferencia / consignación (PDF, JPG, PNG o WebP)</Label>
            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-md border border-dashed border-brand-forest/30 bg-white px-3 py-2.5 text-xs hover:bg-brand-sand/30">
              <span className="flex items-center gap-2 truncate text-brand-ink/80">
                <Upload className="h-4 w-4 shrink-0 text-brand-forest" />
                {file ? file.name : 'Seleccionar comprobante (opcional para pasarela, recomendado para transferencia)'}
              </span>
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="space-y-1">
            <Label>Referencia o nota (opcional)</Label>
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Transferencia Bancolombia #123456"
            />
          </div>

          <div className="flex items-start gap-2 rounded-md bg-brand-sand/40 p-2.5 text-[11px] text-brand-ink/75">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
            <span>
              Los comprobantes se validan por firma real de archivo y se guardan en almacenamiento
              privado accesible únicamente por ti y el equipo administrativo autorizado.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={handleClose}>
              Cancelar
            </Button>
            <Button disabled={submitMutation.isPending} onClick={() => submitMutation.mutate()}>
              {submitMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Registrar pago
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
