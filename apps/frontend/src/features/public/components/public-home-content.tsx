'use client';

import {
  DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
  type HomepageVisibilityConfig,
} from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Award,
  BedDouble,
  BookOpen,
  Calendar,
  Flame,
  HeartHandshake,
  MapPin,
  Music,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { resolveCeremonyImageUrl } from '@/features/ceremonies/utils/ceremony-media';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { culturalEventsApi } from '@/features/cultural-events/services/cultural-events-api';
import { memoriesApi } from '@/features/memories/services/memories-api';
import { PublicCommunitySections } from '@/features/public/components/public-community-sections';
import { PublicHeroSection } from '@/features/public/components/public-hero-section';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { formatHumanDate } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';

const FALLBACK_CONFIG: HomepageVisibilityConfig = {
  visibilityMode: 'all',
  showNavCeremonies: true,
  showNavSpiritualCleansings: true,
  showNavCulturalEvents: true,
  showNavCabins: true,
  showNavTaitas: true,
  showNavMemories: true,
  showNavStore: true,
  showHero: true,
  showPillars: true,
  showCeremonies: true,
  ceremoniesLimit: 6,
  showSpiritualCleansings: true,
  showCulturalEvents: true,
  showTaitas: true,
  showMemories: true,
  showTopProducts: true,
  topProductsLimit: 8,
  productsSortMode: 'most_sold',
  storeVisibilityMode: 'all',
  showTopCabins: true,
  topCabinsLimit: 6,
  cabinsSortMode: 'most_booked',
  showFeaturedStores: true,
  showCommunitySections: true,
  showPartnerCta: true,
};

