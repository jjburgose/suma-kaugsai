'use client';

import {
  PERMISSIONS,
  type HealthScreeningDecryptedResponse,
  type PaymentItem,
  type ReservationListItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Calendar,
  CreditCard,
  Eye,
  FileCheck2,
  Loader2,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Modal } from '@/components/ui/modal';
import { QrCodeInline } from '@/components/ui/qr-code-card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { TargetPaymentsBox } from '@/features/finance/components/payment-records-box';
import { financeApi } from '@/features/finance/services/finance-api';
import { ApiClientError } from '@/services/api-client';
import { ceremoniesApi } from '../services/ceremonies-api';
import {
  formatCurrencyCOP,
  HEALTH_RISK_FLAG_LABELS,
  RESERVATION_STATUS_LABELS,
  RESERVATION_STATUS_VARIANTS,
} from '../utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import { HealthScreeningFormModal } from './health-screening-form-modal';

export function MyReservationsPanel({
  mode = 'all',
}: {
  mode?: 'all' | 'reservations' | 'notifications';
} = {}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const canListPayments = hasAnyPermission([
    PERMISSIONS.PAYMENTS_CREATE_OWN,
    PERMISSIONS.PAYMENTS_READ,
  ]);
  const [fillTarget, setFillTarget] = useState<ReservationListItem | null>(null);
  const [payTarget, setPayTarget] = useState<ReservationListItem | null>(null);
  const [viewedScreening, setViewedScreening] =
    useState<HealthScreeningDecryptedResponse | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const reservationsQuery = useQuery({
    queryKey: ['my', 'reservations'],
    queryFn: () => ceremoniesApi.listReservations({ page: 1, limit: 20, scope: 'mine' }),
  });

  const paymentsQuery = useQuery({
    queryKey: ['my', 'payments', 'mine'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100, scope: 'mine' }),
    enabled: canListPayments && (mode === 'all' || mode === 'reservations'),
  });

  const paymentsByReservation = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of paymentsQuery.data?.items ?? []) {
      if (!p.reservationId) continue;
      const list = map.get(p.reservationId) ?? [];
      list.push(p);
      map.set(p.reservationId, list);
    }
    return map;
  }, [paymentsQuery.data]);

  const notificationsQuery = useQuery({
    queryKey: ['my', 'notifications'],
    queryFn: () => ceremoniesApi.listOwnNotifications(),
  });

  const readScreeningMutation = useMutation({
    mutationFn: (reservationId: string) =>
      ceremoniesApi.readHealthScreeningByReservation(reservationId),
    onSuccess: (data) => {
      setFeedback(null);
      setViewedScreening(data);
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const revokeConsentMutation = useMutation({
    mutationFn: (screeningId: string) => ceremoniesApi.revokeHealthScreeningConsent(screeningId),
    onSuccess: (res) => {
      setViewedScreening(null);
      setFeedback({ type: 'success', message: res.message });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      ceremoniesApi.cancelReservation(id, { reason: 'Cancelada por el cliente desde Mi Cuenta' }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Reserva cancelada correctamente.' });
      void queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => ceremoniesApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['my', 'notifications'] });
    },
  });

  const reservations = reservationsQuery.data?.items ?? [];
  const notifications = notificationsQuery.data ?? [];

  const showReservations = mode === 'all' || mode === 'reservations';
  const showNotifications = mode === 'all' || mode === 'notifications';

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {showReservations && (
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-2xl">Mis Reservas y Tamizaje</CardTitle>
            <p className="text-xs text-brand-ink/65">
              Seguimiento en vivo del estado de tus solicitudes de ceremonias.
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link href="/ceremonias">Explorar ceremonias</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {reservationsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando tus reservas...
            </div>
          ) : reservations.length === 0 ? (
            <p className="py-6 text-sm text-brand-ink/70">
              Aún no tienes reservas registradas. Visita el calendario de ceremonias para solicitar
              tu participación.
            </p>
          ) : (
            <div className="space-y-3">
              {reservations.map((res) => {
                const canCancel = ![
                  'cancelada',
                  'rechazada',
                  'asistio',
                  'no_asistio',
                ].includes(res.status);
                const resPayments = paymentsByReservation.get(res.id) ?? [];
                const hasPaymentInReview = resPayments.some((p) => p.status === 'en_verificacion');
                const coveredAmount = resPayments
                  .filter((p) => p.status === 'verificado' || p.status === 'en_verificacion')
                  .reduce((sum, p) => sum + p.amount, 0);
                const hasUncoveredBalance = res.balanceDue > 0 && coveredAmount < res.amount - 0.01;
                return (
                  <div
                    key={res.id}
                    className="space-y-3 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-4"
                  >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-earth">
                          {res.code}
                        </span>
                        <Badge variant={RESERVATION_STATUS_VARIANTS[res.status]}>
                          {RESERVATION_STATUS_LABELS[res.status]}
                          {res.waitlistPosition ? ` #${res.waitlistPosition}` : ''}
                        </Badge>
                        {res.status === 'pendiente_pago' && hasPaymentInReview && (
                          <Badge variant="default">Pago en verificación</Badge>
                        )}
                      </div>
                      <p className="font-serif text-xl font-semibold text-brand-forest">
                        {res.ceremonyTitle}
                      </p>
                      <p className="flex items-center gap-1.5 text-xs text-brand-ink/70">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(res.ceremonyStartAt).toLocaleString('es-CO')} ·{' '}
                        {formatCurrencyCOP(res.amount, res.currency)}
                        {res.servicesAmount > 0
                          ? ` (incluye ${formatCurrencyCOP(res.servicesAmount, res.currency)} en servicios)`
                          : ''}
                      </p>
                      {(res.paidAmount > 0 || res.status === 'pendiente_pago') && (
                        <p className="text-xs font-medium text-brand-moss">
                          Pagado: {formatCurrencyCOP(res.paidAmount, res.currency)} · Saldo pendiente:{' '}
                          {formatCurrencyCOP(res.balanceDue, res.currency)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      {res.status === 'confirmada' && (
                        <QrCodeInline
                          value={`SUMA:RES:${res.code}`}
                          label="QR llegada Maloca"
                          displayCode={res.code}
                          size={96}
                        />
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        {(res.status === 'pendiente_pago' ||
                          (res.status === 'confirmada' && res.balanceDue > 0)) && (
                          <Button
                            size="sm"
                            variant={hasUncoveredBalance ? 'default' : 'outline'}
                            className={
                              hasUncoveredBalance
                                ? 'bg-brand-ochre text-brand-ink hover:bg-brand-earth hover:text-white'
                                : undefined
                            }
                            onClick={() => setPayTarget(res)}
                          >
                            <CreditCard className="mr-1.5 h-4 w-4" />
                            {!hasUncoveredBalance
                              ? 'Registrar otro pago'
                              : res.paidAmount > 0
                                ? 'Pagar saldo'
                                : 'Pagar / Comprobante'}
                          </Button>
                        )}
                        {!res.hasHealthScreening ? (
                          <Button size="sm" onClick={() => setFillTarget(res)}>
                            <FileCheck2 className="mr-1.5 h-4 w-4" />
                            Llenar tamizaje
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={readScreeningMutation.isPending}
                            onClick={() => readScreeningMutation.mutate(res.id)}
                          >
                            <Eye className="mr-1.5 h-4 w-4" />
                            Ver mi tamizaje
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={cancelMutation.isPending}
                            onClick={() => cancelMutation.mutate(res.id)}
                            className="text-red-700 hover:bg-red-50"
                          >
                            <XCircle className="mr-1 h-4 w-4" />
                            Cancelar
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                  <TargetPaymentsBox
                    payments={resPayments}
                    currency={res.currency}
                  />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {showNotifications && (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-brand-forest" />
            <CardTitle className="text-xl">Notificaciones recientes</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 ? (
            <p className="text-sm text-brand-ink/65">No tienes notificaciones recientes.</p>
          ) : (
            <div className="space-y-2.5">
              {notifications.slice(0, 20).map((n) => (
                <div
                  key={n.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-brand-forest/10 bg-white p-3 text-xs transition-colors hover:bg-brand-sand/25"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (n.status !== 'leida') {
                        markReadMutation.mutate(n.id);
                      }
                      if (n.actionUrl) {
                        router.push(n.actionUrl);
                      }
                    }}
                    className="flex-1 space-y-1 text-left"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant={n.status === 'leida' ? 'muted' : 'ochre'}>
                        {n.channel}
                      </Badge>
                      <span className="font-medium text-brand-forest hover:underline">
                        {n.subject ?? n.eventType}
                      </span>
                    </div>
                    <p className="text-brand-ink/75">{n.bodyRendered}</p>
                  </button>
                  {n.status !== 'leida' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => markReadMutation.mutate(n.id)}
                    >
                      Leída
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {fillTarget && (
        <HealthScreeningFormModal
          open={Boolean(fillTarget)}
          onClose={() => setFillTarget(null)}
          reservationId={fillTarget.id}
          reservationCode={fillTarget.code}
          onSuccess={() => {
            setFeedback({
              type: 'success',
              message: 'Tu tamizaje confidencial fue cifrado y guardado correctamente.',
            });
            void queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] });
          }}
        />
      )}

      {payTarget && (
        <PaymentModal
          open={Boolean(payTarget)}
          onClose={() => setPayTarget(null)}
          targetType="reservation"
          targetId={payTarget.id}
          targetCode={payTarget.code}
          targetTitle={payTarget.ceremonyTitle}
          totalAmount={payTarget.amount}
          balanceDue={payTarget.balanceDue}
          currency={payTarget.currency}
          allowPartialPayment={payTarget.allowPartialPayment}
          minDepositPercent={payTarget.minDepositPercent}
          onSuccess={() => {
            setFeedback({
              type: 'success',
              message: 'Pago registrado. Nuestro equipo verificará tu comprobante pronto.',
            });
            void queryClient.invalidateQueries({ queryKey: ['my', 'reservations'] });
          }}
        />
      )}

      <Modal
        open={Boolean(viewedScreening)}
        onClose={() => setViewedScreening(null)}
        title="Mi Tamizaje Confidencial"
        description="Descifrado temporalmente en memoria (sin caché). Este acceso quedó registrado en auditoría."
        maxWidthClassName="max-w-xl"
      >
        {viewedScreening && (
          <div className="space-y-4 text-sm">
            <Alert variant="info">
              <p className="text-xs">{viewedScreening.nonMedicalNotice}</p>
            </Alert>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="default">
                Indicador: {HEALTH_RISK_FLAG_LABELS[viewedScreening.riskFlag]}
              </Badge>
              <Badge variant="muted">Consentimiento v{viewedScreening.consentVersion}</Badge>
            </div>

            {viewedScreening.purgedAt || !viewedScreening.payload ? (
              <Alert variant="info">
                El contenido médico fue purgado criptográficamente el{' '}
                {viewedScreening.purgedAt
                  ? new Date(viewedScreening.purgedAt).toLocaleString('es-CO')
                  : 'N/A'}{' '}
                tras la revocación del consentimiento.
              </Alert>
            ) : (
              <div className="space-y-2.5 rounded-lg border border-brand-forest/15 bg-white p-4 text-xs">
                <p>
                  <strong>Antecedentes:</strong> {viewedScreening.payload.medicalHistory}
                </p>
                <p>
                  <strong>Alergias:</strong> {viewedScreening.payload.allergies}
                </p>
                <p>
                  <strong>Medicamentos:</strong> {viewedScreening.payload.medications}
                </p>
                <p>
                  <strong>Condiciones:</strong> {viewedScreening.payload.conditions}
                </p>
                <p>
                  <strong>Factores de seguridad:</strong> {viewedScreening.payload.safetyFactors}
                </p>
                <p>
                  <strong>Contacto de emergencia:</strong>{' '}
                  {viewedScreening.payload.emergencyContactName} (
                  {viewedScreening.payload.emergencyContactPhone})
                </p>
                {viewedScreening.payload.voluntaryNotes && (
                  <p>
                    <strong>Notas voluntarias:</strong> {viewedScreening.payload.voluntaryNotes}
                  </p>
                )}
              </div>
            )}

            {!viewedScreening.purgedAt && (
              <div className="flex items-center justify-between border-t border-brand-forest/10 pt-4">
                <p className="flex items-center gap-1.5 text-xs text-brand-ink/70">
                  <ShieldAlert className="h-4 w-4 text-brand-earth" />
                  Derecho Habeas Data (Ley 1581)
                </p>
                <Button
                  size="sm"
                  variant="earth"
                  disabled={revokeConsentMutation.isPending}
                  onClick={() => revokeConsentMutation.mutate(viewedScreening.id)}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" />
                  Revocar consentimiento y purgar
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
