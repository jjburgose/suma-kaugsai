'use client';

import {
  PERMISSIONS,
  type AddonScope,
  type MarketplaceAddonAdminItem,
} from '@suma-kaugsai/shared-types';
import {
  createMarketplaceAddonSchema,
  updateGlobalTariffsSchema,
} from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Loader2, Percent, Plus, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storesApi } from '@/features/stores/services/stores-api';
import { ApiClientError } from '@/services/api-client';

const SCOPE_LABELS: Record<AddonScope, string> = {
  tienda: 'Solo Tiendas',
  cabana: 'Solo Cabañas',
  ambos: 'Tiendas y Cabañas',
  evento_cultural: 'Eventos Culturales',
  todos: 'Todos los Aliados',
};

const SUGGESTED_FEATURE_KEYS = [
  { key: 'SHOW_BRAND_STOREFRONT', label: 'Vitrina y Marca Propia' },
  { key: 'SHOW_DIRECT_CONTACT', label: 'Contacto Directo Visible' },
  { key: 'SHOW_PHYSICAL_ADDRESS', label: 'Dirección Física Pública' },
  { key: 'FEATURED_HOME_BOOST', label: 'Destacado en Portada' },
  { key: 'EXTRA_LOCATIONS_PACK', label: 'Locales / Entidades Adicionales' },
  { key: 'EXTENDED_ADMIN_SUITE', label: 'Módulo Proveedores y Analítica' },
];

