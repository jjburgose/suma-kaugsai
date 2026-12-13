'use client';

import type {
  CartStoreGroup,
  DeliveryMethod,
  MultiOrderCheckoutResponse,
  OrderDetail,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import { storeApi } from '@/features/store/services/store-api';
import {
  DELIVERY_METHOD_LABELS,
  ORDER_STATUS_LABELS,
} from '@/features/store/utils/store-labels';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function resolveGroupMethod(
  group: CartStoreGroup,
  selectionMap: Record<string, DeliveryMethod>,
): DeliveryMethod {
  const chosen = selectionMap[group.storeKey];
  if (chosen === 'envio_nacional' && group.allowsNationalShipping) return 'envio_nacional';
  if (chosen === 'recogida_maloca' && group.allowsLocalPickup) return 'recogida_maloca';
  if (group.allowsLocalPickup) return 'recogida_maloca';
  return 'envio_nacional';
}

function CartCheckoutContent() {
  const queryClient = useQueryClient();
  const [storeDeliveries, setStoreDeliveries] = useState<Record<string, DeliveryMethod>>({});
  const [shippingForm, setShippingForm] = useState({
    recipient: '',
    phone: '',
    department: '',
    city: '',
    addressLine: '',
    reference: '',
  });
  const [customerNotes, setCustomerNotes] = useState('');
  const [checkoutResult, setCheckoutResult] = useState<MultiOrderCheckoutResponse | null>(null);
  const [payOrder, setPayOrder] = useState<OrderDetail | null>(null);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cartQuery = useQuery({
    queryKey: ['my', 'cart'],
    queryFn: () => storeApi.getCart(),
  });

  const updateItemMutation = useMutation({
    mutationFn: ({ itemId, quantity }: { itemId: string; quantity: number }) =>
      storeApi.updateCartItem(itemId, quantity),
    onSuccess: (updated) => {
      queryClient.setQueryData(['my', 'cart'], updated);
      setErrorMessage(null);
    },
    onError: (err) => {
      setErrorMessage(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const cart = cartQuery.data;
  const storeGroups = useMemo(() => cart?.storeGroups ?? [], [cart]);

  const deliverySummary = useMemo(() => {
    let shippingTotal = 0;
    let needsShippingAddress = false;
    const perStore = storeGroups.map((group) => {
      const method = resolveGroupMethod(group, storeDeliveries);
      const fee = method === 'envio_nacional' ? group.defaultShippingFee : 0;
      if (method === 'envio_nacional') needsShippingAddress = true;
      shippingTotal += fee;
      return {
        storeKey: group.storeKey,
        displayName: group.displayName,
        deliveryMethod: method,
        shippingFee: fee,
        subtotal: group.subtotal,
      };
    });
    return {
      perStore,
      shippingTotal,
      needsShippingAddress,
      grandTotal: (cart?.subtotal ?? 0) + shippingTotal,
    };
  }, [cart?.subtotal, storeGroups, storeDeliveries]);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      storeApi.checkoutMultiStore({
        storeDeliveries: deliverySummary.perStore.map((s) => ({
          storeKey: s.storeKey,
          deliveryMethod: s.deliveryMethod,
        })),
        defaultDeliveryMethod: deliverySummary.needsShippingAddress
          ? 'envio_nacional'
          : 'recogida_maloca',
        ...(deliverySummary.needsShippingAddress ? { shippingAddress: shippingForm } : {}),
        customerNotes: customerNotes || undefined,
      }),
    onSuccess: (res) => {
      setErrorMessage(null);
      setCheckoutResult(res);
      void queryClient.invalidateQueries({ queryKey: ['my', 'cart'] });
      void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
    },
    onError: (err) => {
      setErrorMessage(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Tienda Artesanal · Checkout Multi-Tienda
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Mi Carrito</h1>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/tienda">Seguir explorando</Link>
        </Button>
      </div>

      {errorMessage && (
        <Alert variant="error" className="mb-6">
          {errorMessage}
        </Alert>
      )}
      {paymentMessage && (
        <Alert variant="success" className="mb-6">
          {paymentMessage}
        </Alert>
      )}

      {checkoutResult ? (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-800">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-6 w-6" />
                <CardTitle>
                  {checkoutResult.orders.length > 1
                    ? `${checkoutResult.orders.length} pedidos generados exitosamente`
                    : `Pedido ${checkoutResult.orders[0]?.code ?? ''} creado exitosamente`}
                </CardTitle>
              </div>
              <span className="rounded bg-white/80 px-2.5 py-1 font-mono text-xs font-semibold text-brand-forest">
                Grupo: {checkoutResult.checkoutGroupCode}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-emerald-950">
            <p>
              El inventario de cada tienda fue reservado y descontado atómicamente. Todos los pagos
              se procesan de forma segura a través de <strong>Suma Kaugsai</strong>.
            </p>

            <div className="space-y-3">
              {checkoutResult.orders.map((order) => (
                <div
                  key={order.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-white p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-brand-earth">
                        {order.code}
                      </span>
                      <Badge variant="ochre">{ORDER_STATUS_LABELS[order.status]}</Badge>
                      {order.storeName && (
                        <span className="text-xs text-brand-ink/70">· {order.storeName}</span>
                      )}
                    </div>
                    <p className="text-sm font-semibold text-brand-forest">
                      {formatCurrencyCOP(order.total, order.currency)} ·{' '}
                      {DELIVERY_METHOD_LABELS[order.deliveryMethod]}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="bg-brand-ochre text-brand-ink hover:bg-brand-earth hover:text-white"
                    onClick={() => setPayOrder(order)}
                  >
                    <CreditCard className="mr-1.5 h-4 w-4" />
                    Pagar / Comprobante
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200 pt-3">
              <p className="font-serif text-2xl font-semibold text-brand-forest">
                Total general:{' '}
                {formatCurrencyCOP(checkoutResult.grandTotal, checkoutResult.currency)}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild>
                  <Link href="/mi-cuenta">Ir a Mis Pedidos</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/tienda">Volver a la tienda</Link>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : cartQuery.isLoading ? (
        <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
          <Loader2 className="h-5 w-5 animate-spin" />
          Cargando carrito...
        </div>
      ) : !cart || cart.items.length === 0 ? (
        <Card>
          <CardContent className="space-y-4 py-12 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-brand-forest/35" />
            <p className="text-sm text-brand-ink/70">Tu carrito está vacío.</p>
            <Button asChild>
              <Link href="/tienda">Explorar la Tienda Artesanal</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            {storeGroups.length > 1 && (
              <Alert variant="info">
                Tu carrito incluye productos de <strong>{storeGroups.length} puntos culturales</strong>.
                Al confirmar generaremos un pedido independiente por origen para facilitar el envío
                y seguimiento, con pago centralizado en Suma Kaugsai.
              </Alert>
            )}

            {storeGroups.map((group) => {
              const selectedMethod = resolveGroupMethod(group, storeDeliveries);
              return (
                <Card key={group.storeKey}>
                  <CardHeader className="border-b border-brand-forest/10 pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Store className="h-4 w-4 text-brand-earth" />
                        <CardTitle className="text-lg">{group.displayName}</CardTitle>
                      </div>
                      <span className="text-xs text-brand-ink/65">
                        {group.city ? `${group.city} · ` : ''}
                        {group.items.length} ítem(s) · {formatCurrencyCOP(group.subtotal)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-3">
                    <div className="divide-y divide-brand-forest/10">
                      {group.items.map((item) => {
                        const thumb = resolveMediaUrl(item.imageUrl);
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-4 py-3 first:pt-0"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-brand-forest/15 bg-brand-sand/40 text-brand-forest/35">
                                {thumb ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={thumb}
                                    alt={item.productName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <ShoppingBag className="h-5 w-5" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <Link
                                  href={`/tienda/${item.productSlug}`}
                                  className="font-medium text-brand-forest hover:underline"
                                >
                                  {item.productName}
                                </Link>
                                {item.variantName && (
                                  <p className="text-xs text-brand-ink/65">{item.variantName}</p>
                                )}
                                <p className="text-xs text-brand-ink/65">
                                  {formatCurrencyCOP(item.unitPrice)} c/u · Disp:{' '}
                                  {item.availableStock}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={updateItemMutation.isPending}
                                onClick={() =>
                                  updateItemMutation.mutate({
                                    itemId: item.id,
                                    quantity: item.quantity - 1,
                                  })
                                }
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <span className="w-6 text-center text-sm font-medium">
                                {item.quantity}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={
                                  updateItemMutation.isPending ||
                                  item.quantity >= item.availableStock
                                }
                                onClick={() =>
                                  updateItemMutation.mutate({
                                    itemId: item.id,
                                    quantity: item.quantity + 1,
                                  })
                                }
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  updateItemMutation.mutate({ itemId: item.id, quantity: 0 })
                                }
                                className="text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="rounded-lg bg-brand-sand/30 p-3">
                      <Label className="mb-2 block text-xs">
                        Entrega para {group.displayName}
                      </Label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {group.allowsLocalPickup && (
                          <button
                            type="button"
                            onClick={() =>
                              setStoreDeliveries((prev) => ({
                                ...prev,
                                [group.storeKey]: 'recogida_maloca',
                              }))
                            }
                            className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                              selectedMethod === 'recogida_maloca'
                                ? 'border-brand-forest bg-brand-forest/10 font-semibold text-brand-forest'
                                : 'border-brand-forest/15 bg-white'
                            }`}
                          >
                            <p>Recogida en Maloca / Punto</p>
                            <p className="mt-0.5 text-brand-ink/60">Sin costo</p>
                          </button>
                        )}
                        {group.allowsNationalShipping && (
                          <button
                            type="button"
                            onClick={() =>
                              setStoreDeliveries((prev) => ({
                                ...prev,
                                [group.storeKey]: 'envio_nacional',
                              }))
                            }
                            className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                              selectedMethod === 'envio_nacional'
                                ? 'border-brand-forest bg-brand-forest/10 font-semibold text-brand-forest'
                                : 'border-brand-forest/15 bg-white'
                            }`}
                          >
                            <p>Envío nacional</p>
                            <p className="mt-0.5 text-brand-ink/60">
                              {formatCurrencyCOP(group.defaultShippingFee)}
                            </p>
                          </button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="lg:col-span-5">
            <Card className="sticky top-24">
              <CardHeader>
                <CardTitle className="text-xl">Resumen del checkout</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {deliverySummary.needsShippingAddress && (
                  <div className="space-y-3 rounded-lg bg-brand-sand/40 p-3.5">
                    <p className="text-xs font-semibold text-brand-forest">
                      Dirección de envío nacional
                    </p>
                    <Input
                      placeholder="Nombre de quien recibe"
                      value={shippingForm.recipient}
                      onChange={(e) =>
                        setShippingForm((f) => ({ ...f, recipient: e.target.value }))
                      }
                    />
                    <Input
                      placeholder="Teléfono de contacto"
                      value={shippingForm.phone}
                      onChange={(e) => setShippingForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                    <div className="grid gap-2 sm:grid-cols-2">
                      <Input
                        placeholder="Departamento"
                        value={shippingForm.department}
                        onChange={(e) =>
                          setShippingForm((f) => ({ ...f, department: e.target.value }))
                        }
                      />
                      <Input
                        placeholder="Ciudad"
                        value={shippingForm.city}
                        onChange={(e) => setShippingForm((f) => ({ ...f, city: e.target.value }))}
                      />
                    </div>
                    <Input
                      placeholder="Dirección completa"
                      value={shippingForm.addressLine}
                      onChange={(e) =>
                        setShippingForm((f) => ({ ...f, addressLine: e.target.value }))
                      }
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <Label>Notas del pedido (opcional)</Label>
                  <Input
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Indicaciones de entrega..."
                  />
                </div>

                <div className="space-y-1.5 border-t border-brand-forest/15 pt-4 text-sm">
                  {deliverySummary.perStore.map((st) => (
                    <div key={st.storeKey} className="flex justify-between text-xs text-brand-ink/75">
                      <span className="truncate pr-2">
                        {st.displayName} ({DELIVERY_METHOD_LABELS[st.deliveryMethod]})
                      </span>
                      <span className="shrink-0 font-medium">
                        {formatCurrencyCOP(st.subtotal + st.shippingFee)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between pt-2">
                    <span className="text-brand-ink/70">Subtotal productos</span>
                    <span>{formatCurrencyCOP(cart.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-brand-ink/70">Envíos</span>
                    <span>{formatCurrencyCOP(deliverySummary.shippingTotal)}</span>
                  </div>
                  <div className="flex justify-between pt-2 font-serif text-xl font-semibold text-brand-forest">
                    <span>Total</span>
                    <span>{formatCurrencyCOP(deliverySummary.grandTotal)}</span>
                  </div>
                </div>

                <div className="flex items-start gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-2.5 text-[11px] text-brand-ink/75">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                  <span>
                    Compra protegida por Suma Kaugsai: todos los pagos pasan por nuestra plataforma
                    antes de liquidarse a cada tienda aliada.
                  </span>
                </div>

                <Button
                  className="w-full"
                  disabled={checkoutMutation.isPending}
                  onClick={() => checkoutMutation.mutate()}
                >
                  {checkoutMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {storeGroups.length > 1
                    ? `Confirmar ${storeGroups.length} pedidos`
                    : 'Confirmar pedido'}
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {payOrder && (
        <PaymentModal
          open={Boolean(payOrder)}
          onClose={() => setPayOrder(null)}
          targetType="order"
          targetId={payOrder.id}
          targetCode={payOrder.code}
          targetTitle={`Pedido ${payOrder.storeName ?? 'Tienda Artesanal'} (${payOrder.items.length} artículos)`}
          totalAmount={payOrder.total}
          balanceDue={payOrder.total}
          currency={payOrder.currency}
          onSuccess={() => {
            setPaymentMessage(`Pago registrado para el pedido ${payOrder.code}.`);
            void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
          }}
        />
      )}
    </main>
  );
}

export default function CartPage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <AuthGuard>
        <CartCheckoutContent />
      </AuthGuard>
      <SiteFooter />
    </div>
  );
}
