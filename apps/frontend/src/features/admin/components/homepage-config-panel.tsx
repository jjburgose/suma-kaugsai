'use client';

import { PERMISSIONS, type HomepageVisibilityConfig } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, LayoutTemplate, Loader2, Save, Sparkles } from 'lucide-react';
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
  showHero: true,
  showPillars: true,
  showCeremonies: true,
  ceremoniesLimit: 6,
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

          <div className="rounded-2xl border border-brand-forest/15 bg-brand-sand/20 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                Secciones visibles {isAllMode ? '(todas activas en modo "Mostrar todo")' : '(modo personalizado)'}
              </p>
              {isAllMode && (
                <span className="text-xs text-brand-ink/60">
                  Cambia a modo &ldquo;Personalizado&rdquo; para ocultar bloques individuales.
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ['showHero', 'Portada Principal (Hero)'],
                  ['showPillars', 'Pilares de Suma Kaugsai'],
                  ['showCeremonies', 'Próximas Ceremonias'],
                  ['showTopProducts', 'Productos Más Vendidos'],
                  ['showTopCabins', 'Cabañas Más Alquiladas'],
                  ['showFeaturedStores', 'Tiendas Artesanales Destacadas'],
                  ['showCommunitySections', 'Testimonios, FAQs y Contacto'],
                  ['showPartnerCta', 'Convocatoria para Aliados'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className={`flex items-center gap-2.5 rounded-xl border border-brand-forest/10 bg-white px-3 py-2.5 text-sm ${
                    isAllMode ? 'opacity-70' : 'cursor-pointer hover:border-brand-forest/30'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-forest"
                    disabled={!canManage || isAllMode}
                    checked={isAllMode ? true : form[field]}
                    onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.checked }))}
                  />
                  <span className="text-brand-forest">{label}</span>
                </label>
              ))}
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
