'use client';

import { PERMISSIONS, type CabinBookingItem, type PaymentItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import { TargetPaymentsBox } from '@/features/finance/components/payment-records-box';
import { financeApi } from '@/features/finance/services/finance-api';
import {
  CABIN_BOOKING_STATUS_LABELS,
  CABIN_BOOKING_STATUS_VARIANTS,
} from '@/features/finance/utils/finance-labels';
import { ApiClientError } from '@/services/api-client';
import { cabinsApi } from '../services/cabins-api';

export function MyCabinBookingsPanel() {
  const queryClient = useQueryClient();
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const canListPayments = hasAnyPermission([
    PERMISSIONS.PAYMENTS_CREATE_OWN,
    PERMISSIONS.PAYMENTS_READ,
  ]);
  const [payingBooking, setPayingBooking] = useState<CabinBookingItem | null>(null);
  const [reviewBooking, setReviewBooking] = useState<CabinBookingItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const bookingsQuery = useQuery({
    queryKey: ['my', 'cabin-bookings'],
    queryFn: () => cabinsApi.listBookings('mine'),
  });

  const paymentsQuery = useQuery({
    queryKey: ['my', 'payments', 'mine'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100, scope: 'mine' }),
    enabled: canListPayments,
  });

  const paymentsByBooking = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of paymentsQuery.data?.items ?? []) {
      if (!p.cabinBookingId) continue;
      const list = map.get(p.cabinBookingId) ?? [];
      list.push(p);
      map.set(p.cabinBookingId, list);
    }
    return map;
  }, [paymentsQuery.data]);

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cabinsApi.cancelBooking(id, 'Cancelada por el huésped'),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Reserva de cabaña cancelada.' });
      void queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'No fue posible cancelar la reserva.',
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!reviewBooking) throw new Error('Sin reserva seleccionada');
      return cabinsApi.createReview(reviewBooking.cabinId, {
        bookingId: reviewBooking.id,
        rating,
        comment: comment.trim() || 'Excelente estadía.',
      });
    },
    onSuccess: (created) => {
      setReviewBooking(null);
      setRating(5);
      setComment('');
      setFeedback({
        type: 'success',
        message:
          created.message ||
          '¡Gracias! Tu calificación verificada fue registrada correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : 'No fue posible guardar tu reseña.',
      });
    },
  });

  const bookings = bookingsQuery.data ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          <BedDouble className="h-5 w-5 text-brand-forest" />
          Mis reservas de cabañas ({bookings.length})
        </CardTitle>
        <Button asChild variant="outline" size="sm">
          <Link href="/cabanas">Explorar cabañas</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {feedback && (
          <Alert variant={feedback.type === 'success' ? 'success' : 'error'}>
            {feedback.message}
          </Alert>
        )}

        {bookingsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-brand-forest">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando tus reservas de cabañas...
          </div>
        ) : bookings.length === 0 ? (
          <p className="text-sm text-brand-ink/70">
            Aún no has reservado ninguna cabaña. Explora nuestro catálogo de alojamientos rurales y
            espacios de descanso.
          </p>
        ) : (
          <div className="space-y-4">
            {bookings.map((b) => {
              const bookingPayments = paymentsByBooking.get(b.id) ?? [];
              const hasPaymentInReview = bookingPayments.some(
                (p) => p.status === 'en_verificacion',
              );
              const coveredAmount = bookingPayments
                .filter((p) => p.status === 'verificado' || p.status === 'en_verificacion')
                .reduce((sum, p) => sum + p.amount, 0);
              const hasUncoveredBalance = b.balanceDue > 0 && coveredAmount < b.totalAmount - 0.01;
              const isConfirmedStatus = b.status === 'confirmada' || b.status === 'completada';

              return (
              <div
                key={b.id}
                className="rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-brand-forest">
                        {b.code}
                      </span>
                      <Badge variant={CABIN_BOOKING_STATUS_VARIANTS[b.status]}>
                        {CABIN_BOOKING_STATUS_LABELS[b.status]}
                      </Badge>
                      {b.status === 'pendiente_pago' && hasPaymentInReview && (
                        <Badge variant="default">Pago en verificación</Badge>
                      )}
                    </div>
                    <Link
                      href={`/cabanas/${b.cabinSlug}`}
                      className="mt-1 block font-serif text-lg font-semibold text-brand-forest hover:underline"
                    >
                      {b.cabinName}
                    </Link>
                    <p className="text-xs text-brand-ink/70">
                      {b.cabinCity} · Administrado por {b.hostName}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-semibold text-brand-forest">
                      {formatCurrencyCOP(b.totalAmount, b.currency)}
                    </p>
                    <p className="text-xs text-brand-ink/65">
                      {b.checkIn.slice(0, 10)} → {b.checkOut.slice(0, 10)} ({b.nights} noche
                      {b.nights === 1 ? '' : 's'})
                    </p>
                  </div>
                </div>

                {/* Bloque de privacidad: oculto para huésped antes del pago, revelado al confirmar */}
                {b.privateAccessDetails ? (
                  <div
                    className={
                      isConfirmedStatus
                        ? 'rounded-lg border border-emerald-200 bg-emerald-50/90 p-3 text-xs text-emerald-950 space-y-1.5'
                        : 'rounded-lg border border-brand-ochre/30 bg-brand-sand/50 p-3 text-xs text-brand-ink space-y-1.5'
                    }
                  >
                    <p
                      className={
                        isConfirmedStatus
                          ? 'flex items-center gap-1.5 font-semibold text-emerald-900'
                          : 'flex items-center gap-1.5 font-semibold text-brand-earth'
                      }
                    >
                      <ShieldCheck
                        className={
                          isConfirmedStatus
                            ? 'h-4 w-4 text-emerald-700'
                            : 'h-4 w-4 text-brand-earth'
                        }
                      />
                      {isConfirmedStatus
                        ? 'Pago confirmado — Datos exactos de llegada y contacto del anfitrión'
                        : 'Vista de anfitrión / administrador — Datos de llegada (pago aún pendiente de verificación)'}
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span>
                        <strong>Dirección exacta:</strong> {b.privateAccessDetails.exactAddress}
                      </span>
                    </p>
                    {b.privateAccessDetails.arrivalInstructions && (
                      <p className="pl-5 opacity-90">
                        <strong>Indicaciones:</strong> {b.privateAccessDetails.arrivalInstructions}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-4 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-emerald-700" />
                        {b.privateAccessDetails.hostContactPhone}
                      </span>
                      {b.privateAccessDetails.hostContactWhatsapp && (
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-700" />
                          WhatsApp: {b.privateAccessDetails.hostContactWhatsapp}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5 text-emerald-700" />
                        {b.privateAccessDetails.hostContactEmail}
                      </span>
                    </div>
                  </div>
                ) : b.status === 'pendiente_pago' ? (
                  <p className="flex items-center gap-1.5 rounded-lg bg-brand-sand/50 px-3 py-2 text-xs text-brand-ink/75">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                    La dirección exacta y el contacto directo de {b.hostName} se revelarán
                    automáticamente aquí una vez se confirme tu pago.
                  </p>
                ) : null}

                <TargetPaymentsBox
                  payments={bookingPayments}
                  currency={b.currency}
                />

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {b.status === 'pendiente_pago' && (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-700 hover:bg-red-50"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(b.id)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        variant={hasUncoveredBalance ? 'default' : 'outline'}
                        onClick={() => setPayingBooking(b)}
                      >
                        <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                        {hasUncoveredBalance
                          ? 'Pagar / Subir comprobante'
                          : 'Registrar otro pago'}
                      </Button>
                    </>
                  )}
                  {(b.status === 'confirmada' || b.status === 'completada') && !b.hasReview && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRating(5);
                        setComment('');
                        setReviewBooking(b);
                      }}
                    >
                      <Star className="mr-1.5 h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                      Calificar cabaña
                    </Button>
                  )}
                  {b.hasReview && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-moss">
                      <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                      Reseña publicada
                    </span>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {payingBooking && (
        <PaymentModal
          open={Boolean(payingBooking)}
          onClose={() => setPayingBooking(null)}
          targetType="cabin_booking"
          targetId={payingBooking.id}
          targetCode={payingBooking.code}
          targetTitle={`${payingBooking.cabinName} (${payingBooking.nights} noches)`}
          totalAmount={payingBooking.totalAmount}
          balanceDue={payingBooking.totalAmount}
          currency={payingBooking.currency}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['my', 'cabin-bookings'] });
          }}
        />
      )}

      <Modal
        open={Boolean(reviewBooking)}
        onClose={() => setReviewBooking(null)}
        title={`Calificar: ${reviewBooking?.cabinName ?? ''}`}
        description="Tu reseña verificada ayuda a otros viajeros a elegir su estadía."
        maxWidthClassName="max-w-md"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Calificación (1 a 5 estrellas)</Label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="rounded-md p-1 transition-transform hover:scale-110"
                  aria-label={`${star} estrellas`}
                >
                  <Star
                    className={`h-7 w-7 ${
                      star <= rating
                        ? 'fill-yellow-400 text-yellow-500'
                        : 'text-brand-forest/25'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-brand-forest">{rating} / 5</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Tu experiencia (opcional)</Label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Cuéntanos sobre la limpieza, tranquilidad, comodidades y atención..."
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReviewBooking(null)}>
              Cancelar
            </Button>
            <Button disabled={reviewMutation.isPending} onClick={() => reviewMutation.mutate()}>
              {reviewMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Publicar calificación
            </Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}
