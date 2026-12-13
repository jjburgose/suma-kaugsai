'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShoppingBag,
  Star,
  Store,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SocialLinksBadges } from '@/components/ui/social-links-fields';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { ProductReviewsSection } from '@/features/reviews/components/product-reviews-section';
import { storeApi } from '@/features/store/services/store-api';
import { buildWhatsAppWebUrl } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

export default function PublicProductDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const productQuery = useQuery({
    queryKey: ['public', 'product', slug],
    queryFn: () => storeApi.getPublicProduct(slug),
    enabled: Boolean(slug),
  });

  const product = productQuery.data;

  const activeVariant =
    product && product.variants.length > 0
      ? product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0]
      : null;

  const availableStock = activeVariant ? activeVariant.stockActual : product?.totalStock ?? 0;
  const displayPrice =
    activeVariant?.priceOverride !== null && activeVariant?.priceOverride !== undefined
      ? activeVariant.priceOverride
      : product?.effectivePrice ?? 0;

  const addMutation = useMutation({
    mutationFn: () => {
      if (!product) throw new Error('Producto no cargado');
      if (status !== 'authenticated') {
        router.push(`/auth/login?next=/tienda/${product.slug}`);
        return Promise.reject(new Error('redirect'));
      }
      return storeApi.addCartItem({
        productId: product.id,
        variantId: activeVariant?.id ?? null,
        quantity,
      });
    },
    onSuccess: (updatedCart) => {
      queryClient.setQueryData(['my', 'cart'], updatedCart);
      setFeedback({
        type: 'success',
        message: 'Agregado al carrito correctamente.',
      });
    },
    onError: (err) => {
      if ((err as Error).message === 'redirect') return;
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <Link
          href="/tienda"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a la tienda
        </Link>

        {productQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando producto...
          </div>
        ) : productQuery.error || !product ? (
          <Alert variant="error" className="mt-6">
            Producto no encontrado.
          </Alert>
        ) : (
          <>
          <div className="mt-6 grid gap-8 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-6">
              <div className="flex h-96 items-center justify-center overflow-hidden rounded-xl border border-brand-forest/15 bg-brand-sand/50 text-brand-forest/30">
                {product.images.length > 0 &&
                resolveMediaUrl(product.images[selectedImageIdx]?.url ?? product.images[0]?.url) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={
                      resolveMediaUrl(
                        product.images[selectedImageIdx]?.url ?? product.images[0]?.url,
                      )!
                    }
                    alt={product.images[selectedImageIdx]?.altText || product.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-20 w-20" />
                )}
              </div>

              {product.images.length > 1 && (
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {product.images.map((img, idx) => {
                    const src = resolveMediaUrl(img.url);
                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setSelectedImageIdx(idx)}
                        className={`h-16 overflow-hidden rounded-md border-2 ${
                          idx === selectedImageIdx
                            ? 'border-brand-forest'
                            : 'border-brand-forest/15 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {src && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={src}
                            alt={img.altText || product.name}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-5 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="muted">{product.categoryName}</Badge>
                <Badge variant={availableStock > 0 ? 'success' : 'danger'}>
                  {availableStock > 0 ? `${availableStock} disponibles` : 'Agotado'}
                </Badge>
                <span className="font-mono text-xs text-brand-ink/55">
                  SKU: {activeVariant?.sku ?? product.sku}
                </span>
                {(product.ratingCount ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-sand/70 px-2.5 py-0.5 text-xs font-semibold text-brand-forest">
                    <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                    {(product.ratingAvg ?? 0).toFixed(1)} ({product.ratingCount})
                  </span>
                )}
              </div>

              <h1 className="font-serif text-4xl font-semibold text-brand-forest">
                {product.name}
              </h1>

              <p className="font-serif text-3xl font-semibold text-brand-earth">
                {formatCurrencyCOP(displayPrice)}
              </p>

              <p className="whitespace-pre-line text-sm leading-relaxed text-brand-ink/80">
                {product.description}
              </p>

              {product.regulatoryNote && (
                <Alert variant="info">
                  <span className="text-xs">{product.regulatoryNote}</span>
                </Alert>
              )}

              {(product.storeName ||
                product.publicContactPhone ||
                product.publicContactWhatsapp ||
                product.publicAddress ||
                (product.publicSocialLinks &&
                  Object.keys(product.publicSocialLinks).length > 0)) && (
                <div className="rounded-xl border border-brand-forest/15 bg-white p-4 text-xs text-brand-ink/80">
                  <div className="flex items-center gap-3">
                    {resolveMediaUrl(product.storeLogoUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolveMediaUrl(product.storeLogoUrl)!}
                        alt={product.storeName ?? 'Tienda'}
                        className="h-10 w-10 rounded-full object-cover ring-1 ring-brand-forest/15"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                        <Store className="h-4 w-4" />
                      </span>
                    )}
                    <div>
                      <p className="text-[11px] uppercase tracking-wider text-brand-earth">
                        Origen autorizado
                      </p>
                      <p className="font-serif text-base font-semibold text-brand-forest">
                        {product.storeSlug ? (
                          <Link
                            href={`/tiendas/${product.storeSlug}`}
                            className="hover:underline"
                          >
                            {product.storeName ?? 'Tienda Artesanal Aliada'}
                          </Link>
                        ) : (
                          (product.storeName ?? 'Tienda Artesanal Aliada')
                        )}
                      </p>
                    </div>
                  </div>
                  {(product.publicContactPhone ||
                    product.publicContactWhatsapp ||
                    product.publicAddress) && (
                    <div className="mt-3 space-y-1.5 border-t border-brand-forest/10 pt-2.5">
                      {product.publicContactPhone && (
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 text-brand-earth" />
                          <span>Tel: {product.publicContactPhone}</span>
                        </p>
                      )}
                      {product.publicContactWhatsapp && (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1.5">
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                            <span>WhatsApp: {product.publicContactWhatsapp}</span>
                          </span>
                          {(() => {
                            const wa = buildWhatsAppWebUrl(
                              product.publicContactWhatsapp,
                              `Hola, vi el producto "${product.name}" en Suma Kaugsai y quisiera consultar un detalle.`,
                            );
                            return wa ? (
                              <a
                                href={wa}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                              >
                                Abrir WhatsApp
                              </a>
                            ) : null;
                          })()}
                        </div>
                      )}
                      {product.publicAddress && (
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-brand-ochre" />
                          <span>{product.publicAddress}</span>
                        </p>
                      )}
                    </div>
                  )}
                  {product.publicSocialLinks &&
                    Object.keys(product.publicSocialLinks).length > 0 && (
                      <div className="mt-3 border-t border-brand-forest/10 pt-2.5">
                        <SocialLinksBadges links={product.publicSocialLinks} />
                      </div>
                    )}
                </div>
              )}

              {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-xl">Opciones de compra</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {product.variants.length > 0 && (
                    <div className="space-y-1.5">
                      <Label>Variante / Presentación</Label>
                      <select
                        value={activeVariant?.id ?? ''}
                        onChange={(e) => setSelectedVariantId(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                      >
                        {product.variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} ({v.stockActual} disp.)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex items-end gap-3">
                    <div className="w-24 space-y-1.5">
                      <Label>Cantidad</Label>
                      <Input
                        type="number"
                        min={1}
                        max={Math.max(1, availableStock)}
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                      />
                    </div>
                    <Button
                      className="flex-1"
                      disabled={availableStock <= 0 || addMutation.isPending}
                      onClick={() => addMutation.mutate()}
                    >
                      {addMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <ShoppingBag className="mr-2 h-4 w-4" />
                      )}
                      Agregar al carrito
                    </Button>
                  </div>

                  {feedback?.type === 'success' && (
                    <Button asChild variant="outline" className="w-full">
                      <Link href="/carrito">Ir al carrito y finalizar pedido</Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <ProductReviewsSection
            productId={product.id}
            productSlug={product.slug}
            productName={product.name}
            ratingAvg={product.ratingAvg ?? 0}
            ratingCount={product.ratingCount ?? 0}
          />
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
