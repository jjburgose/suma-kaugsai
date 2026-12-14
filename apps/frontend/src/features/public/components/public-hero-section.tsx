'use client';

import { ArrowRight, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

export function PublicHeroSection() {
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const siteMotto = overview?.siteMotto ?? 'Vivir Bonito';
  const siteDescription =
    overview?.siteDescription ??
    'Un espacio sereno para el encuentro respetuoso con los saberes tradicionales, el acompañamiento espiritual guiado por Taitas, el cuidado responsable de cada cliente y la preservación cultural a través de eventos, memorias y artesanías.';
  const locationLabel = overview?.locationLabel ?? 'Putumayo y Amazonía · Colombia';
  const logoUrl = resolveMediaUrl(overview?.logoUrl) ?? '/images/logo-icon.jpg';
  const modules = overview?.modulesVisibility ?? {
    ceremonies: true,
    spiritualCleansings: true,
    culturalEvents: true,
    cabins: true,
    taitas: true,
    memories: true,
    store: true,
  };

  return (
    <section id="proposito" className="mx-auto max-w-6xl px-6 pb-10 pt-4 lg:pb-14 lg:pt-5">
      <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
        <div className="space-y-5 lg:col-span-7">
          <Badge variant="earth" className="uppercase tracking-[0.18em]">
            {locationLabel}
          </Badge>
          <h1 className="font-serif text-4xl font-semibold leading-[1.08] text-brand-forest sm:text-6xl">
            {siteName}: <span className="italic text-brand-moss">{siteMotto}</span>
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-brand-ink/80 sm:text-lg">
            {siteDescription}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {modules.ceremonies && (
              <Button asChild size="lg">
                <Link href="/ceremonias" className="gap-2">
                  Explorar ceremonias
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {modules.store && (
              <Button asChild variant={modules.ceremonies ? 'outline' : 'default'} size="lg">
                <Link href="/tienda" className="gap-2">
                  Visitar tienda artesanal
                  {!modules.ceremonies && <ArrowRight className="h-4 w-4" />}
                </Link>
              </Button>
            )}
            {!modules.ceremonies && !modules.store && modules.cabins && (
              <Button asChild size="lg">
                <Link href="/cabanas" className="gap-2">
                  Explorar cabañas
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {!modules.ceremonies && !modules.store && !modules.cabins && modules.taitas && (
              <Button asChild size="lg">
                <Link href="/taitas" className="gap-2">
                  Conocer a los Taitas
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {!modules.ceremonies && !modules.store && !modules.cabins && !modules.taitas && (
              <Button asChild size="lg">
                <Link href="/contacto" className="gap-2">
                  Contactar a la Maloca
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </div>
          <p className="text-xs leading-relaxed text-brand-ink/65">
            Aviso importante: los encuentros y ceremonias tradicionales son espacios espirituales y
            culturales; no sustituyen valoración ni tratamiento médico profesional.
          </p>
        </div>

        <div className="lg:col-span-5">
          <Card className="border-brand-forest/20 bg-white/95 shadow-md">
            <CardHeader className="items-center pb-2 text-center">
              <div className="flex flex-col items-center">
                <div className="flex h-36 w-36 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 ring-1 ring-brand-forest/15 shadow-xs">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={logoUrl}
                    alt={`${siteName} — ${siteMotto}`}
                    className="h-full w-full rounded-full object-cover"
                  />
                </div>
                <p className="mt-3 font-serif text-2xl font-bold uppercase tracking-[0.08em] text-brand-forest">
                  {siteName}
                </p>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-brand-earth">
                  {siteMotto}
                </p>
              </div>
              <div className="flex items-center gap-2 pt-2 text-brand-earth">
                <Sparkles className="h-4 w-4" />
                <span className="text-xs font-semibold uppercase tracking-[0.16em]">
                  Filosofía del Buen Vivir
                </span>
              </div>
              <CardTitle className="text-2xl">Cuidado, respeto y palabra limpia</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm leading-relaxed text-brand-ink/80">
              <p className="text-center">
                Cada encuentro en la Maloca se prepara con antelación: acompañamiento antes y
                después de la ceremonia, cuidado confidencial y cupos limitados para preservar la
                armonía del círculo.
              </p>
              <div className="grid grid-cols-1 gap-3 rounded-lg bg-brand-sand/55 p-4 sm:grid-cols-2">
                <div>
                  <p className="font-serif text-xl font-semibold text-brand-forest">Privacidad</p>
                  <p className="text-xs text-brand-ink/70">
                    Cuidado confidencial y resguardo de tus datos personales
                  </p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brand-forest">
                    Acompañamiento
                  </p>
                  <p className="text-xs text-brand-ink/70">
                    Orientación cercana antes y después de cada encuentro
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
