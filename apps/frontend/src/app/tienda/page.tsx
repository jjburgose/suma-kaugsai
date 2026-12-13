'use client';

import {
  DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
  type ProductItem,
} from '@suma-kaugsai/shared-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Loader2, Package, Search, ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination } from '@/components/ui/public-pagination';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { storeApi } from '@/features/store/services/store-api';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

export default function PublicStorePage() {
  const listRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);
  const overview = usePublicOverview().data;
  const storePageSize =
    overview?.pagination?.storePageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const [categorySlug, setCategorySlug] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    setPage(1);
  }, [categorySlug, search, storePageSize]);

  const categoriesQuery = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: () => storeApi.listPublicCategories(),
  });

  const productsQuery = useQuery({
    queryKey: ['public', 'products', { categorySlug, search, page, limit: storePageSize }],
    queryFn: () =>
      storeApi.listPublicProducts({
        page,
        limit: storePageSize,
        categorySlug: categorySlug || undefined,
        search,
      }),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    const serverTotalPages = productsQuery.data?.pagination.totalPages;
    if (serverTotalPages && page > serverTotalPages) {
      setPage(serverTotalPages);
    }
  }, [page, productsQuery.data?.pagination.totalPages]);

  const addMutation = useMutation({
    mutationFn: (product: ProductItem) => {
      if (status !== 'authenticated') {
        router.push(`/auth/login?next=/tienda/${product.slug}`);
        return Promise.reject(new Error('redirect'));
      }
      if (product.variants.length > 0) {
        router.push(`/tienda/${product.slug}`);
        return Promise.reject(new Error('redirect'));
      }
      return storeApi.addCartItem({ productId: product.id, quantity: 1 });
    },
    onSuccess: (updatedCart) => {
      queryClient.setQueryData(['my', 'cart'], updatedCart);
      setFeedback({
        type: 'success',
        message: 'Producto agregado a tu carrito. Puedes finalizar tu pedido desde el botón flotante Mi Carrito.',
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

  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data?.items ?? [];
  const totalProducts = productsQuery.data?.pagination.total ?? 0;
  const totalPages = productsQuery.data?.pagination.totalPages ?? 1;

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-earth">
              Artesanías, Libros y Cultura Viva
            </p>
            <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-5xl">Tienda Artesanal</h1>
            <p className="text-base text-brand-ink/80">
              Precios transparentes en COP, inventario actualizado en tiempo real y opciones de
              envío nacional o recogida en la Maloca.
            </p>
          </div>
          {status === 'authenticated' && (
            <Button asChild variant="outline">
              <Link href="/carrito" className="gap-2">
                <ShoppingBag className="h-4 w-4" />
                Ver mi carrito
              </Link>
            </Button>
          )}
        </div>

        {/* Filtros */}
        <div className="mt-8 space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar artesanías, libros, elementos..."
              className="pl-9"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={categorySlug === '' ? 'default' : 'outline'}
              onClick={() => setCategorySlug('')}
            >
              Todas
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat.id}
                size="sm"
                variant={categorySlug === cat.slug ? 'default' : 'outline'}
                onClick={() => setCategorySlug(cat.slug)}
              >
                {cat.name}
              </Button>
            ))}
          </div>
        </div>

        {feedback && (
          <Alert variant={feedback.type} className="mt-6">
            {feedback.message}
          </Alert>
        )}

        <div ref={listRef} className="mt-8">
          {productsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Cargando catálogo de la tienda...
            </div>
          ) : products.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-brand-ink/70">
                No se encontraron productos disponibles en esta categoría.
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((product) => {
                const isOutOfStock = product.totalStock <= 0 || product.status === 'agotado';
                const coverSrc = resolveMediaUrl(
                  product.images.find((i) => i.isPrimary)?.url ?? product.images[0]?.url,
                );
                return (
                  <Card
                    key={product.id}
                    className="flex flex-col justify-between transition-shadow hover:shadow-md"
                  >
                    <CardHeader className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="muted">{product.categoryName}</Badge>
                        <Badge variant={isOutOfStock ? 'danger' : 'success'}>
                          {isOutOfStock ? 'Agotado' : `${product.totalStock} disp.`}
                        </Badge>
                      </div>
                      <Link
                        href={`/tienda/${product.slug}`}
                        className="group block overflow-hidden rounded-lg bg-brand-sand/50"
                        aria-label={`Ver detalle de ${product.name}`}
                      >
                        <div className="flex h-44 items-center justify-center overflow-hidden text-brand-forest/35">
                          {coverSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={coverSrc}
                              alt={product.name}
                              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <Package className="h-12 w-12 transition-transform duration-300 group-hover:scale-105" />
                          )}
                        </div>
                      </Link>
                      <Link
                        href={`/tienda/${product.slug}`}
                        className="transition-colors hover:text-brand-moss"
                      >
                        <CardTitle className="text-2xl leading-snug">{product.name}</CardTitle>
                      </Link>
                      {product.storeName && (
                        <p className="text-[11px] font-medium text-brand-earth">
                          {product.storeName}
                        </p>
                      )}
                      {product.shortDesc && (
                        <p className="text-xs leading-relaxed text-brand-ink/75">
                          {product.shortDesc}
                        </p>
                      )}
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="flex items-baseline gap-2">
                        <span className="font-serif text-2xl font-semibold text-brand-forest">
                          {formatCurrencyCOP(product.effectivePrice)}
                        </span>
                        {product.promoPrice !== null && product.promoPrice < product.price && (
                          <span className="text-xs text-brand-ink/50 line-through">
                            {formatCurrencyCOP(product.price)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          className="flex-1"
                          disabled={isOutOfStock || addMutation.isPending}
                          onClick={() => addMutation.mutate(product)}
                        >
                          <ShoppingBag className="mr-1.5 h-4 w-4" />
                          {product.variants.length > 0 ? 'Elegir opción' : 'Agregar'}
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/tienda/${product.slug}`}>
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              </div>
              <PublicPagination
                page={page}
                totalPages={totalPages}
                totalItems={totalProducts}
                pageSize={storePageSize}
                onPageChange={setPage}
                itemLabel="productos"
                scrollTargetRef={listRef}
              />
            </>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
