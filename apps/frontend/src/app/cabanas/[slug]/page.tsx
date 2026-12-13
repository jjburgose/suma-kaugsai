'use client';

import type { CabinBookingItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SocialLinksBadges } from '@/components/ui/social-links-fields';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { PaymentModal } from '@/features/finance/components/payment-modal';
import {
  CABIN_AVAILABILITY_LABELS,
  CABIN_AVAILABILITY_VARIANTS,
  CEREMONY_SERVICE_CATEGORY_LABELS,
} from '@/features/finance/utils/finance-labels';
import { buildWhatsAppWebUrl } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function formatDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default function CabinDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params?.slug ?? '';
  const authStatus = useAuthStore((s) => s.status);

  const cabinQuery = useQuery({
    queryKey: ['public', 'cabin', slug],
    queryFn: () => cabinsApi.getPublicDetail(slug),
    enabled: Boolean(slug),
  });

  const cabin = cabinQuery.data;

  const today = useMemo(() => new Date(), []);
  const tomorrow = useMemo(() => new Date(today.getTime() + 24 * 60 * 60 * 1000), [today]);
  const inThreeDays = useMemo(() => new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000), [today]);

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [checkIn, setCheckIn] = useState(formatDateInput(tomorrow));
  const [checkOut, setCheckOut] = useState(formatDateInput(inThreeDays));
  const [guests, setGuests] = useState(2);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<CabinBookingItem | null>(null);

  const photos = useMemo(() => {
    if (!cabin) return [];
    const list: string[] = [];
    if (cabin.coverImageUrl) list.push(cabin.coverImageUrl);
    for (const url of cabin.galleryUrls) {
      if (!list.includes(url)) list.push(url);
    }
    return list;
  }, [cabin]);

  const includedServices = useMemo(
    () => (cabin?.services ?? []).filter((s) => s.isIncluded),
    [cabin],
  );
  const optionalServices = useMemo(
    () => (cabin?.services ?? []).filter((s) => !s.isIncluded),
    [cabin],
  );

  const nights = useMemo(() => {
    const start = new Date(`${checkIn}T12:00:00Z`);
    const end = new Date(`${checkOut}T12:00:00Z`);
    const diff = Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
    return Number.isFinite(diff) && diff > 0 ? diff : 0;
  }, [checkIn, checkOut]);

  const baseSubtotal = cabin ? nights * cabin.pricePerNight : 0;
  const servicesSubtotal = useMemo(
    () =>
      optionalServices
        .filter((s) => selectedExtraIds.includes(s.id))
        .reduce((acc, s) => acc + s.price, 0),
    [optionalServices, selectedExtraIds],
  );
  const totalAmount = baseSubtotal + servicesSubtotal;

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!cabin) throw new Error('Cabaña no cargada');
      return cabinsApi.createBooking({
        cabinId: cabin.id,
        checkIn,
        checkOut,
        guests,
        selectedServiceIds: selectedExtraIds,
        guestNotes: notes.trim() || undefined,
      });
    },
    onSuccess: (booking) => {
      setBookingError(null);
      setCreatedBooking(booking);
    },
    onError: (err) => {
      setBookingError(
        err instanceof ApiClientError
          ? err.message
          : 'No fue posible crear la reserva. Verifica las fechas e intenta nuevamente.',
      );
    },
  });

  function toggleExtraService(id: string) {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function handleBookingSubmit() {
    setBookingError(null);
    if (authStatus !== 'authenticated') {
      router.push(`/auth/login?next=${encodeURIComponent(`/cabanas/${slug}`)}`);
      return;
    }
    if (nights < 1) {
      setBookingError('La fecha de salida debe ser posterior a la fecha de llegada.');
      return;
    }
    bookMutation.mutate();
  }

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Link
          href="/cabanas"
          className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al catálogo de cabañas
        </Link>

        {cabinQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando detalles de la cabaña...
          </div>
        ) : cabinQuery.isError || !cabin ? (
          <Card className="border-brand-forest/15 bg-white">
            <CardContent className="py-16 text-center space-y-3">
              <p className="font-serif text-2xl font-semibold text-brand-forest">
                Cabaña no encontrada
              </p>
              <p className="text-sm text-brand-ink/70">
                Esta cabaña pudo haber sido desactivada o no está disponible actualmente.
              </p>
              <Button asChild variant="outline">
                <Link href="/cabanas">Ver otras cabañas</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-8">
            {/* Título y resumen superior */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={CABIN_AVAILABILITY_VARIANTS[cabin.availabilityStatus]}>
                    {CABIN_AVAILABILITY_LABELS[cabin.availabilityStatus]}
                  </Badge>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-brand-forest">
                    <Star className="h-4 w-4 fill-yellow-400 text-yellow-500" />
                    {cabin.ratingCount > 0
                      ? `${cabin.ratingAvg.toFixed(1)} (${cabin.ratingCount} reseña${cabin.ratingCount === 1 ? '' : 's'})`
                      : 'Nueva publicación'}
                  </span>
                </div>
                <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-4xl">
                  {cabin.name}
                </h1>
                <p className="flex flex-wrap items-center gap-1.5 text-sm text-brand-ink/75">
                  <MapPin className="h-4 w-4 text-brand-ochre" />
                  {cabin.city}
                  {cabin.department ? `, ${cabin.department}` : ''}
                  {cabin.approxLocation ? ` · ${cabin.approxLocation}` : ''}
                </p>
              </div>
            </div>

            {/* Galería de fotografías */}
            <div className="space-y-3">
              <div className="relative aspect-[16/9] max-h-[460px] w-full overflow-hidden rounded-2xl border border-brand-forest/15 bg-brand-sand/50">
                {photos[selectedPhotoIdx] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={resolveMediaUrl(photos[selectedPhotoIdx]) ?? photos[selectedPhotoIdx]}
                    alt={cabin.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-brand-forest/35">
                    <BedDouble className="h-16 w-16" />
                  </div>
                )}
              </div>
              {photos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {photos.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setSelectedPhotoIdx(idx)}
                      className={`relative h-16 w-24 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                        idx === selectedPhotoIdx
                          ? 'border-brand-forest ring-2 ring-brand-ochre/40'
                          : 'border-transparent opacity-75 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveMediaUrl(url) ?? url}
                        alt={`Vista ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Cuerpo en 2 columnas: detalles izquierda + reserva derecha */}
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-7">
                {/* Capacidad */}
                <div className="flex flex-wrap gap-3 rounded-xl border border-brand-forest/15 bg-white p-4 text-sm text-brand-forest">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Users className="h-4 w-4 text-brand-ochre" />
                    Hasta {cabin.maxGuests} huéspedes
                  </span>
                  <span className="text-brand-forest/30">·</span>
                  <span>
                    {cabin.bedrooms} habitaci{cabin.bedrooms === 1 ? 'ón' : 'ones'}
                  </span>
                  <span className="text-brand-forest/30">·</span>
                  <span>
                    {cabin.beds} cama{cabin.beds === 1 ? '' : 's'}
                  </span>
                  <span className="text-brand-forest/30">·</span>
                  <span>
                    {cabin.bathrooms} baño{cabin.bathrooms === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Descripción */}
                <Card className="border-brand-forest/15 bg-white">
                  <CardHeader>
                    <CardTitle className="text-xl">Sobre este espacio</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm leading-relaxed text-brand-ink/80">
                    {cabin.shortDesc && (
                      <p className="font-medium text-brand-forest">{cabin.shortDesc}</p>
                    )}
                    <p className="whitespace-pre-line">{cabin.description}</p>
                  </CardContent>
                </Card>

                {/* Servicios incluidos y adicionales */}
                <Card className="border-brand-forest/15 bg-white">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <Sparkles className="h-5 w-5 text-brand-ochre" />
                      Servicios y Comodidades
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    {includedServices.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-ink/60">
                          Incluidos en la tarifa
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {includedServices.map((srv) => (
                            <div
                              key={srv.id}
                              className="flex items-start gap-2 rounded-lg bg-brand-sand/35 p-2.5 text-xs"
                            >
                              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                              <div>
                                <p className="font-medium text-brand-forest">{srv.name}</p>
                                <p className="text-[11px] text-brand-ink/60">
                                  {CEREMONY_SERVICE_CATEGORY_LABELS[srv.category]}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {optionalServices.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-ink/60">
                          Servicios adicionales opcionales
                        </p>
                        <div className="space-y-2">
                          {optionalServices.map((srv) => {
                            const checked = selectedExtraIds.includes(srv.id);
                            return (
                              <label
                                key={srv.id}
                                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 text-xs transition-colors ${
                                  checked
                                    ? 'border-brand-forest bg-brand-sand/40'
                                    : 'border-brand-forest/15 bg-white hover:bg-brand-sand/20'
                                }`}
                              >
                                <span className="flex items-start gap-2.5">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => toggleExtraService(srv.id)}
                                    className="mt-0.5 h-4 w-4 accent-brand-forest"
                                  />
                                  <span>
                                    <span className="block font-semibold text-brand-forest">
                                      {srv.name}
                                    </span>
                                    <span className="text-[11px] text-brand-ink/65">
                                      {CEREMONY_SERVICE_CATEGORY_LABELS[srv.category]}
                                      {srv.description ? ` · ${srv.description}` : ''}
                                    </span>
                                  </span>
                                </span>
                                <span className="shrink-0 font-semibold text-brand-forest">
                                  +{formatCurrencyCOP(srv.price, cabin.currency)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {includedServices.length === 0 && optionalServices.length === 0 && (
                      <p className="text-sm text-brand-ink/65">
                        Alojamiento básico equipado para tu estancia.
                      </p>
                    )}
                  </CardContent>
                </Card>

                {/* Entidad Anfitriona (con privacidad estricta) */}
                <Card className="border-brand-forest/15 bg-white">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <Building2 className="h-5 w-5 text-brand-forest" />
                      Entidad anfitriona
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-start gap-3">
                      {resolveMediaUrl(cabin.host.logoUrl) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={resolveMediaUrl(cabin.host.logoUrl)!}
                          alt={cabin.host.name}
                          className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-brand-forest/15"
                        />
                      ) : (
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                          <Building2 className="h-5 w-5" />
                        </span>
                      )}
                      <div>
                        <p className="font-serif text-lg font-semibold text-brand-forest">
                          {cabin.host.name}
                        </p>
                        <p className="text-xs text-brand-ink/65">
                          {cabin.host.city}
                          {cabin.host.department ? `, ${cabin.host.department}` : ''}
                        </p>
                        <p className="mt-2 text-sm leading-relaxed text-brand-ink/80">
                          {cabin.host.shortDesc}
                        </p>
                      </div>
                    </div>

                    {cabin.publicHostContact &&
                      (cabin.publicHostContact.phone ||
                        cabin.publicHostContact.whatsapp ||
                        cabin.publicHostContact.address) && (
                        <div className="space-y-1.5 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-3 text-xs text-brand-forest">
                          <p className="font-semibold">Contacto autorizado por Suma Kaugsai</p>
                          {cabin.publicHostContact.phone && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 text-brand-earth" />
                              Tel: {cabin.publicHostContact.phone}
                            </p>
                          )}
                          {cabin.publicHostContact.whatsapp && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="flex items-center gap-1.5">
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-700" />
                                WhatsApp: {cabin.publicHostContact.whatsapp}
                              </span>
                              {(() => {
                                const wa = buildWhatsAppWebUrl(
                                  cabin.publicHostContact.whatsapp,
                                  `Hola, vi la cabaña "${cabin.name}" en Suma Kaugsai y quisiera consultar un detalle.`,
                                );
                                return wa ? (
                                  <a
                                    href={wa}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                                  >
                                    Abrir WhatsApp
                                  </a>
                                ) : null;
                              })()}
                            </div>
                          )}
                          {cabin.publicHostContact.address && (
                            <p className="flex items-center gap-1.5">
                              <MapPin className="h-3.5 w-3.5 text-brand-ochre" />
                              {cabin.publicHostContact.address}
                            </p>
                          )}
                        </div>
                      )}

                    {cabin.publicSocialLinks &&
                      Object.keys(cabin.publicSocialLinks).length > 0 && (
                        <div className="space-y-1.5 rounded-lg border border-brand-forest/15 bg-white p-3 text-xs">
                          <p className="font-semibold text-brand-forest">
                            Sitio web y redes sociales autorizadas
                          </p>
                          <SocialLinksBadges links={cabin.publicSocialLinks} />
                        </div>
                      )}

                    <div className="flex items-start gap-2 rounded-lg border border-brand-ochre/30 bg-brand-sand/35 p-3 text-xs text-brand-ink/80">
                      <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                      <span>
                        <strong>Privacidad y reserva protegida:</strong> La dirección exacta,
                        indicaciones de llegada, teléfono y WhatsApp de {cabin.host.name} se
                        desbloquean automáticamente en <em>Mi Cuenta</em> una vez confirmado tu
                        pago.
                      </span>
                    </div>

                    {cabin.host.showBrandPublicly && (
                      <div className="pt-1">
                        <Link
                          href={`/cabanas/anfitriones/${cabin.host.slug}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-forest hover:underline"
                        >
                          Ver perfil y todas las cabañas de {cabin.host.name} →
                        </Link>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Reseñas verificadas */}
                <Card className="border-brand-forest/15 bg-white">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <Star className="h-5 w-5 fill-yellow-400 text-yellow-500" />
                      Reseñas verificadas ({cabin.ratingCount})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    {cabin.reviews.length === 0 ? (
                      <p className="text-sm text-brand-ink/65">
                        Aún no hay reseñas publicadas. Los huéspedes con reserva confirmada pueden
                        calificar su estadía desde Mi Cuenta.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {cabin.reviews.map((rev) => (
                          <div
                            key={rev.id}
                            className="border-b border-brand-forest/10 pb-3 last:border-b-0 last:pb-0"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-brand-forest">
                                {rev.authorName}
                              </p>
                              <div className="flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((st) => (
                                  <Star
                                    key={st}
                                    className={`h-3.5 w-3.5 ${
                                      st <= rev.rating
                                        ? 'fill-yellow-400 text-yellow-500'
                                        : 'text-brand-forest/20'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>
                            <p className="text-[11px] text-brand-ink/55">
                              {new Date(rev.createdAt).toLocaleDateString('es-CO')}
                            </p>
                            {rev.comment && (
                              <p className="mt-1.5 text-sm text-brand-ink/80">{rev.comment}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Widget de reserva sticky */}
              <div className="lg:col-span-5">
                <Card className="sticky top-24 border-brand-forest/20 bg-white shadow-md">
                  <CardHeader className="border-b border-brand-forest/10 pb-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="font-serif text-2xl font-bold text-brand-forest">
                          {formatCurrencyCOP(cabin.pricePerNight, cabin.currency)}
                        </span>
                        <span className="text-xs text-brand-ink/65"> / noche</span>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-forest">
                        <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                        {cabin.ratingCount > 0 ? cabin.ratingAvg.toFixed(1) : 'Nueva'}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-4">
                    {cabin.availabilityStatus !== 'disponible' && (
                      <Alert variant="info">
                        Esta cabaña se encuentra actualmente marcada como{' '}
                        <strong>{CABIN_AVAILABILITY_LABELS[cabin.availabilityStatus]}</strong> y no
                        admite nuevas reservas en este momento.
                      </Alert>
                    )}

                    {bookingError && <Alert variant="error">{bookingError}</Alert>}

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Llegada (Check-in)</Label>
                        <Input
                          type="date"
                          value={checkIn}
                          min={formatDateInput(today)}
                          onChange={(e) => setCheckIn(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Salida (Check-out)</Label>
                        <Input
                          type="date"
                          value={checkOut}
                          min={checkIn}
                          onChange={(e) => setCheckOut(e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Huéspedes (máx. {cabin.maxGuests})</Label>
                      <select
                        value={guests}
                        onChange={(e) => setGuests(Number(e.target.value))}
                        className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                      >
                        {Array.from({ length: cabin.maxGuests }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n} huésped{n === 1 ? '' : 'es'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs">Notas para tu estadía (opcional)</Label>
                      <Input
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ej: Hora estimada de llegada"
                      />
                    </div>

                    {/* Resumen de tarifa */}
                    <div className="space-y-2 rounded-lg bg-brand-sand/40 p-3 text-xs">
                      <div className="flex justify-between text-brand-ink/80">
                        <span>
                          {formatCurrencyCOP(cabin.pricePerNight, cabin.currency)} × {nights} noche
                          {nights === 1 ? '' : 's'}
                        </span>
                        <span className="font-medium text-brand-forest">
                          {formatCurrencyCOP(baseSubtotal, cabin.currency)}
                        </span>
                      </div>
                      {servicesSubtotal > 0 && (
                        <div className="flex justify-between text-brand-ink/80">
                          <span>Servicios adicionales ({selectedExtraIds.length})</span>
                          <span className="font-medium text-brand-forest">
                            {formatCurrencyCOP(servicesSubtotal, cabin.currency)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-brand-forest/15 pt-2 text-sm font-bold text-brand-forest">
                        <span>Total estimado</span>
                        <span>{formatCurrencyCOP(totalAmount, cabin.currency)}</span>
                      </div>
                    </div>

                    <Button
                      className="w-full"
                      size="lg"
                      disabled={
                        cabin.availabilityStatus !== 'disponible' ||
                        nights < 1 ||
                        bookMutation.isPending
                      }
                      onClick={handleBookingSubmit}
                    >
                      {bookMutation.isPending ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <CalendarDays className="mr-2 h-4 w-4" />
                      )}
                      {authStatus === 'authenticated'
                        ? 'Solicitar reserva y pagar'
                        : 'Inicia sesión para reservar'}
                    </Button>

                    <p className="flex items-start gap-1.5 text-[11px] text-brand-ink/65">
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-forest" />
                      Una vez aprobado tu pago recibirás la dirección exacta y el contacto directo
                      del anfitrión en tu cuenta.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </main>

      {createdBooking && (
        <PaymentModal
          open={Boolean(createdBooking)}
          onClose={() => {
            setCreatedBooking(null);
            router.push('/mi-cuenta');
          }}
          targetType="cabin_booking"
          targetId={createdBooking.id}
          targetCode={createdBooking.code}
          targetTitle={`${createdBooking.cabinName} (${createdBooking.nights} noches)`}
          totalAmount={createdBooking.totalAmount}
          balanceDue={createdBooking.totalAmount}
          currency={createdBooking.currency}
          onSuccess={() => {
            // El usuario verá el comprobante registrado y al cerrar irá a Mi Cuenta
          }}
        />
      )}

      <SiteFooter />
    </div>
  );
}
