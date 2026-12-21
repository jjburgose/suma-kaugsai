'use client';

import {
  DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
  PERMISSIONS,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Compass,
  LayoutGrid,
  LayoutTemplate,
  Leaf,
  Loader2,
  Mail,
  MapPin,
  Percent,
  Save,
  ScrollText,
  Sliders,
  Star,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { CeremonyGuidanceConfigPanel } from '@/features/admin/components/ceremony-guidance-config-panel';
import { EmailConfigPanel } from '@/features/admin/components/email-config-panel';
import { HomepageConfigPanel } from '@/features/admin/components/homepage-config-panel';
import { ReviewModerationConfigPanel } from '@/features/admin/components/review-moderation-config-panel';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { TariffsAndAddonsPanel } from '@/features/stores/components/tariffs-and-addons-panel';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

type ConfigTab =
  | 'branding'
  | 'company'
  | 'contact'
  | 'homepage'
  | 'pagination'
  | 'ceremonies'
  | 'reviews'
  | 'tariffs'
  | 'email'
  | 'system';

const VALID_CONFIG_TABS: readonly ConfigTab[] = [
  'branding',
  'company',
  'contact',
  'homepage',
  'pagination',
  'ceremonies',
  'reviews',
  'tariffs',
  'email',
  'system',
];

const PAGINATION_SETTING_KEYS = new Set([
  'pagination.default_page_size',
  'pagination.home_page_size',
  'pagination.ceremonies_page_size',
  'pagination.cabins_page_size',
  'pagination.taitas_page_size',
  'pagination.store_page_size',
  'pagination.cultural_events_page_size',
  'pagination.memories_page_size',
]);

const PAGINATION_SECTION_FIELDS: ReadonlyArray<{
  key: string;
  label: string;
  route: string;
  helper: string;
}> = [
  {
    key: 'pagination.home_page_size',
    label: 'Página Principal',
    route: '/',
    helper: 'Elementos por página en productos, cabañas, ceremonias y tiendas destacadas en portada.',
  },
  {
    key: 'pagination.ceremonies_page_size',
    label: 'Ceremonias',
    route: '/ceremonias',
    helper: 'Cantidad de ceremonias visibles por página en el calendario público.',
  },
  {
    key: 'pagination.cabins_page_size',
    label: 'Cabañas',
    route: '/cabanas',
    helper: 'Cantidad de cabañas mostradas por página en el catálogo público.',
  },
  {
    key: 'pagination.taitas_page_size',
    label: 'Taitas',
    route: '/taitas',
    helper: 'Cantidad de perfiles autorizados de Taitas visibles por página.',
  },
  {
    key: 'pagination.store_page_size',
    label: 'Tienda Artesanal',
    route: '/tienda',
    helper: 'Cantidad de productos por página en la Tienda Artesanal y directorio de tiendas.',
  },
  {
    key: 'pagination.cultural_events_page_size',
    label: 'Eventos Culturales',
    route: '/eventos-culturales',
    helper: 'Cantidad de eventos culturales mostrados por página en la agenda pública.',
  },
  {
    key: 'pagination.memories_page_size',
    label: 'Memorias',
    route: '/memorias',
    helper: 'Cantidad de memorias publicadas visibles por página en /memorias.',
  },
];

const PAGINATION_PRESETS = [3, 6, 9, 12, 18, 24] as const;

const MANAGED_INSTITUTIONAL_KEYS = new Set([
  'site.name',
  'site.motto',
  'site.description',
  'site.logo_url',
  'company.about',
  'company.mission',
  'company.vision',
  'company.values',
  'contact.email',
  'contact.phone',
  'contact.whatsapp',
  'contact.location',
  'contact.address',
  'contact.hours',
  'social.instagram',
  'social.facebook',
  'social.youtube',
]);

const SETTING_METADATA: Record<
  string,
  { groupName: string; description: string; isPublic: boolean }
> = {
  'site.name': {
    groupName: 'institutional',
    description: 'Nombre oficial de la Maloca y plataforma',
    isPublic: true,
  },
  'site.motto': {
    groupName: 'institutional',
    description: 'Lema institucional',
    isPublic: true,
  },
  'site.description': {
    groupName: 'institutional',
    description: 'Descripción pública principal',
    isPublic: true,
  },
  'site.logo_url': {
    groupName: 'institutional',
    description: 'URL del logo oficial de la Maloca / empresa',
    isPublic: true,
  },
  'company.about': {
    groupName: 'institutional',
    description: 'Reseña institucional (Quiénes somos)',
    isPublic: true,
  },
  'company.mission': {
    groupName: 'institutional',
    description: 'Misión institucional visible en la página principal',
    isPublic: true,
  },
  'company.vision': {
    groupName: 'institutional',
    description: 'Visión institucional visible en la página principal',
    isPublic: true,
  },
  'company.values': {
    groupName: 'institutional',
    description: 'Principios y valores institucionales',
    isPublic: true,
  },
  'contact.email': {
    groupName: 'contact',
    description: 'Correo electrónico oficial de contacto',
    isPublic: true,
  },
  'contact.phone': {
    groupName: 'contact',
    description: 'Teléfono principal de atención',
    isPublic: true,
  },
  'contact.whatsapp': {
    groupName: 'contact',
    description: 'Número de WhatsApp oficial',
    isPublic: true,
  },
  'contact.location': {
    groupName: 'contact',
    description: 'Ubicación general visible en pie de página',
    isPublic: true,
  },
  'contact.address': {
    groupName: 'contact',
    description: 'Dirección o referencia de ubicación',
    isPublic: true,
  },
  'contact.hours': {
    groupName: 'contact',
    description: 'Horario de atención al público',
    isPublic: true,
  },
  'social.instagram': {
    groupName: 'social',
    description: 'URL del perfil oficial de Instagram',
    isPublic: true,
  },
  'social.facebook': {
    groupName: 'social',
    description: 'URL de la página oficial de Facebook',
    isPublic: true,
  },
  'social.youtube': {
    groupName: 'social',
    description: 'URL del canal oficial de YouTube',
    isPublic: true,
  },
  'pagination.default_page_size': {
    groupName: 'pagination',
    description: 'Cantidad predeterminada global de elementos por página en listados públicos',
    isPublic: true,
  },
  'pagination.home_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de elementos por página en las secciones de la Página Principal',
    isPublic: true,
  },
  'pagination.ceremonies_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de ceremonias por página en /ceremonias',
    isPublic: true,
  },
  'pagination.cabins_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de cabañas por página en /cabanas',
    isPublic: true,
  },
  'pagination.taitas_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de perfiles de Taitas por página en /taitas',
    isPublic: true,
  },
  'pagination.store_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de productos por página en la Tienda Artesanal (/tienda y /tiendas)',
    isPublic: true,
  },
  'pagination.cultural_events_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de eventos culturales por página en /eventos-culturales',
    isPublic: true,
  },
  'pagination.memories_page_size': {
    groupName: 'pagination',
    description: 'Cantidad de memorias por página en /memorias',
    isPublic: true,
  },
};

