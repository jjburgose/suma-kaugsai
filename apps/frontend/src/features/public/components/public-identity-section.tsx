'use client';

import { Compass, Eye, Heart, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

interface PublicIdentitySectionProps {
  showFullLogo?: boolean;
}

export function PublicIdentitySection({ showFullLogo = false }: PublicIdentitySectionProps) {
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const siteMotto = overview?.siteMotto ?? 'Vivir Bonito';
  const logoUrl = resolveMediaUrl(overview?.logoUrl) ?? '/images/logo-icon.jpg';

  const about =
    overview?.about ??
    'Somos una comunidad y Maloca dedicada a preservar y compartir los saberes tradicionales del Putumayo y la Amazonía en un entorno respetuoso, sereno y organizado.';
  const mission =
    overview?.mission ??
    'Acompañar procesos de bienestar espiritual y preservación cultural con palabra limpia, cuidado responsable de cada participante y profundo respeto por los saberes ancestrales.';
  const vision =
    overview?.vision ??
    'Consolidarnos como un referente de confianza, ética y transparencia en el encuentro cultural, el acompañamiento comunitario y la difusión del arte tradicional amazónico.';
  const valuesRaw =
    overview?.values ??
    'Respeto por el linaje · Palabra limpia · Cuidado confidencial · Transparencia comunitaria · Amor por el territorio';

  const valuesList = valuesRaw
    .split(/[·,]/)
    .map((v) => v.trim())
    .filter(Boolean);

  return (
    <section
      id="nosotros"
      className="border-b border-brand-forest/10 bg-white/75 py-8 sm:py-10"
    >
      <div className="mx-auto max-w-6xl px-6">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className={showFullLogo ? 'space-y-3 lg:col-span-7' : 'space-y-3 lg:col-span-12'}>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
              Acerca de Nosotros · {overview?.locationLabel ?? 'Tradición Inga · Putumayo'}
            </p>
            <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
              {siteName} — <span className="italic text-brand-moss">{siteMotto}</span>
            </h1>
            <p className="pt-1 text-base leading-relaxed text-brand-ink/80">{about}</p>
          </div>

          {showFullLogo && (
            <div className="flex justify-center lg:col-span-5">
              <div className="flex flex-col items-center rounded-2xl border border-brand-forest/15 bg-white px-8 py-6 text-center shadow-md">
                <div className="h-44 w-44 overflow-hidden rounded-full bg-white p-1.5 ring-1 ring-brand-forest/15 sm:h-48 sm:w-48">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logoUrl}
                    alt={`${siteName} — ${siteMotto}`}
                    className="h-full w-full rounded-full object-cover"
                  />
                </div>
                <p className="mt-4 font-serif text-2xl font-bold uppercase tracking-[0.08em] text-brand-forest">
                  {siteName}
                </p>
                <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.24em] text-brand-earth">
                  {siteMotto}
                </p>
              </div>
            </div>
          )}
        </div>

        {(mission || vision) && (
          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {mission && (
              <Card className="border-brand-forest/15 bg-brand-cream/55">
                <CardHeader>
                  <div className="flex items-center gap-2 text-brand-moss">
                    <Compass className="h-5 w-5" />
                    <CardTitle className="text-2xl">Misión</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-brand-ink/80">
                  {mission}
                </CardContent>
              </Card>
            )}
            {vision && (
              <Card className="border-brand-forest/15 bg-brand-cream/55">
                <CardHeader>
                  <div className="flex items-center gap-2 text-brand-earth">
                    <Eye className="h-5 w-5" />
                    <CardTitle className="text-2xl">Visión</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-brand-ink/80">
                  {vision}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {valuesList.length > 0 && (
          <div className="mt-6 rounded-xl border border-brand-forest/15 bg-brand-sand/35 p-5">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand-forest">
              <Heart className="h-4 w-4 text-brand-ochre" />
              Principios y Valores
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {valuesList.map((val) => (
                <span
                  key={val}
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand-forest/15 bg-white px-3 py-1 text-xs font-medium text-brand-forest"
                >
                  <Sparkles className="h-3 w-3 text-brand-ochre" />
                  {val}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
