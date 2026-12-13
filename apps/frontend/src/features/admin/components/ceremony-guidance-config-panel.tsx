'use client';

import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Home,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { useAuthStore } from '@/features/auth/store/auth-store';
import {
  CEREMONY_GUIDANCE_SETTING_KEY,
  DEFAULT_CEREMONY_GUIDANCE_CATALOG,
  normalizeCeremonyGuidanceCatalog,
  type CeremonyGuidanceCatalog,
  type CeremonyGuidanceCategory,
} from '@/features/ceremonies/utils/ceremony-guidance';
import { ApiClientError } from '@/services/api-client';

const CATEGORY_META: Array<{
  key: CeremonyGuidanceCategory;
  title: string;
  subtitle: string;
  placeholder: string;
  icon: typeof Sparkles;
}> = [
  {
    key: 'preparation',
    title: 'Guía de preparación',
    subtitle: 'Dieta previa, vestimenta, elementos a llevar y recomendaciones antes del encuentro.',
    placeholder: 'Ej. Traer botella de agua reutilizable y linterna con luz cálida...',
    icon: Sparkles,
  },
  {
    key: 'requirements',
    title: 'Requisitos de participación',
    subtitle: 'Condiciones previas que debe cumplir cada persona antes de confirmar asistencia.',
    placeholder: 'Ej. Presentar documento de identidad al momento del ingreso...',
    icon: ClipboardCheck,
  },
  {
    key: 'conditions',
    title: 'Condiciones y normas de convivencia',
    subtitle: 'Reglas de cuidado del espacio, políticas de confirmación, respeto y cancelación.',
    placeholder: 'Ej. No se permite el ingreso de acompañantes sin reserva previa...',
    icon: ShieldCheck,
  },
  {
    key: 'malocaAmenities',
    title: 'Comodidades / Amenidades de Malocas',
    subtitle:
      'Etiquetas de espacios y facilidades disponibles al crear o editar una Maloca (ej. hamacas, duchas, cocina).',
    placeholder: 'Ej. Zona de fogata cubierta, Parqueadero vigilado...',
    icon: Home,
  },
];

