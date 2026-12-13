'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Loader2, MapPin, Package, Search, Store } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { storesApi } from '@/features/stores/services/stores-api';
import { resolveMediaUrl } from '@/lib/media';

export default function PublicStoresDirectoryPage() {
  const listRef = useRef<HTMLDivElement>(null);
  const overview = usePublicOverview().data;
  const storePageSize =
    overview?.pagination?.storePageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');

  const storesQuery = useQuery({
    queryKey: ['public', 'stores', { search, city }],
    queryFn: () => storesApi.listPublicStores({ search, city }),
  });

  const stores = storesQuery.data ?? [];
  const pagination = usePublicPageState(stores, storePageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, city, storePageSize]);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
              Red de Aliados Artesanales
            </p>
            <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
              Tiendas Artesanales Destacadas
            </h1>
            <p className="text-sm leading-relaxed text-brand-ink/75">
              Conoce las tiendas y talleres culturales aprobados por Suma Kaugsai con vitrina
              pública activa. Cada compra cuenta con pago centralizado y trazabilidad garantizada.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/tienda">Explorar catálogo completo</Link>
          </Button>
        </div>

        {/* Filtros */}
        <Card className="mt-6">
          <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
            <div className="relative sm:col-span-7">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/40" />
              <Input
                className="pl-9"
                placeholder="Buscar tienda por nombre, tradición o especialidad..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="relative sm:col-span-5">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/40" />
              <Input
                className="pl-9"
                placeholder="Filtrar por ciudad (ej. Sibundoy, Pasto, Medellín)..."
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Resultados */}
        <div ref={listRef} className="mt-8">
          {storesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Cargando tiendas artesanales...
            </div>
          ) : stores.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-12 text-center">
                <Store className="mx-auto h-10 w-10 text-brand-forest/35" />
                <p className="font-serif text-xl font-semibold text-brand-forest">
                  No encontramos tiendas con esos criterios
                </p>
                <p className="text-sm text-brand-ink/70">
                  Puedes explorar todos los productos disponibles en el catálogo general de la Tienda
                  Artesanal.
                </p>
                <Button asChild size="sm">
                  <Link href="/tienda">Ir a la Tienda Artesanal</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {pagination.paginatedItems.map((st) => {
                const cover = resolveMediaUrl(st.coverImageUrl);
                const logo = resolveMediaUrl(st.logoUrl);
                return (
                  <Link key={st.id} href={`/tiendas/${st.slug}`} className="group block">
                    <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <div className="relative h-36 w-full bg-brand-forest/15">
                        {cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={cover}
                            alt={st.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-gradient-to-br from-brand-forest/85 to-brand-moss/80 text-brand-cream/40">
                            <Store className="h-12 w-12" />
                          </div>
                        )}
                        {st.isOfficial && (
                          <Badge
                            variant="ochre"
                            className="absolute right-3 top-3 shadow-sm"
                          >
                            Tienda Oficial
                          </Badge>
                        )}
                      </div>

                      <CardContent className="relative flex flex-1 flex-col p-5 pt-10">
                        <div className="absolute -top-8 left-5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand-sand shadow-sm">
                          {logo ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={logo}
                              alt={st.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Store className="h-6 w-6 text-brand-forest" />
                          )}
                        </div>

                        <h2 className="font-serif text-2xl font-semibold text-brand-forest group-hover:text-brand-moss">
                          {st.name}
                        </h2>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-brand-ink/65">
                          <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                          {st.city}
                          {st.department ? `, ${st.department}` : ''}
                        </p>

                        {st.shortDesc && (
                          <p className="mt-2.5 line-clamp-2 text-sm text-brand-ink/80">
                            {st.shortDesc}
                          </p>
                        )}

                        {st.culturalFocus && (
                          <p className="mt-2 line-clamp-2 rounded-lg bg-brand-sand/40 px-2.5 py-1.5 text-xs text-brand-ink/75">
                            {st.culturalFocus}
                          </p>
                        )}

                        <div className="mt-auto flex items-center justify-between border-t border-brand-forest/10 pt-4 text-xs">
                          <span className="inline-flex items-center gap-1 font-medium text-brand-forest">
                            <Package className="h-3.5 w-3.5 text-brand-earth" />
                            {st.productsCount} producto{st.productsCount === 1 ? '' : 's'}
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-brand-earth group-hover:underline">
                            Visitar vitrina
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
              </div>
              <PublicPagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                onPageChange={pagination.setPage}
                itemLabel="tiendas artesanales"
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
