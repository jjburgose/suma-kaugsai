'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Clock,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  ShieldCheck,
  Star,
  Store,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SocialLinksBadges } from '@/components/ui/social-links-fields';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storesApi } from '@/features/stores/services/stores-api';
import { buildWhatsAppWebUrl } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';

export default function PublicStorefrontDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';

  const storeQuery = useQuery({
    queryKey: ['public', 'store', slug],
    queryFn: () => storesApi.getPublicStoreBySlug(slug),
    enabled: Boolean(slug),
  });

  const store = storeQuery.data;
  const coverUrl = resolveMediaUrl(store?.coverImageUrl);
  const logoUrl = resolveMediaUrl(store?.logoUrl);

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />
      <div className="woven-divider" aria-hidden="true" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/tiendas"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a Tiendas Artesanales
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link href="/tienda">Catálogo general</Link>
          </Button>
        </div>

        {storeQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando vitrina artesanal...
          </div>
        ) : storeQuery.error || !store ? (
          <Alert variant="error">
            Esta vitrina artesanal no está disponible o no cuenta con publicación de marca
            habilitada. Puedes explorar los productos en la{' '}
            <Link href="/tienda" className="font-semibold underline">
              Tienda Artesanal general
            </Link>
            .
          </Alert>
        ) : (
          <div className="space-y-8">
            {/* Banner y cabecera de vitrina */}
            <Card className="overflow-hidden">
              <div className="relative h-52 w-full bg-brand-forest">
                {coverUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={coverUrl}
                    alt={store.name}
                    className="h-full w-full object-cover opacity-90"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-gradient-to-r from-brand-forest via-brand-moss to-brand-forest text-brand-cream/25">
                    <Store className="h-20 w-20" />
                  </div>
                )}
              </div>

              <CardContent className="relative p-6 pt-12 sm:p-8 sm:pt-14">
                <div className="absolute -top-12 left-6 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-brand-sand shadow-md sm:left-8">
                  {logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logoUrl} alt={store.name} className="h-full w-full object-cover" />
                  ) : (
                    <Store className="h-10 w-10 text-brand-forest" />
                  )}
                </div>

                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-8">
                    <div className="flex flex-wrap items-center gap-2">
                      {store.isOfficial && <Badge variant="ochre">Tienda Oficial</Badge>}
                      <Badge variant="success">
                        <ShieldCheck className="mr-1 h-3 w-3" />
                        Aliado verificado Suma Kaugsai
                      </Badge>
                    </div>

                    <h1 className="font-serif text-4xl font-semibold text-brand-forest">
                      {store.name}
                    </h1>

                    <p className="flex items-center gap-1.5 text-sm text-brand-ink/70">
                      <MapPin className="h-4 w-4 text-brand-earth" />
                      {store.city}
                      {store.department ? `, ${store.department}` : ''}
                    </p>

                    {store.description && (
                      <p className="whitespace-pre-line text-sm leading-relaxed text-brand-ink/85">
                        {store.description}
                      </p>
                    )}

                    {store.culturalFocus && (
                      <div className="rounded-xl border border-brand-forest/10 bg-brand-sand/35 p-4 text-xs leading-relaxed text-brand-ink/80">
                        <p className="mb-1 font-semibold uppercase tracking-wider text-brand-earth">
                          Identidad Cultural y Artesanal
                        </p>
                        <p>{store.culturalFocus}</p>
                      </div>
                    )}
                  </div>

                  {/* Panel lateral: logística y contactos SOLO si están habilitados */}
                  <div className="space-y-4 rounded-xl border border-brand-forest/15 bg-brand-sand/20 p-4 text-xs lg:col-span-4">
                    <div className="space-y-2">
                      <p className="font-semibold uppercase tracking-wider text-brand-earth">
                        Envíos y atención
                      </p>
                      <p className="flex items-center gap-1.5 text-brand-ink/80">
                        <Truck className="h-4 w-4 text-brand-forest" />
                        <span>
                          {store.allowsNationalShipping ? 'Envío nacional disponible' : 'Sin envío nacional'}
                          {store.allowsLocalPickup ? ' · Recogida local' : ''}
                        </span>
                      </p>
                      {store.allowsNationalShipping && store.defaultShippingFee > 0 && (
                        <p className="text-brand-ink/70">
                          Tarifa base de envío: {formatCurrencyCOP(store.defaultShippingFee)}
                        </p>
                      )}
                      {store.businessHours && (
                        <p className="flex items-center gap-1.5 text-brand-ink/75">
                          <Clock className="h-3.5 w-3.5 text-brand-earth" />
                          <span>{store.businessHours}</span>
                        </p>
                      )}
                    </div>

                    {(store.publicContact || store.publicAddress) && (
                      <div className="space-y-2 border-t border-brand-forest/10 pt-3">
                        <p className="font-semibold uppercase tracking-wider text-brand-earth">
                          Contacto directo autorizado
                        </p>
                        {store.publicContact?.phone && (
                          <p className="flex items-center gap-1.5 text-brand-ink/85">
                            <Phone className="h-3.5 w-3.5 text-brand-earth" />
                            <span>{store.publicContact.phone}</span>
                          </p>
                        )}
                        {store.publicContact?.email && (
                          <p className="flex items-center gap-1.5 text-brand-ink/85">
                            <Mail className="h-3.5 w-3.5 text-brand-earth" />
                            <span>{store.publicContact.email}</span>
                          </p>
                        )}
                        {store.publicContact?.whatsapp && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5 text-brand-ink/85">
                              <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                              <span>{store.publicContact.whatsapp}</span>
                            </span>
                            {(() => {
                              const wa = buildWhatsAppWebUrl(
                                store.publicContact.whatsapp,
                                `Hola ${store.name}, vi tu vitrina en Suma Kaugsai y quisiera consultar sobre tus artesanías.`,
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
                        {store.publicAddress && (
                          <p className="flex items-start gap-1.5 text-brand-ink/80">
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                            <span>{store.publicAddress}</span>
                          </p>
                        )}
                      </div>
                    )}

                    {store.publicSocialLinks && Object.keys(store.publicSocialLinks).length > 0 && (
                      <div className="border-t border-brand-forest/10 pt-3">
                        <p className="mb-2 font-semibold uppercase tracking-wider text-brand-earth">
                          Sitio web y redes
                        </p>
                        <SocialLinksBadges links={store.publicSocialLinks} />
                      </div>
                    )}

                    {!store.publicContact && !store.publicAddress && (
                      <p className="border-t border-brand-forest/10 pt-3 text-[11px] text-brand-ink/65">
                        Los pagos y el acompañamiento de tu compra se gestionan de forma segura a
                        través de Suma Kaugsai.
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Catálogo de productos de la tienda */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-serif text-3xl font-semibold text-brand-forest">
                  Catálogo de {store.name} ({store.products.length})
                </h2>
              </div>

              {store.products.length === 0 ? (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-brand-ink/65">
                    Esta tienda aún no tiene productos publicados en este momento.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {store.products.map((p) => {
                    const primaryImg = p.images.find((i) => i.isPrimary) ?? p.images[0];
                    const imgUrl = resolveMediaUrl(primaryImg?.url);
                    const hasPromo = p.promoPrice !== null && p.promoPrice < p.price;
                    return (
                      <Link key={p.id} href={`/tienda/${p.slug}`} className="group block">
                        <Card className="flex h-full flex-col overflow-hidden transition-all group-hover:-translate-y-0.5 group-hover:shadow-md">
                          <div className="h-44 w-full overflow-hidden bg-brand-sand/50">
                            {imgUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={imgUrl}
                                alt={p.name}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-brand-forest/30">
                                <Package className="h-10 w-10" />
                              </div>
                            )}
                          </div>
                          <CardContent className="flex flex-1 flex-col p-4">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-[11px] font-medium uppercase tracking-wider text-brand-earth">
                                {p.categoryName}
                              </span>
                              {(p.ratingCount ?? 0) > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-forest">
                                  <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                                  {(p.ratingAvg ?? 0).toFixed(1)}
                                </span>
                              )}
                            </div>
                            <h3 className="mt-1 line-clamp-2 font-serif text-lg font-semibold text-brand-forest group-hover:text-brand-moss">
                              {p.name}
                            </h3>
                            <div className="mt-auto flex items-baseline gap-2 pt-3">
                              <span className="font-serif text-lg font-semibold text-brand-forest">
                                {formatCurrencyCOP(p.effectivePrice)}
                              </span>
                              {hasPromo && (
                                <span className="text-xs text-brand-ink/45 line-through">
                                  {formatCurrencyCOP(p.price)}
                                </span>
                              )}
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