export function CeremonyGuidanceConfigPanel() {
  const queryClient = useQueryClient();
  const canManage = useAuthStore((s) => s.hasPermission(PERMISSIONS.SETTINGS_MANAGE));

  const [catalog, setCatalog] = useState<CeremonyGuidanceCatalog>(() =>
    normalizeCeremonyGuidanceCatalog(null),
  );
  const [newItemText, setNewItemText] = useState<Record<CeremonyGuidanceCategory, string>>({
    preparation: '',
    requirements: '',
    conditions: '',
    malocaAmenities: '',
  });
  const [newItemDefault, setNewItemDefault] = useState<Record<CeremonyGuidanceCategory, boolean>>({
    preparation: true,
    requirements: true,
    conditions: true,
    malocaAmenities: true,
  });
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => adminAdvancedApi.listSettings(),
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    const entry = settingsQuery.data.find((s) => s.key === CEREMONY_GUIDANCE_SETTING_KEY);
    setCatalog(normalizeCeremonyGuidanceCatalog(entry?.value));
  }, [settingsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const cleaned = normalizeCeremonyGuidanceCatalog(catalog);
      return adminAdvancedApi.updateSettingsBatch({
        settings: [
          {
            key: CEREMONY_GUIDANCE_SETTING_KEY,
            value: cleaned,
            groupName: 'ceremonies',
            description:
              'Catálogo global de ítems de Guía de preparación, Requisitos, Condiciones y Comodidades de Malocas',
            isPublic: true,
          },
        ],
      });
    },
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message:
          'Catálogo global de guías, requisitos y condiciones guardado. Las nuevas ceremonias precargarán los ítems marcados como predeterminados.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'settings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function addItem(category: CeremonyGuidanceCategory) {
    const text = newItemText[category].trim();
    if (!text) return;

    setCatalog((prev) => {
      const alreadyExists = prev[category].some(
        (item) => item.text.trim().toLowerCase() === text.toLowerCase(),
      );
      if (alreadyExists) return prev;
      return {
        ...prev,
        [category]: [
          ...prev[category],
          {
            id: `${category}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            text,
            isDefault: newItemDefault[category],
          },
        ],
      };
    });
    setNewItemText((prev) => ({ ...prev, [category]: '' }));
    setFeedback(null);
  }

  function updateItemText(category: CeremonyGuidanceCategory, id: string, text: string) {
    setCatalog((prev) => ({
      ...prev,
      [category]: prev[category].map((item) => (item.id === id ? { ...item, text } : item)),
    }));
  }

  function toggleItemDefault(category: CeremonyGuidanceCategory, id: string) {
    setCatalog((prev) => ({
      ...prev,
      [category]: prev[category].map((item) =>
        item.id === id ? { ...item, isDefault: !item.isDefault } : item,
      ),
    }));
  }

  function removeItem(category: CeremonyGuidanceCategory, id: string) {
    setCatalog((prev) => ({
      ...prev,
      [category]: prev[category].filter((item) => item.id !== id),
    }));
  }

  function restoreDefaults() {
    setCatalog(normalizeCeremonyGuidanceCatalog(DEFAULT_CEREMONY_GUIDANCE_CATALOG));
    setFeedback({
      type: 'success',
      message: 'Se cargaron los ítems sugeridos en el borrador. Haz clic en "Guardar catálogo" para aplicarlos.',
    });
  }

  if (settingsQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando catálogo global de guías de ceremonias...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card className="border-brand-forest/20 bg-brand-sand/25">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="max-w-2xl">
            <CardTitle className="flex items-center gap-2 text-xl">
              <ScrollText className="h-5 w-5 text-brand-forest" />
              Catálogo Global de Ceremonias y Malocas
            </CardTitle>
            <p className="mt-1 text-xs leading-relaxed text-brand-ink/75">
              Define los ítems reutilizables para tus ceremonias (guía, requisitos, condiciones) y
              para tus Malocas (comodidades). Los marcados como <strong>Predeterminado</strong> se
              precargarán automáticamente al crear un registro nuevo; los demás quedarán disponibles
              como opciones rápidas individuales.
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={restoreDefaults}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Restaurar sugeridos
              </Button>
              <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                {saveMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Guardar catálogo
              </Button>
            </div>
          )}
        </CardHeader>
      </Card>

      <div className="space-y-5">
        {CATEGORY_META.map(({ key, title, subtitle, placeholder, icon: Icon }) => {
          const items = catalog[key];
          const defaultCount = items.filter((i) => i.isDefault).length;
          return (
            <Card key={key}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <Icon className="h-4 w-4 text-brand-earth" />
                      {title}
                    </CardTitle>
                    <p className="mt-0.5 text-xs text-brand-ink/65">{subtitle}</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Badge variant="success">{defaultCount} predeterminado(s)</Badge>
                    <Badge variant="muted">{items.length} total</Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-brand-forest/20 bg-brand-sand/20 px-4 py-3 text-xs text-brand-ink/65">
                    Aún no hay ítems configurados en esta sección. Agrega el primero abajo.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col gap-2 rounded-lg border border-brand-forest/15 bg-white p-2.5 sm:flex-row sm:items-center"
                      >
                        <Input
                          disabled={!canManage}
                          value={item.text}
                          onChange={(e) => updateItemText(key, item.id, e.target.value)}
                          className="h-9 flex-1 text-sm"
                        />
                        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                          <button
                            type="button"
                            disabled={!canManage}
                            onClick={() => toggleItemDefault(key, item.id)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                              item.isDefault
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-brand-forest/20 bg-brand-sand/30 text-brand-ink/70 hover:bg-brand-sand/60'
                            } disabled:cursor-not-allowed disabled:opacity-60`}
                            title={
                              item.isDefault
                                ? 'Se carga automáticamente al crear una ceremonia'
                                : 'Disponible como opción rápida en cada ceremonia'
                            }
                          >
                            <CheckCircle2
                              className={`h-3.5 w-3.5 ${
                                item.isDefault ? 'text-emerald-700' : 'text-brand-ink/40'
                              }`}
                            />
                            {item.isDefault ? 'Predeterminado' : 'Opcional'}
                          </button>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => removeItem(key, item.id)}
                              aria-label="Eliminar ítem del catálogo"
                              className="rounded-md p-1.5 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {canManage && (
                  <div className="flex flex-col gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-3 sm:flex-row sm:items-center">
                    <Input
                      value={newItemText[key]}
                      onChange={(e) =>
                        setNewItemText((prev) => ({ ...prev, [key]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addItem(key);
                        }
                      }}
                      placeholder={placeholder}
                      className="h-9 flex-1 bg-white text-sm"
                    />
                    <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-brand-forest">
                        <input
                          type="checkbox"
                          checked={newItemDefault[key]}
                          onChange={(e) =>
                            setNewItemDefault((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="accent-brand-forest"
                        />
                        Predeterminado
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={!newItemText[key].trim()}
                        onClick={() => addItem(key)}
                      >
                        <Plus className="mr-1 h-3.5 w-3.5" />
                        Agregar
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
