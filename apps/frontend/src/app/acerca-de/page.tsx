import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Button } from '@/components/ui/button';
import { PublicIdentitySection } from '@/features/public/components/public-identity-section';

export default function AcercaDePage() {
  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="flex-1">
        <PublicIdentitySection showFullLogo />

        <section className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-brand-forest/15 bg-brand-sand/45 p-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
                Camina con Nosotros
              </p>
              <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                ¿Te gustaría conocer nuestros próximos encuentros o conversar con el equipo?
              </h2>
              <p className="text-sm text-brand-ink/75">
                Explora el calendario ceremonial, conoce a nuestros Taitas acompañantes o escríbenos
                directamente para orientarte.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/ceremonias" className="gap-1.5">
                  Ver ceremonias
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/contacto">Contactarnos</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
