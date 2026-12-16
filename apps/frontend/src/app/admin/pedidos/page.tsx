'use client';

import {
  ORDER_STATUSES,
  PERMISSIONS,
  VALID_ORDER_TRANSITIONS,
  type OrderListItem,
  type OrderStatus,
  type PaymentItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Loader2, Search, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  AdminRowPaymentsCell,
  QuickVerifyPaymentModal,
} from '@/features/finance/components/payment-records-box';
import {
  ProofPreviewModal,
  type ProofPreviewTarget,
} from '@/features/finance/components/proof-preview-modal';
import { financeApi } from '@/features/finance/services/finance-api';
import { OrderDetailModal } from '@/features/store/components/order-detail-modal';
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
  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const scopedStoreId = activeStoreId !== 'all' ? activeStoreId : undefined;
  const isGlobalOrdersAdmin = hasPermission(PERMISSIONS.ORDERS_UPDATE_STATUS);
  const canUpdateStatus =
    isGlobalOrdersAdmin || hasPermission(PERMISSIONS.ORDERS_UPDATE_STATUS_OWN_STORE);
  const canReadPayments = hasPermission(PERMISSIONS.PAYMENTS_READ);
  const canVerifyPayments = hasPermission(PERMISSIONS.PAYMENTS_VERIFY);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: PaymentItem;
    approve: boolean;
  } | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<OrderListItem | null>(null);
  const [detailOrder, setDetailOrder] = useState<{ id: string; code: string } | null>(null);
  const [nextStatus, setNextStatus] = useState<OrderStatus>('en_preparacion');
  const [carrier, setCarrier] = useState('');
  const [tracking, setTracking] = useState('');

  const ordersQuery = useQuery({
    queryKey: [
      'admin',
      'orders',
      { search, statusFilter, scopedStoreId, isGlobalOrdersAdmin, page, pageSize },
    ],
    queryFn: () =>
      storeApi.listOrders({
        page,
        limit: pageSize,
        search,
        status: statusFilter || undefined,
        storeId: scopedStoreId,
        scope: isGlobalOrdersAdmin ? 'all' : 'store',
      }),
  });

  const adminPaymentsQuery = useQuery({
    queryKey: ['admin', 'payments', 'for-orders'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100 }),
    enabled: canReadPayments,
  });

  const paymentsByOrder = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of adminPaymentsQuery.data?.items ?? []) {
      if (!p.orderId) continue;
      const list = map.get(p.orderId) ?? [];
      list.push(p);
      map.set(p.orderId, list);
    }
    return map;
  }, [adminPaymentsQuery.data]);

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

  function getAllowedTransitions(status: OrderStatus): OrderStatus[] {
    return VALID_ORDER_TRANSITIONS[status].filter((st) => isGlobalOrdersAdmin || st !== 'pagado');
  }

  function openStatusModal(order: OrderListItem) {
    const allowed = getAllowedTransitions(order.status);
    setSelectedOrder(order);
    setNextStatus(allowed[0] ?? order.status);
    setCarrier(order.shippingCarrier ?? '');
    setTracking(order.trackingNumber ?? '');
  }

  const orders = ordersQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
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
        <TableExportButton
          fileName="pedidos_tienda"
          sheetName="Pedidos"
          entityScope="store"
          fetchRows={async () => {
            const res = await storeApi.listOrders({
              page: 1,
              limit: 100,
              search,
              status: statusFilter || undefined,
              storeId: scopedStoreId,
              scope: isGlobalOrdersAdmin ? 'all' : 'store',
            });
            return res.items;
          }}
          columns={[
            { header: 'Código', value: (o) => o.code },
            { header: 'Grupo Checkout', value: (o) => o.checkoutGroupCode ?? '' },
            { header: 'Tienda', value: (o) => o.storeName ?? 'Tienda Oficial' },
            { header: 'Cliente', value: (o) => o.customerName },
            { header: 'Correo', value: (o) => o.customerEmail },
            { header: 'Entrega', value: (o) => DELIVERY_METHOD_LABELS[o.deliveryMethod] },
            { header: 'Transportadora', value: (o) => o.shippingCarrier ?? '' },
            { header: 'Guía', value: (o) => o.trackingNumber ?? '' },
            { header: 'Total (COP)', value: (o) => o.total },
            { header: 'Estado', value: (o) => ORDER_STATUS_LABELS[o.status] },
            { header: 'Fecha', value: (o) => new Date(o.createdAt).toLocaleString('es-CO') },
          ]}
        />
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="pb-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por código PED- o cliente..."
                className="pl-9"
              />
            </div>
            <div className="md:col-span-5">
              <SearchableSelect
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(1);
                }}
                placeholder="Todos los estados (9)"
                searchPlaceholder="Buscar estado..."
                options={[
                  { value: '', label: 'Todos los estados (9)' },
                  ...ORDER_STATUSES.map((st) => ({
                    value: st,
                    label: ORDER_STATUS_LABELS[st],
                  })),
                ]}
              />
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
                    <th className="py-3 pr-4">Tienda</th>
                    <th className="py-3 pr-4">Entrega</th>
                    <th className="py-3 pr-4">Total</th>
                    <th className="py-3 pr-4">Estado</th>
                    {canReadPayments && <th className="py-3 pr-4">Pagos y Comprobante</th>}
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {orders.map((order) => {
                    const allowedNext = getAllowedTransitions(order.status);
                    return (
                      <tr key={order.id}>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-mono text-xs font-semibold text-brand-earth">
                              {order.code}
                            </p>
                            {order.checkoutGroupCode && (
                              <span className="rounded bg-brand-sand px-1.5 py-0.5 font-mono text-[10px] text-brand-ink/70">
                                {order.checkoutGroupCode}
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-brand-forest">{order.customerName}</p>
                          <p className="text-xs text-brand-ink/60">{order.customerEmail}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-forest">
                          {order.storeName ?? 'Tienda Oficial'}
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
                        {canReadPayments && (
                          <td className="py-3 pr-4">
                            <AdminRowPaymentsCell
                              payments={paymentsByOrder.get(order.id) ?? []}
                              canVerify={canVerifyPayments}
                              onPreview={setPreviewTarget}
                              onVerify={setVerifyTarget}
                              onError={(message) => setFeedback({ type: 'error', message })}
                            />
                          </td>
                        )}
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDetailOrder({ id: order.id, code: order.code })}
                              className="gap-1.5 text-brand-forest hover:bg-brand-sand/60"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Ver detalle
                            </Button>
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
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={ordersQuery.data?.pagination.page ?? page}
            totalPages={ordersQuery.data?.pagination.totalPages ?? 1}
            totalItems={ordersQuery.data?.pagination.total ?? orders.length}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(next) => {
              setPageSize(next);
              setPage(1);
            }}
            itemLabel="pedidos"
          />
        </CardContent>
      </Card>

      <OrderDetailModal
        orderId={detailOrder?.id ?? null}
        orderCode={detailOrder?.code}
        onClose={() => setDetailOrder(null)}
        showInternalNotes
      />

      <Modal
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={`Actualizar pedido · ${selectedOrder?.code ?? ''}`}
        description="Solo se muestran las transiciones válidas según la máquina de 9 estados."
      >
        {selectedOrder && (
          <div className="space-y-4">
            {!isGlobalOrdersAdmin && (
              <Alert variant="info">
                Los pagos son verificados exclusivamente por Suma Kaugsai. Desde tu tienda puedes
                gestionar la preparación, despacho y entrega una vez el pago esté confirmado.
              </Alert>
            )}
            <div className="space-y-1">
              <Label>Nuevo estado</Label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                {getAllowedTransitions(selectedOrder.status).map((st) => (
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

      <QuickVerifyPaymentModal
        target={verifyTarget}
        onClose={() => setVerifyTarget(null)}
        onSuccess={(updated) =>
          setFeedback({
            type: 'success',
            message:
              updated.status === 'verificado'
                ? `Pago ${updated.referenceCode} verificado y pedido actualizado.`
                : `Pago ${updated.referenceCode} marcado como rechazado.`,
          })
        }
      />

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[PERMISSIONS.ORDERS_READ, PERMISSIONS.ORDERS_READ_OWN_STORE]}
    >
      <AdminOrdersContent />
    </AuthGuard>
  );
}
