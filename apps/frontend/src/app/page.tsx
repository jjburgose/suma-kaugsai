import { Calendar, HeartHandshake, ShieldCheck, Store } from 'lucide-react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PublicCommunitySections } from '@/features/public/components/public-community-sections';
import { PublicHeroSection } from '@/features/public/components/public-hero-section';
import { PublicShowcaseSection } from '@/features/public/components/public-showcase-section';

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="flex-1">
        <PublicHeroSection />

        {/* Pilares */}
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

              <Card>
                <CardHeader>
                  <ShieldCheck className="mb-2 h-6 w-6 text-brand-forest" />
                  <CardTitle className="text-xl">Cuidado Confidencial</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                  Consentimiento informado bajo Ley 1581 y módulo de tamizaje estrictamente
                  segregado del resto de la operación.
                </CardContent>
              </Card>

              <Card id="tienda">
                <CardHeader>
                  <Store className="mb-2 h-6 w-6 text-brand-ochre" />
                  <CardTitle className="text-xl">Tienda Cultural</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-brand-ink/75">
                  Artesanías, libros, elementos ceremoniales y productos culturales con inventario
                  controlado y trazabilidad.
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        {/* Próximas ceremonias y productos destacados */}
        <PublicShowcaseSection />

        <PublicCommunitySections />
      </main>

      <SiteFooter />
    </div>
  );
}
