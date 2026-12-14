'use client';

import { Clock, Globe, Leaf, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { usePublicOverview } from '@/features/public/hooks/use-public-overview';
import { resolveMediaUrl } from '@/lib/media';

export function SiteFooter() {
  const overview = usePublicOverview().data;
  const siteName = overview?.siteName ?? 'Suma Kaugsai';
  const siteMotto = overview?.siteMotto ?? 'Vivir Bonito';
  const siteDescription =
    overview?.siteDescription ??
    'Maloca de sanación ancestral dedicada a la transmisión respetuosa de saberes tradicionales, acompañamiento espiritual y cultura viva.';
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

  const socials = [
    { label: 'Instagram', url: overview?.socialInstagram },
    { label: 'Facebook', url: overview?.socialFacebook },
    { label: 'YouTube', url: overview?.socialYoutube },
  ].filter((s): s is { label: string; url: string } => Boolean(s.url));

  return (
    <footer
      id="transparencia"
      className="border-t border-brand-forest/15 bg-brand-forest text-brand-cream"
    >
      <div className="mx-auto max-w-6xl px-6 py-12">
        <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Identidad */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-brand-cream/25 shadow-sm">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt={siteName} className="h-full w-full object-cover" />
                ) : (
                  <Leaf className="h-4 w-4 text-brand-forest" />
                )}
              </span>
              <div>
                <p className="font-serif text-xl font-semibold leading-none">{siteName}</p>
                <p className="text-[10px] uppercase tracking-[0.22em] text-brand-sand/80">
                  {siteMotto}
                </p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-brand-sand/80">{siteDescription}</p>
            {socials.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full border border-brand-cream/20 px-2.5 py-1 text-[11px] text-brand-sand hover:bg-brand-cream/10 hover:text-white"
                  >
                    <Globe className="h-3 w-3 text-brand-ochre" />
                    {s.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Navegación */}
          <div className="space-y-2 text-sm">
            <p className="font-serif text-lg font-semibold text-brand-cream">Navegación</p>
            <ul className="space-y-1.5 text-xs text-brand-sand/80">
              <li>
                <Link href="/acerca-de" className="hover:text-white">
                  Acerca de nosotros
                </Link>
              </li>
              {modules.store && (
                <li>
                  <Link href="/tienda" className="hover:text-white">
                    Tienda Virtual
                  </Link>
                </li>
              )}
              {modules.cabins && (
                <li>
                  <Link href="/cabanas" className="hover:text-white">
                    Cabañas
                  </Link>
                </li>
              )}
              {modules.culturalEvents && (
                <li>
                  <Link href="/eventos-culturales" className="hover:text-white">
                    Eventos Culturales
                  </Link>
                </li>
              )}
              {modules.ceremonies && (
                <li>
                  <Link href="/ceremonias" className="hover:text-white">
                    Ceremonias
                  </Link>
                </li>
              )}
              {modules.spiritualCleansings && (
                <li>
                  <Link href="/limpias-espirituales" className="hover:text-white">
                    Limpias Espirituales
                  </Link>
                </li>
              )}
              {modules.taitas && (
                <li>
                  <Link href="/taitas" className="hover:text-white">
                    Taitas
                  </Link>
                </li>
              )}
              {modules.memories && (
                <li>
                  <Link href="/memorias" className="hover:text-white">
                    Memorias
                  </Link>
                </li>
              )}
              <li>
                <Link href="/contacto" className="hover:text-white">
                  Contacto y orientación
                </Link>
              </li>
              <li>
                <Link href="/mi-cuenta" className="hover:text-white">
                  Mi cuenta
                </Link>
              </li>
            </ul>
          </div>

          {/* Contacto y Ubicación dinámicos */}
          <div className="space-y-2 text-sm">
            <p className="font-serif text-lg font-semibold text-brand-cream">
              Contacto y Ubicación
            </p>
            <ul className="space-y-2 text-xs text-brand-sand/80">
              {overview?.locationLabel && (
                <li className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                  <span>
                    {overview.locationLabel}
                    {overview.contactAddress ? ` — ${overview.contactAddress}` : ''}
                  </span>
                </li>
              )}
              {overview?.contactEmail && (
                <li className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                  <a href={`mailto:${overview.contactEmail}`} className="hover:text-white">
                    {overview.contactEmail}
                  </a>
                </li>
              )}
              {(overview?.contactPhone || overview?.contactWhatsapp) && (
                <li className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                  <span>{overview.contactPhone || overview.contactWhatsapp}</span>
                </li>
              )}
              {overview?.contactHours && (
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                  <span>{overview.contactHours}</span>
                </li>
              )}
            </ul>
          </div>

          {/* Ética y Ley 1581 */}
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2 text-brand-ochre">
              <ShieldCheck className="h-4 w-4" />
              <p className="font-medium">Compromiso Ético y Ley 1581</p>
            </div>
            <p className="text-xs leading-relaxed text-brand-sand/75">
              Las ceremonias tradicionales son espacios espirituales y culturales; no constituyen
              acto médico, diagnóstico ni tratamiento terapéutico. Los datos personales y sensibles
              se protegen bajo principios de confidencialidad, consentimiento expreso y cifrado.
            </p>
          </div>
        </div>

        <div className="mt-10 border-t border-brand-cream/15 pt-6 text-xs text-brand-sand/70">
          © {new Date().getFullYear()} {siteName} — {siteMotto}. Todos los derechos reservados.
        </div>
      </div>
    </footer>
  );
}
