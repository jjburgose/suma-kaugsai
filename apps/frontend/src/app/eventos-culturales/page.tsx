'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  Globe,
  Loader2,
  MapPin,
  Music,
  Search,
  Sparkles,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { culturalEventsApi } from '@/features/cultural-events/services/cultural-events-api';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { formatHumanDateTime } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';

const MODALITY_LABELS: Record<string, string> = {
  presencial: 'Presencial',
  virtual: 'Virtual',
  hibrido: 'Híbrido',
};

const REGISTRATION_MODE_LABELS: Record<string, string> = {
  informativo: 'Entrada libre / Informativo',
  abierta_sin_registro: 'Inscripción rápida sin cuenta',
  solo_registrados: 'Inscripción para Clientes',
};

export default function CulturalEventsPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [modality, setModality] = useState<string>('');
  const [onlyFree, setOnlyFree] = useState(false);
  const [search, setSearch] = useState('');

  const overviewQuery = usePublicOverview();
  const pageSize =
    overviewQuery.data?.pagination?.culturalEventsPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const categoriesQuery = useQuery({
    queryKey: ['public', 'cultural-events', 'categories'],
    queryFn: () => culturalEventsApi.listPublicCategories(),
    staleTime: 60_000,
  });

  const eventsQuery = useQuery({
    queryKey: ['public', 'cultural-events', selectedCategory, modality, onlyFree],
    queryFn: () =>
      culturalEventsApi.listPublicEvents({
        category: selectedCategory || undefined,
        modality: modality || undefined,
        isFree: onlyFree ? 'true' : undefined,
      }),
    staleTime: 30_000,
  });

  const filteredEvents = useMemo(() => {
    const list = eventsQuery.data ?? [];
    const term = search
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!term) return list;
    return list.filter((ev) =>
      [ev.title, ev.summary ?? '', ev.description, ev.city, ev.locationName, ev.category.name]
        .join(' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .includes(term),
    );
  }, [eventsQuery.data, search]);

  const pagination = usePublicPageState(filteredEvents, pageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, modality, onlyFree, search, pageSize]);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <Badge variant="ochre" className="uppercase tracking-wider">
              Agenda Cultural Viva
            </Badge>
            <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
              Eventos Culturales
            </h1>
            <p className="text-sm leading-relaxed text-brand-ink/75">
              Música tradicional, talleres culturales, círculos de palabra, mingas y encuentros
              comunitarios curados junto a Suma Kaugsai y colectivos culturales aliados.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/mi-cuenta?seccion=aliados" className="gap-1.5">
              <Sparkles className="h-4 w-4 text-brand-earth" />
              ¿Organizas eventos culturales? Publica con nosotros
            </Link>
          </Button>
        </div>

        {/* Filtros y buscador */}
        <div className="mb-8 space-y-4 rounded-2xl border border-brand-forest/15 bg-white/90 p-4 shadow-xs">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-forest/50" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, taller, música tradicional, ciudad..."
                className="pl-9 pr-8"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-ink/40 hover:text-brand-forest"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 md:col-span-6 md:justify-end">
              {(['', 'presencial', 'virtual', 'hibrido'] as const).map((mod) => (
                <button
                  key={mod || 'all'}
                  type="button"
                  onClick={() => setModality(mod)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    modality === mod
                      ? 'bg-brand-forest text-brand-cream'
                      : 'bg-brand-sand/50 text-brand-forest hover:bg-brand-sand'
                  }`}
                >
                  {mod ? MODALITY_LABELS[mod] : 'Todas las modalidades'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOnlyFree((v) => !v)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  onlyFree
                    ? 'bg-brand-ochre text-brand-ink font-semibold'
                    : 'border border-brand-forest/20 bg-white text-brand-forest hover:bg-brand-sand/40'
                }`}
              >
                Solo gratuitos
              </button>
            </div>
          </div>

          {(categoriesQuery.data?.length ?? 0) > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-brand-forest/10 pt-3">
              <button
                type="button"
                onClick={() => setSelectedCategory('')}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  selectedCategory === ''
                    ? 'bg-brand-earth text-white'
                    : 'bg-brand-cream text-brand-forest hover:bg-brand-sand/60'
                }`}
              >
                Todas las categorías
              </button>
              {categoriesQuery.data?.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.slug)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    selectedCategory === cat.slug
                      ? 'bg-brand-earth text-white'
                      : 'bg-brand-cream text-brand-forest hover:bg-brand-sand/60'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {eventsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando agenda cultural...
          </div>
        ) : pagination.paginatedItems.length === 0 ? (
          <Card className="border-dashed border-brand-forest/25 bg-white/80">
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <Music className="h-10 w-10 text-brand-earth/70" />
              <p className="font-serif text-xl font-semibold text-brand-forest">
                No encontramos eventos culturales con esos filtros
              </p>
              <p className="max-w-md text-sm text-brand-ink/70">
                Prueba limpiar los filtros o vuelve pronto para conocer nuevos talleres, conciertos
                de música tradicional y encuentros comunitarios.
              </p>
              {(selectedCategory || modality || onlyFree || search) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedCategory('');
                    setModality('');
                    setOnlyFree(false);
                    setSearch('');
                  }}
                >
                  Limpiar filtros
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {pagination.paginatedItems.map((ev) => {
                const imgUrl = resolveMediaUrl(ev.coverImageUrl);
                return (
                  <Card
                    key={ev.id}
                    className="flex flex-col overflow-hidden border-brand-forest/15 bg-white transition-shadow hover:shadow-md"
                  >
                    <div className="relative h-48 w-full bg-brand-sand/50">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt={ev.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-brand-forest/40">
                          <Music className="h-12 w-12" />
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        <Badge variant="ochre">{ev.category.name}</Badge>
                        {ev.isFree ? (
                          <Badge variant="success">Gratuito</Badge>
                        ) : (
                          <Badge variant="default">{formatCurrencyCOP(ev.price)}</Badge>
                        )}
                      </div>
                    </div>

                    <CardHeader className="pb-2">
                      <div className="flex items-center gap-2 text-xs text-brand-earth">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>{formatHumanDateTime(ev.startAt)}</span>
                      </div>
                      <CardTitle className="line-clamp-2 text-xl text-brand-forest">
                        {ev.title}
                      </CardTitle>
                    </CardHeader>

                    <CardContent className="flex-1 space-y-2.5 text-sm text-brand-ink/75">
                      <p className="line-clamp-3">{ev.summary || ev.description}</p>
                      <div className="space-y-1 pt-1 text-xs text-brand-ink/70">
                        <p className="flex items-center gap-1.5">
                          {ev.modality === 'virtual' ? (
                            <Globe className="h-3.5 w-3.5 text-brand-earth" />
                          ) : (
                            <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                          )}
                          <span>
                            {MODALITY_LABELS[ev.modality]} · {ev.locationName} ({ev.city})
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Ticket className="h-3.5 w-3.5 text-brand-earth" />
                          <span>{REGISTRATION_MODE_LABELS[ev.registrationMode]}</span>
                        </p>
                        {ev.maxCapacity !== null && (
                          <p className="flex items-center gap-1.5">
                            <Users className="h-3.5 w-3.5 text-brand-earth" />
                            <span>
                              {ev.availableSpots} cupos disponibles de {ev.maxCapacity}
                            </span>
                          </p>
                        )}
                      </div>
                    </CardContent>

                    <div className="border-t border-brand-forest/10 px-6 pb-5 pt-3">
                      <Button asChild className="w-full" size="sm">
                        <Link href={`/eventos-culturales/${ev.slug}`} className="gap-1.5">
                          Ver detalles e inscribirme
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="mt-8">
              <PublicPagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                itemLabel="eventos culturales"
                onPageChange={pagination.setPage}
              />
            </div>
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
