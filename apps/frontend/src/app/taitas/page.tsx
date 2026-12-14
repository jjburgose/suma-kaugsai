'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { HeartHandshake, Loader2, Search, X } from 'lucide-react';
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
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function PublicTaitasPage() {
  const listRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const taitasPageSize =
    overview?.pagination?.taitasPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const { data, isLoading, error } = useQuery({
    queryKey: ['public', 'taitas'],
    queryFn: () => ceremoniesApi.listPublicTaitas(),
  });

  const taitas = useMemo(() => data ?? [], [data]);
  const filteredTaitas = useMemo(() => {
    const q = normalizeSearchText(search.trim());
    if (!q) return taitas;
    return taitas.filter((t) => {
      const haystack = normalizeSearchText(
        [t.publicName, t.lineage, t.authorizedBio, t.trajectory, t.experience]
          .filter(Boolean)
          .join(' '),
      );
      return haystack.includes(q);
    });
  }, [taitas, search]);

  const pagination = usePublicPageState(filteredTaitas, taitasPageSize);

  useEffect(() => {
    pagination.setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, taitasPageSize]);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8 sm:py-10">
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-earth">
            Sabedores y Guías · {siteName}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-5xl">Taitas</h1>
          <p className="text-base leading-relaxed text-brand-ink/80">
            Respetamos profundamente la identidad, biografía y linaje de cada Taita; toda
            información publicada cuenta con su autorización expresa.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar Taita o guía por nombre, linaje o trayectoria..."
              aria-label="Buscar Taita o guía"
              className="bg-white pl-9 pr-9"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpiar búsqueda de Taitas"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-brand-ink/50 hover:bg-brand-sand/50 hover:text-brand-forest"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {search.trim() && !isLoading && (
            <p className="text-xs text-brand-ink/70">
              {filteredTaitas.length} resultado{filteredTaitas.length === 1 ? '' : 's'} para{' '}
              <strong className="text-brand-forest">&ldquo;{search.trim()}&rdquo;</strong>
            </p>
          )}
        </div>

        <div ref={listRef} className="mt-8">
          {isLoading ? (
            <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Cargando perfiles autorizados...
            </div>
          ) : error ? (
            <Alert variant="error">
              Error al consultar perfiles: {(error as Error).message}
            </Alert>
          ) : taitas.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-brand-ink/70">
                Aún no hay perfiles públicos de Taitas registrados.
              </CardContent>
            </Card>
          ) : filteredTaitas.length === 0 ? (
            <Card>
              <CardContent className="space-y-3 py-12 text-center">
                <HeartHandshake className="mx-auto h-9 w-9 text-brand-forest/35" />
                <p className="font-serif text-xl font-semibold text-brand-forest">
                  No encontramos Taitas o guías con ese criterio
                </p>
                <p className="text-xs text-brand-ink/70">
                  Intenta ajustar el nombre, linaje o palabra clave.
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => setSearch('')}>
                  Ver todos los Taitas
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <div className="grid gap-6 md:grid-cols-2">
                {pagination.paginatedItems.map((taita) => (
                <Card key={taita.id}>
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-brand-cream">
                        {resolveMediaUrl(taita.photoUrl) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={resolveMediaUrl(taita.photoUrl)!}
                            alt={taita.publicName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <HeartHandshake className="h-6 w-6" />
                        )}
                      </span>
                      <div>
                        <CardTitle className="text-2xl">{taita.publicName}</CardTitle>
                        {taita.lineage && (
                          <Badge variant="earth" className="mt-1">
                            Linaje: {taita.lineage}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm leading-relaxed text-brand-ink/80">
                    {taita.authorizedBio && <p>{taita.authorizedBio}</p>}
                    {taita.trajectory && (
                      <div>
                        <p className="font-semibold text-brand-forest">Trayectoria</p>
                        <p>{taita.trajectory}</p>
                      </div>
                    )}
                    {taita.experience && (
                      <div>
                        <p className="font-semibold text-brand-forest">Experiencia</p>
                        <p>{taita.experience}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
              </div>
              <PublicPagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                pageSize={pagination.pageSize}
                onPageChange={pagination.setPage}
                itemLabel="taitas"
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
