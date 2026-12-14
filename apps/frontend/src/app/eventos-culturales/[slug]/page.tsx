'use client';

import type { PublicCulturalEventRegistrationResponse } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  Globe,
  Loader2,
  MapPin,
  Music,
  Printer,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageGalleryViewer } from '@/components/ui/image-gallery-viewer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QrCodeInline } from '@/components/ui/qr-code-card';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { culturalEventsApi } from '@/features/cultural-events/services/cultural-events-api';
import {
  buildEventTicketData,
  downloadEventTicketPng,
  printEventTicketPdf,
} from '@/features/cultural-events/utils/event-ticket';
import { formatHumanDateTime } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

export default function CulturalEventDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const user = useAuthStore((s) => s.user);
  const authStatus = useAuthStore((s) => s.status);

  const [guestFullName, setGuestFullName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [attendeesCount, setAttendeesCount] = useState(1);
  const [notes, setNotes] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [confirmation, setConfirmation] =
    useState<PublicCulturalEventRegistrationResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      const fullName = `${user.profile?.firstName ?? ''} ${user.profile?.lastName ?? ''}`.trim();
      if (fullName && !guestFullName) setGuestFullName(fullName);
      if (user.email && !guestEmail) setGuestEmail(user.email);
      if (user.profile?.phone && !guestPhone) setGuestPhone(user.profile.phone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const eventQuery = useQuery({
    queryKey: ['public', 'cultural-events', 'detail', slug],
    queryFn: () => culturalEventsApi.getPublicEventBySlug(slug),
    enabled: Boolean(slug),
  });

  const registerMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        guestFullName: guestFullName.trim(),
        guestEmail: guestEmail.trim(),
        guestPhone: guestPhone.trim() || undefined,
        attendeesCount: Number(attendeesCount) || 1,
        notes: notes.trim() || undefined,
        consentAccepted: true as const,
        website: honeypot,
      };
      if (authStatus === 'authenticated') {
        return culturalEventsApi.registerAuthenticated(slug, payload);
      }
      return culturalEventsApi.registerAsGuest(slug, payload);
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setConfirmation(res);
      void eventQuery.refetch();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const ev = eventQuery.data;

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <div className="mb-6">
          <Link
            href="/eventos-culturales"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-forest hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la agenda cultural
          </Link>
        </div>

        {eventQuery.isLoading ? (
          <div className="flex items-center gap-2 py-16 text-brand-forest">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando evento cultural...
          </div>
        ) : !ev ? (
          <Alert variant="error">No encontramos este evento cultural o ya no está disponible.</Alert>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {ev.coverImageUrl && (
                <div className="overflow-hidden rounded-2xl border border-brand-forest/15 bg-white shadow-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={resolveMediaUrl(ev.coverImageUrl) ?? ev.coverImageUrl}
                    alt={ev.title}
                    className="max-h-96 w-full object-cover"
                  />
                </div>
              )}

              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <Badge variant="ochre">{ev.category.name}</Badge>
                  <Badge variant={ev.isFree ? 'success' : 'default'}>
                    {ev.isFree ? 'Evento Gratuito' : formatCurrencyCOP(ev.price)}
                  </Badge>
                  <Badge variant="muted">{ev.modality}</Badge>
                </div>
                <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-4xl">
                  {ev.title}
                </h1>
                {ev.summary && <p className="text-base text-brand-ink/80">{ev.summary}</p>}
              </div>

              <Card>
                <CardContent className="space-y-4 pt-6 text-sm leading-relaxed text-brand-ink/85">
                  <div className="grid gap-3 rounded-xl bg-brand-sand/35 p-4 sm:grid-cols-2">
                    <div className="flex items-start gap-2">
                      <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                      <div>
                        <p className="font-semibold text-brand-forest">Fecha y horario</p>
                        <p className="text-xs text-brand-ink/75">
                          Inicio: {formatHumanDateTime(ev.startAt)}
                        </p>
                        <p className="text-xs text-brand-ink/75">
                          Fin: {formatHumanDateTime(ev.endAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      {ev.modality === 'virtual' ? (
                        <Globe className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                      ) : (
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-earth" />
                      )}
                      <div>
                        <p className="font-semibold text-brand-forest">Lugar</p>
                        <p className="text-xs text-brand-ink/75">
                          {ev.locationName} · {ev.city}
                          {ev.department ? `, ${ev.department}` : ''}
                        </p>
                        {ev.addressDetails && (
                          <p className="text-xs text-brand-ink/65">{ev.addressDetails}</p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="whitespace-pre-line">{ev.description}</div>

                  {ev.requirements && (
                    <div className="rounded-xl border border-brand-forest/15 bg-brand-cream/60 p-4">
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-brand-earth">
                        Recomendaciones y requisitos
                      </p>
                      <p className="whitespace-pre-line text-sm text-brand-ink/80">
                        {ev.requirements}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/10 pt-3 text-xs text-brand-ink/70">
                    <span>
                      Organiza: <strong className="text-brand-forest">{ev.organizer.name}</strong>
                    </span>
                    {ev.organizer.contactWhatsapp && (
                      <span>WhatsApp: {ev.organizer.contactWhatsapp}</span>
                    )}
                  </div>
                </CardContent>
              </Card>

              {ev.galleryUrls.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Galería del evento</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ImageGalleryViewer
                      images={ev.galleryUrls
                        .map((url) => resolveMediaUrl(url) ?? url)
                        .filter(Boolean)}
                      title={ev.title}
                    />
                  </CardContent>
                </Card>
              )}

              {(ev.memoriesCount ?? 0) > 0 && (
                <Card className="border-brand-ochre/40 bg-brand-ochre/10">
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
                    <div className="flex items-center gap-3">
                      <BookOpen className="h-6 w-6 text-brand-earth" />
                      <div>
                        <p className="font-serif text-lg font-semibold text-brand-forest">
                          Este evento tiene Memorias publicadas
                        </p>
                        <p className="text-xs text-brand-ink/75">
                          Explora las fotografías, videos y audios guardados en el archivo vivo de
                          Suma Kaugsai.
                        </p>
                      </div>
                    </div>
                    <Button asChild size="sm">
                      <Link href={`/memorias?tipo=evento_cultural`}>Ver Memorias</Link>
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Columna derecha: Inscripción */}
            <div className="lg:col-span-5">
              <Card className="sticky top-32 border-brand-forest/20 bg-white shadow-md">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-2xl text-brand-forest">
                    <Music className="h-5 w-5 text-brand-earth" />
                    Inscripción al Evento
                  </CardTitle>
                  {ev.maxCapacity !== null && (
                    <p className="flex items-center gap-1.5 text-xs text-brand-ink/70">
                      <Users className="h-3.5 w-3.5 text-brand-earth" />
                      {ev.availableSpots} cupos disponibles de {ev.maxCapacity}
                    </p>
                  )}
                </CardHeader>

                <CardContent className="space-y-4">
                  {ev.registrationMode === 'informativo' ? (
                    <Alert variant="info">
                      Este evento es de <strong>acceso libre / informativo</strong> y no requiere
                      inscripción previa en línea.
                    </Alert>
                  ) : ev.registrationMode === 'solo_registrados' &&
                    authStatus !== 'authenticated' ? (
                    <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-cream/60 p-4 text-sm">
                      <p className="text-brand-ink/80">
                        Este evento requiere iniciar sesión con tu cuenta de{' '}
                        <strong>Cliente</strong> para completar la inscripción.
                      </p>
                      <div className="flex gap-2">
                        <Button asChild size="sm">
                          <Link href="/auth/login">Ingresar</Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <Link href="/auth/register">Crear cuenta</Link>
                        </Button>
                      </div>
                    </div>
                  ) : confirmation ? (
                    <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950">
                      <div className="flex items-center gap-2 font-semibold">
                        <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                        ¡Inscripción registrada!
                      </div>
                      <p>{confirmation.message}</p>
                      <div className="flex flex-col items-center gap-2 rounded-lg bg-white p-3 text-center">
                        <QrCodeInline
                          value={`SUMA:EVT:${confirmation.registration.code}`}
                          label="QR de ingreso"
                          displayCode={confirmation.registration.code}
                          size={140}
                        />
                        <p className="text-[11px] text-brand-ink/65">
                          Presenta este código QR en la entrada para validar tu asistencia.
                        </p>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Button
                          type="button"
                          size="sm"
                          className="w-full gap-1.5"
                          onClick={() =>
                            void downloadEventTicketPng(
                              buildEventTicketData(confirmation.registration, ev),
                            )
                          }
                        >
                          <Download className="h-4 w-4" />
                          Descargar Ticket
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="w-full gap-1.5 bg-white"
                          onClick={() =>
                            void printEventTicketPdf(
                              buildEventTicketData(confirmation.registration, ev),
                            )
                          }
                        >
                          <Printer className="h-4 w-4" />
                          Imprimir / PDF
                        </Button>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => setConfirmation(null)}
                      >
                        Registrar otra persona
                      </Button>
                    </div>
                  ) : (
                    <form
                      className="space-y-3.5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!consentAccepted) {
                          setErrorMsg(
                            'Debes aceptar el consentimiento de datos personales (Ley 1581).',
                          );
                          return;
                        }
                        registerMutation.mutate();
                      }}
                    >
                      {ev.registrationMode === 'abierta_sin_registro' &&
                        authStatus !== 'authenticated' && (
                          <div className="rounded-lg bg-brand-sand/40 px-3 py-2 text-xs text-brand-forest">
                            <strong>Inscripción rápida sin cuenta:</strong> no necesitas crear
                            contraseña para reservar tu cupo.
                          </div>
                        )}

                      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

                      {/* Campo honeypot oculto anti-spam */}
                      <input
                        type="text"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        className="hidden"
                        aria-hidden="true"
                      />

                      <div className="space-y-1">
                        <Label htmlFor="guestFullName">Nombre completo *</Label>
                        <Input
                          id="guestFullName"
                          required
                          value={guestFullName}
                          onChange={(e) => setGuestFullName(e.target.value)}
                          placeholder="Tu nombre y apellido"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="guestEmail">Correo electrónico *</Label>
                        <Input
                          id="guestEmail"
                          type="email"
                          required
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="correo@ejemplo.com"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="guestPhone">Teléfono / WhatsApp</Label>
                          <Input
                            id="guestPhone"
                            value={guestPhone}
                            onChange={(e) => setGuestPhone(e.target.value)}
                            placeholder="+57 300 000 0000"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="attendeesCount">Cupos</Label>
                          <Input
                            id="attendeesCount"
                            type="number"
                            min={1}
                            max={10}
                            value={attendeesCount}
                            onChange={(e) => setAttendeesCount(Number(e.target.value) || 1)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="notes">Comentarios (opcional)</Label>
                        <Input
                          id="notes"
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Instrumento, inquietudes o nota breve..."
                        />
                      </div>

                      <label className="flex items-start gap-2 text-xs text-brand-ink/80">
                        <input
                          type="checkbox"
                          className="mt-0.5 h-4 w-4 accent-brand-forest"
                          checked={consentAccepted}
                          onChange={(e) => setConsentAccepted(e.target.checked)}
                        />
                        <span>
                          Autorizo el tratamiento de mis datos de contacto para gestionar mi
                          asistencia a este evento cultural conforme a la Ley 1581.
                        </span>
                      </label>

                      <Button
                        type="submit"
                        className="w-full"
                        disabled={
                          registerMutation.isPending ||
                          (ev.availableSpots !== null && ev.availableSpots <= 0)
                        }
                      >
                        {registerMutation.isPending ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Registrando inscripción...
                          </>
                        ) : ev.availableSpots !== null && ev.availableSpots <= 0 ? (
                          'Cupos agotados'
                        ) : ev.isFree ? (
                          'Confirmar inscripción gratuita'
                        ) : (
                          `Inscribirme (${formatCurrencyCOP(ev.price * (attendeesCount || 1))})`
                        )}
                      </Button>

                      <p className="flex items-center justify-center gap-1 text-[11px] text-brand-ink/60">
                        <ShieldCheck className="h-3.5 w-3.5 text-brand-forest" />
                        Confirmación inmediata con código único de asistencia
                      </p>
                    </form>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
