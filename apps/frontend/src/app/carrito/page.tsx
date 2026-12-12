'use client';

import type { DeliveryMethod, OrderDetail } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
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
import { storeApi } from '@/features/store/services/store-api';
import { ORDER_STATUS_LABELS } from '@/features/store/utils/store-labels';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

const NATIONAL_SHIPPING_COP = 18000;

function CartCheckoutContent() {
  const queryClient = useQueryClient();
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('recogida_maloca');
  const [shippingForm, setShippingForm] = useState({
    recipient: '',
    phone: '',
    department: '',
    city: '',
    addressLine: '',
    reference: '',
  });
  const [customerNotes, setCustomerNotes] = useState('');
  const [createdOrder, setCreatedOrder] = useState<OrderDetail | null>(null);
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

  const checkoutMutation = useMutation({
    mutationFn: () =>
      storeApi.checkoutOrder({
        deliveryMethod,
        ...(deliveryMethod === 'envio_nacional' ? { shippingAddress: shippingForm } : {}),
        customerNotes: customerNotes || undefined,
      }),
    onSuccess: (order) => {
      setErrorMessage(null);
      setCreatedOrder(order);
      void queryClient.invalidateQueries({ queryKey: ['my', 'cart'] });
      void queryClient.invalidateQueries({ queryKey: ['my', 'orders'] });
    },
    onError: (err) => {
      setErrorMessage(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const cart = cartQuery.data;
  const shippingCost = deliveryMethod === 'envio_nacional' ? NATIONAL_SHIPPING_COP : 0;
  const grandTotal = (cart?.subtotal ?? 0) + shippingCost;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Tienda Cultural · Checkout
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

      {createdOrder ? (
        <Card className="border-emerald-200 bg-emerald-50/70">
          <CardHeader>
            <div className="flex items-center gap-2 text-emerald-800">
              <CheckCircle2 className="h-6 w-6" />
              <CardTitle>Pedido {createdOrder.code} creado exitosamente</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-emerald-950">
            <p>
              El inventario fue reservado y descontado atómicamente. Estado actual:{' '}
              <Badge variant="ochre">{ORDER_STATUS_LABELS[createdOrder.status]}</Badge>.
            </p>
            <p className="font-serif text-2xl font-semibold text-brand-forest">
              Total: {formatCurrencyCOP(createdOrder.total, createdOrder.currency)}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/mi-cuenta">Ver mis pedidos</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/tienda">Volver a la tienda</Link>
              </Button>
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
              <Link href="/tienda">Explorar la Tienda Cultural</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Productos ({cart.itemsCount})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-brand-forest/10">
                {cart.items.map((item) => {
                  const thumb = resolveMediaUrl(item.imageUrl);
                  return (
                  <div key={item.id} className="flex items-center justify-between gap-4 py-4">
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
                          {formatCurrencyCOP(item.unitPrice)} c/u · Disp: {item.availableStock}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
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
                      <span className="w-6 text-center text-sm font-medium">{item.quantity}</span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          updateItemMutation.isPending || item.quantity >= item.availableStock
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
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">Entrega y resumen</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>Método de entrega</Label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('recogida_maloca')}
                      className={`rounded-lg border p-3 text-left text-xs ${
                        deliveryMethod === 'recogida_maloca'
                          ? 'border-brand-forest bg-brand-forest/10 font-semibold text-brand-forest'
                          : 'border-brand-forest/15 bg-white'
                      }`}
                    >
                      <p>Recogida en la Maloca</p>
                      <p className="mt-0.5 text-brand-ink/60">Sin costo</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('envio_nacional')}
                      className={`rounded-lg border p-3 text-left text-xs ${
                        deliveryMethod === 'envio_nacional'
                          ? 'border-brand-forest bg-brand-forest/10 font-semibold text-brand-forest'
                          : 'border-brand-forest/15 bg-white'
                      }`}
                    >
                      <p>Envío nacional</p>
                      <p className="mt-0.5 text-brand-ink/60">
                        {formatCurrencyCOP(NATIONAL_SHIPPING_COP)}
                      </p>
                    </button>
                  </div>
                </div>

                {deliveryMethod === 'envio_nacional' && (
                  <div className="space-y-3 rounded-lg bg-brand-sand/40 p-3.5">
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
                  <div className="flex justify-between">
                    <span className="text-brand-ink/70">Subtotal</span>
                    <span>{formatCurrencyCOP(cart.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-brand-ink/70">Envío</span>
                    <span>{formatCurrencyCOP(shippingCost)}</span>
                  </div>
                  <div className="flex justify-between pt-2 font-serif text-xl font-semibold text-brand-forest">
                    <span>Total</span>
                    <span>{formatCurrencyCOP(grandTotal)}</span>
                  </div>
                </div>

                <Button
                  className="w-full"
                  disabled={checkoutMutation.isPending}
                  onClick={() => checkoutMutation.mutate()}
                >
                  {checkoutMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Confirmar pedido
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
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
