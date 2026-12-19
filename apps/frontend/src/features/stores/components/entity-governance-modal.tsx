'use client';

import type {
  AddonSubscriptionStatus,
  ApprovalStatus,
  CabinHostAdminItem,
  CabinHostCapabilities,
  ReviewModerationMode,
  StoreAdminItem,
  StoreCapabilities,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Percent,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SocialLinksBadges } from '@/components/ui/social-links-fields';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storesApi } from '@/features/stores/services/stores-api';
import { buildWhatsAppWebUrl } from '@/lib/contact-links';
import { ApiClientError } from '@/services/api-client';

type GovernanceTab = 'approval' | 'tariffs' | 'addons' | 'capabilities';

interface AddonDraftRow {
  addonId: string;
  addonName: string;
  featureKey: string;
  globalMonthlyPrice: number;
  currency: string;
  enabledInEntity: boolean;
  status: AddonSubscriptionStatus;
  useGlobalPrice: boolean;
  customMonthlyPrice: number;
  notes: string;
}

interface EntityGovernanceModalProps {
  open: boolean;
  onClose: () => void;
  entityType: 'store' | 'cabin_host';
  store?: StoreAdminItem | null;
  cabinHost?: CabinHostAdminItem | null;
  onSaved: (message: string) => void;
}

const STORE_CAPABILITY_LABELS: Array<{ key: keyof StoreCapabilities; label: string; hint: string }> = [
  { key: 'canManageBranding', label: 'Identidad, logo y perfil de tienda', hint: 'Editar nombre, historia, contacto y políticas' },
  { key: 'canManageProducts', label: 'Catálogo de productos', hint: 'Crear, editar y publicar productos propios' },
  { key: 'canManageInventory', label: 'Inventario y Kardex', hint: 'Ajustar existencias y stock mínimo' },
  { key: 'canManageOrders', label: 'Gestión logística de pedidos', hint: 'Actualizar alistamiento, guía y envío (pagos siempre en Suma Kaugsai)' },
  { key: 'canManageSuppliers', label: 'Proveedores y compras propias', hint: 'Módulo extendido opcional para el vendedor' },
  { key: 'canViewFinancialSummary', label: 'Resumen financiero propio', hint: 'Consultar ventas, comisiones aplicadas y saldo por girar' },
  { key: 'canExportExcel', label: 'Exportar tablas a Excel (.xlsx)', hint: 'Habilita la descarga en Excel de productos, inventario, pedidos y reportes propios' },
];

const CABIN_CAPABILITY_LABELS: Array<{
  key: keyof CabinHostCapabilities;
  label: string;
  hint: string;
}> = [
  { key: 'canManageBranding', label: 'Perfil de entidad anfitriona', hint: 'Editar logo, portada, políticas y contacto privado' },
  { key: 'canManageCabins', label: 'Cabañas y tarifas', hint: 'Crear y editar sus cabañas y precios por noche' },
  { key: 'canManageAvailability', label: 'Disponibilidad y bloqueos', hint: 'Cambiar estado disponible / ocupada / no disponible' },
  { key: 'canManageServices', label: 'Servicios de cabaña', hint: 'Asignar comodidades incluidas y adicionales' },
  { key: 'canViewBookings', label: 'Consulta de reservas', hint: 'Ver reservas de sus cabañas (pagos siempre en Suma Kaugsai)' },
  { key: 'canViewFinancialSummary', label: 'Resumen financiero propio', hint: 'Consultar reservas, comisiones aplicadas y saldo por girar' },
  { key: 'canExportExcel', label: 'Exportar tablas a Excel (.xlsx)', hint: 'Habilita la descarga en Excel de cabañas, reservas y liquidaciones propias' },
];