function clampPageSize(raw: string | undefined, fallback = DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.max(1, Math.min(48, Math.round(parsed)));
}

function AdminSettingsContent() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));

  const [tab, setTab] = useState<ConfigTab>('branding');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested && VALID_CONFIG_TABS.includes(requested as ConfigTab)) {
      setTab(requested as ConfigTab);
    }
  }, []);

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => adminAdvancedApi.listSettings(),
  });

  useEffect(() => {
    if (settingsQuery.data) {
      const next: Record<string, string> = {};
      for (const s of settingsQuery.data) {
        next[s.key] = typeof s.value === 'string' ? s.value : JSON.stringify(s.value);
      }
      const fallbackDefault = String(
        clampPageSize(next['pagination.default_page_size'], DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE),
      );
      if (!next['pagination.default_page_size']) {
        next['pagination.default_page_size'] = fallbackDefault;
      }
      for (const key of Array.from(PAGINATION_SETTING_KEYS)) {
        if (!next[key]) {
          next[key] = fallbackDefault;
        }
      }
      setDrafts(next);
    }
  }, [settingsQuery.data]);

  const setVal = (key: string, val: string) =>
    setDrafts((prev) => ({ ...prev, [key]: val }));

  const applyGlobalPaginationToAll = (rawValue?: string) => {
    const target = String(
      clampPageSize(
        rawValue ?? drafts['pagination.default_page_size'],
        DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
      ),
    );
    setDrafts((prev) => {
      const next = { ...prev };
      for (const key of Array.from(PAGINATION_SETTING_KEYS)) {
        next[key] = target;
      }
      return next;
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const existingByKey = new Map((settingsQuery.data ?? []).map((s) => [s.key, s]));
      const allKeys = Array.from(
        new Set([
          ...Array.from(MANAGED_INSTITUTIONAL_KEYS),
          ...Array.from(PAGINATION_SETTING_KEYS),
          ...Array.from(existingByKey.keys()),
        ]),
      ).filter(
        (key) =>
          !key.startsWith('home.') &&
          !key.startsWith('ceremonies.') &&
          !key.startsWith('reviews.') &&
          !key.startsWith('marketplace.') &&
          !key.startsWith('auth.email_verification_') &&
          !key.startsWith('mail.'),
      );

      const defaultPageSize = clampPageSize(
        drafts['pagination.default_page_size'],
        DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE,
      );

      const settings = allKeys.map((key) => {
        const existing = existingByKey.get(key);
        const raw = drafts[key] ?? '';
        let parsed: unknown = raw;
        if (PAGINATION_SETTING_KEYS.has(key)) {
          parsed =
            key === 'pagination.default_page_size'
              ? defaultPageSize
              : clampPageSize(raw, defaultPageSize);
        } else if (
          existing &&
          typeof existing.value === 'number' &&
          raw !== '' &&
          !Number.isNaN(Number(raw))
        ) {
          parsed = Number(raw);
        } else if (existing && typeof existing.value === 'boolean') {
          parsed = raw === 'true';
        }
        const meta = SETTING_METADATA[key];
        return {
          key,
          value: parsed,
          ...(meta
            ? {
                groupName: meta.groupName,
                description: meta.description,
                isPublic: meta.isPublic,
              }
            : {}),
        };
      });

      return adminAdvancedApi.updateSettingsBatch({ settings });
    },
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message: 'Configuración empresarial y del sistema guardada. Los cambios ya son visibles en el sitio público.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'home-showcase'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const systemSettings = (settingsQuery.data ?? []).filter(
    (s) =>
      !MANAGED_INSTITUTIONAL_KEYS.has(s.key) &&
      !PAGINATION_SETTING_KEYS.has(s.key) &&
      !s.key.startsWith('home.') &&
      !s.key.startsWith('ceremonies.') &&
      !s.key.startsWith('reviews.') &&
      !s.key.startsWith('marketplace.') &&
      !s.key.startsWith('auth.email_verification_') &&
      !s.key.startsWith('mail.'),
  );

  const previewLogo = resolveMediaUrl(drafts['site.logo_url']) ?? '/images/logo-icon.jpg';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Identidad y Parámetros
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Configuración de la Empresa y Sitio
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Personaliza el logo, nombre, lema, misión, visión, datos de contacto y parámetros del
            sistema. Todo se actualiza en tiempo real en el sitio público.
          </p>
        </div>

        {canManage &&
          tab !== 'tariffs' &&
          tab !== 'homepage' &&
          tab !== 'ceremonies' &&
          tab !== 'reviews' &&
          tab !== 'email' && (
          <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Guardar todos los cambios
          </Button>
        )}
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15">
        {(
          [
            ['branding', 'Identidad y Logo', Building2],
            ['company', 'Misión, Visión y Valores', Compass],
            ['contact', 'Contacto, Ubicación y Redes', MapPin],
            ['homepage', 'Página Principal', LayoutTemplate],
            ['pagination', 'Paginación', LayoutGrid],
            ['ceremonies', 'Ceremonias y Malocas', ScrollText],
            ['reviews', 'Moderación de Reseñas', Star],
            ['tariffs', 'Tarifas y Servicios', Percent],
            ['email', 'Correo y Verificación', Mail],
            ['system', 'Sistema y Políticas', Sliders],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === key
                ? 'border-brand-forest text-brand-forest'
                : 'border-transparent text-brand-ink/65 hover:text-brand-forest'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {settingsQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando configuración...
        </div>
      ) : (
        <>
          {tab === 'branding' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-8">
                <CardHeader>
                  <CardTitle className="text-xl">Identidad Visual y Marca</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ImageUploadField
                    label="Logo oficial de la Maloca / Empresa"
                    category="branding"
                    shape="circle"
                    value={drafts['site.logo_url'] ?? ''}
                    onChange={(url) => setVal('site.logo_url', url)}
                    helperText="Recomendado: imagen cuadrada PNG o WebP con fondo transparente (máx. 5 MB)."
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Nombre de la página / organización</Label>
                      <Input
                        disabled={!canManage}
                        value={drafts['site.name'] ?? ''}
                        onChange={(e) => setVal('site.name', e.target.value)}
                        placeholder="Suma Kaugsai"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Lema / Eslogan</Label>
                      <Input
                        disabled={!canManage}
                        value={drafts['site.motto'] ?? ''}
                        onChange={(e) => setVal('site.motto', e.target.value)}
                        placeholder="Vivir Bonito"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label>Descripción institucional corta (Hero y Pie de página)</Label>
                    <textarea
                      rows={3}
                      disabled={!canManage}
                      value={drafts['site.description'] ?? ''}
                      onChange={(e) => setVal('site.description', e.target.value)}
                      className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-4">
                <CardHeader>
                  <CardTitle className="text-lg">Vista previa de cabecera</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-xl border border-brand-forest/15 bg-brand-cream p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-forest text-brand-cream shadow-sm">
                        {previewLogo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={previewLogo}
                            alt="Logo"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Leaf className="h-5 w-5" />
                        )}
                      </span>
                      <div>
                        <p className="font-serif text-xl font-semibold leading-none text-brand-forest">
                          {drafts['site.name'] || 'Suma Kaugsai'}
                        </p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-[0.22em] text-brand-earth">
                          {drafts['site.motto'] || 'Vivir Bonito'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-brand-ink/70">
                    Este logo, nombre y lema se mostrarán automáticamente en el menú superior, el
                    pie de página y el panel administrativo.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}

          {tab === 'company' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">
                  Filosofía Institucional (Visible en la Página Principal)
                </CardTitle>
                <p className="text-xs text-brand-ink/65">
                  Define el propósito, la misión, la visión y los principios que representan a tu
                  organización.
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1">
                  <Label>Quiénes somos / Propósito</Label>
                  <textarea
                    rows={3}
                    disabled={!canManage}
                    value={drafts['company.about'] ?? ''}
                    onChange={(e) => setVal('company.about', e.target.value)}
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Misión</Label>
                    <textarea
                      rows={4}
                      disabled={!canManage}
                      value={drafts['company.mission'] ?? ''}
                      onChange={(e) => setVal('company.mission', e.target.value)}
                      className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Visión</Label>
                    <textarea
                      rows={4}
                      disabled={!canManage}
                      value={drafts['company.vision'] ?? ''}
                      onChange={(e) => setVal('company.vision', e.target.value)}
                      className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label>Principios y Valores (separados por · o coma)</Label>
                  <Input
                    disabled={!canManage}
                    value={drafts['company.values'] ?? ''}
                    onChange={(e) => setVal('company.values', e.target.value)}
                    placeholder="Respeto · Palabra limpia · Cuidado · Transparencia"
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'contact' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">
                  Datos de Contacto, Ubicación y Redes Sociales
                </CardTitle>
                <p className="text-xs text-brand-ink/65">
                  Estos datos aparecen automáticamente en el pie de página de todo el sitio y en la
                  página de Contacto (`/contacto`).
                </p>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Correo electrónico oficial</Label>
                    <Input
                      type="email"
                      disabled={!canManage}
                      value={drafts['contact.email'] ?? ''}
                      onChange={(e) => setVal('contact.email', e.target.value)}
                      placeholder="contacto@sumakaugsai.org"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Teléfono</Label>
                    <Input
                      disabled={!canManage}
                      value={drafts['contact.phone'] ?? ''}
                      onChange={(e) => setVal('contact.phone', e.target.value)}
                      placeholder="+57 300 000 0000"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>WhatsApp</Label>
                    <Input
                      disabled={!canManage}
                      value={drafts['contact.whatsapp'] ?? ''}
                      onChange={(e) => setVal('contact.whatsapp', e.target.value)}
                      placeholder="+57 300 000 0000"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Ubicación general (Ciudad / Región)</Label>
                    <Input
                      disabled={!canManage}
                      value={drafts['contact.location'] ?? ''}
                      onChange={(e) => setVal('contact.location', e.target.value)}
                      placeholder="Valle de Sibundoy · Putumayo, Colombia"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Horario de atención</Label>
                    <Input
                      disabled={!canManage}
                      value={drafts['contact.hours'] ?? ''}
                      onChange={(e) => setVal('contact.hours', e.target.value)}
                      placeholder="Lunes a sábado · 8:00 a. m. – 6:00 p. m."
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Dirección o referencia de llegada</Label>
                  <Input
                    disabled={!canManage}
                    value={drafts['contact.address'] ?? ''}
                    onChange={(e) => setVal('contact.address', e.target.value)}
                  />
                </div>

                <div className="border-t border-brand-forest/10 pt-4">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-earth">
                    Redes sociales (opcionales)
                  </p>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>Instagram (URL)</Label>
                      <Input
                        disabled={!canManage}
                        value={drafts['social.instagram'] ?? ''}
                        onChange={(e) => setVal('social.instagram', e.target.value)}
                        placeholder="https://instagram.com/sumakaugsai"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Facebook (URL)</Label>
                      <Input
                        disabled={!canManage}
                        value={drafts['social.facebook'] ?? ''}
                        onChange={(e) => setVal('social.facebook', e.target.value)}
                        placeholder="https://facebook.com/sumakaugsai"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>YouTube (URL)</Label>
                      <Input
                        disabled={!canManage}
                        value={drafts['social.youtube'] ?? ''}
                        onChange={(e) => setVal('social.youtube', e.target.value)}
                        placeholder="https://youtube.com/@sumakaugsai"
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'homepage' && <HomepageConfigPanel />}

          {tab === 'pagination' && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <LayoutGrid className="h-5 w-5 text-brand-forest" />
                    Paginación Global del Sitio Público
                  </CardTitle>
                  <p className="text-xs text-brand-ink/70">
                    Define cuántos elementos se muestran por página en la Página Principal,
                    Ceremonias, Cabañas, Taitas y Tienda Artesanal. El valor recomendado
                    predeterminado es <strong>6 elementos por página</strong>.
                  </p>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="rounded-2xl border border-brand-forest/15 bg-brand-sand/25 p-4">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="pagination-default-size">
                          Elementos por página global predeterminado (1–48)
                        </Label>
                        <div className="flex flex-wrap items-center gap-2">
                          <Input
                            id="pagination-default-size"
                            type="number"
                            min={1}
                            max={48}
                            disabled={!canManage}
                            value={
                              drafts['pagination.default_page_size'] ??
                              String(DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE)
                            }
                            onChange={(e) =>
                              setVal('pagination.default_page_size', e.target.value)
                            }
                            className="w-28 bg-white"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            {PAGINATION_PRESETS.map((preset) => {
                              const isSelected =
                                Number(drafts['pagination.default_page_size']) === preset;
                              return (
                                <Button
                                  key={preset}
                                  type="button"
                                  size="sm"
                                  disabled={!canManage}
                                  variant={isSelected ? 'default' : 'outline'}
                                  onClick={() =>
                                    setVal('pagination.default_page_size', String(preset))
                                  }
                                  className="h-9 min-w-[2.5rem] px-2.5 text-xs"
                                >
                                  {preset}
                                </Button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {canManage && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => applyGlobalPaginationToAll()}
                        >
                          Aplicar a todas las secciones
                        </Button>
                      )}
                    </div>
                  </div>

                  <div>
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-brand-earth">
                      Elementos por página por sección pública
                    </p>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {PAGINATION_SECTION_FIELDS.map((field) => (
                        <div
                          key={field.key}
                          className="flex flex-col justify-between rounded-xl border border-brand-forest/15 bg-white p-4"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <Label htmlFor={field.key} className="text-sm font-semibold text-brand-forest">
                                {field.label}
                              </Label>
                              <Badge variant="muted" className="font-mono text-[10px]">
                                {field.route}
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-brand-ink/65">
                              {field.helper}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center gap-2">
                            <Input
                              id={field.key}
                              type="number"
                              min={1}
                              max={48}
                              disabled={!canManage}
                              value={
                                drafts[field.key] ??
                                drafts['pagination.default_page_size'] ??
                                String(DEFAULT_PUBLIC_PAGINATION_PAGE_SIZE)
                              }
                              onChange={(e) => setVal(field.key, e.target.value)}
                              className="w-24"
                            />
                            <span className="text-xs text-brand-ink/60">por página</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {tab === 'ceremonies' && <CeremonyGuidanceConfigPanel />}

          {tab === 'reviews' && <ReviewModerationConfigPanel />}

          {tab === 'tariffs' && <TariffsAndAddonsPanel />}

          {tab === 'email' && <EmailConfigPanel />}

          {tab === 'system' && (
            <Card>
              <CardHeader>
                <CardTitle className="text-xl">
                  Parámetros Operativos y de Seguridad ({systemSettings.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {systemSettings.map((s) => (
                  <div
                    key={s.key}
                    className="grid gap-2 border-b border-brand-forest/10 pb-4 sm:grid-cols-12 sm:items-center"
                  >
                    <div className="sm:col-span-6">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-forest">
                          {s.key}
                        </span>
                        <Badge variant={s.isPublic ? 'success' : 'muted'} className="text-[10px]">
                          {s.isPublic ? 'Pública' : 'Privada'}
                        </Badge>
                      </div>
                      {s.description && (
                        <p className="mt-0.5 text-xs text-brand-ink/65">{s.description}</p>
                      )}
                    </div>
                    <div className="sm:col-span-6">
                      <Input
                        disabled={!canManage}
                        value={drafts[s.key] ?? ''}
                        onChange={(e) => setVal(s.key, e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.SETTINGS_READ}>
      <AdminSettingsContent />
    </AuthGuard>
  );
}
