'use client';

import { registerSchema, type RegisterInput } from '@suma-kaugsai/shared-validation';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CheckCircle2,
  Loader2,
  Sparkles,
  Store,
  User,
  UserPlus,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SocialLinksFields } from '@/components/ui/social-links-fields';
import { PartnerCommercialTermsCard } from '@/features/auth/components/partner-commercial-terms-card';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cleanSocialLinksMap } from '@/lib/contact-links';
import { ApiClientError } from '@/services/api-client';

type RegisterStep = 1 | 2;

export default function RegisterPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [step, setStep] = useState<RegisterStep>(1);
  const [wantsStore, setWantsStore] = useState(false);
  const [wantsCabin, setWantsCabin] = useState(false);

  const [personal, setPersonal] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    acceptedTerms: false,
    marketingConsent: false,
  });

  const [storeForm, setStoreForm] = useState({
    name: '',
    city: '',
    department: '',
    contactWhatsapp: '',
    socialLinks: {} as Record<string, string>,
    culturalFocus: '',
    shortDesc: '',
    requestedAddonIds: [] as string[],
  });

  const [cabinForm, setCabinForm] = useState({
    name: '',
    city: '',
    department: '',
    contactWhatsapp: '',
    socialLinks: {} as Record<string, string>,
    culturalFocus: '',
    shortDesc: '',
    requestedAddonIds: [] as string[],
  });

  const [acceptedCommercialTerms, setAcceptedCommercialTerms] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isPartner = wantsStore || wantsCabin;
  const isOnlyParticipant = !wantsStore && !wantsCabin;

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  function selectOnlyParticipant() {
    setWantsStore(false);
    setWantsCabin(false);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    const accountTypes: Array<'participant' | 'store_owner' | 'cabin_host'> = ['participant'];
    if (wantsStore) accountTypes.push('store_owner');
    if (wantsCabin) accountTypes.push('cabin_host');

    const rawPayload = {
      firstName: personal.firstName,
      lastName: personal.lastName,
      email: personal.email,
      phone: personal.phone.trim() ? personal.phone.trim() : undefined,
      password: personal.password,
      accountTypes,
      ...(wantsStore
        ? {
            initialStore: {
              name: storeForm.name,
              city: storeForm.city,
              department: storeForm.department,
              contactWhatsapp: storeForm.contactWhatsapp.trim() || personal.phone.trim() || undefined,
              socialLinks: cleanSocialLinksMap(storeForm.socialLinks),
              culturalFocus: storeForm.culturalFocus,
              shortDesc: storeForm.shortDesc,
              requestedAddonIds: storeForm.requestedAddonIds,
            },
          }
        : {}),
      ...(wantsCabin
        ? {
            initialCabinHost: {
              name: cabinForm.name,
              city: cabinForm.city,
              department: cabinForm.department,
              contactWhatsapp: cabinForm.contactWhatsapp.trim() || personal.phone.trim() || undefined,
              socialLinks: cleanSocialLinksMap(cabinForm.socialLinks),
              culturalFocus: cabinForm.culturalFocus,
              shortDesc: cabinForm.shortDesc,
              requestedAddonIds: cabinForm.requestedAddonIds,
            },
          }
        : {}),
      acceptedTerms: personal.acceptedTerms as true,
      acceptedCommercialTerms: isPartner ? acceptedCommercialTerms : false,
      marketingConsent: personal.marketingConsent,
    };

    const parsed = registerSchema.safeParse(rawPayload);
    if (!parsed.success) {
      const mapped: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join('.');
        if (!mapped[key]) mapped[key] = issue.message;
      }
      setFieldErrors(mapped);
      setErrorMessage('Revisa los campos resaltados antes de continuar.');
      return;
    }

    setIsSubmitting(true);
    try {
      const session = await authApi.register(parsed.data as RegisterInput);
      setSession(session.accessToken, session.user);
      try {
        const verification = await authApi.getVerificationStatus();
        if (verification.requiresImmediateVerification) {
          router.replace('/auth/verify-email?from=register');
          return;
        }
      } catch {
        // continuar a Mi Cuenta si no se puede consultar estado de verificación
      }
      router.replace(isPartner ? '/mi-cuenta?registro=aliado' : '/mi-cuenta');
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo completar el registro. Verifica tus datos.',
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card
      className={`w-full border-brand-forest/20 shadow-md transition-all ${
        step === 2 && isPartner ? 'max-w-2xl' : 'max-w-xl'
      }`}
    >
      <CardHeader className="space-y-3 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
          <UserPlus className="h-5 w-5" />
        </div>
        <div>
          <CardTitle className="text-3xl">Crear cuenta en Suma Kaugsai</CardTitle>
          <p className="mt-1 text-sm text-brand-ink/70">
            {step === 1
              ? 'Primero cuéntanos cómo deseas participar en nuestra comunidad.'
              : isPartner
                ? 'Completa tus datos personales y la propuesta inicial de tu proyecto.'
                : 'Completa tus datos básicos para gestionar ceremonias, compras y reservas.'}
          </p>
        </div>

        {/* Indicador de pasos */}
        <div className="mx-auto flex items-center justify-center gap-2 pt-1 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
              step === 1
                ? 'bg-brand-forest text-white'
                : 'bg-brand-sand/80 text-brand-forest'
            }`}
          >
            1. Tipo de cliente
          </span>
          <span className="h-px w-6 bg-brand-forest/25" />
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
              step === 2
                ? 'bg-brand-forest text-white'
                : 'bg-brand-sand/60 text-brand-ink/60'
            }`}
          >
            2. Datos y confirmación
          </span>
        </div>
      </CardHeader>

      <CardContent>
        {errorMessage && (
          <Alert variant="error" className="mb-4">
            {errorMessage}
          </Alert>
        )}

        {step === 1 ? (
          <div className="space-y-4">
            {/* Opción 1: Cliente */}
            <button
              type="button"
              onClick={selectOnlyParticipant}
              className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-all ${
                isOnlyParticipant
                  ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/25'
                  : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
              }`}
            >
              <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                <User className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-serif text-lg font-semibold text-brand-forest">
                    Cliente Suma Kaugsai
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="success">Activación inmediata</Badge>
                    {isOnlyParticipant && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-brand-ink/75">
                  Reserva ceremonias, compra artesanías y productos culturales en nuestras tiendas y
                  alquila cabañas en armonía con la naturaleza.
                </p>
              </div>
            </button>

            <div className="relative py-1 text-center">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-brand-forest/15" />
              </div>
              <span className="relative bg-white px-3 text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                O participa también como aliado (puedes elegir uno o ambos)
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {/* Opción 2: Vendedor / Tienda Artesanal */}
              <button
                type="button"
                onClick={() => setWantsStore((v) => !v)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  wantsStore
                    ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/25'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-ochre/15 text-brand-ochre">
                      <Store className="h-5 w-5" />
                    </span>
                    {wantsStore ? (
                      <CheckCircle2 className="h-5 w-5 text-brand-forest" />
                    ) : (
                      <Badge variant="ochre">Con aprobación</Badge>
                    )}
                  </div>
                  <p className="mt-3 font-serif text-lg font-semibold text-brand-forest">
                    Vendedor / Tienda Artesanal
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-brand-ink/75">
                    Administra una o múltiples tiendas/locales que expongan cultura, artesanías,
                    libros o saberes tradicionales.
                  </p>
                </div>
                <p className="mt-3 text-[11px] font-medium text-brand-earth">
                  Tarifa por venta o servicios adicionales mensuales opcionales
                </p>
              </button>

              {/* Opción 3: Anfitrión de Cabañas */}
              <button
                type="button"
                onClick={() => setWantsCabin((v) => !v)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  wantsCabin
                    ? 'border-brand-forest bg-brand-forest/5 ring-2 ring-brand-forest/25'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-moss/15 text-brand-moss">
                      <BedDouble className="h-5 w-5" />
                    </span>
                    {wantsCabin ? (
                      <CheckCircle2 className="h-5 w-5 text-brand-forest" />
                    ) : (
                      <Badge variant="ochre">Con aprobación</Badge>
                    )}
                  </div>
                  <p className="mt-3 font-serif text-lg font-semibold text-brand-forest">
                    Anfitrión de Cabañas
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-brand-ink/75">
                    Publica y gestiona una o múltiples entidades o complejos de alquiler de cabañas
                    y alojamiento rural.
                  </p>
                </div>
                <p className="mt-3 text-[11px] font-medium text-brand-moss">
                  Contactos protegidos por defecto · Múltiples entidades permitidas
                </p>
              </button>
            </div>

            {isPartner && (
              <div className="flex items-start gap-2 rounded-lg bg-brand-sand/50 p-3 text-xs text-brand-ink/80">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-ochre" />
                <span>
                  Tu cuenta incluirá también permisos de <strong>Cliente</strong> para que
                  puedas comprar o asistir a ceremonias. Podrás registrar más locales o entidades de
                  cabañas después desde tu panel.
                </span>
              </div>
            )}

            <Button type="button" className="w-full" onClick={() => setStep(2)}>
              Continuar con{' '}
              {isOnlyParticipant
                ? 'cuenta de Cliente'
                : wantsStore && wantsCabin
                  ? 'Tienda Artesanal + Cabañas'
                  : wantsStore
                    ? 'Tienda Artesanal'
                    : 'Anfitrión de Cabañas'}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Resumen de selección + volver */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-sand/45 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-brand-ink/70">Perfil elegido:</span>
                <Badge variant="default">Cliente</Badge>
                {wantsStore && <Badge variant="ochre">Tienda Artesanal</Badge>}
                {wantsCabin && <Badge variant="ochre">Anfitrión de Cabañas</Badge>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setStep(1);
                }}
                className="inline-flex items-center gap-1 font-semibold text-brand-forest hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Cambiar tipo
              </button>
            </div>

            {/* Datos personales */}
            <div className="space-y-3.5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="firstName">Nombre *</Label>
                  <Input
                    id="firstName"
                    autoComplete="given-name"
                    value={personal.firstName}
                    onChange={(e) => setPersonal((p) => ({ ...p, firstName: e.target.value }))}
                  />
                  {fieldErrors.firstName && (
                    <p className="text-xs text-red-700">{fieldErrors.firstName}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lastName">Apellido *</Label>
                  <Input
                    id="lastName"
                    autoComplete="family-name"
                    value={personal.lastName}
                    onChange={(e) => setPersonal((p) => ({ ...p, lastName: e.target.value }))}
                  />
                  {fieldErrors.lastName && (
                    <p className="text-xs text-red-700">{fieldErrors.lastName}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Correo electrónico *</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="tu@correo.com"
                    value={personal.email}
                    onChange={(e) => setPersonal((p) => ({ ...p, email: e.target.value }))}
                  />
                  {fieldErrors.email && <p className="text-xs text-red-700">{fieldErrors.email}</p>}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone">
                    Teléfono / WhatsApp {isPartner ? '(recomendado)' : '(opcional)'}
                  </Label>
                  <Input
                    id="phone"
                    placeholder="+57 300 000 0000"
                    value={personal.phone}
                    onChange={(e) => setPersonal((p) => ({ ...p, phone: e.target.value }))}
                  />
                  {fieldErrors.phone && <p className="text-xs text-red-700">{fieldErrors.phone}</p>}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña segura *</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo 10 caracteres"
                  value={personal.password}
                  onChange={(e) => setPersonal((p) => ({ ...p, password: e.target.value }))}
                />
                <p className="text-xs text-brand-ink/60">
                  Debe tener al menos 10 caracteres, mayúscula, minúscula, número y símbolo.
                </p>
                {fieldErrors.password && (
                  <p className="text-xs text-red-700">{fieldErrors.password}</p>
                )}
              </div>
            </div>

            {/* Bloque inicial Tienda Artesanal */}
            {wantsStore && (
              <div className="space-y-3 rounded-xl border border-brand-forest/20 bg-white p-4">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-brand-ochre" />
                  <h3 className="font-serif text-lg font-semibold text-brand-forest">
                    Tu primera Tienda / Local Cultural
                  </h3>
                </div>
                <p className="text-xs text-brand-ink/70">
                  Luego podrás agregar logo, portada, datos de facturación, cuenta bancaria y crear
                  locales adicionales desde tu panel.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="storeName">Nombre de la tienda o local *</Label>
                    <Input
                      id="storeName"
                      placeholder="Ej: Artesanías del Valle de Sibundoy"
                      value={storeForm.name}
                      onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                    />
                    {fieldErrors['initialStore.name'] && (
                      <p className="text-xs text-red-700">{fieldErrors['initialStore.name']}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="storeCity">Ciudad *</Label>
                    <Input
                      id="storeCity"
                      placeholder="Ej: Sibundoy"
                      value={storeForm.city}
                      onChange={(e) => setStoreForm((f) => ({ ...f, city: e.target.value }))}
                    />
                    {fieldErrors['initialStore.city'] && (
                      <p className="text-xs text-red-700">{fieldErrors['initialStore.city']}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="storeDepartment">Departamento (opcional)</Label>
                    <Input
                      id="storeDepartment"
                      placeholder="Ej: Putumayo"
                      value={storeForm.department}
                      onChange={(e) => setStoreForm((f) => ({ ...f, department: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="storeWhatsapp">WhatsApp de la tienda (para revisión)</Label>
                    <Input
                      id="storeWhatsapp"
                      placeholder="+57 300 000 0000"
                      value={storeForm.contactWhatsapp}
                      onChange={(e) =>
                        setStoreForm((f) => ({ ...f, contactWhatsapp: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="storeCulturalFocus">
                    ¿Qué expresión cultural representa tu tienda? *
                  </Label>
                  <textarea
                    id="storeCulturalFocus"
                    rows={3}
                    value={storeForm.culturalFocus}
                    onChange={(e) => setStoreForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                    placeholder="Describe las artesanías, saberes tradicionales, cultura regional o productos culturales que ofrecerás. Este dato es clave para la aprobación."
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/40"
                  />
                  {fieldErrors['initialStore.culturalFocus'] && (
                    <p className="text-xs text-red-700">
                      {fieldErrors['initialStore.culturalFocus']}
                    </p>
                  )}
                </div>

                <SocialLinksFields
                  compact
                  value={storeForm.socialLinks}
                  onChange={(socialLinks) => setStoreForm((f) => ({ ...f, socialLinks }))}
                />
              </div>
            )}

            {/* Bloque inicial Entidad de Cabañas */}
            {wantsCabin && (
              <div className="space-y-3 rounded-xl border border-brand-forest/20 bg-white p-4">
                <div className="flex items-center gap-2">
                  <BedDouble className="h-4 w-4 text-brand-moss" />
                  <h3 className="font-serif text-lg font-semibold text-brand-forest">
                    Tu primera Entidad o Complejo de Cabañas
                  </h3>
                </div>
                <p className="text-xs text-brand-ink/70">
                  Puedes operar como persona natural o empresa y registrar múltiples entidades y
                  cabañas desde tu panel.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="cabinName">Nombre de la entidad o anfitrión *</Label>
                    <Input
                      id="cabinName"
                      placeholder="Ej: Eco-Refugio Bosque de Niebla"
                      value={cabinForm.name}
                      onChange={(e) => setCabinForm((f) => ({ ...f, name: e.target.value }))}
                    />
                    {fieldErrors['initialCabinHost.name'] && (
                      <p className="text-xs text-red-700">{fieldErrors['initialCabinHost.name']}</p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cabinCity">Ciudad *</Label>
                    <Input
                      id="cabinCity"
                      placeholder="Ej: Colón"
                      value={cabinForm.city}
                      onChange={(e) => setCabinForm((f) => ({ ...f, city: e.target.value }))}
                    />
                    {fieldErrors['initialCabinHost.city'] && (
                      <p className="text-xs text-red-700">{fieldErrors['initialCabinHost.city']}</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="cabinDepartment">Departamento (opcional)</Label>
                    <Input
                      id="cabinDepartment"
                      placeholder="Ej: Putumayo"
                      value={cabinForm.department}
                      onChange={(e) => setCabinForm((f) => ({ ...f, department: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cabinWhatsapp">WhatsApp de contacto (para revisión)</Label>
                    <Input
                      id="cabinWhatsapp"
                      placeholder="+57 300 000 0000"
                      value={cabinForm.contactWhatsapp}
                      onChange={(e) =>
                        setCabinForm((f) => ({ ...f, contactWhatsapp: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="cabinFocus">Descripción del alojamiento y entorno</Label>
                  <textarea
                    id="cabinFocus"
                    rows={2}
                    value={cabinForm.culturalFocus}
                    onChange={(e) => setCabinForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                    placeholder="Cuéntanos brevemente sobre tus cabañas, ubicación aproximada y enfoque natural o cultural."
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/40"
                  />
                  {fieldErrors['initialCabinHost.culturalFocus'] && (
                    <p className="text-xs text-red-700">
                      {fieldErrors['initialCabinHost.culturalFocus']}
                    </p>
                  )}
                </div>

                <SocialLinksFields
                  compact
                  value={cabinForm.socialLinks}
                  onChange={(socialLinks) => setCabinForm((f) => ({ ...f, socialLinks }))}
                />
              </div>
            )}

            {/* Condiciones comerciales y servicios adicionales mensuales */}
            {isPartner && (
              <PartnerCommercialTermsCard
                wantsStore={wantsStore}
                wantsCabin={wantsCabin}
                selectedStoreAddonIds={storeForm.requestedAddonIds}
                selectedCabinAddonIds={cabinForm.requestedAddonIds}
                onToggleStoreAddon={(id) =>
                  setStoreForm((f) => ({
                    ...f,
                    requestedAddonIds: toggleId(f.requestedAddonIds, id),
                  }))
                }
                onToggleCabinAddon={(id) =>
                  setCabinForm((f) => ({
                    ...f,
                    requestedAddonIds: toggleId(f.requestedAddonIds, id),
                  }))
                }
                acceptedCommercialTerms={acceptedCommercialTerms}
                onAcceptedCommercialTermsChange={setAcceptedCommercialTerms}
                errorMessage={fieldErrors.acceptedCommercialTerms}
              />
            )}

            {/* Consentimiento Ley 1581 */}
            <div className="space-y-3 rounded-lg border border-brand-forest/15 bg-brand-sand/40 p-4">
              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-brand-ink/85">
                <input
                  type="checkbox"
                  checked={personal.acceptedTerms}
                  onChange={(e) =>
                    setPersonal((p) => ({ ...p, acceptedTerms: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
                />
                <span>
                  <strong>Autorización obligatoria (Ley 1581 de 2012):</strong> Acepto los términos
                  de uso y autorizo el tratamiento de mis datos personales básicos para la gestión
                  de mi cuenta en Suma Kaugsai.
                </span>
              </label>
              {fieldErrors.acceptedTerms && (
                <p className="text-xs text-red-700">{fieldErrors.acceptedTerms}</p>
              )}

              <label className="flex items-start gap-2.5 text-xs leading-relaxed text-brand-ink/75">
                <input
                  type="checkbox"
                  checked={personal.marketingConsent}
                  onChange={(e) =>
                    setPersonal((p) => ({ ...p, marketingConsent: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-brand-forest/30 accent-brand-forest"
                />
                <span>
                  (Opcional) Deseo recibir información sobre futuras ceremonias y contenidos
                  culturales.
                </span>
              </label>
            </div>

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isPartner ? 'Crear cuenta y enviar solicitud de aprobación' : 'Crear cuenta'}
            </Button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-brand-ink/70">
          ¿Ya tienes cuenta?{' '}
          <Link href="/auth/login" className="font-medium text-brand-forest hover:underline">
            Inicia sesión
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
