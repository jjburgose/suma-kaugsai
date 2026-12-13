'use client';

import {
  CEREMONY_SERVICE_CATEGORIES,
  DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
  type CeremonyServiceCategory,
} from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BedDouble,
  Building2,
  Filter,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  CABIN_AVAILABILITY_LABELS,
  CABIN_AVAILABILITY_VARIANTS,
  CEREMONY_SERVICE_CATEGORY_LABELS,
} from '@/features/finance/utils/finance-labels';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

export default function CabinsMarketplacePage() {
  const listRef = useRef<HTMLDivElement>(null);
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const cabinsPageSize =
    overview?.pagination?.cabinsPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [hostName, setHostName] = useState('');
  const [minGuests, setMinGuests] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minRating, setMinRating] = useState('');
  const [serviceCategory, setServiceCategory] = useState<CeremonyServiceCategory | ''>('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const cabinsQuery = useQuery({
    queryKey: [
      'public',
      'cabins',
      search,
      city,
      hostName,
      minGuests,
      maxPrice,
      minRating,
      serviceCategory,
      onlyAvailable,
    ],
    queryFn: () =>
      cabinsApi.searchPublic({
        search: search || undefined,
        city: city || undefined,
        hostName: hostName || undefined,
        minGuests: minGuests ? Number(minGuests) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        minRating: minRating ? Number(minRating) : undefined,
        serviceCategory: serviceCategory || undefined,
        onlyAvailable: onlyAvailable || undefined,
      }),
  });

  const cabins = cabinsQuery.data ?? [];
  const total = cabins.length;
  const pagination = usePublicPageState(cabins, cabinsPageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    search,
    city,
    hostName,
    minGuests,
    maxPrice,
    minRating,
    serviceCategory,
    onlyAvailable,
    cabinsPageSize,
  ]);

  const hasActiveFilters = Boolean(
    search || city || hostName || minGuests || maxPrice || minRating || serviceCategory || onlyAvailable,
  );

  function clearFilters() {
    setSearch('');
    setCity('');
    setHostName('');
    setMinGuests('');
    setMaxPrice('');
    setMinRating('');
    setServiceCategory('');
    setOnlyAvailable(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* Hero */}
        <section className="mb-8 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Alojamientos rurales y descanso · {siteName}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-5xl">
            Alquiler de Cabañas
          </h1>
          <p className="max-w-2xl text-sm text-brand-ink/75 sm:text-base">
            Encuentra cabañas y refugios en armonía con la naturaleza administrados por entidades
            verificadas. Filtra por ciudad, nombre del espacio, entidad anfitriona o calificación.
          </p>
        </section>

        {/* Buscador profesional */}
        <Card className="mb-6 border-brand-forest/15 bg-white shadow-sm">
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-4">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cabaña, palabra clave..."
                  className="pl-9"
                />
              </div>
              <div className="relative md:col-span-3">
                <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ochre" />
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ciudad (ej. Sibundoy, Mocoa)"
                  className="pl-9"
                />
              </div>
              <div className="relative md:col-span-3">
                <Building2 className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-forest/70" />
                <Input
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="Entidad o local anfitrión"
                  className="pl-9"
                />
              </div>
              <div className="flex items-center gap-2 md:col-span-2">
                <Button
                  type="button"
                  variant={showFilters ? 'default' : 'outline'}
                  className="w-full"
                  onClick={() => setShowFilters((v) => !v)}
                >
                  <Filter className="mr-1.5 h-4 w-4" />
                  Filtros
                </Button>
              </div>
            </div>

            {showFilters && (
              <div className="grid gap-3 border-t border-brand-forest/10 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="space-y-1">
                  <Label className="text-xs">Huéspedes mín.</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    placeholder="Cualquiera"
                    value={minGuests}
                    onChange={(e) => setMinGuests(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tarifa máx./noche (COP)</Label>
                  <Input
                    type="number"
                    min={0}
                    placeholder="Sin límite"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Calificación mínima</Label>
                  <select
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value)}
                    className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                  >
                    <option value="">Todas</option>
                    <option value="3">3.0 ★ o más</option>
                    <option value="4">4.0 ★ o más</option>
                    <option value="4.5">4.5 ★ o más</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Tipo de servicio</Label>
                  <select
                    value={serviceCategory}
                    onChange={(e) =>
                      setServiceCategory(e.target.value as CeremonyServiceCategory | '')
                    }
                    className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                  >
                    <option value="">Todos los servicios</option>
                    {CEREMONY_SERVICE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {CEREMONY_SERVICE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col justify-end">
                  <label className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-brand-forest/15 bg-brand-sand/30 px-3 text-xs font-medium text-brand-forest">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(e) => setOnlyAvailable(e.target.checked)}
                      className="accent-brand-forest"
                    />
                    Solo disponibles
                  </label>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-ink/70">
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-brand-forest" />
                Por seguridad, la dirección exacta y contacto directo del anfitrión se entregan
                automáticamente al confirmar tu pago.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 font-medium text-brand-earth hover:underline"
                >
                  <X className="h-3.5 w-3.5" />
                  Limpiar filtros
                </button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Resultados */}
        <div ref={listRef} className="mb-4 flex items-center justify-between text-xs text-brand-ink/70">
          <span>
            {cabinsQuery.isLoading
              ? 'Buscando cabañas...'
              : `${total} cabaña${total === 1 ? '' : 's'} encontrada${total === 1 ? '' : 's'}`}
          </span>
        </div>

        {cabinsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando catálogo de cabañas...
          </div>
        ) : cabins.length === 0 ? (
          <Card className="border-brand-forest/15 bg-white">
            <CardContent className="py-16 text-center space-y-3">
              <BedDouble className="mx-auto h-10 w-10 text-brand-forest/40" />
              <p className="font-serif text-xl font-semibold text-brand-forest">
                No encontramos cabañas con esos filtros
              </p>
              <p className="text-sm text-brand-ink/70">
                Intenta ajustar la ciudad, el nombre de la entidad anfitriona o limpiar los filtros.
              </p>
              {hasActiveFilters && (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Ver todas las cabañas
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {pagination.paginatedItems.map((cabin) => {
              const coverSrc = resolveMediaUrl(cabin.coverImageUrl ?? cabin.galleryUrls[0]);
              return (
                <Card
                  key={cabin.id}
                  className="group flex flex-col overflow-hidden border-brand-forest/15 bg-white transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <Link
                    href={`/cabanas/${cabin.slug}`}
                    className="relative block aspect-[4/3] overflow-hidden bg-brand-sand/50"
                  >
                    {coverSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverSrc}
                        alt={cabin.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-brand-forest/35">
                        <BedDouble className="h-12 w-12" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3">
                      <Badge variant={CABIN_AVAILABILITY_VARIANTS[cabin.availabilityStatus]}>
                        {CABIN_AVAILABILITY_LABELS[cabin.availabilityStatus]}
                      </Badge>
                    </div>
                    <div className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-brand-forest shadow-xs">
                      <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                      {cabin.ratingCount > 0 ? (
                        <>
                          {cabin.ratingAvg.toFixed(1)}{' '}
                          <span className="font-normal text-brand-ink/60">
                            ({cabin.ratingCount})
                          </span>
                        </>
                      ) : (
                        'Nueva'
                      )}
                    </div>
                  </Link>

                  <CardContent className="flex flex-1 flex-col p-4 space-y-3">
                    <div>
                      <p className="flex items-center gap-1 text-xs font-medium text-brand-earth">
                        <MapPin className="h-3.5 w-3.5" />
                        {cabin.city}
                        {cabin.department ? `, ${cabin.department}` : ''}
                        {cabin.approxLocation ? ` · ${cabin.approxLocation}` : ''}
                      </p>
                      <Link
                        href={`/cabanas/${cabin.slug}`}
                        className="mt-1 block font-serif text-xl font-semibold text-brand-forest group-hover:underline"
                      >
                        {cabin.name}
                      </Link>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-brand-ink/65">
                        <Building2 className="h-3.5 w-3.5 text-brand-forest/65" />
                        {cabin.host.name}
                      </p>
                    </div>

                    {cabin.shortDesc && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-brand-ink/75">
                        {cabin.shortDesc}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 text-[11px] text-brand-ink/75">
                      <span className="inline-flex items-center gap-1 rounded-md bg-brand-sand/50 px-2 py-0.5">
                        <Users className="h-3 w-3" /> {cabin.maxGuests} huésp.
                      </span>
                      <span className="rounded-md bg-brand-sand/50 px-2 py-0.5">
                        {cabin.bedrooms} hab · {cabin.beds} camas · {cabin.bathrooms} baño
                        {cabin.bathrooms === 1 ? '' : 's'}
                      </span>
                    </div>

                    {cabin.services.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {cabin.services.slice(0, 4).map((srv) => (
                          <span
                            key={srv.id}
                            className="rounded-full bg-brand-cream px-2 py-0.5 text-[11px] text-brand-forest/85 ring-1 ring-brand-forest/10"
                          >
                            {srv.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto flex items-center justify-between border-t border-brand-forest/10 pt-3">
                      <div>
                        <p className="font-serif text-lg font-bold text-brand-forest">
                          {formatCurrencyCOP(cabin.pricePerNight, cabin.currency)}
                        </p>
                        <p className="text-[11px] text-brand-ink/60">por noche</p>
                      </div>
                      <Button asChild size="sm" variant="outline">
                        <Link href={`/cabanas/${cabin.slug}`}>
                          Ver cabaña
                          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            </div>
            <PublicPagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              pageSize={pagination.pageSize}
              onPageChange={pagination.setPage}
              itemLabel="cabañas"
              scrollTargetRef={listRef}
            />
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