function isSectionVisible(
  config: HomepageVisibilityConfig,
  flag: keyof Pick<
    HomepageVisibilityConfig,
    | 'showNavCeremonies'
    | 'showNavSpiritualCleansings'
    | 'showNavCulturalEvents'
    | 'showNavCabins'
    | 'showNavTaitas'
    | 'showNavMemories'
    | 'showNavStore'
    | 'showHero'
    | 'showPillars'
    | 'showCeremonies'
    | 'showSpiritualCleansings'
    | 'showCulturalEvents'
    | 'showTaitas'
    | 'showMemories'
    | 'showTopProducts'
    | 'showTopCabins'
    | 'showFeaturedStores'
    | 'showCommunitySections'
    | 'showPartnerCta'
  >,
): boolean {
  if (config.visibilityMode === 'all') return true;
  return Boolean(config[flag]);
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function PublicHomeContent() {
  const productsSectionRef = useRef<HTMLElement>(null);
  const cabinsSectionRef = useRef<HTMLElement>(null);
  const ceremoniesSectionRef = useRef<HTMLElement>(null);
  const taitasSectionRef = useRef<HTMLElement>(null);
  const storesSectionRef = useRef<HTMLElement>(null);
  const [ceremonySearch, setCeremonySearch] = useState('');
  const [taitaSearch, setTaitaSearch] = useState('');

  const overviewQuery = usePublicOverview();
  const homePageSize =
    overviewQuery.data?.pagination?.homePageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const showcaseQuery = useQuery({
    queryKey: ['public', 'home-showcase'],
    queryFn: () => reviewsApi.getPublicHomeShowcase(),
    staleTime: 60_000,
  });

  const config = showcaseQuery.data?.config ?? FALLBACK_CONFIG;

  const showNavCeremonies = isSectionVisible(config, 'showNavCeremonies');
  const showNavSpiritualCleansings = isSectionVisible(config, 'showNavSpiritualCleansings');
  const showNavCulturalEvents = isSectionVisible(config, 'showNavCulturalEvents');
  const showNavCabins = isSectionVisible(config, 'showNavCabins');
  const showNavTaitas = isSectionVisible(config, 'showNavTaitas');
  const showNavMemories = isSectionVisible(config, 'showNavMemories');
  const showNavStore = isSectionVisible(config, 'showNavStore');

  const showHero = isSectionVisible(config, 'showHero');
  const showPillars = isSectionVisible(config, 'showPillars');
  const showTopProducts =
    showNavStore &&
    isSectionVisible(config, 'showTopProducts') &&
    config.storeVisibilityMode !== 'hidden';
  const showTopCabins = showNavCabins && isSectionVisible(config, 'showTopCabins');
  const showCeremonies = showNavCeremonies && isSectionVisible(config, 'showCeremonies');
  const showSpiritualCleansings =
    showNavSpiritualCleansings && isSectionVisible(config, 'showSpiritualCleansings');
  const showCulturalEvents =
    showNavCulturalEvents && isSectionVisible(config, 'showCulturalEvents');
  const showTaitas = showNavTaitas && isSectionVisible(config, 'showTaitas');
  const showMemories = showNavMemories && isSectionVisible(config, 'showMemories');

  const culturalEventsQuery = useQuery({
    queryKey: ['public', 'home', 'cultural-events'],
    queryFn: () => culturalEventsApi.listPublicEvents(),
    enabled: showCulturalEvents,
    staleTime: 60_000,
  });
  const memoriesQuery = useQuery({
    queryKey: ['public', 'home', 'memories'],
    queryFn: () => memoriesApi.listPublic(),
    enabled: showMemories,
    staleTime: 60_000,
  });

  const ceremoniesQuery = useQuery({
    queryKey: ['public', 'home', 'ceremonies'],
    queryFn: () => ceremoniesApi.listPublicCeremonies(),
    enabled: showCeremonies,
    staleTime: 60_000,
  });
  const taitasQuery = useQuery({
    queryKey: ['public', 'home', 'taitas'],
    queryFn: () => ceremoniesApi.listPublicTaitas(),
    enabled: showTaitas,
    staleTime: 60_000,
  });

  const topProducts = showcaseQuery.data?.topProducts ?? [];
  const topCabins = showcaseQuery.data?.topCabins ?? [];
  const featuredStores = showcaseQuery.data?.featuredStores ?? [];
  const ceremonies = useMemo(
    () => (ceremoniesQuery.data ?? []).slice(0, config.ceremoniesLimit),
    [ceremoniesQuery.data, config.ceremoniesLimit],
  );
  const filteredCeremonies = useMemo(() => {
    const q = normalizeSearchText(ceremonySearch.trim());
    if (!q) return ceremonies;
    return ceremonies.filter((c) => {
      const haystack = normalizeSearchText(
        [
          c.title,
          c.summary,
          c.location,
          c.locationDetails,
          c.maloca?.name,
          c.maloca?.location,
          c.maloca?.addressDetails,
          c.maloca?.taitaName,
          c.maloca?.lineageOrCabildo,
          ...c.taitas.map((t) => t.publicName),
        ]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(q);
    });
  }, [ceremonies, ceremonySearch]);

  const taitas = useMemo(() => taitasQuery.data ?? [], [taitasQuery.data]);
  const filteredTaitas = useMemo(() => {
    const q = normalizeSearchText(taitaSearch.trim());
    if (!q) return taitas;
    return taitas.filter((t) => {
      const haystack = normalizeSearchText(
        [t.publicName, t.lineage, t.authorizedBio, t.trajectory, t.experience]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(q);
    });
  }, [taitas, taitaSearch]);

  const productsPagination = usePublicPageState(topProducts, homePageSize);
  const cabinsPagination = usePublicPageState(topCabins, homePageSize);
  const ceremoniesPagination = usePublicPageState(filteredCeremonies, homePageSize);
  const taitasPagination = usePublicPageState(filteredTaitas, homePageSize);
  const storesPagination = usePublicPageState(featuredStores, homePageSize);

  useEffect(() => {
    ceremoniesPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ceremonySearch, homePageSize]);

  useEffect(() => {
    taitasPagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taitaSearch, homePageSize]);

  const showFeaturedStores =
    showNavStore &&
    isSectionVisible(config, 'showFeaturedStores') &&
    config.storeVisibilityMode !== 'hidden' &&
    featuredStores.length > 0;
  const showCommunity = isSectionVisible(config, 'showCommunitySections');
  const showPartnerCta = isSectionVisible(config, 'showPartnerCta');

  const productsHeading =
    config.productsSortMode === 'most_sold'
      ? 'Productos Más Vendidos'
      : config.productsSortMode === 'featured'
        ? 'Productos Culturales Destacados'
        : 'Novedades de la Tienda Artesanal';

  const cabinsHeading =
    config.cabinsSortMode === 'most_booked'
      ? 'Cabañas Más Alquiladas'
      : config.cabinsSortMode === 'top_rated'
        ? 'Cabañas Mejor Calificadas'
        : 'Alojamientos y Cabañas Recientes';

  return (
    <>
      {showHero && <PublicHeroSection />}

      {/* Pilares */}
      {showPillars && (
        <section id="pilares" className="border-y border-brand-forest/10 bg-brand-sand/35 py-14">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Propósito y Acompañamiento
              </p>
              <h2 className="font-serif text-4xl font-semibold text-brand-forest">
                Pilares de nuestra comunidad
              </h2>
            </div>

            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {showNavCeremonies && (
                <Card>
                  <CardHeader>
                    <Calendar className="mb-2 h-6 w-6 text-brand-moss" />
                    <CardTitle className="text-xl">Ceremonias y Calendario</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                    Reservas organizadas por cupo real, lista de espera transparente y preparación
                    previa guiada para cada encuentro.
                  </CardContent>
                </Card>
              )}

              {showNavTaitas && (
                <Card>
                  <CardHeader>
                    <HeartHandshake className="mb-2 h-6 w-6 text-brand-earth" />
                    <CardTitle className="text-xl">Taitas y Sabedores</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                    Espacio respetuoso del linaje y trayectoria de cada Taita, con agenda privada y
                    acompañamiento personalizado.
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <ShieldCheck className="mb-2 h-6 w-6 text-brand-forest" />
                  <CardTitle className="text-xl">Cuidado Confidencial</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                  Consentimiento informado bajo Ley 1581 y módulo de tamizaje estrictamente segregado
                  del resto de la operación.
                </CardContent>
              </Card>

              {(showNavStore || showNavCabins) && (
                <Card id="tienda">
                  <CardHeader>
                    <Store className="mb-2 h-6 w-6 text-brand-ochre" />
                    <CardTitle className="text-xl">
                      {showNavStore && showNavCabins
                        ? 'Tienda Artesanal y Cabañas'
                        : showNavStore
                          ? 'Tienda Artesanal'
                          : 'Alquiler de Cabañas'}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                    {showNavStore && showNavCabins
                      ? 'Artesanías de tiendas artesanales aprobadas y alojamientos rurales con pagos verificados y calificaciones reales.'
                      : showNavStore
                        ? 'Artesanías de tiendas artesanales aprobadas con pagos verificados y calificaciones reales.'
                        : 'Alojamientos rurales y refugios naturales administrados por anfitriones verificados.'}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 1. Productos Más Vendidos */}
      {showTopProducts && topProducts.length > 0 && (
        <section ref={productsSectionRef} className="mx-auto max-w-6xl px-6 py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                <TrendingUp className="h-3.5 w-3.5" />
                Tienda Artesanal Multi-Aliado
              </p>
              <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                {productsHeading}
              </h2>
            </div>
            <Link
              href="/tienda"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
            >
              Explorar toda la tienda <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {productsPagination.paginatedItems.map((p, index) => {
              const globalRank = productsPagination.startIndex + index;
              const primaryImg = p.images.find((i) => i.isPrimary) ?? p.images[0];
              const imgUrl = resolveMediaUrl(primaryImg?.url);
              const hasPromo = p.promoPrice !== null && p.promoPrice < p.price;

              return (
                <Link key={p.id} href={`/tienda/${p.slug}`} className="group block">
                  <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                    <div className="relative h-44 w-full overflow-hidden bg-brand-sand/50">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt={p.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-brand-forest/35">
                          <Package className="h-10 w-10" />
                        </div>
                      )}
                      {config.productsSortMode === 'most_sold' && globalRank < 3 && (
                        <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-brand-forest/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-cream shadow">
                          <Award className="h-3 w-3 text-brand-gold" />#{globalRank + 1} Top
                        </span>
                      )}
                      {p.unitsSold > 0 && (
                        <span className="absolute bottom-2 right-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-brand-forest shadow-sm">
                          {p.unitsSold} vendidos
                        </span>
                      )}
                    </div>

                    <CardContent className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-medium uppercase tracking-wider text-brand-earth">
                          {p.categoryName}
                        </span>
                        {(p.ratingCount ?? 0) > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-brand-forest">
                            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                            {(p.ratingAvg ?? 0).toFixed(1)}
                            <span className="text-[11px] font-normal text-brand-ink/55">
                              ({p.ratingCount})
                            </span>
                          </span>
                        )}
                      </div>

                      <h3 className="mt-1 line-clamp-2 font-serif text-lg font-semibold text-brand-forest group-hover:text-brand-moss">
                        {p.name}
                      </h3>

                      {p.storeName && (
                        <p className="mt-0.5 truncate text-xs text-brand-ink/60">
                          Por {p.storeName}
                        </p>
                      )}

                      <div className="mt-auto flex items-baseline gap-2 pt-3">
                        <span className="font-serif text-lg font-semibold text-brand-forest">
                          {formatCurrencyCOP(p.effectivePrice)}
                        </span>
                        {hasPromo && (
                          <span className="text-xs text-brand-ink/45 line-through">
                            {formatCurrencyCOP(p.price)}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
          <PublicPagination
            compact
            page={productsPagination.page}
            totalPages={productsPagination.totalPages}
            totalItems={productsPagination.totalItems}
            pageSize={productsPagination.pageSize}
            onPageChange={productsPagination.setPage}
            itemLabel="productos"
            scrollTargetRef={productsSectionRef}
          />
        </section>
      )}

      {/* 2. Cabañas Más Alquiladas */}
      {showTopCabins && topCabins.length > 0 && (
        <section
          ref={cabinsSectionRef}
          className="border-t border-brand-forest/10 bg-brand-sand/25 py-14"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  <BedDouble className="h-3.5 w-3.5" />
                  Descanso en la Naturaleza
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  {cabinsHeading}
                </h2>
              </div>
              <Link
                href="/cabanas"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
              >
                Ver todas las cabañas <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {cabinsPagination.paginatedItems.map((c, index) => {
                const globalRank = cabinsPagination.startIndex + index;
                const imgUrl = resolveMediaUrl(c.coverImageUrl);
                return (
                  <Link key={c.id} href={`/cabanas/${c.slug}`} className="group block">
                    <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <div className="relative h-48 w-full overflow-hidden bg-brand-forest/10">
                        {imgUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imgUrl}
                            alt={c.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-brand-forest/35">
                            <BedDouble className="h-12 w-12" />
                          </div>
                        )}
                        {config.cabinsSortMode === 'most_booked' && globalRank < 3 && (
                          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand-forest/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-cream shadow">
                            <Award className="h-3 w-3 text-brand-gold" />#{globalRank + 1} Más alquilada
                          </span>
                        )}
                        {c.bookingsCount > 0 && (
                          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-forest shadow-sm">
                            {c.bookingsCount} reserva{c.bookingsCount === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>

                      <CardContent className="flex flex-1 flex-col p-5">
                        <div className="flex items-center justify-between gap-2 text-xs text-brand-ink/70">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                            {c.city}
                            {c.department ? `, ${c.department}` : ''}
                          </span>
                          {c.ratingCount > 0 && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand-forest">
                              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                              {c.ratingAvg.toFixed(1)} ({c.ratingCount})
                            </span>
                          )}
                        </div>

                        <h3 className="mt-1.5 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                          {c.name}
                        </h3>

                        {c.shortDesc && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-brand-ink/70">
                            {c.shortDesc}
                          </p>
                        )}

                        <div className="mt-auto flex items-center justify-between border-t border-brand-forest/10 pt-3.5">
                          <span className="inline-flex items-center gap-1 text-xs text-brand-ink/70">
                            <Users className="h-3.5 w-3.5 text-brand-forest" />
                            Hasta {c.maxGuests} huéspedes
                          </span>
                          <span className="font-serif text-base font-semibold text-brand-forest">
                            {formatCurrencyCOP(c.pricePerNight, c.currency)}
                            <span className="font-sans text-xs font-normal text-brand-ink/60">
                              {' '}
                              / noche
                            </span>
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
            <PublicPagination
              compact
              page={cabinsPagination.page}
              totalPages={cabinsPagination.totalPages}
              totalItems={cabinsPagination.totalItems}
              pageSize={cabinsPagination.pageSize}
              onPageChange={cabinsPagination.setPage}
              itemLabel="cabañas"
              scrollTargetRef={cabinsSectionRef}
            />
          </div>
        </section>
      )}

      {/* 3. Próximas Ceremonias */}
      {showCeremonies && ceremonies.length > 0 && (
        <section ref={ceremoniesSectionRef} className="mx-auto max-w-6xl px-6 py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Calendario Vivo
              </p>
              <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                Próximas Ceremonias
              </h2>
            </div>
            <Link
              href="/ceremonias"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
            >
              Ver todas <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
              <Input
                value={ceremonySearch}
                onChange={(e) => setCeremonySearch(e.target.value)}
                placeholder="Buscar ceremonia por nombre, Taita, ubicación o Maloca..."
                aria-label="Buscar ceremonia"
                className="bg-white pl-9 pr-9"
              />
              {ceremonySearch && (
                <button
                  type="button"
                  onClick={() => setCeremonySearch('')}
                  aria-label="Limpiar búsqueda de ceremonias"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-brand-ink/50 hover:bg-brand-sand/50 hover:text-brand-forest"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {ceremonySearch.trim() && (
              <p className="text-xs text-brand-ink/70">
                {filteredCeremonies.length} resultado{filteredCeremonies.length === 1 ? '' : 's'}{' '}
                para <strong className="text-brand-forest">&ldquo;{ceremonySearch.trim()}&rdquo;</strong>
              </p>
            )}
          </div>

          {filteredCeremonies.length === 0 ? (
            <Card className="border-brand-forest/15 bg-white">
              <CardContent className="space-y-3 py-10 text-center">
                <Calendar className="mx-auto h-9 w-9 text-brand-forest/35" />
                <p className="font-serif text-xl font-semibold text-brand-forest">
                  No encontramos ceremonias con ese criterio
                </p>
                <p className="text-xs text-brand-ink/70">
                  Intenta buscar por otro nombre, Taita, ubicación o Maloca.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCeremonySearch('')}
                >
                  Mostrar todas las ceremonias
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {ceremoniesPagination.paginatedItems.map((c) => {
              const imgUrl = resolveCeremonyImageUrl(c);
              return (
                <Link key={c.id} href={`/ceremonias/${c.slug}`} className="group block">
                  <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                    <div className="relative h-48 w-full overflow-hidden bg-brand-forest/10">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt={c.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-brand-forest/35">
                          <Flame className="h-12 w-12" />
                        </div>
                      )}
                      {c.isFeatured && (
                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand-forest/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-cream shadow">
                          <Sparkles className="h-3 w-3 text-brand-gold" />
                          Destacada
                        </span>
                      )}
                      <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-brand-forest shadow-sm">
                        {c.availableSpots} cupos disp.
                      </span>
                    </div>
                    <CardContent className="flex flex-1 flex-col p-5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="ochre">
                          <Flame className="mr-1 h-3 w-3" />
                          {c.taitas[0]?.publicName ?? 'Encuentro Ceremonial'}
                        </Badge>
                      </div>
                      <h3 className="mt-3 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                        {c.title}
                      </h3>
                      <div className="mt-3 space-y-1 text-xs text-brand-ink/70">
                        <p className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-brand-earth" />
                          {new Date(c.startAt).toLocaleDateString('es-CO', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'long',
                          })}
                        </p>
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                          {c.location}
                        </p>
                      </div>
                      <div className="mt-auto flex items-center justify-between border-t border-brand-forest/10 pt-3">
                        <span className="font-serif text-lg font-semibold text-brand-forest">
                          {formatCurrencyCOP(c.price, c.currency)}
                        </span>
                        <span className="text-xs font-medium text-brand-earth">Ver detalles →</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
              </div>
              <PublicPagination
                compact
                page={ceremoniesPagination.page}
                totalPages={ceremoniesPagination.totalPages}
                totalItems={ceremoniesPagination.totalItems}
                pageSize={ceremoniesPagination.pageSize}
                onPageChange={ceremoniesPagination.setPage}
                itemLabel="ceremonias"
                scrollTargetRef={ceremoniesSectionRef}
              />
            </>
          )}
        </section>
      )}

      {/* 3.5. Nuestros Taitas */}
      {showTaitas && taitas.length > 0 && (
        <section
          ref={taitasSectionRef}
          className="border-t border-brand-forest/10 bg-brand-sand/25 py-14"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  <HeartHandshake className="h-3.5 w-3.5" />
                  Sabedores y Guías
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Nuestros Taitas
                </h2>
              </div>
              <Link
                href="/taitas"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
              >
                Ver todos los Taitas <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
                <Input
                  value={taitaSearch}
                  onChange={(e) => setTaitaSearch(e.target.value)}
                  placeholder="Buscar Taita o guía por nombre, linaje o trayectoria..."
                  aria-label="Buscar Taita o guía"
                  className="bg-white pl-9 pr-9"
                />
                {taitaSearch && (
                  <button
                    type="button"
                    onClick={() => setTaitaSearch('')}
                    aria-label="Limpiar búsqueda de Taitas"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-brand-ink/50 hover:bg-brand-sand/50 hover:text-brand-forest"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {taitaSearch.trim() && (
                <p className="text-xs text-brand-ink/70">
                  {filteredTaitas.length} resultado{filteredTaitas.length === 1 ? '' : 's'} para{' '}
                  <strong className="text-brand-forest">&ldquo;{taitaSearch.trim()}&rdquo;</strong>
                </p>
              )}
            </div>

            {filteredTaitas.length === 0 ? (
              <Card className="border-brand-forest/15 bg-white">
                <CardContent className="space-y-3 py-10 text-center">
                  <HeartHandshake className="mx-auto h-9 w-9 text-brand-forest/35" />
                  <p className="font-serif text-xl font-semibold text-brand-forest">
                    No encontramos Taitas o guías con ese criterio
                  </p>
                  <p className="text-xs text-brand-ink/70">
                    Intenta buscar por otro nombre, linaje o palabra clave.
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setTaitaSearch('')}>
                    Mostrar todos los Taitas
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {taitasPagination.paginatedItems.map((taita) => {
                    const photo = resolveMediaUrl(taita.photoUrl);
                    return (
                      <Card key={taita.id} className="flex h-full flex-col">
                        <CardHeader className="pb-3">
                          <div className="flex items-center gap-3">
                            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-brand-cream ring-2 ring-brand-forest/15">
                              {photo ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={photo}
                                  alt={taita.publicName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <HeartHandshake className="h-6 w-6" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <CardTitle className="truncate text-xl">{taita.publicName}</CardTitle>
                              {taita.lineage && (
                                <Badge variant="earth" className="mt-1">
                                  Linaje: {taita.lineage}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="flex-1 text-xs leading-relaxed text-brand-ink/75">
                          {taita.authorizedBio ? (
                            <p className="line-clamp-3">{taita.authorizedBio}</p>
                          ) : taita.trajectory ? (
                            <p className="line-clamp-3">{taita.trajectory}</p>
                          ) : (
                            <p className="italic text-brand-ink/55">
                              Perfil autorizado por la Maloca Suma Kaugsai.
                            </p>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>

                <PublicPagination
                  compact
                  page={taitasPagination.page}
                  totalPages={taitasPagination.totalPages}
                  totalItems={taitasPagination.totalItems}
                  pageSize={taitasPagination.pageSize}
                  onPageChange={taitasPagination.setPage}
                  itemLabel="taitas"
                  scrollTargetRef={taitasSectionRef}
                />
              </>
            )}
          </div>
        </section>
      )}

      {/* 4. Tiendas Artesanales Destacadas (solo con marca pública autorizada) */}
      {showFeaturedStores && (
        <section
          ref={storesSectionRef}
          className="border-t border-brand-forest/10 bg-white py-14"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  Comunidad Artesanal
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Tiendas Artesanales Destacadas
                </h2>
              </div>
              <Link
                href="/tiendas"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
              >
                Ver todas las tiendas <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {storesPagination.paginatedItems.map((st) => {
                const logo = resolveMediaUrl(st.logoUrl);
                return (
                  <Link key={st.id} href={`/tiendas/${st.slug}`} className="group block">
                    <Card className="h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <CardContent className="flex items-center gap-4 p-5">
                        {logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logo}
                            alt={st.name}
                            className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-brand-forest/15"
                          />
                        ) : (
                          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                            <Store className="h-6 w-6" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <h3 className="truncate font-serif text-lg font-semibold text-brand-forest group-hover:text-brand-moss">
                              {st.name}
                            </h3>
                            {st.isOfficial && (
                              <Badge variant="ochre" className="shrink-0 text-[10px]">
                                Oficial
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-brand-ink/65">
                            {st.city}
                            {st.department ? `, ${st.department}` : ''} · {st.productsCount} producto
                            {st.productsCount === 1 ? '' : 's'}
                          </p>
                          {st.shortDesc && (
                            <p className="mt-1 line-clamp-2 text-xs text-brand-ink/75">
                              {st.shortDesc}
                            </p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
            <PublicPagination
              compact
              page={storesPagination.page}
              totalPages={storesPagination.totalPages}
              totalItems={storesPagination.totalItems}
              pageSize={storesPagination.pageSize}
              onPageChange={storesPagination.setPage}
              itemLabel="tiendas artesanales"
              scrollTargetRef={storesSectionRef}
            />
          </div>
        </section>
      )}

      {/* 4b. Próximos Eventos Culturales */}
      {showCulturalEvents && (culturalEventsQuery.data?.length ?? 0) > 0 && (
        <section className="border-t border-brand-forest/10 bg-brand-cream/70 py-14">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  Agenda Cultural Viva
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Próximos Eventos Culturales
                </h2>
              </div>
              <Link
                href="/eventos-culturales"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
              >
                Ver toda la agenda <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {(culturalEventsQuery.data ?? []).slice(0, homePageSize).map((ev) => {
                const img = resolveMediaUrl(ev.coverImageUrl);
                return (
                  <Link
                    key={ev.id}
                    href={`/eventos-culturales/${ev.slug}`}
                    className="group block"
                  >
                    <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <div className="relative h-44 bg-brand-sand/50">
                        {img ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={img} alt={ev.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-brand-forest/35">
                            <Music className="h-10 w-10" />
                          </div>
                        )}
                        <div className="absolute left-3 top-3 flex gap-1.5">
                          <Badge variant="ochre">{ev.category.name}</Badge>
                          <Badge variant={ev.isFree ? 'success' : 'default'}>
                            {ev.isFree ? 'Gratuito' : formatCurrencyCOP(ev.price)}
                          </Badge>
                        </div>
                      </div>
                      <CardContent className="flex-1 space-y-2 p-5">
                        <p className="text-xs text-brand-earth">
                          {formatHumanDate(ev.startAt)} · {ev.city}
                        </p>
                        <h3 className="line-clamp-2 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                          {ev.title}
                        </h3>
                        <p className="line-clamp-2 text-xs text-brand-ink/75">
                          {ev.summary || ev.description}
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4c. Limpias Espirituales y Armonización */}
      {showSpiritualCleansings && (
        <section className="border-t border-brand-forest/10 bg-white py-12">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-brand-forest/15 bg-brand-sand/30 p-7 md:flex-row md:items-center">
              <div className="max-w-2xl space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  <Flame className="h-3.5 w-3.5" />
                  Acompañamiento Personalizado
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Limpias Espirituales con el Taita de tu elección
                </h2>
                <p className="text-sm text-brand-ink/80">
                  Solicita tu sesión de limpia espiritual, armonización familiar o de hogar
                  eligiendo directamente al Taita que te acompañará, con resguardo confidencial
                  cifrado.
                </p>
              </div>
              <Button asChild size="lg">
                <Link href="/limpias-espirituales" className="gap-2">
                  Solicitar limpia espiritual
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      {/* 4d. Memorias Recientes de Suma Kaugsai (solo encuentros con memorias publicadas) */}
      {showMemories && (memoriesQuery.data?.length ?? 0) > 0 && (
        <section className="border-t border-brand-forest/10 bg-brand-cream/70 py-14">
          <div className="mx-auto max-w-6xl px-6">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                  Archivo Vivo
                </p>
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Memorias de Suma Kaugsai
                </h2>
              </div>
              <Link
                href="/memorias"
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-forest hover:underline"
              >
                Explorar todas las memorias <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {(memoriesQuery.data ?? []).slice(0, homePageSize).map((m) => {
                const cover = resolveMediaUrl(m.coverImageUrl);
                return (
                  <Link key={m.id} href={`/memorias/${m.slug}`} className="group block">
                    <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                      <div className="relative h-44 bg-brand-sand/50">
                        {cover ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={cover} alt={m.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-brand-forest/35">
                            <BookOpen className="h-10 w-10" />
                          </div>
                        )}
                        <div className="absolute left-3 top-3">
                          <Badge variant={m.sourceType === 'ceremonia' ? 'earth' : 'ochre'}>
                            {m.sourceType === 'ceremonia' ? 'Ceremonia' : 'Evento Cultural'}
                          </Badge>
                        </div>
                      </div>
                      <CardContent className="flex-1 space-y-2 p-5">
                        <p className="truncate text-xs text-brand-earth">{m.sourceTitle}</p>
                        <h3 className="line-clamp-2 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                          {m.title}
                        </h3>
                        <p className="line-clamp-2 text-xs text-brand-ink/75">
                          {m.summary || m.storyContent}
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. Comunidad: Testimonios, FAQs y Contacto */}
      {showCommunity && <PublicCommunitySections />}

      {/* 6. Convocatoria Aliados (Tiendas Artesanales & Anfitriones de Cabañas) */}
      {showPartnerCta && (
        <section className="border-t border-brand-forest/10 bg-brand-forest py-14 text-brand-cream">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-6 md:flex-row md:items-center">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-gold">
                <Sparkles className="h-3.5 w-3.5" />
                Red de Aliados Suma Kaugsai
              </p>
              <h2 className="font-serif text-3xl font-semibold">
                ¿Tienes una tienda artesanal, cabañas o eventos culturales?
              </h2>
              <p className="text-sm leading-relaxed text-brand-cream/85">
                Postula tu emprendimiento cultural o tus cabañas en nuestra plataforma. Sin costos
                fijos obligatorios: solo comisión por venta confirmada, con servicios opcionales
                mensuales de visibilidad y marca cuando los desees activar.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button
                asChild
                className="bg-brand-gold text-brand-ink hover:bg-brand-ochre hover:text-brand-ink"
              >
                <Link href="/auth/register">Registrarme como Aliado</Link>
              </Button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
