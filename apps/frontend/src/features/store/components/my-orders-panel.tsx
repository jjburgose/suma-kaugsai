'use client';

import {
  PERMISSIONS,
  type EligibleProductReviewItem,
  type OrderListItem,
  type PaymentItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Eye, Loader2, ShoppingBag, Star, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { QrCodeInline } from '@/components/ui/qr-code-card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import { TargetPaymentsBox } from '@/features/finance/components/payment-records-box';
import { financeApi } from '@/features/finance/services/finance-api';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { ApiClientError } from '@/services/api-client';
import { storeApi } from '../services/store-api';
import { OrderDetailModal } from './order-detail-modal';
import {
  DELIVERY_METHOD_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_VARIANTS,
} from '../utils/store-labels';

export function MyOrdersPanel() {
  const queryClient = useQueryClient();
  const hasAnyPermission = useAuthStore((s) => s.hasAnyPermission);
  const canListPayments = hasAnyPermission([
    PERMISSIONS.PAYMENTS_CREATE_OWN,
    PERMISSIONS.PAYMENTS_READ,
  ]);
  const [payOrder, setPayOrder] = useState<OrderListItem | null>(null);
  const [detailOrder, setDetailOrder] = useState<{ id: string; code: string } | null>(null);
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<EligibleProductReviewItem | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const ordersQuery = useQuery({
    queryKey: ['my', 'orders'],
    queryFn: () => storeApi.listOrders({ page: 1, limit: 15, scope: 'mine' }),
  });

  const eligibleReviewsQuery = useQuery({
    queryKey: ['my', 'eligible-product-reviews'],
    queryFn: () => reviewsApi.listMyEligibleProducts(),
  });

  const paymentsQuery = useQuery({
    queryKey: ['my', 'payments', 'mine'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100, scope: 'mine' }),
    enabled: canListPayments,
  });

  const paymentsByOrder = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of paymentsQuery.data?.items ?? []) {
      if (!p.orderId) continue;
      const list = map.get(p.orderId) ?? [];
      list.push(p);
      map.set(p.orderId, list);
    }
    return map;
  }, [paymentsQuery.data]);

  const eligibleByOrder = useMemo(() => {
    const map = new Map<string, EligibleProductReviewItem[]>();
    for (const item of eligibleReviewsQuery.data ?? []) {
      const list = map.get(item.orderId) ?? [];
      list.push(item);
      map.set(item.orderId, list);
    }
    return map;
  }, [eligibleReviewsQuery.data]);

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      storeApi.cancelOrder(id, { reason: 'Cancelado por el cliente desde Mi Cuenta' }),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Pedido ${updated.code} cancelado y stock revertido automáticamente.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!selectedItem) throw new Error('Selecciona un producto');
      return reviewsApi.createProductReview(selectedItem.productId, {
        orderId: selectedItem.orderId,
        rating,
        comment: comment.trim(),
      });
    },
    onSuccess: (res) => {
      setFeedback({
        type: res.publishedImmediately ? 'success' : 'info',
        message: res.message,
      });
      setSelectedItem(null);
      setRating(5);
      setComment('');
      void queryClient.invalidateQueries({ queryKey: ['my', 'eligible-product-reviews'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const orders = ordersQuery.data?.items ?? [];
  const modalItems = reviewOrderId ? (eligibleByOrder.get(reviewOrderId) ?? []) : [];

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-brand-forest" />
          <div>
            <CardTitle className="text-2xl">Mis Pedidos de Tienda</CardTitle>
            <p className="text-xs text-brand-ink/65">
              Seguimiento de tus compras y calificaciones verificadas en la Tienda Artesanal.
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/tienda">Ir a la tienda</Link>
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        {ordersQuery.isLoading ? (
          <div className="flex items-center gap-2 py-4 text-sm text-brand-forest">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando pedidos...
          </div>
        ) : orders.length === 0 ? (
          <p className="py-4 text-sm text-brand-ink/70">Aún no has realizado pedidos en la tienda.</p>
        ) : (
          orders.map((order) => {
            const canCancel = order.status === 'pendiente' || order.status === 'pendiente_pago';
            const reviewItems = eligibleByOrder.get(order.id) ?? [];
            const pendingReviewsCount = reviewItems.filter((i) => !i.existingReview).length;
            const orderPayments = paymentsByOrder.get(order.id) ?? [];
            const hasPaymentInReview = orderPayments.some((p) => p.status === 'en_verificacion');
            const coveredAmount = orderPayments
              .filter((p) => p.status === 'verificado' || p.status === 'en_verificacion')
              .reduce((sum, p) => sum + p.amount, 0);
            const hasUncoveredBalance = coveredAmount < order.total - 0.01;

            return (
              <div
                key={order.id}
                className="space-y-3 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-4"
              >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-earth">
                      {order.code}
                    </span>
                    <Badge variant={ORDER_STATUS_VARIANTS[order.status]}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
                    {canCancel && hasPaymentInReview && (
                      <Badge variant="default">Pago en verificación</Badge>
                    )}
                    {order.storeName && (
                      <span className="text-xs text-brand-ink/65">· {order.storeName}</span>
                    )}
                    {order.checkoutGroupCode && (
                      <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-brand-ink/60">
                        {order.checkoutGroupCode}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-brand-forest">
                    {formatCurrencyCOP(order.total, order.currency)} ·{' '}
                    {DELIVERY_METHOD_LABELS[order.deliveryMethod]}
                  </p>
                  <p className="text-xs text-brand-ink/65">
                    {new Date(order.createdAt).toLocaleString('es-CO')}
                    {order.trackingNumber
                      ? ` · Guía: ${order.shippingCarrier ?? ''} ${order.trackingNumber}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {order.deliveryMethod === 'recogida_maloca' &&
                    ['pagado', 'en_preparacion', 'listo_para_recoger'].includes(order.status) && (
                      <QrCodeInline
                        value={`SUMA:ORD:${order.code}`}
                        label="QR Recogida Maloca"
                        displayCode={order.code}
                        size={96}
                      />
                    )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDetailOrder({ id: order.id, code: order.code })}
                    >
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Ver detalle
                    </Button>
                    {reviewItems.length > 0 && (
                      <Button
                        size="sm"
                        variant={pendingReviewsCount > 0 ? 'default' : 'outline'}
                        onClick={() => {
                          setReviewOrderId(order.id);
                          const firstPending = reviewItems.find((i) => !i.existingReview) ?? null;
                          setSelectedItem(firstPending);
                          setRating(5);
                          setComment('');
                        }}
                      >
                        <Star className="mr-1.5 h-3.5 w-3.5" />
                        {pendingReviewsCount > 0
                          ? `Calificar (${pendingReviewsCount})`
                          : 'Ver calificaciones'}
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        size="sm"
                        variant={hasUncoveredBalance ? 'default' : 'outline'}
                        className={
                          hasUncoveredBalance
                            ? 'bg-brand-ochre text-brand-ink hover:bg-brand-earth hover:text-white'
                            : undefined
                        }
                        onClick={() => setPayOrder(order)}
                      >
                        <CreditCard className="mr-1.5 h-4 w-4" />
                        {hasUncoveredBalance ? 'Pagar / Comprobante' : 'Registrar otro pago'}
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(order.id)}
                        className="text-red-700 hover:bg-red-50"
                      >
                        <XCircle className="mr-1 h-4 w-4" />
                        Cancelar pedido
                      </Button>
                    )}
                  </div>
                </div>
              </div>
              <TargetPaymentsBox
                payments={orderPayments}
                currency={order.currency}
              />
              </div>
            );
          })
        )}
      </CardContent>

      <OrderDetailModal
        orderId={detailOrder?.id ?? null}
        orderCode={detailOrder?.code}
        onClose={() => setDetailOrder(null)}
        scope="mine"
      />

      {payOrder && (
        <PaymentModal
          open={Boolean(payOrder)}
          onClose={() => setPayOrder(null)}
          targetType="order"
          targetId={payOrder.id}
          targetCode={payOrder.code}
          targetTitle={`Pedido Tienda Artesanal (${payOrder.itemsCount} artículos)`}
          totalAmount={payOrder.total}
          balanceDue={payOrder.total}
          currency={payOrder.currency}
          onSuccess={() => {
            setFeedback({
              type: 'success',
              message: `Pago registrado para pedido ${payOrder.code}.`,
            });
            void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
            void queryClient.invalidateQueries({ queryKey: ['my', 'eligible-product-reviews'] });
          }}
        />
      )}

      {reviewOrderId && (
        <Modal
          open={Boolean(reviewOrderId)}
          onClose={() => {
            setReviewOrderId(null);
            setSelectedItem(null);
          }}
          title="Calificar productos de tu pedido"
        >
          <div className="space-y-4">
            <div className="space-y-2">
              {modalItems.map((item) => {
                const isSelected =
                  selectedItem?.productId === item.productId &&
                  selectedItem?.orderId === item.orderId;
                return (
                  <div
                    key={`${item.orderId}-${item.productId}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 ${
                      isSelected ? 'border-brand-forest bg-brand-sand/30' : 'border-brand-forest/15'
                    }`}
                  >
                    <div>
                      <Link
                        href={`/tienda/${item.productSlug}`}
                        className="font-medium text-brand-forest hover:underline"
                      >
                        {item.productName}
                      </Link>
                      {item.existingReview && (
                        <p className="text-xs text-brand-ink/70">
                          Tu calificación: {item.existingReview.rating}/5 ★ ·{' '}
                          {item.existingReview.moderationStatus === 'aprobada'
                            ? 'Publicada'
                            : item.existingReview.moderationStatus === 'pendiente_revision'
                              ? 'Pendiente de revisión'
                              : item.existingReview.moderationStatus}
                        </p>
                      )}
                    </div>
                    {!item.existingReview ? (
                      <Button
                        size="sm"
                        variant={isSelected ? 'default' : 'outline'}
                        onClick={() => {
                          setSelectedItem(item);
                          setRating(5);
                          setComment('');
                        }}
                      >
                        Calificar
                      </Button>
                    ) : (
                      <Badge
                        variant={
                          item.existingReview.moderationStatus === 'aprobada'
                            ? 'success'
                            : 'ochre'
                        }
                      >
                        Enviada
                      </Badge>
                    )}
                  </div>
                );
              })}
            </div>

            {selectedItem && !selectedItem.existingReview && (
              <form
                className="space-y-3 border-t border-brand-forest/10 pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (comment.trim().length < 5) {
                    setFeedback({
                      type: 'error',
                      message: 'Escribe un comentario de al menos 5 caracteres.',
                    });
                    return;
                  }
                  reviewMutation.mutate();
                }}
              >
                <p className="text-sm font-semibold text-brand-forest">
                  Calificando: {selectedItem.productName}
                </p>
                <div className="space-y-1">
                  <Label>Estrellas (1–5)</Label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            n <= rating ? 'fill-yellow-400 text-yellow-500' : 'text-brand-ink/25'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-sm font-semibold text-brand-forest">{rating}/5</span>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Tu comentario</Label>
                  <textarea
                    rows={3}
                    required
                    minLength={5}
                    maxLength={2000}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="¿Cómo te pareció el producto?"
                    className="w-full rounded-xl border border-brand-forest/20 px-3 py-2 text-sm focus:border-brand-forest focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setSelectedItem(null)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={reviewMutation.isPending}>
                    {reviewMutation.isPending && (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    )}
                    Enviar calificación
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}
    </Card>
  );
}
