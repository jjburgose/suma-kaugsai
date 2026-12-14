'use client';

import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import { activatePartnerRoleSchema } from '@suma-kaugsai/shared-validation';
import { BedDouble, CheckCircle2, Loader2, Music, Sparkles, Store } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SocialLinksFields } from '@/components/ui/social-links-fields';
import { PartnerCommercialTermsCard } from '@/features/auth/components/partner-commercial-terms-card';
import { authApi } from '@/features/auth/services/auth-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cleanSocialLinksMap } from '@/lib/contact-links';
import { ApiClientError } from '@/services/api-client';

export function ActivatePartnerCard() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const hasStoreRole = user?.roles.some((r) => r.code === ROLE_CODES.STORE_ADMIN) ?? false;
  const hasCabinRole = user?.roles.some((r) => r.code === ROLE_CODES.CABIN_ADMIN) ?? false;
  const hasEventRole = user?.roles.some((r) => r.code === ROLE_CODES.EVENT_ORGANIZER) ?? false;

  const [open, setOpen] = useState(false);
  const [wantsStore, setWantsStore] = useState(!hasStoreRole);
  const [wantsCabin, setWantsCabin] = useState(!hasCabinRole && hasStoreRole);
  const [wantsEvents, setWantsEvents] = useState(!hasEventRole && hasStoreRole && hasCabinRole);
  const [eventOrgForm, setEventOrgForm] = useState({
    name: '',
    city: '',
    department: '',
    culturalFocus: '',
    shortDesc: '',
    requestedAddonIds: [] as string[],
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
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!user || (hasStoreRole && hasCabinRole && hasEventRole)) {
    return null;
  }

  function openModal() {
    setFormError(null);
    setAcceptedCommercialTerms(false);
    setWantsStore(!hasStoreRole);
    setWantsCabin(hasStoreRole && !hasCabinRole);
    setWantsEvents(hasStoreRole && hasCabinRole && !hasEventRole);
    setOpen(true);
  }

  function toggleId(list: string[], id: string): string[] {
    return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  }

  async function handleSubmit() {
    setFormError(null);
    const accountTypes: Array<'store_owner' | 'cabin_host' | 'event_organizer'> = [];
    if (wantsStore && !hasStoreRole) accountTypes.push('store_owner');
    if (wantsCabin && !hasCabinRole) accountTypes.push('cabin_host');
    if (wantsEvents && !hasEventRole) accountTypes.push('event_organizer');

    if (accountTypes.length === 0) {
      setFormError('Selecciona al menos un perfil aliado para solicitar.');
      return;
    }

    const payload = {
      accountTypes,
      ...(accountTypes.includes('store_owner')
        ? {
            initialStore: {
              name: storeForm.name,
              city: storeForm.city,
              department: storeForm.department,
              contactWhatsapp: storeForm.contactWhatsapp.trim() || undefined,
              socialLinks: cleanSocialLinksMap(storeForm.socialLinks),
              culturalFocus: storeForm.culturalFocus,
              shortDesc: storeForm.shortDesc,
              requestedAddonIds: storeForm.requestedAddonIds,
            },
          }
        : {}),
      ...(accountTypes.includes('cabin_host')
        ? {
            initialCabinHost: {
              name: cabinForm.name,
              city: cabinForm.city,
              department: cabinForm.department,
              contactWhatsapp: cabinForm.contactWhatsapp.trim() || undefined,
              socialLinks: cleanSocialLinksMap(cabinForm.socialLinks),
              culturalFocus: cabinForm.culturalFocus,
              shortDesc: cabinForm.shortDesc,
              requestedAddonIds: cabinForm.requestedAddonIds,
            },
          }
        : {}),
      ...(accountTypes.includes('event_organizer')
        ? {
            initialCulturalOrganizer: {
              name: eventOrgForm.name,
              city: eventOrgForm.city,
              department: eventOrgForm.department,
              culturalFocus: eventOrgForm.culturalFocus,
              shortDesc: eventOrgForm.shortDesc,
              requestedAddonIds: eventOrgForm.requestedAddonIds,
            },
          }
        : {}),
      acceptedCommercialTerms: acceptedCommercialTerms as true,
    };

    const parsed = activatePartnerRoleSchema.safeParse(payload);
    if (!parsed.success) {
      setFormError(parsed.error.issues.map((i) => i.message).join(' · '));
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.activatePartnerRole(parsed.data);
      setUser(res.user);
      setOpen(false);
      const createdLabels = [
        res.createdStore ? `Tienda "${res.createdStore.name}"` : null,
        res.createdCabinHost ? `Entidad "${res.createdCabinHost.name}"` : null,
      ].filter(Boolean);
      setSuccessMsg(
        `¡Solicitud registrada! ${createdLabels.join(' y ')} quedó en revisión por el equipo de Suma Kaugsai. Ya tienes acceso a tu Panel Admin.`,
      );
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : 'No se pudo activar tu perfil aliado. Revisa los datos e intenta nuevamente.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Card className="border-brand-ochre/35 bg-gradient-to-br from-brand-sand/50 to-white">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg text-brand-forest">
            <Sparkles className="h-5 w-5 text-brand-ochre" />
            ¿Quieres vender, alquilar cabañas u organizar eventos culturales?
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs leading-relaxed text-brand-ink/80">
          {successMsg && <Alert variant="success">{successMsg}</Alert>}
          <p>
            Suma Kaugsai te permite administrar{' '}
            <strong>tiendas artesanales</strong>, <strong>entidades de cabañas</strong> y{' '}
            <strong>eventos culturales curados</strong> (música tradicional, talleres, encuentros)
            desde tu misma cuenta de Cliente.
          </p>
          <Button size="sm" variant="outline" className="w-full" onClick={openModal}>
            Activar servicios para Aliados / Organizadores
          </Button>
        </CardContent>
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Activar perfil de aliado en Suma Kaugsai"
        description="Envía tu propuesta cultural o de alojamiento para revisión del administrador."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-3">
            {!hasEventRole && (
              <button
                type="button"
                onClick={() => setWantsEvents((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsEvents
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Music className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Eventos Culturales
                    </span>
                    {wantsEvents && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica música tradicional, talleres culturales y encuentros comunitarios.
                  </p>
                </div>
              </button>
            )}
            {!hasStoreRole && (
              <button
                type="button"
                onClick={() => setWantsStore((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsStore
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Store className="mt-0.5 h-5 w-5 shrink-0 text-brand-ochre" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">Tienda Artesanal</span>
                    {wantsStore && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica artesanías, libros o productos con identidad cultural (1 o varios locales).
                  </p>
                </div>
              </button>
            )}

            {!hasCabinRole && (
              <button
                type="button"
                onClick={() => setWantsCabin((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsCabin
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <BedDouble className="mt-0.5 h-5 w-5 shrink-0 text-brand-moss" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Anfitrión de Cabañas
                    </span>
                    {wantsCabin && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Gestiona una o varias entidades/complejos de alojamiento rural.
                  </p>
                </div>
              </button>
            )}
          </div>

          {wantsStore && !hasStoreRole && (
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                Datos iniciales de tu primera Tienda Artesanal
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
            {!hasEventRole && (
              <button
                type="button"
                onClick={() => setWantsEvents((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsEvents
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Music className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Eventos Culturales
                    </span>
                    {wantsEvents && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica música tradicional, talleres culturales y encuentros comunitarios.
                  </p>
                </div>
              </button>
            )}
                <div className="space-y-1">
                  <Label>Nombre de la tienda / local *</Label>
                  <Input
                    value={storeForm.name}
                    onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Tejidos Ancestrales del Valle"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    value={storeForm.city}
                    onChange={(e) => setStoreForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Sibundoy"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
            {!hasEventRole && (
              <button
                type="button"
                onClick={() => setWantsEvents((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsEvents
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Music className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Eventos Culturales
                    </span>
                    {wantsEvents && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica música tradicional, talleres culturales y encuentros comunitarios.
                  </p>
                </div>
              </button>
            )}
                <div className="space-y-1">
                  <Label>Departamento (opcional)</Label>
                  <Input
                    value={storeForm.department}
                    onChange={(e) => setStoreForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>WhatsApp de la tienda (para revisión)</Label>
                  <Input
                    value={storeForm.contactWhatsapp}
                    onChange={(e) =>
                      setStoreForm((f) => ({ ...f, contactWhatsapp: e.target.value }))
                    }
                    placeholder="+57 300 000 0000"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Propuesta y enfoque cultural *</Label>
                <textarea
                  rows={2}
                  value={storeForm.culturalFocus}
                  onChange={(e) => setStoreForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                  placeholder="Cuéntanos qué expresión cultural, tradición o oficio artesanal representa tu tienda..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>
              <SocialLinksFields
                compact
                value={storeForm.socialLinks}
                onChange={(socialLinks) => setStoreForm((f) => ({ ...f, socialLinks }))}
              />
            </div>
          )}

          {wantsCabin && !hasCabinRole && (
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-moss">
                Datos iniciales de tu primera Entidad de Cabañas
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
            {!hasEventRole && (
              <button
                type="button"
                onClick={() => setWantsEvents((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsEvents
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Music className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Eventos Culturales
                    </span>
                    {wantsEvents && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica música tradicional, talleres culturales y encuentros comunitarios.
                  </p>
                </div>
              </button>
            )}
                <div className="space-y-1">
                  <Label>Nombre de la entidad o anfitrión *</Label>
                  <Input
                    value={cabinForm.name}
                    onChange={(e) => setCabinForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Refugio Natural La Niebla"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    value={cabinForm.city}
                    onChange={(e) => setCabinForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Colón"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
            {!hasEventRole && (
              <button
                type="button"
                onClick={() => setWantsEvents((v) => !v)}
                className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  wantsEvents
                    ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                    : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                }`}
              >
                <Music className="mt-0.5 h-5 w-5 shrink-0 text-brand-earth" />
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-brand-forest">
                      Eventos Culturales
                    </span>
                    {wantsEvents && <CheckCircle2 className="h-4 w-4 text-brand-forest" />}
                  </div>
                  <p className="mt-0.5 text-xs text-brand-ink/70">
                    Publica música tradicional, talleres culturales y encuentros comunitarios.
                  </p>
                </div>
              </button>
            )}
                <div className="space-y-1">
                  <Label>Departamento (opcional)</Label>
                  <Input
                    value={cabinForm.department}
                    onChange={(e) => setCabinForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>WhatsApp de contacto (para revisión)</Label>
                  <Input
                    value={cabinForm.contactWhatsapp}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, contactWhatsapp: e.target.value }))
                    }
                    placeholder="+57 300 000 0000"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Descripción de tus alojamientos y entorno</Label>
                <textarea
                  rows={2}
                  value={cabinForm.culturalFocus}
                  onChange={(e) => setCabinForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                  placeholder="Describe brevemente el estilo de tus cabañas y la experiencia que ofreces..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>
              <SocialLinksFields
                compact
                value={cabinForm.socialLinks}
                onChange={(socialLinks) => setCabinForm((f) => ({ ...f, socialLinks }))}
              />
            </div>
          )}

          {wantsEvents && !hasEventRole && (
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                Datos de tu perfil de Organizador Cultural
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nombre del colectivo / organizador *</Label>
                  <Input
                    value={eventOrgForm.name}
                    onChange={(e) => setEventOrgForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Colectivo Sonidos del Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    value={eventOrgForm.city}
                    onChange={(e) => setEventOrgForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Sibundoy"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Enfoque cultural de tus eventos *</Label>
                <textarea
                  rows={2}
                  value={eventOrgForm.culturalFocus}
                  onChange={(e) =>
                    setEventOrgForm((f) => ({ ...f, culturalFocus: e.target.value }))
                  }
                  placeholder="Describe el tipo de talleres, música tradicional o expresiones culturales que organizas..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {(wantsStore && !hasStoreRole) || (wantsCabin && !hasCabinRole) ? (
            <PartnerCommercialTermsCard
              wantsStore={wantsStore && !hasStoreRole}
              wantsCabin={wantsCabin && !hasCabinRole}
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
            />
          ) : wantsEvents && !hasEventRole ? (
            <label className="flex items-start gap-2 rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-3 text-xs text-brand-ink/80">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-brand-forest"
                checked={acceptedCommercialTerms}
                onChange={(e) => setAcceptedCommercialTerms(e.target.checked)}
              />
              <span>
                Comprendo que mi perfil y cada evento cultural pasan por revisión curatorial de Suma
                Kaugsai y se rigen por las tarifas/servicios opcionales vigentes en la plataforma.
              </span>
            </label>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={submitting} onClick={handleSubmit}>
              {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enviar solicitud de activación
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