export function EntityGovernanceModal({
  open,
  onClose,
  entityType,
  store,
  cabinHost,
  onSaved,
}: EntityGovernanceModalProps) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<GovernanceTab>('approval');
  const [formError, setFormError] = useState<string | null>(null);

  const tariffsQuery = useQuery({
    queryKey: ['admin', 'marketplace', 'tariffs'],
    queryFn: () => storesApi.getTariffsOverview(),
    enabled: open,
  });

  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>('aprobada');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [useGlobalCommission, setUseGlobalCommission] = useState(true);
  const [commissionPercent, setCommissionPercent] = useState(10);
  const [fixedFeeAmount, setFixedFeeAmount] = useState(0);
  const [tariffNotes, setTariffNotes] = useState('');
  const [showBrandPublicly, setShowBrandPublicly] = useState(false);
  const [showContactPublicly, setShowContactPublicly] = useState(false);
  const [showAddressPublicly, setShowAddressPublicly] = useState(false);
  const [showSocialLinksPublicly, setShowSocialLinksPublicly] = useState(false);
  const [reviewModerationMode, setReviewModerationMode] =
    useState<ReviewModerationMode>('heredar_global');
  const [storeCaps, setStoreCaps] = useState<StoreCapabilities>({
    canManageBranding: true,
    canManageProducts: true,
    canManageInventory: true,
    canManageOrders: true,
    canManageSuppliers: false,
    canViewFinancialSummary: true,
    canExportExcel: false,
  });
  const [cabinCaps, setCabinCaps] = useState<CabinHostCapabilities>({
    canManageBranding: true,
    canManageCabins: true,
    canManageAvailability: true,
    canManageServices: true,
    canViewBookings: true,
    canViewFinancialSummary: true,
    canExportExcel: false,
  });
  const [addonRows, setAddonRows] = useState<AddonDraftRow[]>([]);

  const target = entityType === 'store' ? store : cabinHost;

  useEffect(() => {
    if (!open || !target) return;
    setTab('approval');
    setFormError(null);

    const globalTariffs = tariffsQuery.data?.tariffs;
    const defaultPct =
      entityType === 'store'
        ? (globalTariffs?.storeDefaultCommissionPercent ?? target.effectiveCommissionPercent)
        : (globalTariffs?.cabinDefaultCommissionPercent ?? target.effectiveCommissionPercent);
    const defaultFixed =
      entityType === 'store'
        ? (globalTariffs?.storeDefaultFixedFee ?? target.effectiveFixedFee)
        : (globalTariffs?.cabinDefaultFixedFee ?? target.effectiveFixedFee);

    setApprovalStatus(target.approvalStatus);
    setApprovalNotes(target.approvalNotes ?? '');
    setIsActive(target.isActive);
    setUseGlobalCommission(target.useGlobalCommission);
    setCommissionPercent(target.commissionPercent ?? defaultPct);
    setFixedFeeAmount(target.fixedFeeAmount ?? defaultFixed);
    setTariffNotes(target.tariffNotes ?? '');
    setShowBrandPublicly(target.showBrandPublicly);
    setShowContactPublicly(target.showContactPublicly);
    setShowAddressPublicly(target.showAddressPublicly);
    setShowSocialLinksPublicly(Boolean(target.showSocialLinksPublicly));

    if (entityType === 'store' && store) {
      setReviewModerationMode(store.reviewModerationMode);
      setStoreCaps({
        ...store.capabilities,
        canExportExcel: Boolean(store.capabilities.canExportExcel),
      });
    } else if (entityType === 'cabin_host' && cabinHost) {
      setCabinCaps({
        ...cabinHost.capabilities,
        canExportExcel: Boolean(cabinHost.capabilities.canExportExcel),
      });
    }

    const scopeMatch = entityType === 'store' ? ['tienda', 'ambos'] : ['cabana', 'ambos'];
    const catalog = (tariffsQuery.data?.addons ?? []).filter(
      (a) => a.isActive && scopeMatch.includes(a.scope),
    );
    const existingByAddonId = new Map(target.addons.map((sub) => [sub.addonId, sub]));

    setAddonRows(
      catalog.map((addon) => {
        const sub = existingByAddonId.get(addon.id);
        return {
          addonId: addon.id,
          addonName: addon.name,
          featureKey: addon.featureKey,
          globalMonthlyPrice: addon.monthlyPrice,
          currency: addon.currency,
          enabledInEntity: Boolean(sub),
          status: sub?.status ?? 'activo',
          useGlobalPrice: sub?.useGlobalPrice ?? true,
          customMonthlyPrice: sub?.customMonthlyPrice ?? addon.monthlyPrice,
          notes: sub?.notes ?? '',
        };
      }),
    );
  }, [open, target, entityType, store, cabinHost, tariffsQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!target) throw new Error('Entidad no seleccionada.');
      const addonsPayload = addonRows
        .filter((row) => row.enabledInEntity)
        .map((row) => ({
          addonId: row.addonId,
          status: row.status,
          useGlobalPrice: row.useGlobalPrice,
          customMonthlyPrice: row.useGlobalPrice ? null : Number(row.customMonthlyPrice),
          billingDayOfMonth: 1,
          notes: row.notes,
        }));

      if (entityType === 'store') {
        return storesApi.updateStoreGovernance(target.id, {
          approvalStatus,
          approvalNotes,
          isActive,
          useGlobalCommission,
          commissionPercent: useGlobalCommission ? null : Number(commissionPercent),
          fixedFeeAmount: useGlobalCommission ? null : Number(fixedFeeAmount),
          tariffNotes,
          showBrandPublicly,
          showContactPublicly,
          showAddressPublicly,
          showSocialLinksPublicly,
          capabilities: {
            ...storeCaps,
            canExportExcel: Boolean(storeCaps.canExportExcel),
          },
          reviewModerationMode,
          addons: addonsPayload,
        });
      }

      return cabinsApi.updateHostGovernance(target.id, {
        approvalStatus,
        approvalNotes,
        isActive,
        useGlobalCommission,
        commissionPercent: useGlobalCommission ? null : Number(commissionPercent),
        fixedFeeAmount: useGlobalCommission ? null : Number(fixedFeeAmount),
        tariffNotes,
        showBrandPublicly,
        showContactPublicly,
        showAddressPublicly,
        showSocialLinksPublicly,
        capabilities: {
          ...cabinCaps,
          canExportExcel: Boolean(cabinCaps.canExportExcel),
        },
        addons: addonsPayload,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stores'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'marketplace', 'tariffs'] });
      onSaved(
        `Gobernanza, tarifas y permisos actualizados para "${target?.name ?? ''}".`,
      );
      onClose();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  if (!target) return null;

  const globalTariffs = tariffsQuery.data?.tariffs;
  const globalPct =
    entityType === 'store'
      ? (globalTariffs?.storeDefaultCommissionPercent ?? target.effectiveCommissionPercent)
      : (globalTariffs?.cabinDefaultCommissionPercent ?? target.effectiveCommissionPercent);
  const globalFixed =
    entityType === 'store'
      ? (globalTariffs?.storeDefaultFixedFee ?? target.effectiveFixedFee)
      : (globalTariffs?.cabinDefaultFixedFee ?? target.effectiveFixedFee);
  const currency = globalTariffs?.currency ?? 'COP';

  const activeMonthlyTotal = addonRows
    .filter((r) => r.enabledInEntity && r.status === 'activo')
    .reduce((sum, r) => sum + (r.useGlobalPrice ? r.globalMonthlyPrice : r.customMonthlyPrice), 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Aprobación, Tarifas y Permisos — ${target.name}`}
      description="Configura de forma independiente la aprobación cultural, comisión por venta, servicios mensuales y módulos administrables."
      maxWidthClassName="max-w-3xl"
    >
      <div className="space-y-4">
        {/* Pestañas */}
        <div className="flex flex-wrap gap-1.5 border-b border-brand-forest/15 pb-3">
          {(
            [
              ['approval', '1. Aprobación Cultural', CheckCircle2],
              ['tariffs', '2. Tarifa por Venta', Percent],
              ['addons', '3. Servicios Mensuales y Visibilidad', Sparkles],
              ['capabilities', '4. Qué Puede Administrar', ShieldCheck],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === key
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {formError && <Alert variant="error">{formError}</Alert>}

        {tariffsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
            <Loader2 className="h-4 w-4 animate-spin" />
            Cargando tarifas globales y catálogo de servicios...
          </div>
        ) : (
          <>
            {tab === 'approval' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-brand-ochre/30 bg-brand-sand/35 p-3.5 text-xs">
                  <p className="font-semibold uppercase tracking-wider text-brand-earth">
                    Propuesta cultural / enfoque registrado por el aliado
                  </p>
                  <p className="mt-1 whitespace-pre-line text-brand-ink/85">
                    {target.culturalFocus || 'No se registró descripción cultural todavía.'}
                  </p>
                  <p className="mt-2 text-[11px] text-brand-ink/65">
                    Propietario: <strong>{target.userName}</strong> ({target.userEmail}) · Ciudad:{' '}
                    <strong>{target.city}</strong>
                  </p>
                </div>

                {/* Panel de contacto rápido y WhatsApp Web para el revisor de Suma Kaugsai */}
                {(() => {
                  const phoneToUse = target.contactWhatsapp || target.contactPhone;
                  const whatsappUrl = buildWhatsAppWebUrl(
                    phoneToUse,
                    `Hola ${target.userName}, te contactamos desde la administración de Suma Kaugsai respecto a la revisión de "${target.name}".`,
                  );
                  const entityAddress =
                    entityType === 'store' ? store?.address : cabinHost?.exactAddress;
                  return (
                    <div className="space-y-3 rounded-xl border border-emerald-700/20 bg-emerald-50/50 p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold uppercase tracking-wider text-emerald-900">
                          Contacto directo para revisión
                        </p>
                        {whatsappUrl ? (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-emerald-800"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Abrir WhatsApp Web
                          </a>
                        ) : (
                          <span className="text-[11px] text-brand-ink/55">
                            Sin WhatsApp registrado aún
                          </span>
                        )}
                      </div>

                      <div className="grid gap-2 text-brand-ink/85 sm:grid-cols-2">
                        <div className="flex items-center gap-1.5">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-brand-earth" />
                          <a
                            href={`mailto:${target.contactEmail || target.userEmail}`}
                            className="truncate font-medium text-brand-forest hover:underline"
                          >
                            {target.contactEmail || target.userEmail}
                          </a>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-brand-earth" />
                          {target.contactPhone ? (
                            <a
                              href={`tel:${target.contactPhone}`}
                              className="font-medium text-brand-forest hover:underline"
                            >
                              {target.contactPhone}
                            </a>
                          ) : (
                            <span className="text-brand-ink/55">Teléfono no registrado</span>
                          )}
                        </div>
                        {target.contactWhatsapp && (
                          <div className="flex items-center gap-1.5">
                            <MessageCircle className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <span>WhatsApp: {target.contactWhatsapp}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-ochre" />
                          <span className="truncate">
                            {target.city}
                            {target.department ? `, ${target.department}` : ''}
                            {entityAddress ? ` · ${entityAddress}` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="border-t border-emerald-700/15 pt-2.5">
                        <p className="mb-1.5 text-[11px] font-semibold text-emerald-900">
                          Sitio web y redes sociales registradas:
                        </p>
                        <SocialLinksBadges
                          links={target.socialLinks}
                          emptyText="El aliado aún no registró página web ni redes sociales."
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Estado de aprobación *</Label>
                    <select
                      value={approvalStatus}
                      onChange={(e) => setApprovalStatus(e.target.value as ApprovalStatus)}
                      className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                    >
                      <option value="pendiente_revision">Pendiente de revisión</option>
                      <option value="aprobada">Aprobada (habilitada)</option>
                      <option value="rechazada">Rechazada (requiere ajustes)</option>
                      <option value="suspendida">Suspendida</option>
                      <option value="borrador">Borrador</option>
                    </select>
                  </div>

                  {entityType === 'store' && (
                    <div className="space-y-1">
                      <Label>Moderación de calificaciones y reseñas</Label>
                      <select
                        value={reviewModerationMode}
                        onChange={(e) =>
                          setReviewModerationMode(e.target.value as ReviewModerationMode)
                        }
                        className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                      >
                        <option value="heredar_global">Heredar configuración global</option>
                        <option value="revision_manual">Revisión manual por Admin</option>
                        <option value="automatica">Publicación automática</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <Label>Notas de revisión o motivo (visible en historial)</Label>
                  <textarea
                    rows={2}
                    value={approvalNotes}
                    onChange={(e) => setApprovalNotes(e.target.value)}
                    placeholder="Ej: Aprobada por su trabajo artesanal tradicional del Valle de Sibundoy..."
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-brand-forest"
                  />
                  Entidad activa operativamente
                </label>
              </div>
            )}

            {tab === 'tariffs' && (
              <div className="space-y-4">
                <Alert variant="info">
                  Tarifa global vigente para {entityType === 'store' ? 'Tiendas' : 'Cabañas'}:{' '}
                  <strong>{globalPct}% por operación</strong>
                  {globalFixed > 0 ? ` + ${formatCurrencyCOP(globalFixed, currency)} fijos` : ''}.
                  Puedes heredar esta tarifa o definir una tarifa independiente para esta empresa.
                </Alert>

                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUseGlobalCommission(true);
                      setCommissionPercent(globalPct);
                      setFixedFeeAmount(globalFixed);
                    }}
                    className={`rounded-xl border p-3.5 text-left text-xs transition-colors ${
                      useGlobalCommission
                        ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                        : 'border-brand-forest/15 bg-white'
                    }`}
                  >
                    <p className="font-semibold text-brand-forest">Usar tarifa global ({globalPct}%)</p>
                    <p className="mt-1 text-brand-ink/70">
                      Si modificas la tarifa global en el futuro, esta empresa se actualizará
                      automáticamente.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setUseGlobalCommission(false)}
                    className={`rounded-xl border p-3.5 text-left text-xs transition-colors ${
                      !useGlobalCommission
                        ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                        : 'border-brand-forest/15 bg-white'
                    }`}
                  >
                    <p className="font-semibold text-brand-forest">
                      Tarifa personalizada independiente
                    </p>
                    <p className="mt-1 text-brand-ink/70">
                      Define un porcentaje y/o cargo fijo exclusivo para esta empresa sin afectar
                      las demás.
                    </p>
                  </button>
                </div>

                {!useGlobalCommission && (
                  <div className="grid gap-3 rounded-xl border border-brand-forest/15 bg-white p-4 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Porcentaje de comisión propio (%) *</Label>
                      <Input
                        type="number"
                        step="0.1"
                        min={0}
                        max={100}
                        value={commissionPercent}
                        onChange={(e) => setCommissionPercent(Number(e.target.value))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Cargo fijo por operación ({currency})</Label>
                      <Input
                        type="number"
                        min={0}
                        value={fixedFeeAmount}
                        onChange={(e) => setFixedFeeAmount(Number(e.target.value))}
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <Label>Nota o acuerdo comercial de tarifa (opcional)</Label>
                  <Input
                    value={tariffNotes}
                    onChange={(e) => setTariffNotes(e.target.value)}
                    placeholder="Ej: Convenio especial comunidad artesanal 8%"
                  />
                </div>
              </div>
            )}

            {tab === 'addons' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-3.5 space-y-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                    <Eye className="h-4 w-4 text-brand-ochre" />
                    Visibilidad pública de marca y contactos (ocultos por defecto)
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    {(
                      [
                        {
                          key: 'showBrandPublicly',
                          label: 'Mostrar marca / vitrina',
                          checked: showBrandPublicly,
                          setChecked: setShowBrandPublicly,
                          isGlobal:
                            entityType === 'store' &&
                            Boolean(
                              store?.inheritedFromGlobal?.showBrandPublicly ??
                                tariffsQuery.data?.tariffs.storeDefaultPermissions?.showBrandPublicly,
                            ),
                        },
                        {
                          key: 'showContactPublicly',
                          label: 'Mostrar teléfono / WhatsApp',
                          checked: showContactPublicly,
                          setChecked: setShowContactPublicly,
                          isGlobal:
                            entityType === 'store' &&
                            Boolean(
                              store?.inheritedFromGlobal?.showContactPublicly ??
                                tariffsQuery.data?.tariffs.storeDefaultPermissions
                                  ?.showContactPublicly,
                            ),
                        },
                        {
                          key: 'showAddressPublicly',
                          label: 'Mostrar dirección física',
                          checked: showAddressPublicly,
                          setChecked: setShowAddressPublicly,
                          isGlobal:
                            entityType === 'store' &&
                            Boolean(
                              store?.inheritedFromGlobal?.showAddressPublicly ??
                                tariffsQuery.data?.tariffs.storeDefaultPermissions
                                  ?.showAddressPublicly,
                            ),
                        },
                        {
                          key: 'showSocialLinksPublicly',
                          label: 'Mostrar sitio web y redes sociales',
                          checked: showSocialLinksPublicly,
                          setChecked: setShowSocialLinksPublicly,
                          isGlobal:
                            entityType === 'store' &&
                            Boolean(
                              store?.inheritedFromGlobal?.showSocialLinksPublicly ??
                                tariffsQuery.data?.tariffs.storeDefaultPermissions
                                  ?.showSocialLinksPublicly,
                            ),
                        },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        title={
                          item.isGlobal
                            ? 'Activo globalmente en Configuración → Tarifas y Permisos'
                            : undefined
                        }
                        className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 ${
                          item.isGlobal
                            ? 'cursor-not-allowed border-emerald-200 bg-emerald-50/70 opacity-85'
                            : 'cursor-pointer border-brand-forest/10 bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={item.isGlobal}
                            checked={item.isGlobal ? true : item.checked}
                            onChange={(e) => {
                              if (item.isGlobal) return;
                              item.setChecked(e.target.checked);
                            }}
                            className="accent-brand-forest"
                          />
                          <span>{item.label}</span>
                        </span>
                        {item.isGlobal && (
                          <Badge variant="success" className="shrink-0 text-[10px]">
                            Activo global
                          </Badge>
                        )}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-brand-forest">
                    Servicios adicionales mensuales asignados a esta empresa
                  </p>
                  <Badge variant={activeMonthlyTotal > 0 ? 'ochre' : 'muted'}>
                    Mensualidad activa: {formatCurrencyCOP(activeMonthlyTotal, currency)}/mes
                  </Badge>
                </div>

                <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                  {addonRows.map((row, idx) => (
                    <div
                      key={row.addonId}
                      className={`rounded-xl border p-3 text-xs ${
                        row.enabledInEntity
                          ? 'border-brand-forest/30 bg-white'
                          : 'border-brand-forest/10 bg-brand-sand/20'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 font-semibold text-brand-forest">
                          <input
                            type="checkbox"
                            checked={row.enabledInEntity}
                            onChange={(e) =>
                              setAddonRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? { ...item, enabledInEntity: e.target.checked }
                                    : item,
                                ),
                              )
                            }
                            className="accent-brand-forest"
                          />
                          <span>{row.addonName}</span>
                          {row.enabledInEntity && row.status === 'solicitado' && (
                            <Badge variant="ochre" className="text-[10px]">
                              Solicitado por cliente
                            </Badge>
                          )}
                        </label>
                        <span className="font-medium text-brand-earth">
                          Base: {formatCurrencyCOP(row.globalMonthlyPrice, row.currency)}/mes
                        </span>
                      </div>

                      {row.enabledInEntity && (
                        <div className="mt-2.5 grid gap-2 border-t border-brand-forest/10 pt-2.5 sm:grid-cols-3">
                          <select
                            value={row.status}
                            onChange={(e) => {
                              const nextStatus = e.target.value as AddonSubscriptionStatus;
                              setAddonRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, status: nextStatus } : item,
                                ),
                              );
                              if (nextStatus === 'activo') {
                                if (row.featureKey === 'SHOW_BRAND_STOREFRONT') setShowBrandPublicly(true);
                                if (row.featureKey === 'SHOW_DIRECT_CONTACT') setShowContactPublicly(true);
                                if (row.featureKey === 'SHOW_PHYSICAL_ADDRESS') setShowAddressPublicly(true);
                              }
                            }}
                            className="h-9 rounded-md border border-brand-forest/20 bg-white px-2 text-xs"
                          >
                            <option value="solicitado">Solicitado</option>
                            <option value="activo">Activo (se cobra mensual)</option>
                            <option value="pausado">Pausado</option>
                            <option value="rechazado">Rechazado</option>
                            <option value="cancelado">Cancelado</option>
                          </select>

                          <label className="flex items-center gap-1.5 text-[11px] text-brand-ink/80">
                            <input
                              type="checkbox"
                              checked={row.useGlobalPrice}
                              onChange={(e) =>
                                setAddonRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, useGlobalPrice: e.target.checked }
                                      : item,
                                  ),
                                )
                              }
                              className="accent-brand-forest"
                            />
                            Usar precio global
                          </label>

                          {!row.useGlobalPrice && (
                            <Input
                              type="number"
                              min={0}
                              value={row.customMonthlyPrice}
                              onChange={(e) =>
                                setAddonRows((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, customMonthlyPrice: Number(e.target.value) }
                                      : item,
                                  ),
                                )
                              }
                              placeholder="Tarifa mensual propia"
                              className="h-9 text-xs"
                            />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'capabilities' && (
              <div className="space-y-3">
                <Alert variant="info">
                  Define exactamente qué módulos puede administrar esta empresa. Los pagos siempre
                  son recaudados y verificados exclusivamente por Suma Kaugsai.
                </Alert>

                {entityType === 'store' ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {STORE_CAPABILITY_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 rounded-xl border border-brand-forest/15 bg-white p-3 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={storeCaps[item.key]}
                          onChange={(e) =>
                            setStoreCaps((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="mt-0.5 accent-brand-forest"
                        />
                        <div>
                          <p className="font-semibold text-brand-forest">{item.label}</p>
                          <p className="mt-0.5 text-[11px] text-brand-ink/65">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {CABIN_CAPABILITY_LABELS.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-start gap-2.5 rounded-xl border border-brand-forest/15 bg-white p-3 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={cabinCaps[item.key]}
                          onChange={(e) =>
                            setCabinCaps((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="mt-0.5 accent-brand-forest"
                        />
                        <div>
                          <p className="font-semibold text-brand-forest">{item.label}</p>
                          <p className="mt-0.5 text-[11px] text-brand-ink/65">{item.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
            {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Guardar aprobación y configuración
          </Button>
        </div>
      </div>
    </Modal>
  );
}
