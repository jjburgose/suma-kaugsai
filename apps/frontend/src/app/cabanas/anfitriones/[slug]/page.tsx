'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BedDouble,
  Clock,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { SocialLinksBadges } from '@/components/ui/social-links-fields';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { buildWhatsAppWebUrl } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';

export default function PublicCabinHostDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';

  const hostQuery = useQuery({
    queryKey: ['public', 'cabin-host', slug],
    queryFn: () => cabinsApi.getPublicHostDetail(slug),
    enabled: Boolean(slug),
  });

  const host = hostQuery.data;
  const coverUrl = resolveMediaUrl(host?.coverImageUrl);
  const logoUrl = resolveMediaUrl(host?.logoUrl);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/cabanas"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al catálogo de Cabañas
          </Link>
        </div>

        {hostQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando perfil de entidad anfitriona...
          </div>
        ) : hostQuery.error || !host ? (
          <Alert variant="error">
            Esta vitrina de entidad anfitriona no está disponible o no cuenta con publicación de
            marca habilitada. Explora todas las cabañas en{' '}
            <Link href="/cabanas" className="font-semibold underline">
              Alojamiento y Cabañas
            </Link>
            .
          </Alert>
        ) : (
          <div className="space-y-8">
            <Card className="overflow-hidden">
              <div className="relative h-52 w-full bg-brand-forest">
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={host.name}
                    className="h-full w-full object-cover opacity-90"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-gradient-to-r from-brand-forest via-brand-moss to-brand-forest text-brand-cream/25">
                    <BedDouble className="h-20 w-20" />
                  </div>
                )}
              </div>

              <CardContent className="relative p-6 pt-12 sm:p-8 sm:pt-14">
                <div className="absolute -top-12 left-6 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand-sand shadow-md sm:left-8">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt={host.name} className="h-full w-full object-cover" />
                  ) : (
                    <BedDouble className="h-10 w-10 text-brand-forest" />
                  )}
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-8">
                    <Badge variant="success">
                      <ShieldCheck className="mr-1 h-3 w-3" />
                      Anfitrión verificado Suma Kaugsai
                    </Badge>
                    <h1 className="font-serif text-4xl font-semibold text-brand-forest">
                      {host.name}
                    </h1>
                    <p className="flex items-center gap-1.5 text-sm text-brand-ink/70">
                      <MapPin className="h-4 w-4 text-brand-earth" />
                      {host.city}
                      {host.department ? `, ${host.department}` : ''}
                    </p>

                    {host.description && (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-brand-ink/85">
                        {host.description}
                      </p>
                    )}

                    {host.culturalFocus && (
                      <div className="rounded-xl border border-brand-forest/10 bg-brand-sand/35 p-4 text-xs leading-relaxed text-brand-ink/80">
                        <p className="mb-1 font-semibold uppercase tracking-wider text-brand-earth">
                          Propósito Cultural y Territorial
                        </p>
                        <p>{host.culturalFocus}</p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 rounded-xl border border-brand-forest/15 bg-brand-sand/20 p-4 text-xs lg:col-span-4">
                    {(host.checkInTime || host.checkOutTime) && (
                      <div className="space-y-1.5">
                        <p className="font-semibold uppercase tracking-wider text-brand-earth">
                          Horarios de estadía
                        </p>
                        {host.checkInTime && (
                          <p className="flex items-center gap-1.5 text-brand-ink/80">
                            <Clock className="h-3.5 w-3.5 text-brand-forest" />
                            <span>Check-in: {host.checkInTime}</span>
                          </p>
                        )}
                        {host.checkOutTime && (
                          <p className="flex items-center gap-1.5 text-brand-ink/80">
                            <Clock className="h-3.5 w-3.5 text-brand-earth" />
                            <span>Check-out: {host.checkOutTime}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {host.policies && (
                      <div className="border-t border-brand-forest/10 pt-3">
                        <p className="mb-1 font-semibold uppercase tracking-wider text-brand-earth">
                          Políticas de estadía
                        </p>
                        <p className="whitespace-pre-line text-brand-ink/75">{host.policies}</p>
                      </div>
                    )}

                    {(host.publicContact || host.publicAddress) && (
                      <div className="space-y-2 border-t border-brand-forest/10 pt-3">
                        <p className="font-semibold uppercase tracking-wider text-brand-earth">
                          Contacto directo autorizado
                        </p>
                        {host.publicContact?.phone && (
                          <p className="flex items-center gap-1.5 text-brand-ink/85">
                            <Phone className="h-3.5 w-3.5 text-brand-earth" />
                            <span>{host.publicContact.phone}</span>
                          </p>
                        )}
                        {host.publicContact?.email && (
                          <p className="flex items-center gap-1.5 text-brand-ink/85">
                            <Mail className="h-3.5 w-3.5 text-brand-earth" />
                            <span>{host.publicContact.email}</span>
                          </p>
                        )}
                        {host.publicContact?.whatsapp && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5 text-brand-ink/85">
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                              <span>{host.publicContact.whatsapp}</span>
                            </span>
                            {(() => {
                              const wa = buildWhatsAppWebUrl(
                                host.publicContact.whatsapp,
                                `Hola ${host.name}, vi tus cabañas en Suma Kaugsai y quisiera consultar disponibilidad.`,
                              );
                              return wa ? (
                                <a
                                  href={wa}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                >
                                  WhatsApp Web
                                </a>
                              ) : null;
                            })()}
                          </div>
                        )}
                        {host.publicAddress && (
                          <p className="flex items-start gap-1.5 text-brand-ink/80">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                            <span>{host.publicAddress}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {host.publicSocialLinks && Object.keys(host.publicSocialLinks).length > 0 && (
                      <div className="border-t border-brand-forest/10 pt-3">
                        <p className="mb-2 font-semibold uppercase tracking-wider text-brand-earth">
                          Sitio web y redes
                        </p>
                        <SocialLinksBadges links={host.publicSocialLinks} />
                      </div>
                    )}

                    {!host.publicContact && !host.publicAddress && (
                      <p className="border-t border-brand-forest/10 pt-3 text-[11px] text-brand-ink/65">
                        Por privacidad y seguridad, la dirección exacta y el contacto directo se
                        revelan automáticamente al confirmar tu pago en Suma Kaugsai.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Cabañas del anfitrión */}
            <section className="space-y-4">
              <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                Cabañas de {host.name} ({host.cabins.length})
              </h2>

              {host.cabins.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-brand-ink/65">
                    Esta entidad anfitriona aún no tiene cabañas publicadas.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                  {host.cabins.map((c) => {
                    const imgUrl = resolveMediaUrl(c.coverImageUrl);
                    return (
                      <Link key={c.id} href={`/cabanas/${c.slug}`} className="group block">
                        <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                          <div className="h-48 w-full overflow-hidden bg-brand-forest/10">
                            {imgUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={imgUrl}
                                alt={c.name}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-brand-forest/35">
                                <BedDouble className="h-12 w-12" />
                              </div>
                            )}
                          </div>
                          <CardContent className="flex flex-1 flex-col p-5">
                            <div className="flex items-center justify-between gap-2 text-xs text-brand-ink/70">
                              <span className="inline-flex items-center gap-1 truncate">
                                <MapPin className="h-3.5 w-3.5 text-brand-earth" />
                                {c.city}
                              </span>
                              {c.ratingCount > 0 && (
                                <span className="inline-flex items-center gap-0.5 font-semibold text-brand-forest">
                                  <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                                  {c.ratingAvg.toFixed(1)} ({c.ratingCount})
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1.5 font-serif text-xl font-semibold text-brand-forest group-hover:text-brand-moss">
                              {c.name}
                            </h3>
                            {c.shortDesc && (
                              <p className="mt-1 line-clamp-2 text-xs text-brand-ink/70">
                                {c.shortDesc}
                              </p>
                            )}
                            <div className="mt-auto flex items-center justify-between border-t border-brand-forest/10 pt-3.5">
                              <span className="inline-flex items-center gap-1 text-xs text-brand-ink/70">
                                <Users className="h-3.5 w-3.5 text-brand-forest" />
                                Hasta {c.maxGuests} huéspedes
                              </span>
                              <span className="font-serif text-base font-semibold text-brand-forest">
                                {formatCurrencyCOP(c.pricePerNight, c.currency)}
                                <span className="font-sans text-xs font-normal text-brand-ink/60">
                                  {' '}
                                  / noche
                                </span>
                              </span>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
