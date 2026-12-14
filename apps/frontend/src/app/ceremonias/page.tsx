'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, Clock, Loader2, MapPin, Search, Users, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { resolveCeremonyImageUrl } from '@/features/ceremonies/utils/ceremony-media';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function PublicCeremoniesPage() {
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const ceremoniesPageSize =
    overview?.pagination?.ceremoniesPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const { data, isLoading, error } = useQuery({
    queryKey: ['public', 'ceremonies'],
    queryFn: () => ceremoniesApi.listPublicCeremonies(),
  });

  const ceremonies = useMemo(() => data ?? [], [data]);
  const filteredCeremonies = useMemo(() => {
    const q = normalizeSearchText(search.trim());
    return ceremonies.filter((c) => {
      if (onlyAvailable && c.availableSpots <= 0) return false;
      if (!q) return true;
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
  }, [ceremonies, search, onlyAvailable]);

  const pagination = usePublicPageState(filteredCeremonies, ceremoniesPageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, onlyAvailable, ceremoniesPageSize]);

  const hasActiveFilters = Boolean(search.trim() || onlyAvailable);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 sm:py-10">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-earth">
            Calendario Ceremonial · {siteName}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-5xl">
            Próximas Ceremonias y Encuentros
          </h1>
          <p className="text-base leading-relaxed text-brand-ink/80">
            Cupos actualizados en tiempo real. Cada participación pasa por un proceso respetuoso de
            revisión de seguridad y preparación antes de confirmar el aporte.
          </p>
        </div>

        <Alert variant="info" className="mt-6">
          <strong>Postura no médica:</strong> Las ceremonias tradicionales de {siteName} son
          espacios espirituales y culturales; no constituyen tratamiento médico ni sustituyen
          diagnóstico profesional.
        </Alert>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative w-full max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar ceremonia por nombre, Taita, ubicación o Maloca..."
                aria-label="Buscar ceremonia"
                className="bg-white pl-9 pr-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda de ceremonias"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-brand-ink/50 hover:bg-brand-sand/50 hover:text-brand-forest"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-md border border-brand-forest/15 bg-white px-3 text-xs font-medium text-brand-forest">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="accent-brand-forest"
              />
              Solo con cupos disponibles
            </label>
          </div>

          {hasActiveFilters && !isLoading && (
            <p className="text-xs text-brand-ink/70">
              {filteredCeremonies.length} ceremonia{filteredCeremonies.length === 1 ? '' : 's'}{' '}
              encontrada{filteredCeremonies.length === 1 ? '' : 's'}
            </p>
          )}
        </div>

        <div ref={listRef} className="mt-8">
          {isLoading ? (
            <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Consultando calendario de ceremonias...
            </div>
          ) : error ? (
            <Alert variant="error">
              No fue posible cargar las ceremonias: {(error as Error).message}
            </Alert>
          ) : ceremonies.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-brand-ink/70">
                Por el momento no hay ceremonias publicadas en el calendario. Vuelve pronto o
                comunícate con la Maloca.
              </CardContent>
            </Card>
          ) : filteredCeremonies.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-12 text-center">
                <Calendar className="mx-auto h-9 w-9 text-brand-forest/35" />
                <p className="font-serif text-xl font-semibold text-brand-forest">
                  No encontramos ceremonias con esos criterios
                </p>
                <p className="text-xs text-brand-ink/70">
                  Intenta buscar por otro nombre, Taita, ubicación o limpia los filtros.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setOnlyAvailable(false);
                  }}
                >
                  Ver todas las ceremonias
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {pagination.paginatedItems.map((ceremony) => {
                const isFull = ceremony.availableSpots === 0;
                const coverSrc = resolveCeremonyImageUrl(ceremony);
                return (
                  <Card
                    key={ceremony.id}
                    className="flex flex-col justify-between overflow-hidden transition-shadow hover:shadow-md"
                  >
                    {coverSrc && (
                      <div className="h-44 w-full overflow-hidden bg-brand-sand/50">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={coverSrc}
                          alt={ceremony.title}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <CardHeader className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant={isFull ? 'earth' : 'success'}>
                          {isFull
                            ? 'Cupos llenos (Lista de espera)'
                            : `${ceremony.availableSpots} de ${ceremony.maxCapacity} cupos`}
                        </Badge>
                        {ceremony.isFeatured && <Badge variant="ochre">Destacada</Badge>}
                      </div>
                      <CardTitle className="text-2xl leading-snug">{ceremony.title}</CardTitle>
                      {ceremony.summary && (
                        <p className="text-sm text-brand-ink/75">{ceremony.summary}</p>
                      )}
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="space-y-2 text-xs text-brand-ink/75">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-brand-moss" />
                          <span>
                            {new Date(ceremony.startAt).toLocaleDateString('es-CO', {
                              weekday: 'long',
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-brand-moss" />
                          <span>Duración aproximada: {ceremony.durationHours} hora(s)</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-brand-earth" />
                          <span>{ceremony.location}</span>
                        </div>
                        {ceremony.taitas.length > 0 && (
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-brand-forest" />
                            <span>
                              Guía: {ceremony.taitas.map((t) => t.publicName).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-brand-forest/10 pt-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-brand-ink/55">
                            Aporte sugerido
                          </p>
                          <p className="font-serif text-2xl font-semibold text-brand-forest">
                            {formatCurrencyCOP(ceremony.price, ceremony.currency)}
                          </p>
                        </div>
                        <Button asChild size="sm">
                          <Link href={`/ceremonias/${ceremony.slug}`} className="gap-1.5">
                            Ver detalle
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
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                onPageChange={pagination.setPage}
                itemLabel="ceremonias"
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
