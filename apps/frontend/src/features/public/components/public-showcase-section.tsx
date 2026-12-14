'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, MapPin, ShoppingBag, Users } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storeApi } from '@/features/store/services/store-api';
import { resolveMediaUrl } from '@/lib/media';

export function PublicShowcaseSection() {
  const ceremoniesQuery = useQuery({
    queryKey: ['public', 'home', 'ceremonies'],
    queryFn: () => ceremoniesApi.listPublicCeremonies(),
  });

  const productsQuery = useQuery({
    queryKey: ['public', 'home', 'products'],
    queryFn: () => storeApi.listPublicProducts({ page: 1, limit: 4 }),
  });

  const ceremonies = (ceremoniesQuery.data ?? []).slice(0, 3);
  const products = (productsQuery.data?.items ?? []).slice(0, 4);

  return (
    <section className="mx-auto max-w-6xl space-y-16 px-6 py-16">
      {/* Próximas Ceremonias */}
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
              Agenda Abierta
            </p>
            <h2 className="font-serif text-4xl font-semibold text-brand-forest">
              Próximas ceremonias
            </h2>
            <p className="text-sm text-brand-ink/75">
              Encuentros con cupos cuidados, preparación previa y acompañamiento de nuestros Taitas.
            </p>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/ceremonias" className="gap-1.5">
              Ver calendario completo
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        {ceremonies.length === 0 ? (
          <Card className="border-brand-forest/15 bg-white/80">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 py-8">
              <div>
                <p className="font-serif text-2xl font-semibold text-brand-forest">
                  Próximamente nuevas fechas ceremoniales
                </p>
                <p className="mt-1 text-sm text-brand-ink/70">
                  Consulta nuestro calendario o escríbenos para conocer los próximos encuentros en la
                  Maloca.
                </p>
              </div>
              <Button asChild>
                <Link href="/ceremonias">Ir a ceremonias</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {ceremonies.map((c) => {
              const cover = resolveMediaUrl(c.coverImageUrl);
              return (
                <Card
                  key={c.id}
                  className="flex flex-col overflow-hidden border-brand-forest/15 bg-white transition-shadow hover:shadow-md"
                >
                  {cover && (
                    <div className="h-44 w-full overflow-hidden bg-brand-sand/40">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={cover}
                        alt={c.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={c.availableSpots > 0 ? 'success' : 'earth'}>
                        {c.availableSpots > 0
                          ? `${c.availableSpots} cupo(s) disponibles`
                          : 'Lista de espera'}
                      </Badge>
                      {c.isFeatured && <Badge variant="ochre">Destacada</Badge>}
                    </div>
                    <CardTitle className="pt-1 text-2xl">{c.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between space-y-4">
                    <div className="space-y-1.5 text-xs text-brand-ink/75">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-brand-moss" />
                        {new Date(c.startAt).toLocaleDateString('es-CO', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                        {c.location}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-brand-forest" />
                        {c.occupiedSpots}/{c.maxCapacity} cupos ocupados
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-brand-forest/10 pt-3">
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-brand-ink/55">
                          Aporte base
                        </p>
                        <p className="font-serif text-xl font-semibold text-brand-forest">
                          {formatCurrencyCOP(c.price, c.currency)}
                        </p>
                      </div>
                      <Button asChild size="sm">
                        <Link href={`/ceremonias/${c.slug}`}>Ver detalles</Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Tienda Artesanal Destacada */}
      {products.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Artesanías y Saberes
              </p>
              <h2 className="font-serif text-4xl font-semibold text-brand-forest">
                Tienda artesanal
              </h2>
              <p className="text-sm text-brand-ink/75">
                Tejidos, libros, piezas artesanales y elementos tradicionales elaborados con
                respeto por el territorio.
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/tienda" className="gap-1.5">
                Explorar toda la tienda
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => {
              const primaryImg =
                p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url ?? null;
              const imgUrl = resolveMediaUrl(primaryImg);

              return (
                <Link
                  key={p.id}
                  href={`/tienda/${p.slug}`}
                  className="group flex flex-col overflow-hidden rounded-xl border border-brand-forest/15 bg-white transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="flex h-44 w-full items-center justify-center overflow-hidden bg-brand-sand/40">
                    {imgUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={imgUrl}
                        alt={p.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <ShoppingBag className="h-10 w-10 text-brand-forest/30" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-brand-earth">
                        {p.categoryName}
                      </p>
                      <h3 className="mt-1 line-clamp-2 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                        {p.name}
                      </h3>
                    </div>
                    <p className="mt-3 font-semibold text-brand-forest">
                      {formatCurrencyCOP(p.effectivePrice)}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
