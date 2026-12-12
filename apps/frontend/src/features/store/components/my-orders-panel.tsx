'use client';

import type { OrderListItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Loader2, ShoppingBag, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import { ApiClientError } from '@/services/api-client';
import { storeApi } from '../services/store-api';
import {
  DELIVERY_METHOD_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_VARIANTS,
} from '../utils/store-labels';

export function MyOrdersPanel() {
  const queryClient = useQueryClient();
  const [payOrder, setPayOrder] = useState<OrderListItem | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const ordersQuery = useQuery({
    queryKey: ['my', 'orders'],
    queryFn: () => storeApi.listOrders({ page: 1, limit: 15 }),
  });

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

  const orders = ordersQuery.data?.items ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-brand-forest" />
          <div>
            <CardTitle className="text-2xl">Mis Pedidos de Tienda</CardTitle>
            <p className="text-xs text-brand-ink/65">
              Seguimiento de tus compras en la Tienda Cultural.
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
            return (
              <div
                key={order.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-earth">
                      {order.code}
                    </span>
                    <Badge variant={ORDER_STATUS_VARIANTS[order.status]}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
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

                <div className="flex flex-wrap items-center gap-2">
                  {canCancel && (
                    <Button
                      size="sm"
                      className="bg-brand-ochre text-brand-ink hover:bg-brand-earth hover:text-white"
                      onClick={() => setPayOrder(order)}
                    >
                      <CreditCard className="mr-1.5 h-4 w-4" />
                      Pagar / Comprobante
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
            );
          })
        )}
      </CardContent>

      {payOrder && (
        <PaymentModal
          open={Boolean(payOrder)}
          onClose={() => setPayOrder(null)}
          targetType="order"
          targetId={payOrder.id}
          targetCode={payOrder.code}
          targetTitle={`Pedido Tienda Cultural (${payOrder.itemsCount} artículos)`}
          totalAmount={payOrder.total}
          balanceDue={payOrder.total}
          currency={payOrder.currency}
          onSuccess={() => {
            setFeedback({
              type: 'success',
              message: `Pago registrado para pedido ${payOrder.code}.`,
            });
            void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
          }}
        />
      )}
    </Card>
  );
}
