'use client';

import type { ReservationDetail } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Home,
  Loader2,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { HealthScreeningFormModal } from '@/features/ceremonies/components/health-screening-form-modal';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { parseGuidanceTextToItems } from '@/features/ceremonies/utils/ceremony-guidance';
import { resolveCeremonyImageUrl } from '@/features/ceremonies/utils/ceremony-media';
import {
  formatCurrencyCOP,
  RESERVATION_STATUS_LABELS,
} from '@/features/ceremonies/utils/status-labels';
import { CEREMONY_SERVICE_CATEGORY_LABELS } from '@/features/finance/utils/finance-labels';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

export default function PublicCeremonyDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const queryClient = useQueryClient();
  const status = useAuthStore((s) => s.status);

  const [createdReservation, setCreatedReservation] = useState<ReservationDetail | null>(null);
  const [screeningModalOpen, setScreeningModalOpen] = useState(false);
  const [screeningCompleted, setScreeningCompleted] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  const ceremonyQuery = useQuery({
    queryKey: ['public', 'ceremony', slug],
    queryFn: () => ceremoniesApi.getPublicCeremony(slug),
    enabled: Boolean(slug),
  });

  const reserveMutation = useMutation({
    mutationFn: (allowWaitlist: boolean) => {
      if (!ceremonyQuery.data) throw new Error('Ceremonia no cargada');
      return ceremoniesApi.createReservation({
        ceremonyId: ceremonyQuery.data.id,
        allowWaitlist,
        selectedServices: selectedServiceIds.map((ceremonyServiceId) => ({
          ceremonyServiceId,
          quantity: 1,
        })),
      });
    },
    onSuccess: (reservation) => {
      setFeedbackError(null);
      setCreatedReservation(reservation);
      setScreeningModalOpen(true);
      void queryClient.invalidateQueries({ queryKey: ['public', 'ceremony', slug] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'ceremonies'] });
    },
    onError: (err) => {
      setFeedbackError(
        err instanceof ApiClientError
          ? err.message
          : 'No fue posible crear la solicitud de reserva.',
      );
    },
  });

  const ceremony = ceremonyQuery.data;
  const activeServices = (ceremony?.services ?? []).filter((s) => s.isActive);
  const includedServices = activeServices.filter((s) => s.isIncluded);
  const requiredExtraServices = activeServices.filter((s) => !s.isIncluded && s.isRequired);
  const optionalServices = activeServices.filter((s) => !s.isIncluded && !s.isRequired);

  const extraServicesTotal =
    requiredExtraServices.reduce((sum, s) => sum + s.price, 0) +
    optionalServices
      .filter((s) => selectedServiceIds.includes(s.id))
      .reduce((sum, s) => sum + s.price, 0);
  const estimatedTotal = (ceremony?.price ?? 0) + extraServicesTotal;

  function toggleOptionalService(serviceId: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId],
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-10">
        <Link
          href="/ceremonias"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al calendario
        </Link>

        {ceremonyQuery.isLoading ? (
          <div className="flex items-center gap-2 py-12 text-sm text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando detalles de la ceremonia...
          </div>
        ) : ceremonyQuery.error || !ceremony ? (
          <Alert variant="error" className="mt-6">
            No se encontró la ceremonia solicitada.
          </Alert>
        ) : (
          <div className="mt-6 grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={ceremony.availableSpots > 0 ? 'success' : 'earth'}>
                    {ceremony.availableSpots > 0
                      ? `${ceremony.availableSpots} de ${ceremony.maxCapacity} cupos disponibles`
                      : 'Cupos completos · Lista de espera'}
                  </Badge>
                  {ceremony.isFeatured && <Badge variant="ochre">Destacada</Badge>}
                </div>
                <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
                  {ceremony.title}
                </h1>
                {ceremony.summary && (
                  <p className="text-base text-brand-ink/80">{ceremony.summary}</p>
                )}
              </div>

              {resolveCeremonyImageUrl(ceremony) && (
                <div className="overflow-hidden rounded-xl border border-brand-forest/15 bg-brand-sand/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveCeremonyImageUrl(ceremony)!}
                    alt={ceremony.title}
                    className="max-h-96 w-full object-cover"
                  />
                </div>
              )}

              <Card>
                <CardHeader>
                  <CardTitle className="text-2xl">Sobre este encuentro</CardTitle>
                </CardHeader>
                <CardContent className="whitespace-pre-line text-sm leading-relaxed text-brand-ink/85">
                  {ceremony.description}
                </CardContent>
              </Card>

              {ceremony.maloca && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <Home className="h-5 w-5 text-brand-earth" />
                      Maloca anfitriona: {ceremony.maloca.name}
                    </CardTitle>
                    <p className="text-xs text-brand-ink/70">
                      {ceremony.maloca.location}
                      {ceremony.maloca.addressDetails
                        ? ` · ${ceremony.maloca.addressDetails}`
                        : ''}
                    </p>
                    {(ceremony.maloca.taitaName || ceremony.maloca.lineageOrCabildo) && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ceremony.maloca.taitaName && (
                          <Badge variant="ochre" className="text-[11px]">
                            Taita: {ceremony.maloca.taitaName}
                          </Badge>
                        )}
                        {ceremony.maloca.lineageOrCabildo && (
                          <Badge variant="muted" className="text-[11px]">
                            {ceremony.maloca.lineageOrCabildo}
                          </Badge>
                        )}
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {(() => {
                      const photos = Array.from(
                        new Set(
                          [
                            ceremony.maloca.coverImageUrl,
                            ...(ceremony.maloca.galleryUrls ?? []),
                          ]
                            .map((u) => resolveMediaUrl(u))
                            .filter((u): u is string => Boolean(u)),
                        ),
                      );
                      if (photos.length === 0) return null;
                      return (
                        <ImageGalleryViewer
                          images={photos}
                          title={ceremony.maloca.name}
                        />
                      );
                    })()}

                    {ceremony.maloca.amenities && (
                      <div className="flex flex-wrap gap-1.5">
                        {ceremony.maloca.amenities
                          .split(/[·,]/)
                          .map((a) => a.trim())
                          .filter(Boolean)
                          .map((amenity) => (
                            <Badge key={amenity} variant="muted" className="text-[11px]">
                              {amenity}
                            </Badge>
                          ))}
                      </div>
                    )}

                    {ceremony.maloca.mapUrl && (
                      <a
                        href={ceremony.maloca.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-forest hover:underline"
                      >
                        Ver ubicación en el mapa
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </CardContent>
                </Card>
              )}

              {ceremony.preparationInfo && (() => {
                const prepItems = parseGuidanceTextToItems(ceremony.preparationInfo);
                if (prepItems.length === 0) return null;
                return (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-2xl">Guía de preparación</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ul className="space-y-2 text-sm leading-relaxed text-brand-ink/85">
                        {prepItems.map((item, idx) => (
                          <li key={`prep-${idx}`} className="flex items-start gap-2.5">
                            <Check className="mt-1 h-4 w-4 shrink-0 text-brand-moss" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                );
              })()}

              {activeServices.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <Sparkles className="h-5 w-5 text-brand-ochre" />
                      Servicios y acompañamientos del encuentro
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    {includedServices.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-moss">
                          Incluidos en el aporte base
                        </p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {includedServices.map((srv) => (
                            <div
                              key={srv.id}
                              className="flex items-start gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 p-3"
                            >
                              <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                              <div>
                                <p className="font-medium text-brand-forest">{srv.name}</p>
                                <p className="text-xs text-brand-ink/65">
                                  {CEREMONY_SERVICE_CATEGORY_LABELS[srv.category]}
                                  {srv.description ? ` · ${srv.description}` : ''}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(optionalServices.length > 0 || requiredExtraServices.length > 0) && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                          Opcionales y complementarios (elige en el panel derecho)
                        </p>
                        <div className="space-y-2">
                          {[...requiredExtraServices, ...optionalServices].map((srv) => {
                            const soldOut =
                              srv.availableSpots !== null && srv.availableSpots <= 0;
                            const isChecked =
                              srv.isRequired || selectedServiceIds.includes(srv.id);
                            return (
                              <label
                                key={srv.id}
                                className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${
                                  isChecked
                                    ? 'border-brand-forest bg-brand-forest/5'
                                    : 'border-brand-forest/15 bg-white hover:bg-brand-sand/25'
                                } ${soldOut ? 'cursor-not-allowed opacity-60' : ''}`}
                              >
                                <div className="flex items-start gap-2.5">
                                  <input
                                    type="checkbox"
                                    disabled={srv.isRequired || soldOut || Boolean(createdReservation)}
                                    checked={isChecked}
                                    onChange={() => toggleOptionalService(srv.id)}
                                    className="mt-1 accent-brand-forest"
                                  />
                                  <div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="font-medium text-brand-forest">
                                        {srv.name}
                                      </span>
                                      <Badge variant="muted" className="text-[10px]">
                                        {CEREMONY_SERVICE_CATEGORY_LABELS[srv.category]}
                                      </Badge>
                                      {srv.isRequired && (
                                        <Badge variant="ochre" className="text-[10px]">
                                          Obligatorio
                                        </Badge>
                                      )}
                                      {srv.maxCapacity !== null && (
                                        <span className="text-[11px] text-brand-ink/65">
                                          {soldOut
                                            ? 'Agotado'
                                            : `${srv.availableSpots} de ${srv.maxCapacity} cupos`}
                                        </span>
                                      )}
                                    </div>
                                    {srv.description && (
                                      <p className="mt-0.5 text-xs text-brand-ink/70">
                                        {srv.description}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <span className="shrink-0 text-xs font-semibold text-brand-forest">
                                  + {formatCurrencyCOP(srv.price, ceremony.currency)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}

              {(ceremony.requirements || ceremony.conditions) && (() => {
                const reqItems = parseGuidanceTextToItems(ceremony.requirements);
                const condItems = parseGuidanceTextToItems(ceremony.conditions);
                if (reqItems.length === 0 && condItems.length === 0) return null;
                return (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-2xl">Requisitos y normas de convivencia</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm leading-relaxed text-brand-ink/85">
                      {reqItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="font-semibold text-brand-forest">Requisitos</p>
                          <ul className="space-y-1.5">
                            {reqItems.map((item, idx) => (
                              <li key={`req-${idx}`} className="flex items-start gap-2.5">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {condItems.length > 0 && (
                        <div className="space-y-2">
                          <p className="font-semibold text-brand-forest">Condiciones</p>
                          <ul className="space-y-1.5">
                            {condItems.map((item, idx) => (
                              <li key={`cond-${idx}`} className="flex items-start gap-2.5">
                                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })()}

              {ceremony.taitas.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-2xl">Taitas acompañantes</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {ceremony.taitas.map((taita) => (
                      <div
                        key={taita.taitaId}
                        className="flex items-center gap-3 rounded-lg border border-brand-forest/15 bg-brand-sand/35 p-4"
                      >
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-sm font-semibold text-brand-cream">
                          {resolveMediaUrl(taita.photoUrl) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={resolveMediaUrl(taita.photoUrl)!}
                              alt={taita.publicName}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            taita.publicName[0]?.toUpperCase()
                          )}
                        </span>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-serif text-xl font-semibold text-brand-forest">
                              {taita.publicName}
                            </p>
                            {taita.isLead && <Badge variant="earth">Guía principal</Badge>}
                          </div>
                          {taita.lineage && (
                            <p className="mt-1 text-xs text-brand-ink/75">
                              Linaje autorizado: {taita.lineage}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Columna de reserva */}
            <div className="lg:col-span-4">
              <Card className="sticky top-24 border-brand-forest/20 shadow-md">
                <CardHeader>
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                    {extraServicesTotal > 0 ? 'Total estimado con servicios' : 'Aporte de participación'}
                  </p>
                  <CardTitle className="text-3xl">
                    {formatCurrencyCOP(estimatedTotal, ceremony.currency)}
                  </CardTitle>
                  {extraServicesTotal > 0 && (
                    <p className="text-xs text-brand-ink/70">
                      Base {formatCurrencyCOP(ceremony.price, ceremony.currency)} + Servicios{' '}
                      {formatCurrencyCOP(extraServicesTotal, ceremony.currency)}
                    </p>
                  )}
                  {ceremony.allowPartialPayment && (
                    <p className="text-xs font-medium text-brand-moss">
                      Permite anticipo desde el {ceremony.minDepositPercent}% (
                      {formatCurrencyCOP(
                        Math.ceil((estimatedTotal * ceremony.minDepositPercent) / 100),
                        ceremony.currency,
                      )}
                      )
                    </p>
                  )}
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2.5 text-xs text-brand-ink/80">
                    <div className="flex items-start gap-2">
                      <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-brand-moss" />
                      <div>
                        <p className="font-medium text-brand-forest">Inicio</p>
                        <p>{new Date(ceremony.startAt).toLocaleString('es-CO')}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-moss" />
                      <div>
                        <p className="font-medium text-brand-forest">Duración</p>
                        <p>{ceremony.durationHours} hora(s)</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                      <div>
                        <p className="font-medium text-brand-forest">{ceremony.location}</p>
                        {ceremony.locationDetails && <p>{ceremony.locationDetails}</p>}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Users className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                      <div>
                        <p className="font-medium text-brand-forest">Disponibilidad real</p>
                        <p>
                          {ceremony.availableSpots} disponibles · {ceremony.occupiedSpots} ocupados
                          {ceremony.waitlistCount > 0
                            ? ` · ${ceremony.waitlistCount} en lista de espera`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  {feedbackError && <Alert variant="error">{feedbackError}</Alert>}

                  {createdReservation ? (
                    <div className="space-y-3 rounded-lg border border-emerald-200 bg-emerald-50/80 p-4 text-xs text-emerald-950">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                        Reserva {createdReservation.code} registrada
                      </div>
                      <p>
                        Estado actual:{' '}
                        <strong>{RESERVATION_STATUS_LABELS[createdReservation.status]}</strong>
                        {createdReservation.waitlistPosition
                          ? ` (Posición #${createdReservation.waitlistPosition})`
                          : ''}
                      </p>
                      {!screeningCompleted ? (
                        <Button
                          size="sm"
                          className="w-full"
                          onClick={() => setScreeningModalOpen(true)}
                        >
                          Completar tamizaje confidencial
                        </Button>
                      ) : (
                        <p className="font-medium text-emerald-800">
                          Tamizaje confidencial cifrado y enviado correctamente.
                        </p>
                      )}
                      <Button asChild variant="outline" size="sm" className="w-full">
                        <Link href="/mi-cuenta">Ver en Mi Cuenta</Link>
                      </Button>
                    </div>
                  ) : status === 'authenticated' ? (
                    <div className="space-y-2.5">
                      {ceremony.availableSpots > 0 ? (
                        <Button
                          className="w-full"
                          disabled={reserveMutation.isPending}
                          onClick={() => reserveMutation.mutate(false)}
                        >
                          {reserveMutation.isPending && (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          )}
                          Solicitar reserva
                        </Button>
                      ) : (
                        <Button
                          variant="earth"
                          className="w-full"
                          disabled={reserveMutation.isPending}
                          onClick={() => reserveMutation.mutate(true)}
                        >
                          {reserveMutation.isPending && (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          )}
                          Unirme a lista de espera
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <Button asChild className="w-full">
                        <Link href={`/auth/login?next=/ceremonias/${ceremony.slug}`}>
                          Inicia sesión para reservar
                        </Link>
                      </Button>
                      <Button asChild variant="outline" className="w-full">
                        <Link href="/auth/register">Crear cuenta</Link>
                      </Button>
                    </div>
                  )}

                  <div className="flex items-start gap-2 rounded-md bg-brand-sand/50 p-3 text-[11px] leading-relaxed text-brand-ink/75">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-forest" />
                    <span>
                      Al solicitar tu reserva completarás el tamizaje confidencial de seguridad
                      (cifrado AES-256-GCM). El pago solo se habilita tras la aprobación operativa.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      {createdReservation && (
        <HealthScreeningFormModal
          open={screeningModalOpen}
          onClose={() => setScreeningModalOpen(false)}
          reservationId={createdReservation.id}
          reservationCode={createdReservation.code}
          onSuccess={() => setScreeningCompleted(true)}
        />
      )}

      <SiteFooter />
    </div>
  );
}
