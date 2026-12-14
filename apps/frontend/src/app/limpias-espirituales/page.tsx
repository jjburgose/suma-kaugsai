'use client';

import type {
  CleansingModality,
  CleansingRequestItem,
  CleansingTimeSlot,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Flame,
  HeartHandshake,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { SiteFooter } from '@/components/layout/site-footer';
import { SiteHeader } from '@/components/layout/site-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { cleansingsApi } from '@/features/spiritual-cleansings/services/cleansings-api';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

const MODALITY_LABELS: Record<CleansingModality, string> = {
  presencial_maloca: 'Presencial en la Maloca',
  domicilio: 'A domicilio / Hogar',
  virtual: 'Orientación a distancia (Virtual)',
};

const PRICING_LABELS: Record<string, string> = {
  tarifa_fija: 'Tarifa fija',
  aporte_voluntario: 'Aporte voluntario',
  por_definir: 'A definir con el Taita',
};

export default function SpiritualCleansingsPage() {
  const authStatus = useAuthStore((s) => s.status);

  const [selectedTaitaId, setSelectedTaitaId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [modality, setModality] = useState<CleansingModality>('presencial_maloca');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredTimeSlot, setPreferredTimeSlot] = useState<CleansingTimeSlot>('flexible');
  const [intention, setIntention] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdRequest, setCreatedRequest] = useState<CleansingRequestItem | null>(null);

  const taitasQuery = useQuery({
    queryKey: ['public', 'spiritual-cleansings', 'taitas'],
    queryFn: () => cleansingsApi.listPublicTaitas(),
    staleTime: 60_000,
  });

  const servicesQuery = useQuery({
    queryKey: ['public', 'spiritual-cleansings', 'services'],
    queryFn: () => cleansingsApi.listPublicServices(),
    staleTime: 60_000,
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      cleansingsApi.createRequest({
        taitaId: selectedTaitaId,
        serviceId: selectedServiceId,
        modality,
        preferredDate,
        preferredTimeSlot,
        intention: intention.trim(),
        consentAccepted: true as const,
      }),
    onSuccess: (created) => {
      setErrorMsg(null);
      setCreatedRequest(created);
      setIntention('');
      setConsentAccepted(false);
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const selectedTaita = taitasQuery.data?.find((t) => t.id === selectedTaitaId) ?? null;
  const availableServices = (servicesQuery.data ?? []).filter(
    (s) => !s.taitaId || s.taitaId === selectedTaitaId,
  );
  const selectedService = availableServices.find((s) => s.id === selectedServiceId) ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-brand-cream">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-8 max-w-3xl space-y-2">
          <Badge variant="earth" className="uppercase tracking-wider">
            Acompañamiento Espiritual
          </Badge>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest sm:text-5xl">
            Limpias Espirituales y Armonización
          </h1>
          <p className="text-sm leading-relaxed text-brand-ink/75">
            Solicita tu sesión de limpia espiritual, descarga o armonización seleccionando
            directamente al <strong>Taita</strong> con quien deseas caminar este espacio. Tu motivo
            e intención permanecen cifrados bajo reserva y Ley 1581.
          </p>
        </div>

        {/* Paso 1: Taitas disponibles */}
        <section className="mb-10 space-y-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-forest text-xs font-bold text-brand-cream">
              1
            </span>
            <h2 className="font-serif text-2xl font-semibold text-brand-forest">
              Selecciona al Taita para tu limpia espiritual
            </h2>
          </div>

          {taitasQuery.isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando Taitas disponibles...
            </div>
          ) : (taitasQuery.data?.length ?? 0) === 0 ? (
            <Alert variant="info">
              Aún no hay Taitas habilitados públicamente para agendamiento de limpias en línea.
              Puedes escribirnos en <Link href="/contacto" className="underline">Contacto</Link>{' '}
              para recibir orientación.
            </Alert>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {taitasQuery.data?.map((taita) => {
                const selected = taita.id === selectedTaitaId;
                const photo = resolveMediaUrl(taita.photoUrl);
                return (
                  <button
                    key={taita.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setSelectedTaitaId(taita.id);
                      if (taita.cleansingModalities.length > 0) {
                        setModality(taita.cleansingModalities[0]);
                      }
                    }}
                    className={`relative rounded-2xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ochre ${
                      selected
                        ? 'border-2 border-brand-forest bg-emerald-50/45 shadow-md ring-2 ring-brand-forest/15'
                        : 'border-brand-forest/15 bg-white/85 hover:border-brand-forest/40 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-sand/60 ring-2 ring-brand-forest/15">
                        {photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={photo}
                            alt={taita.publicName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <HeartHandshake className="h-6 w-6 text-brand-forest" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-serif text-lg font-semibold text-brand-forest">
                          {taita.publicName}
                        </p>
                        {taita.lineage && (
                          <p className="truncate text-xs text-brand-earth">{taita.lineage}</p>
                        )}
                      </div>
                      {selected ? (
                        <Badge variant="success" className="inline-flex shrink-0 items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Elegido
                        </Badge>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="h-5 w-5 shrink-0 rounded-full border-2 border-brand-forest/25 bg-white"
                        />
                      )}
                    </div>
                    <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-brand-ink/75">
                      {taita.cleansingSummary ||
                        taita.authorizedBio ||
                        'Acompañamiento espiritual tradicional con plantas y palabra limpia.'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {taita.cleansingModalities.map((m) => (
                        <Badge key={m} variant="muted">
                          {MODALITY_LABELS[m]}
                        </Badge>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Paso 2 y 3: Catálogo de tipos + Formulario */}
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-forest text-xs font-bold text-brand-cream">
                2
              </span>
              <h2 className="font-serif text-2xl font-semibold text-brand-forest">
                Elige el tipo de limpia espiritual
              </h2>
            </div>

            {servicesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando servicios...
              </div>
            ) : (
              <div className="space-y-3">
                {availableServices.map((srv) => {
                  const selected = srv.id === selectedServiceId;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setSelectedServiceId(srv.id);
                        setModality(srv.modality);
                      }}
                      className={`group relative w-full rounded-2xl border p-5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ochre ${
                        selected
                          ? 'border-2 border-brand-forest border-l-4 bg-emerald-50/45 shadow-md ring-2 ring-brand-forest/15'
                          : 'border-brand-forest/15 bg-white/85 hover:border-brand-forest/40 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-3.5">
                        {/* Indicador visual estilo radio-check */}
                        <span
                          aria-hidden="true"
                          className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            selected
                              ? 'border-brand-forest bg-brand-forest text-white'
                              : 'border-brand-forest/30 bg-white group-hover:border-brand-forest/60'
                          }`}
                        >
                          {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <p className="font-serif text-lg font-semibold text-brand-forest">
                                {srv.name}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-brand-ink/70">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3.5 w-3.5 text-brand-earth" />
                                  {srv.durationMinutes} min
                                </span>
                                <Badge variant="muted">{MODALITY_LABELS[srv.modality]}</Badge>
                              </div>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {selected && (
                                <Badge
                                  variant="success"
                                  className="inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Elegido
                                </Badge>
                              )}
                              <Badge
                                variant={srv.pricingMode === 'tarifa_fija' ? 'default' : 'ochre'}
                              >
                                {srv.pricingMode === 'tarifa_fija'
                                  ? formatCurrencyCOP(srv.price)
                                  : PRICING_LABELS[srv.pricingMode]}
                              </Badge>
                            </div>
                          </div>
                          <p className="mt-2.5 text-sm leading-relaxed text-brand-ink/80">
                            {srv.description}
                          </p>
                          {srv.preparationNotes && (
                            <p
                              className={`mt-2.5 rounded-xl px-3 py-2 text-xs ${
                                selected
                                  ? 'bg-white/90 text-brand-forest ring-1 ring-brand-forest/15'
                                  : 'bg-brand-sand/35 text-brand-forest'
                              }`}
                            >
                              <strong>Preparación sugerida:</strong> {srv.preparationNotes}
                            </p>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <Card className="sticky top-32 border-brand-forest/20 bg-white shadow-md">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl text-brand-forest">
                  <Flame className="h-5 w-5 text-brand-earth" />
                  Solicitar Limpia Espiritual
                </CardTitle>
                <p className="text-xs text-brand-ink/70">
                  La solicitud llega directamente al Taita elegido para valoración y agendamiento.
                </p>
              </CardHeader>

              <CardContent className="space-y-4">
                {authStatus !== 'authenticated' ? (
                  <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-cream/60 p-4 text-sm">
                    <p className="text-brand-ink/80">
                      Para proteger la reserva de tu intención y recibir el seguimiento del Taita,
                      inicia sesión o crea tu cuenta de <strong>Cliente</strong>.
                    </p>
                    <div className="flex gap-2">
                      <Button asChild size="sm">
                        <Link href="/auth/login?next=/limpias-espirituales">Ingresar</Link>
                      </Button>
                      <Button asChild variant="outline" size="sm">
                        <Link href="/auth/register">Crear cuenta</Link>
                      </Button>
                    </div>
                  </div>
                ) : createdRequest ? (
                  <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                      Solicitud enviada al Taita {createdRequest.taitaName}
                    </div>
                    <p className="text-xs">
                      Código de seguimiento:{' '}
                      <strong className="font-mono text-sm">{createdRequest.code}</strong>
                    </p>
                    <p className="text-xs">
                      Te notificaremos en la campanita y en <strong>Mi Cuenta</strong> cuando el
                      Taita confirme la fecha y hora de tu atención.
                    </p>
                    <div className="flex gap-2">
                      <Button asChild size="sm" className="flex-1">
                        <Link href="/mi-cuenta?seccion=limpias">Ver en Mi Cuenta</Link>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setCreatedRequest(null)}
                      >
                        Nueva solicitud
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form
                    className="space-y-3.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!selectedTaitaId) {
                        setErrorMsg('Selecciona primero al Taita con quien deseas realizar la limpia.');
                        return;
                      }
                      if (!selectedServiceId) {
                        setErrorMsg('Selecciona el tipo de limpia espiritual.');
                        return;
                      }
                      if (!consentAccepted) {
                        setErrorMsg('Debes aceptar el consentimiento confidencial (Ley 1581).');
                        return;
                      }
                      submitMutation.mutate();
                    }}
                  >
                    {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

                    <div className="space-y-2 rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-3.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-brand-earth">
                            1. Taita seleccionado
                          </p>
                          <p className="truncate font-semibold text-brand-forest">
                            {selectedTaita
                              ? selectedTaita.publicName
                              : 'Pendiente — elige un Taita arriba'}
                          </p>
                        </div>
                        {selectedTaita && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        )}
                      </div>

                      <div className="border-t border-brand-forest/10 pt-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-medium uppercase tracking-wide text-brand-earth">
                            2. Tipo de limpia elegida
                          </p>
                          <p className="truncate font-semibold text-brand-forest">
                            {selectedService
                              ? selectedService.name
                              : 'Pendiente — elige una limpia a la izquierda'}
                          </p>
                          {selectedService && (
                            <p className="text-[11px] text-brand-ink/65">
                              {selectedService.durationMinutes} min ·{' '}
                              {selectedService.pricingMode === 'tarifa_fija'
                                ? formatCurrencyCOP(selectedService.price)
                                : PRICING_LABELS[selectedService.pricingMode]}
                            </p>
                          )}
                        </div>
                        {selectedService && (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        )}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="preferredDate">Fecha preferida *</Label>
                        <Input
                          id="preferredDate"
                          type="date"
                          required
                          min={new Date().toISOString().slice(0, 10)}
                          value={preferredDate}
                          onChange={(e) => setPreferredDate(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="preferredTimeSlot">Franja horaria</Label>
                        <select
                          id="preferredTimeSlot"
                          className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                          value={preferredTimeSlot}
                          onChange={(e) =>
                            setPreferredTimeSlot(e.target.value as CleansingTimeSlot)
                          }
                        >
                          <option value="flexible">Flexible</option>
                          <option value="manana">Mañana</option>
                          <option value="tarde">Tarde</option>
                          <option value="noche">Noche</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="modality">Modalidad</Label>
                      <select
                        id="modality"
                        className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                        value={modality}
                        onChange={(e) => setModality(e.target.value as CleansingModality)}
                      >
                        <option value="presencial_maloca">Presencial en la Maloca</option>
                        <option value="domicilio">A domicilio / Hogar</option>
                        <option value="virtual">Orientación a distancia (Virtual)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="intention" className="flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5 text-brand-earth" />
                        Motivo o intención confidencial *
                      </Label>
                      <textarea
                        id="intention"
                        required
                        minLength={10}
                        rows={4}
                        className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                        value={intention}
                        onChange={(e) => setIntention(e.target.value)}
                        placeholder="Comparte brevemente tu intención o situación para que el Taita prepare tu acompañamiento..."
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
                        Comprendo que la limpia espiritual es un espacio tradicional (no sustituye
                        atención médica) y autorizo el resguardo cifrado de mi intención conforme a
                        la Ley 1581.
                      </span>
                    </label>

                    <Button
                      type="submit"
                      className="w-full"
                      disabled={submitMutation.isPending}
                    >
                      {submitMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Enviando solicitud cifrada...
                        </>
                      ) : (
                        <>
                          <Sparkles className="mr-1.5 h-4 w-4" />
                          Enviar solicitud al Taita
                        </>
                      )}
                    </Button>

                    <p className="flex items-center justify-center gap-1 text-[11px] text-brand-ink/60">
                      <ShieldCheck className="h-3.5 w-3.5 text-brand-forest" />
                      Protegido con cifrado autenticado AES-256-GCM
                    </p>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
