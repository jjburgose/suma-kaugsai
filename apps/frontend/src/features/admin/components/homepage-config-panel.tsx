'use client';

import { PERMISSIONS, type HomepageVisibilityConfig } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  BookOpen,
  Calendar,
  Eye,
  EyeOff,
  Flame,
  HeartHandshake,
  LayoutTemplate,
  Loader2,
  Music,
  Save,
  Sparkles,
  Store,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { reviewsApi } from '@/features/reviews/services/reviews-api';
import { ApiClientError } from '@/services/api-client';

const DEFAULT_DRAFT: HomepageVisibilityConfig = {
  visibilityMode: 'all',
  showNavCeremonies: true,
  showNavSpiritualCleansings: true,
  showNavCulturalEvents: true,
  showNavCabins: true,
  showNavTaitas: true,
  showNavMemories: true,
  showNavStore: true,
  showHero: true,
  showPillars: true,
  showCeremonies: true,
  ceremoniesLimit: 6,
  showSpiritualCleansings: true,
  showCulturalEvents: true,
  showTaitas: true,
  showMemories: true,
  showTopProducts: true,
  topProductsLimit: 8,
  productsSortMode: 'most_sold',
  storeVisibilityMode: 'all',
  showTopCabins: true,
  topCabinsLimit: 6,
  cabinsSortMode: 'most_booked',
  showFeaturedStores: true,
  showCommunitySections: true,
  showPartnerCta: true,
};

