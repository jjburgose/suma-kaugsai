'use client';

import { DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE } from '@suma-kaugsai/shared-types';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, Clock, Loader2, MapPin, Users } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PublicPagination, usePublicPageState } from '@/components/ui/public-pagination';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { resolveCeremonyImageUrl } from '@/features/ceremonies/utils/ceremony-media';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';

export default function PublicCeremoniesPage() {
  const listRef = useRef<HTMLDivElement>(null);
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const ceremoniesPageSize =
    overview?.pagination?.ceremoniesPageSize ?? DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE;

  const { data, isLoading, error } = useQuery({
    queryKey: ['public', 'ceremonies'],
    queryFn: () => ceremoniesApi.listPublicCeremonies(),
  });

  const pagination = usePublicPageState(data ?? [], ceremoniesPageSize);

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

        <div ref={listRef} className="mt-10">
          {isLoading ? (
            <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
              <Loader2 className="h-5 w-5 animate-spin" />
              Consultando calendario de ceremonias...
            </div>
          ) : error ? (
            <Alert variant="error">
              No fue posible cargar las ceremonias: {(error as Error).message}
            </Alert>
          ) : !data || data.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center text-sm text-brand-ink/70">
                Por el momento no hay ceremonias publicadas en el calendario. Vuelve pronto o
                comunícate con la Maloca.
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
