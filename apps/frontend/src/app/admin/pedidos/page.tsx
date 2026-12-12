'use client';

import {
  ORDER_STATUSES,
  PERMISSIONS,
  VALID_ORDER_TRANSITIONS,
  type OrderListItem,
  type OrderStatus,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search, Truck } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storeApi } from '@/features/store/services/store-api';
import {
  DELIVERY_METHOD_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_VARIANTS,
} from '@/features/store/utils/store-labels';
import { ApiClientError } from '@/services/api-client';

function AdminOrdersContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canUpdateStatus = hasPermission(PERMISSIONS.ORDERS_UPDATE_STATUS);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [selectedOrder, setSelectedOrder] = useState<OrderListItem | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('pagado');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['admin', 'orders', { search, statusFilter }],
    queryFn: () =>
      storeApi.listOrders({
        page: 1,
        limit: 25,
        search,
        status: statusFilter || undefined,
      }),
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!selectedOrder) throw new Error('Sin pedido seleccionado');
      return storeApi.updateOrderStatus(selectedOrder.id, {
        status: nextStatus,
        shippingCarrier: carrier,
        trackingNumber: tracking,
      });
    },
    onSuccess: (updated) => {
      setSelectedOrder(null);
      setFeedback({
        type: 'success',
        message: `Pedido ${updated.code} actualizado a ${ORDER_STATUS_LABELS[updated.status]}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openStatusModal(order: OrderListItem) {
    const allowed = VALID_ORDER_TRANSITIONS[order.status];
    setSelectedOrder(order);
    setNextStatus(allowed[0] ?? order.status);
    setCarrier(order.shippingCarrier ?? '');
    setTracking(order.trackingNumber ?? '');
  }

  const orders = ordersQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
          Operación Comercial
        </p>
        <h1 className="font-serif text-4xl font-semibold text-brand-forest">Pedidos</h1>
        <p className="mt-1 text-sm text-brand-ink/70">
          Gestión de pedidos en 9 estados, alistamiento, guías de envío y reversión automática de
          stock en cancelaciones.
        </p>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="pb-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por código PED- o cliente..."
                className="pl-9"
              />
            </div>
            <div className="md:col-span-5">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="">Todos los estados (9)</option>
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {ordersQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando pedidos...
            </div>
          ) : orders.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              No se encontraron pedidos con estos filtros.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Código / Cliente</th>
                    <th className="py-3 pr-4">Entrega</th>
                    <th className="py-3 pr-4">Total</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {orders.map((order) => {
                    const allowedNext = VALID_ORDER_TRANSITIONS[order.status];
                    return (
                      <tr key={order.id}>
                        <td className="py-3 pr-4">
                          <p className="font-mono text-xs font-semibold text-brand-earth">
                            {order.code}
                          </p>
                          <p className="font-medium text-brand-forest">{order.customerName}</p>
                          <p className="text-xs text-brand-ink/60">{order.customerEmail}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">
                          <p>{DELIVERY_METHOD_LABELS[order.deliveryMethod]}</p>
                          {order.trackingNumber && (
                            <p className="font-mono text-[11px] text-brand-ink/55">
                              {order.shippingCarrier}: {order.trackingNumber}
                            </p>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                          {formatCurrencyCOP(order.total, order.currency)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={ORDER_STATUS_VARIANTS[order.status]}>
                            {ORDER_STATUS_LABELS[order.status]}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          {canUpdateStatus && allowedNext.length > 0 && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openStatusModal(order)}
                              className="gap-1.5"
                            >
                              <Truck className="h-3.5 w-3.5" />
                              Gestionar
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Actualizar pedido · ${selectedOrder?.code ?? ''}`}
        description="Solo se muestran las transiciones válidas según la máquina de 9 estados."
      >
        {selectedOrder && (
          <div className="space-y-4">
            <div className="space-y-1">
              <Label>Nuevo estado</Label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                {VALID_ORDER_TRANSITIONS[selectedOrder.status].map((st) => (
                  <option key={st} value={st}>
                    {ORDER_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            {nextStatus === 'enviado' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Transportadora</Label>
                  <Input
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    placeholder="Ej: Servientrega / Coordinadora"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Número de guía</Label>
                  <Input
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    placeholder="Ej: 984120312"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedOrder(null)}>
                Cancelar
              </Button>
              <Button disabled={updateMutation.isPending} onClick={() => updateMutation.mutate()}>
                {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar transición
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.ORDERS_READ}>
      <AdminOrdersContent />
    </AuthGuard>
  );
}