export function HomepageConfigPanel() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));

  const [form, setForm] = useState<HomepageVisibilityConfig>(DEFAULT_DRAFT);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const configQuery = useQuery({
    queryKey: ['admin', 'homepage-config'],
    queryFn: () => reviewsApi.getHomepageConfig(),
  });

  useEffect(() => {
    if (configQuery.data) {
      setForm(configQuery.data);
    }
  }, [configQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => reviewsApi.updateHomepageConfig(form),
    onSuccess: (updated) => {
      setForm(updated);
      setFeedback({
        type: 'success',
        message:
          'Configuración de la Página Principal guardada. Los cambios ya están activos en el inicio.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'homepage-config'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'home-showcase'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'overview'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  if (configQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando configuración de Página Principal...
      </div>
    );
  }

  const isAllMode = form.visibilityMode === 'all';

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <LayoutTemplate className="h-5 w-5 text-brand-forest" />
              Modo Global de Visibilidad en la Página Principal
            </CardTitle>
            <p className="mt-1 text-xs text-brand-ink/70">
              Define si toda la oferta de Suma Kaugsai se muestra automáticamente en la portada o
              si deseas activar únicamente bloques seleccionados.
            </p>
          </div>
          {canManage && (
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Guardar portada
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!canManage}
              onClick={() => setForm((f) => ({ ...f, visibilityMode: 'all' }))}
              className={`rounded-2xl border p-4 text-left transition-all ${
                isAllMode
                  ? 'border-brand-forest bg-brand-forest/5 shadow-sm'
                  : 'border-brand-forest/15 bg-white hover:border-brand-forest/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-brand-forest">
                  <Eye className="h-4 w-4" />
                  Mostrar todo en la Página Principal
                </span>
                {isAllMode && <Badge variant="success">Activo</Badge>}
              </div>
              <p className="mt-1.5 text-xs text-brand-ink/70">
                Muestra portada, pilares, ceremonias, productos más vendidos, cabañas más
                alquiladas, tiendas artesanales con marca pública, comunidad y convocatoria aliados.
              </p>
            </button>

            <button
              type="button"
              disabled={!canManage}
              onClick={() => setForm((f) => ({ ...f, visibilityMode: 'custom' }))}
              className={`rounded-2xl border p-4 text-left transition-all ${
                !isAllMode
                  ? 'border-brand-forest bg-brand-forest/5 shadow-sm'
                  : 'border-brand-forest/15 bg-white hover:border-brand-forest/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-brand-forest">
                  <EyeOff className="h-4 w-4" />
                  Personalizado (solo partes seleccionadas)
                </span>
                {!isAllMode && <Badge variant="ochre">Activo</Badge>}
              </div>
              <p className="mt-1.5 text-xs text-brand-ink/70">
                Activa o desactiva cada sección de forma granular para campañas específicas o
                lanzamientos parciales.
              </p>
            </button>
          </div>

          <div className="rounded-2xl border border-brand-forest/15 bg-brand-sand/20 p-4 space-y-4">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                  Servicios visibles en menú superior, portada y pie de página{' '}
                  {isAllMode ? '(todos activos en modo "Mostrar todo")' : '(modo personalizado)'}
                </p>
                {isAllMode && (
                  <span className="text-xs text-brand-ink/60">
                    Cambia a modo &ldquo;Personalizado&rdquo; para ocultar módulos o secciones.
                  </span>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {(
                  [
                    ['showNavCeremonies', 'Ceremonias', Calendar],
                    ['showNavSpiritualCleansings', 'Limpias Espirituales', Flame],
                    ['showNavCulturalEvents', 'Eventos Culturales', Music],
                    ['showNavCabins', 'Cabañas', BedDouble],
                    ['showNavTaitas', 'Taitas', HeartHandshake],
                    ['showNavMemories', 'Memorias', BookOpen],
                    ['showNavStore', 'Tienda Artesanal', Store],
                  ] as const
                ).map(([field, label, Icon]) => {
                  const checked = isAllMode ? true : form[field];
                  return (
                    <label
                      key={field}
                      className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                        isAllMode
                          ? 'border-brand-forest/10 bg-white opacity-70'
                          : checked
                            ? 'cursor-pointer border-brand-forest/35 bg-white shadow-xs'
                            : 'cursor-pointer border-brand-forest/10 bg-white/70 text-brand-ink/60 hover:border-brand-forest/30'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-brand-forest"
                        disabled={!canManage || isAllMode}
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setForm((f) => {
                            if (field === 'showNavCeremonies') {
                              return { ...f, showNavCeremonies: next, showCeremonies: next };
                            }
                            if (field === 'showNavSpiritualCleansings') {
                              return {
                                ...f,
                                showNavSpiritualCleansings: next,
                                showSpiritualCleansings: next,
                              };
                            }
                            if (field === 'showNavCulturalEvents') {
                              return {
                                ...f,
                                showNavCulturalEvents: next,
                                showCulturalEvents: next,
                              };
                            }
                            if (field === 'showNavCabins') {
                              return { ...f, showNavCabins: next, showTopCabins: next };
                            }
                            if (field === 'showNavTaitas') {
                              return { ...f, showNavTaitas: next, showTaitas: next };
                            }
                            if (field === 'showNavMemories') {
                              return { ...f, showNavMemories: next, showMemories: next };
                            }
                            return {
                              ...f,
                              showNavStore: next,
                              showTopProducts: next,
                              showFeaturedStores: next,
                            };
                          });
                        }}
                      />
                      <Icon className="h-4 w-4 shrink-0 text-brand-earth" />
                      <span className="text-brand-forest">{label}</span>
                    </label>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-brand-ink/65">
                Al desmarcar un servicio, se oculta automáticamente de la barra de navegación, los
                botones de portada, el pie de página y sus bloques en la página principal.
              </p>
            </div>

            <div className="border-t border-brand-forest/10 pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                  Secciones visibles en la Página Principal{' '}
                  {isAllMode ? '(todas activas en modo "Mostrar todo")' : '(modo personalizado)'}
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {(
                  [
                    ['showHero', 'Portada Principal (Hero)', true],
                    ['showPillars', 'Pilares de Suma Kaugsai', true],
                    ['showCeremonies', 'Próximas Ceremonias', form.showNavCeremonies],
                    [
                      'showSpiritualCleansings',
                      'Limpias Espirituales',
                      form.showNavSpiritualCleansings,
                    ],
                    [
                      'showCulturalEvents',
                      'Próximos Eventos Culturales',
                      form.showNavCulturalEvents,
                    ],
                    ['showTaitas', 'Nuestros Taitas', form.showNavTaitas],
                    ['showMemories', 'Memorias Recientes', form.showNavMemories],
                    ['showTopProducts', 'Productos Más Vendidos', form.showNavStore],
                    ['showTopCabins', 'Cabañas Más Alquiladas', form.showNavCabins],
                    ['showFeaturedStores', 'Tiendas Artesanales Destacadas', form.showNavStore],
                    ['showCommunitySections', 'Testimonios, FAQs y Contacto', true],
                    ['showPartnerCta', 'Convocatoria para Aliados', true],
                  ] as const
                ).map(([field, label, parentEnabled]) => {
                  const locked = isAllMode || !parentEnabled;
                  const checked = isAllMode ? true : parentEnabled && form[field];
                  return (
                    <label
                      key={field}
                      className={`flex items-center gap-2.5 rounded-xl border border-brand-forest/10 bg-white px-3 py-2.5 text-sm ${
                        locked ? 'opacity-60' : 'cursor-pointer hover:border-brand-forest/30'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-brand-forest"
                        disabled={!canManage || locked}
                        checked={checked}
                        onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.checked }))}
                      />
                      <span className="text-brand-forest">{label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-brand-gold" />
              Tienda y Ranking de Productos en Portada
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label>Visibilidad de la tienda en portada</Label>
              <SearchableSelect
                disabled={!canManage}
                value={form.storeVisibilityMode}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    storeVisibilityMode: v as HomepageVisibilityConfig['storeVisibilityMode'],
                  }))
                }
                options={[
                  { value: 'all', label: 'Todos los productos activos de tiendas aprobadas' },
                  { value: 'featured_only', label: 'Solo productos marcados como destacados' },
                  { value: 'hidden', label: 'Ocultar bloques de tienda en la página principal' },
                ]}
              />
            </div>

            <div className="space-y-1">
              <Label>Criterio de ordenamiento</Label>
              <SearchableSelect
                disabled={!canManage}
                value={form.productsSortMode}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    productsSortMode: v as HomepageVisibilityConfig['productsSortMode'],
                  }))
                }
                options={[
                  { value: 'most_sold', label: 'Más vendidos primero (Recomendado)' },
                  { value: 'featured', label: 'Destacados por administración primero' },
                  { value: 'recent', label: 'Más recientes primero' },
                ]}
              />
            </div>

            <div className="space-y-1">
              <Label>Cantidad máxima de productos en portada (1–24)</Label>
              <Input
                type="number"
                min={1}
                max={24}
                disabled={!canManage}
                value={form.topProductsLimit}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    topProductsLimit: Math.max(1, Math.min(24, Number(e.target.value) || 8)),
                  }))
                }
              />
              <p className="text-[11px] text-brand-ink/60">
                Los elementos visibles se paginan automáticamente según la pestaña{' '}
                <strong>Paginación</strong> (6 por página por defecto).
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-4 w-4 text-brand-earth" />
              Ranking de Cabañas y Ceremonias en Portada
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label>Criterio de ordenamiento de cabañas</Label>
              <SearchableSelect
                disabled={!canManage}
                value={form.cabinsSortMode}
                onChange={(v) =>
                  setForm((f) => ({
                    ...f,
                    cabinsSortMode: v as HomepageVisibilityConfig['cabinsSortMode'],
                  }))
                }
                options={[
                  { value: 'most_booked', label: 'Más alquiladas primero (Recomendado)' },
                  { value: 'top_rated', label: 'Mejor calificadas primero' },
                  { value: 'recent', label: 'Más recientes primero' },
                ]}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Cantidad de cabañas (1–24)</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  disabled={!canManage}
                  value={form.topCabinsLimit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      topCabinsLimit: Math.max(1, Math.min(24, Number(e.target.value) || 6)),
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <Label>Cantidad de ceremonias (1–24)</Label>
                <Input
                  type="number"
                  min={1}
                  max={24}
                  disabled={!canManage}
                  value={form.ceremoniesLimit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      ceremoniesLimit: Math.max(1, Math.min(24, Number(e.target.value) || 6)),
                    }))
                  }
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