export function TariffsAndAddonsPanel() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageTariffs = hasPermission(PERMISSIONS.TARIFFS_MANAGE);
  const canManageAddons = hasPermission(PERMISSIONS.ADDONS_MANAGE);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [tariffForm, setTariffForm] = useState({
    storeDefaultCommissionPercent: 10,
    storeDefaultFixedFee: 0,
    cabinDefaultCommissionPercent: 12,
    cabinDefaultFixedFee: 0,
    requireStoreApproval: true,
    requireCabinHostApproval: true,
  });

  const [addonModalOpen, setAddonModalOpen] = useState(false);
  const [editingAddon, setEditingAddon] = useState<MarketplaceAddonAdminItem | null>(null);
  const [addonError, setAddonError] = useState<string | null>(null);
  const [addonForm, setAddonForm] = useState({
    code: '',
    featureKey: 'SHOW_DIRECT_CONTACT',
    name: '',
    description: '',
    scope: 'ambos' as AddonScope,
    monthlyPrice: 35000,
    currency: 'COP',
    sortOrder: 0,
    isActive: true,
  });

  const overviewQuery = useQuery({
    queryKey: ['admin', 'marketplace', 'tariffs'],
    queryFn: () => storesApi.getTariffsOverview(),
  });

  useEffect(() => {
    if (overviewQuery.data?.tariffs) {
      const t = overviewQuery.data.tariffs;
      setTariffForm({
        storeDefaultCommissionPercent: t.storeDefaultCommissionPercent,
        storeDefaultFixedFee: t.storeDefaultFixedFee,
        cabinDefaultCommissionPercent: t.cabinDefaultCommissionPercent,
        cabinDefaultFixedFee: t.cabinDefaultFixedFee,
        requireStoreApproval: t.requireStoreApproval,
        requireCabinHostApproval: t.requireCabinHostApproval,
      });
    }
  }, [overviewQuery.data]);

  const saveTariffsMutation = useMutation({
    mutationFn: () => {
      const parsed = updateGlobalTariffsSchema.safeParse(tariffForm);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return storesApi.updateGlobalTariffs(parsed.data);
    },
    onSuccess: () => {
      setFeedback({
        type: 'success',
        message:
          'Tarifas globales actualizadas. Se precargarán automáticamente al aprobar nuevas tiendas y entidades de cabañas.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'marketplace', 'tariffs'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'registration-commercial-info'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const saveAddonMutation = useMutation({
    mutationFn: () => {
      if (editingAddon) {
        return storesApi.updateAddon(editingAddon.id, {
          featureKey: addonForm.featureKey.trim().toUpperCase(),
          name: addonForm.name.trim(),
          description: addonForm.description.trim(),
          scope: addonForm.scope,
          monthlyPrice: Number(addonForm.monthlyPrice),
          currency: addonForm.currency || 'COP',
          sortOrder: Number(addonForm.sortOrder),
          isActive: addonForm.isActive,
        });
      }

      const parsed = createMarketplaceAddonSchema.safeParse({
        ...addonForm,
        code: addonForm.code.trim().toUpperCase(),
        featureKey: addonForm.featureKey.trim().toUpperCase(),
        monthlyPrice: Number(addonForm.monthlyPrice),
        sortOrder: Number(addonForm.sortOrder),
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return storesApi.createAddon(parsed.data);
    },
    onSuccess: () => {
      setAddonModalOpen(false);
      setEditingAddon(null);
      setAddonError(null);
      setFeedback({
        type: 'success',
        message: editingAddon
          ? 'Servicio adicional mensual actualizado correctamente.'
          : 'Servicio adicional mensual creado y disponible en el catálogo.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'marketplace', 'tariffs'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'registration-commercial-info'] });
    },
    onError: (err) => {
      setAddonError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  function openCreateAddon() {
    setEditingAddon(null);
    setAddonError(null);
    setAddonForm({
      code: '',
      featureKey: 'SHOW_DIRECT_CONTACT',
      name: '',
      description: '',
      scope: 'ambos',
      monthlyPrice: 35000,
      currency: overviewQuery.data?.tariffs.currency ?? 'COP',
      sortOrder: (overviewQuery.data?.addons.length ?? 0) + 1,
      isActive: true,
    });
    setAddonModalOpen(true);
  }

  function openEditAddon(addon: MarketplaceAddonAdminItem) {
    setEditingAddon(addon);
    setAddonError(null);
    setAddonForm({
      code: addon.code,
      featureKey: addon.featureKey,
      name: addon.name,
      description: addon.description ?? '',
      scope: addon.scope,
      monthlyPrice: addon.monthlyPrice,
      currency: addon.currency,
      sortOrder: addon.sortOrder,
      isActive: addon.isActive,
    });
    setAddonModalOpen(true);
  }

  if (overviewQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
        <Loader2 className="h-4 w-4 animate-spin" />
        Cargando panel global de tarifas y servicios adicionales...
      </div>
    );
  }

  const addons = overviewQuery.data?.addons ?? [];
  const currency = overviewQuery.data?.tariffs.currency ?? 'COP';

  return (
    <div className="space-y-6">
      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Bloque 1: Tarifas Globales por Venta / Reserva */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Percent className="h-5 w-5 text-brand-ochre" />
              Tarifas Globales por Venta y Reserva
            </CardTitle>
            <p className="mt-1 text-xs text-brand-ink/70">
              Se aplican a empresas sin tarifa personalizada y se precargan automáticamente cada vez
              que apruebas una tienda o entidad de cabañas (con opción de modificarlas de forma
              independiente).
            </p>
          </div>
          {canManageTariffs && (
            <Button
              size="sm"
              disabled={saveTariffsMutation.isPending}
              onClick={() => saveTariffsMutation.mutate()}
            >
              {saveTariffsMutation.isPending ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Guardar tarifas globales
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Tiendas */}
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-earth">
                Tiendas Artesanales (Comisión por venta)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Comisión estándar (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    disabled={!canManageTariffs}
                    value={tariffForm.storeDefaultCommissionPercent}
                    onChange={(e) =>
                      setTariffForm((f) => ({
                        ...f,
                        storeDefaultCommissionPercent: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Cargo fijo por pedido ({currency})</Label>
                  <Input
                    type="number"
                    min={0}
                    disabled={!canManageTariffs}
                    value={tariffForm.storeDefaultFixedFee}
                    onChange={(e) =>
                      setTariffForm((f) => ({
                        ...f,
                        storeDefaultFixedFee: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-brand-ink/80">
                <input
                  type="checkbox"
                  disabled={!canManageTariffs}
                  checked={tariffForm.requireStoreApproval}
                  onChange={(e) =>
                    setTariffForm((f) => ({ ...f, requireStoreApproval: e.target.checked }))
                  }
                  className="accent-brand-forest"
                />
                Exigir aprobación cultural del administrador para publicar nuevas tiendas
              </label>
            </div>

            {/* Cabañas */}
            <div className="space-y-3 rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-moss">
                Alquiler de Cabañas (Comisión por reserva)
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Comisión estándar (%)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    disabled={!canManageTariffs}
                    value={tariffForm.cabinDefaultCommissionPercent}
                    onChange={(e) =>
                      setTariffForm((f) => ({
                        ...f,
                        cabinDefaultCommissionPercent: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Cargo fijo por reserva ({currency})</Label>
                  <Input
                    type="number"
                    min={0}
                    disabled={!canManageTariffs}
                    value={tariffForm.cabinDefaultFixedFee}
                    onChange={(e) =>
                      setTariffForm((f) => ({
                        ...f,
                        cabinDefaultFixedFee: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-brand-ink/80">
                <input
                  type="checkbox"
                  disabled={!canManageTariffs}
                  checked={tariffForm.requireCabinHostApproval}
                  onChange={(e) =>
                    setTariffForm((f) => ({ ...f, requireCabinHostApproval: e.target.checked }))
                  }
                  className="accent-brand-forest"
                />
                Exigir aprobación del administrador para nuevas entidades de cabañas
              </label>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bloque 2: Catálogo de Servicios Adicionales con Cobro Mensual */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-5 w-5 text-brand-ochre" />
              Servicios Adicionales Mensuales ({addons.length})
            </CardTitle>
            <p className="mt-1 text-xs text-brand-ink/70">
              Servicios opcionales con tarifa mensual que los aliados ven al registrarse y que el
              administrador puede activar con precio global o personalizado en cada tienda o entidad.
            </p>
          </div>
          {canManageAddons && (
            <Button size="sm" onClick={openCreateAddon}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo servicio mensual
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                  <th className="py-3 pr-4">Servicio / Clave</th>
                  <th className="py-3 pr-4">Alcance</th>
                  <th className="py-3 pr-4">Tarifa Mensual Base</th>
                  <th className="py-3 pr-4">Activos</th>
                  <th className="py-3 pr-4">Estado</th>
                  {canManageAddons && <th className="py-3 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-forest/10">
                {addons.map((addon) => (
                  <tr key={addon.id}>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-brand-forest">{addon.name}</p>
                      <p className="line-clamp-2 max-w-md text-xs text-brand-ink/65">
                        {addon.description || 'Sin descripción'}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-brand-ink/50">
                        {addon.code} · {addon.featureKey}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <Badge variant="default">{SCOPE_LABELS[addon.scope]}</Badge>
                    </td>
                    <td className="py-3 pr-4 font-semibold text-brand-forest">
                      {formatCurrencyCOP(addon.monthlyPrice, addon.currency)}
                      <span className="text-xs font-normal text-brand-ink/60">/mes</span>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-brand-ink/80">
                      {addon.activeSubscriptionsCount}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={addon.isActive ? 'success' : 'muted'}>
                        {addon.isActive ? 'Activo' : 'Inactivo'}
                      </Badge>
                    </td>
                    {canManageAddons && (
                      <td className="py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEditAddon(addon)}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Modal Crear / Editar Servicio Adicional */}
      <Modal
        open={addonModalOpen}
        onClose={() => setAddonModalOpen(false)}
        title={editingAddon ? 'Editar servicio adicional mensual' : 'Nuevo servicio adicional mensual'}
        description="Configura el valor mensual base en COP y el alcance del servicio."
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-4">
          {addonError && <Alert variant="error">{addonError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Código único *</Label>
              <Input
                disabled={Boolean(editingAddon)}
                value={addonForm.code}
                onChange={(e) =>
                  setAddonForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                }
                placeholder="Ej: ADDON_BANNER_HOME"
              />
            </div>
            <div className="space-y-1">
              <Label>Clave funcional *</Label>
              <select
                value={addonForm.featureKey}
                onChange={(e) => setAddonForm((f) => ({ ...f, featureKey: e.target.value }))}
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                {SUGGESTED_FEATURE_KEYS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label} ({item.key})
                  </option>
                ))}
                {!SUGGESTED_FEATURE_KEYS.some((i) => i.key === addonForm.featureKey) && (
                  <option value={addonForm.featureKey}>{addonForm.featureKey}</option>
                )}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <Label>Nombre visible para clientes y aliados *</Label>
            <Input
              value={addonForm.name}
              onChange={(e) => setAddonForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ej: Contacto Directo Visible (Teléfono y WhatsApp)"
            />
          </div>

          <div className="space-y-1">
            <Label>Descripción clara del beneficio</Label>
            <textarea
              rows={2}
              value={addonForm.description}
              onChange={(e) => setAddonForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Explica qué desbloquea este servicio mensual para la tienda o cabaña..."
              className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>Alcance</Label>
              <select
                value={addonForm.scope}
                onChange={(e) =>
                  setAddonForm((f) => ({ ...f, scope: e.target.value as AddonScope }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                <option value="ambos">Tiendas y Cabañas</option>
                <option value="tienda">Solo Tiendas</option>
                <option value="cabana">Solo Cabañas</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Tarifa mensual ({addonForm.currency})</Label>
              <Input
                type="number"
                min={0}
                value={addonForm.monthlyPrice}
                onChange={(e) =>
                  setAddonForm((f) => ({ ...f, monthlyPrice: Number(e.target.value) }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Orden</Label>
              <Input
                type="number"
                min={0}
                value={addonForm.sortOrder}
                onChange={(e) =>
                  setAddonForm((f) => ({ ...f, sortOrder: Number(e.target.value) }))
                }
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
            <input
              type="checkbox"
              checked={addonForm.isActive}
              onChange={(e) => setAddonForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="accent-brand-forest"
            />
            Servicio activo y visible en el registro de nuevos aliados
          </label>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setAddonModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveAddonMutation.isPending} onClick={() => saveAddonMutation.mutate()}>
              {saveAddonMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar servicio
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
