'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar,
  FileText,
  Loader2,
  MapPin,
  Package,
  Store,
  Truck,
  User,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { TargetPaymentsBox } from '@/features/finance/components/payment-records-box';
import { financeApi } from '@/features/finance/services/finance-api';
import { ApiClientError } from '@/services/api-client';
import { storeApi } from '../services/store-api';
import {
  DELIVERY_METHOD_LABELS,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_VARIANTS,
} from '../utils/store-labels';

interface OrderDetailModalProps {
  orderId: string | null;
  orderCode?: string;
  onClose: () => void;
  showInternalNotes?: boolean;
  scope?: 'mine';
}

function formatDateTime(value: string | null | undefined): string | null {
  if (!value) return null;
  return new Date(value).toLocaleString('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function OrderDetailModal({
  orderId,
  orderCode,
  onClose,
  showInternalNotes = false,
  scope,
}: OrderDetailModalProps) {
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canReadPayments =
    scope === 'mine'
      ? hasPermission(PERMISSIONS.PAYMENTS_CREATE_OWN) || hasPermission(PERMISSIONS.PAYMENTS_READ)
      : hasPermission(PERMISSIONS.PAYMENTS_READ);

  const detailQuery = useQuery({
    queryKey: ['order', 'detail', orderId, scope ?? 'default'],
    queryFn: () => storeApi.getOrder(orderId!, scope),
    enabled: Boolean(orderId),
  });

  const orderPaymentsQuery = useQuery({
    queryKey: ['order', 'payments', orderId, scope ?? 'default'],
    queryFn: () =>
      financeApi.listPayments({
        page: 1,
        limit: 50,
        orderId: orderId!,
        scope: scope === 'mine' ? 'mine' : 'all',
      }),
    enabled: Boolean(orderId) && canReadPayments,
  });

  const order = detailQuery.data;
  const orderPayments = orderPaymentsQuery.data?.items ?? [];

  const milestones = order
    ? ([
        { label: 'Creado', date: formatDateTime(order.createdAt) },
        { label: 'Pagado', date: formatDateTime(order.paidAt) },
        { label: 'Enviado', date: formatDateTime(order.shippedAt) },
        { label: 'Entregado', date: formatDateTime(order.deliveredAt) },
        { label: 'Cancelado', date: formatDateTime(order.cancelledAt) },
      ].filter((m): m is { label: string; date: string } => Boolean(m.date)))
    : [];

  return (
    <Modal
      open={Boolean(orderId)}
      onClose={onClose}
      title={`Detalle del pedido · ${order?.code ?? orderCode ?? ''}`}
      description={
        order?.storeName
          ? `Tienda artesanal: ${order.storeName}`
          : 'Resumen completo de productos, entrega y valores del pedido.'
      }
      maxWidthClassName="max-w-2xl"
    >
      {detailQuery.isLoading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-brand-forest">
          <Loader2 className="h-5 w-5 animate-spin" />
          Cargando detalle del pedido...
        </div>
      ) : detailQuery.error ? (
        <Alert variant="error">
          {detailQuery.error instanceof ApiClientError
            ? detailQuery.error.message
            : 'No fue posible consultar el detalle de este pedido.'}
        </Alert>
      ) : !order ? null : (
        <div className="space-y-5">
          {/* Encabezado de estado y fechas */}
          <div className="rounded-xl border border-brand-forest/15 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-semibold text-brand-earth">
                  {order.code}
                </span>
                <Badge variant={ORDER_STATUS_VARIANTS[order.status]}>
                  {ORDER_STATUS_LABELS[order.status]}
                </Badge>
                {order.checkoutGroupCode && (
                  <span className="rounded bg-brand-sand px-2 py-0.5 font-mono text-[11px] text-brand-ink/70">
                    Compra agrupada: {order.checkoutGroupCode}
                  </span>
                )}
              </div>
              {order.storeName && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-forest">
                  <Store className="h-3.5 w-3.5 text-brand-earth" />
                  {order.storeName}
                </span>
              )}
            </div>

            {milestones.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-brand-forest/10 pt-3 text-xs text-brand-ink/70">
                {milestones.map((m) => (
                  <span key={m.label} className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-brand-moss" />
                    <strong className="font-medium text-brand-forest">{m.label}:</strong> {m.date}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Cliente y entrega */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-brand-forest/15 bg-white p-4 text-xs">
              <p className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-brand-earth">
                <User className="h-3.5 w-3.5" />
                Cliente
              </p>
              <p className="text-sm font-medium text-brand-forest">{order.customerName}</p>
              <p className="mt-0.5 text-brand-ink/70">{order.customerEmail}</p>
            </div>

            <div className="rounded-xl border border-brand-forest/15 bg-white p-4 text-xs">
              <p className="mb-2 flex items-center gap-1.5 font-semibold uppercase tracking-wider text-brand-earth">
                <Truck className="h-3.5 w-3.5" />
                Entrega y envío
              </p>
              <p className="text-sm font-medium text-brand-forest">
                {DELIVERY_METHOD_LABELS[order.deliveryMethod]}
              </p>
              {(order.shippingCarrier || order.trackingNumber) && (
                <p className="mt-1 font-mono text-[11px] text-brand-ink/75">
                  {order.shippingCarrier ? `${order.shippingCarrier} · ` : ''}
                  Guía: {order.trackingNumber ?? 'Pendiente'}
                </p>
              )}
              {order.shippingAddress && (
                <div className="mt-2 space-y-0.5 border-t border-brand-forest/10 pt-2 text-brand-ink/75">
                  <p className="flex items-start gap-1 font-medium text-brand-forest">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-earth" />
                    <span>
                      {order.shippingAddress.recipient}
                      {order.shippingAddress.phone ? ` · ${order.shippingAddress.phone}` : ''}
                    </span>
                  </p>
                  <p className="pl-4">
                    {order.shippingAddress.addressLine} — {order.shippingAddress.city},{' '}
                    {order.shippingAddress.department} ({order.shippingAddress.country})
                  </p>
                  {order.shippingAddress.reference && (
                    <p className="pl-4 text-[11px] text-brand-ink/60">
                      Ref: {order.shippingAddress.reference}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Lista de productos */}
          <div className="overflow-hidden rounded-xl border border-brand-forest/15 bg-white">
            <div className="flex items-center justify-between border-b border-brand-forest/10 bg-brand-sand/30 px-4 py-2.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                <Package className="h-3.5 w-3.5 text-brand-earth" />
                Artículos del pedido ({order.items.length})
              </p>
            </div>
            <div className="divide-y divide-brand-forest/10">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-brand-forest">{item.productNameSnapshot}</p>
                    <p className="text-xs text-brand-ink/60">
                      SKU: <span className="font-mono">{item.skuSnapshot}</span> ·{' '}
                      {item.quantity} × {formatCurrencyCOP(item.unitPrice, order.currency)}
                    </p>
                  </div>
                  <p className="shrink-0 font-semibold text-brand-forest">
                    {formatCurrencyCOP(item.lineTotal, order.currency)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Totales */}
          <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-4 text-sm">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-brand-ink/75">
                <span>Subtotal</span>
                <span>{formatCurrencyCOP(order.subtotal, order.currency)}</span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-800">
                  <span>Descuento</span>
                  <span>- {formatCurrencyCOP(order.discountAmount, order.currency)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-brand-ink/75">
                <span>Envío</span>
                <span>
                  {order.shippingAmount > 0
                    ? formatCurrencyCOP(order.shippingAmount, order.currency)
                    : 'Sin costo / Recogida'}
                </span>
              </div>
              {order.taxAmount > 0 && (
                <div className="flex items-center justify-between text-brand-ink/75">
                  <span>Impuestos</span>
                  <span>{formatCurrencyCOP(order.taxAmount, order.currency)}</span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-brand-forest/15 pt-2.5">
                <span className="font-semibold text-brand-forest">Total del pedido</span>
                <span className="font-serif text-xl font-semibold text-brand-forest">
                  {formatCurrencyCOP(order.total, order.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Pagos y comprobantes */}
          <TargetPaymentsBox
            payments={orderPayments}
            currency={order.currency}
            allowProofUpload={scope === 'mine'}
          />

          {/* Notas */}
          {(order.customerNotes || (showInternalNotes && order.internalNotes)) && (
            <div className="space-y-2 rounded-xl border border-brand-forest/15 bg-white p-4 text-xs">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-brand-earth">
                <FileText className="h-3.5 w-3.5" />
                Notas
              </p>
              {order.customerNotes && (
                <div>
                  <p className="font-medium text-brand-forest">Observaciones del cliente:</p>
                  <p className="mt-0.5 whitespace-pre-line text-brand-ink/75">
                    {order.customerNotes}
                  </p>
                </div>
              )}
              {showInternalNotes && order.internalNotes && (
                <div className="border-t border-brand-forest/10 pt-2">
                  <p className="font-medium text-brand-forest">Notas internas:</p>
                  <p className="mt-0.5 whitespace-pre-line text-brand-ink/75">
                    {order.internalNotes}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
