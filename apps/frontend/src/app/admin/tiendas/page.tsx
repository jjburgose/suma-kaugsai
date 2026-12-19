'use client';

import {
  DEFAULT_STORE_CAPABILITIES,
  PERMISSIONS,
  type AddonSubscriptionStatus,
  type ApprovalStatus,
  type ReviewModerationMode,
  type StoreAdminItem,
  type StoreCapabilities,
} from '@suma-kaugsai/shared-types';
import { createStoreSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  MessageCircle,
  Percent,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { SocialLinksFields } from '@/components/ui/social-links-fields';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { adminApi } from '@/features/admin/services/admin-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { EntityGovernanceModal } from '@/features/stores/components/entity-governance-modal';
import { storesApi } from '@/features/stores/services/stores-api';
import { useClientPagination } from '@/hooks/use-table-tools';
import { buildWhatsAppWebUrl, cleanSocialLinksMap } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

const APPROVAL_LABELS: Record<ApprovalStatus, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente revisión',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  suspendida: 'Suspendida',
};

const APPROVAL_VARIANTS: Record<ApprovalStatus, 'success' | 'ochre' | 'earth' | 'muted'> = {
  borrador: 'muted',
  pendiente_revision: 'ochre',
  aprobada: 'success',
  rechazada: 'earth',
  suspendida: 'muted',
};

type StoreFormSection = 'brand' | 'contact' | 'operations' | 'permissions' | 'images';

interface StoreModalAddonDraft {
  addonId: string;
  addonName: string;
  description: string | null;
  featureKey: string;
  globalMonthlyPrice: number;
  currency: string;
  enabled: boolean;
  status: AddonSubscriptionStatus;
  useGlobalPrice: boolean;
  customMonthlyPrice: number;
  notes: string;
}

const STORE_MODAL_CAPABILITY_LABELS: Array<{
  key: keyof StoreCapabilities;
  label: string;
  hint: string;
}> = [
  {
    key: 'canManageBranding',
    label: 'Identidad, logo y perfil de tienda',
    hint: 'Editar nombre, historia, contacto y políticas',
  },
  {
    key: 'canManageProducts',
    label: 'Catálogo de productos',
    hint: 'Crear, editar y publicar productos propios',
  },
  {
    key: 'canManageInventory',
    label: 'Inventario y Kardex',
    hint: 'Ajustar existencias y stock mínimo',
  },
  {
    key: 'canManageOrders',
    label: 'Gestión logística de pedidos',
    hint: 'Actualizar alistamiento, guía y envío (pagos siempre en Suma Kaugsai)',
  },
  {
    key: 'canManageSuppliers',
    label: 'Proveedores y compras propias',
    hint: 'Módulo extendido (incluido en servicio adicional de Proveedores y Analítica)',
  },
  {
    key: 'canViewFinancialSummary',
    label: 'Resumen financiero propio',
    hint: 'Consultar ventas, comisiones aplicadas y saldo por girar',
  },
  {
    key: 'canExportExcel',
    label: 'Exportar tablas a Excel (.xlsx)',
    hint: 'Descarga en Excel de productos, inventario y pedidos propios',
  },
];

function AdminStoresContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageAll =
    hasPermission(PERMISSIONS.STORES_MANAGE_ALL) || hasPermission(PERMISSIONS.STORES_APPROVE);
  const canCreate =
    hasPermission(PERMISSIONS.STORES_CREATE) || hasPermission(PERMISSIONS.STORES_MANAGE_ALL);
  const canListUsers = hasPermission(PERMISSIONS.USERS_READ) && canManageAll;

  const [search, setSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState<'all' | ApprovalStatus>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modal crear/editar tienda
  const [modalOpen, setModalOpen] = useState(false);
  const [section, setSection] = useState<StoreFormSection>('brand');
  const [editing, setEditing] = useState<StoreAdminItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    userId: '',
    name: '',
    shortDesc: '',
    description: '',
    culturalFocus: '',
    logoUrl: '',
    coverImageUrl: '',
    city: '',
    department: '',
    address: '',
    contactEmail: '',
    contactPhone: '',
    contactWhatsapp: '',
    businessHours: '',
    socialLinks: {} as Record<string, string>,
    shippingPolicy: '',
    returnPolicy: '',
    allowsNationalShipping: true,
    allowsLocalPickup: false,
    defaultShippingFee: 18000,
    isActive: true,
  });

  // Configuración de permisos, tarifas y servicios mensuales dentro del modal de tienda
  const [govForm, setGovForm] = useState({
    approvalStatus: 'aprobada' as ApprovalStatus,
    approvalNotes: '',
    useGlobalCommission: true,
    commissionPercent: 10,
    fixedFeeAmount: 0,
    tariffNotes: '',
    showBrandPublicly: false,
    showContactPublicly: false,
    showAddressPublicly: false,
    showSocialLinksPublicly: false,
    reviewModerationMode: 'heredar_global' as ReviewModerationMode,
    capabilities: { ...DEFAULT_STORE_CAPABILITIES } as StoreCapabilities,
  });
  const [modalAddonRows, setModalAddonRows] = useState<StoreModalAddonDraft[]>([]);
  const [ownerModalRequestedAddonIds, setOwnerModalRequestedAddonIds] = useState<string[]>([]);

  // Modal Gobernanza / Aprobación (solo Admin)
  const [governanceTarget, setGovernanceTarget] = useState<StoreAdminItem | null>(null);

  // Modal Solicitar Servicios Mensuales (para STORE_ADMIN)
  const [requestAddonsTarget, setRequestAddonsTarget] = useState<StoreAdminItem | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [addonRequestNotes, setAddonRequestNotes] = useState('');

  const storesQuery = useQuery({
    queryKey: ['admin', 'stores'],
    queryFn: () => storesApi.listAdminStores(),
  });

  const tariffsQuery = useQuery({
    queryKey: ['admin', 'marketplace', 'tariffs'],
    queryFn: () => storesApi.getTariffsOverview(),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'for-stores'],
    queryFn: () => adminApi.listUsers({ page: 1, limit: 100 }),
    enabled: canListUsers,
  });

  const stores = useMemo(() => storesQuery.data ?? [], [storesQuery.data]);
  const usersList = usersQuery.data?.items ?? [];
  const storeAddonsCatalog = useMemo(
    () =>
      (tariffsQuery.data?.addons ?? []).filter(
        (a) => a.isActive && (a.scope === 'tienda' || a.scope === 'ambos'),
      ),
    [tariffsQuery.data],
  );

  const pendingCount = useMemo(
    () => stores.filter((s) => s.approvalStatus === 'pendiente_revision').length,
    [stores],
  );

  const filteredStores = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stores.filter((s) => {
      if (approvalFilter !== 'all' && s.approvalStatus !== approvalFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        (s.department ?? '').toLowerCase().includes(q) ||
        s.userName.toLowerCase().includes(q) ||
        s.userEmail.toLowerCase().includes(q)
      );
    });
  }, [stores, search, approvalFilter]);

  const storesPagination = useClientPagination(filteredStores, 10);

  const globalStoreCommissionPct = tariffsQuery.data?.tariffs.storeDefaultCommissionPercent ?? 10;
  const globalStoreFixedFee = tariffsQuery.data?.tariffs.storeDefaultFixedFee ?? 0;
  const globalCurrency = tariffsQuery.data?.tariffs.currency ?? 'COP';
  const globalStoreVisibility = {
    showBrandPublicly: Boolean(
      editing?.inheritedFromGlobal?.showBrandPublicly ??
        tariffsQuery.data?.tariffs.storeDefaultPermissions?.showBrandPublicly,
    ),
    showContactPublicly: Boolean(
      editing?.inheritedFromGlobal?.showContactPublicly ??
        tariffsQuery.data?.tariffs.storeDefaultPermissions?.showContactPublicly,
    ),
    showAddressPublicly: Boolean(
      editing?.inheritedFromGlobal?.showAddressPublicly ??
        tariffsQuery.data?.tariffs.storeDefaultPermissions?.showAddressPublicly,
    ),
    showSocialLinksPublicly: Boolean(
      editing?.inheritedFromGlobal?.showSocialLinksPublicly ??
        tariffsQuery.data?.tariffs.storeDefaultPermissions?.showSocialLinksPublicly,
    ),
  };

  const modalActiveMonthlyTotal = useMemo(() => {
    if (canManageAll) {
      return modalAddonRows.reduce((sum, row) => {
        if (!row.enabled || row.status !== 'activo') return sum;
        return sum + (row.useGlobalPrice ? row.globalMonthlyPrice : Number(row.customMonthlyPrice) || 0);
      }, 0);
    }
    const existingActiveTotal = (editing?.addons ?? []).reduce(
      (sum, sub) => (sub.status === 'activo' ? sum + sub.effectiveMonthlyPrice : sum),
      0,
    );
    const newlySelectedTotal = storeAddonsCatalog
      .filter((a) => ownerModalRequestedAddonIds.includes(a.id))
      .reduce((sum, a) => sum + a.monthlyPrice, 0);
    return existingActiveTotal + newlySelectedTotal;
  }, [canManageAll, modalAddonRows, editing, storeAddonsCatalog, ownerModalRequestedAddonIds]);

  function toggleModalAddon(idx: number, checked: boolean) {
    const targetRow = modalAddonRows[idx];
    setModalAddonRows((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              enabled: checked,
              status: checked ? 'activo' : row.status,
            }
          : row,
      ),
    );
    if (!targetRow) return;
    // Sincronizar automáticamente visibilidad/permisos vinculados al servicio adicional
    if (targetRow.featureKey === 'SHOW_BRAND_STOREFRONT') {
      setGovForm((g) => ({ ...g, showBrandPublicly: checked }));
    } else if (targetRow.featureKey === 'SHOW_DIRECT_CONTACT') {
      setGovForm((g) => ({ ...g, showContactPublicly: checked }));
    } else if (targetRow.featureKey === 'SHOW_PHYSICAL_ADDRESS') {
      setGovForm((g) => ({ ...g, showAddressPublicly: checked }));
    } else if (targetRow.featureKey === 'EXTENDED_ADMIN_SUITE') {
      setGovForm((g) => ({
        ...g,
        capabilities: {
          ...g.capabilities,
          canManageSuppliers: checked,
          canExportExcel: checked,
        },
      }));
    }
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...(canManageAll && form.userId ? { userId: form.userId } : {}),
        name: form.name.trim(),
        shortDesc: form.shortDesc.trim(),
        description: form.description.trim(),
        culturalFocus: form.culturalFocus.trim(),
        logoUrl: form.logoUrl || '',
        coverImageUrl: form.coverImageUrl || '',
        city: form.city.trim(),
        department: form.department.trim(),
        address: form.address.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone.trim(),
        contactWhatsapp: form.contactWhatsapp.trim(),
        businessHours: form.businessHours.trim(),
        socialLinks: cleanSocialLinksMap(form.socialLinks),
        shippingPolicy: form.shippingPolicy.trim(),
        returnPolicy: form.returnPolicy.trim(),
        allowsNationalShipping: form.allowsNationalShipping,
        allowsLocalPickup: form.allowsLocalPickup,
        defaultShippingFee: Number(form.defaultShippingFee) || 0,
        isActive: form.isActive,
      };

      let savedStore: StoreAdminItem;
      if (editing) {
        savedStore = await storesApi.updateStore(editing.id, payload);
      } else {
        const parsed = createStoreSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
        }
        savedStore = await storesApi.createStore(parsed.data);
      }

      if (canManageAll) {
        const addonsPayload = modalAddonRows
          .filter((row) => row.enabled)
          .map((row) => ({
            addonId: row.addonId,
            status: row.status,
            useGlobalPrice: row.useGlobalPrice,
            customMonthlyPrice: row.useGlobalPrice ? null : Number(row.customMonthlyPrice),
            billingDayOfMonth: 1,
            notes: row.notes,
          }));

        return storesApi.updateStoreGovernance(savedStore.id, {
          approvalStatus: editing ? govForm.approvalStatus : savedStore.approvalStatus,
          approvalNotes: govForm.approvalNotes,
          isActive: form.isActive,
          useGlobalCommission: govForm.useGlobalCommission,
          commissionPercent: govForm.useGlobalCommission
            ? null
            : Number(govForm.commissionPercent),
          fixedFeeAmount: govForm.useGlobalCommission ? null : Number(govForm.fixedFeeAmount),
          tariffNotes: govForm.tariffNotes,
          showBrandPublicly: govForm.showBrandPublicly,
          showContactPublicly: govForm.showContactPublicly,
          showAddressPublicly: govForm.showAddressPublicly,
          showSocialLinksPublicly: govForm.showSocialLinksPublicly,
          capabilities: {
            ...govForm.capabilities,
            canExportExcel: Boolean(govForm.capabilities.canExportExcel),
          },
          reviewModerationMode: govForm.reviewModerationMode,
          addons: addonsPayload,
        });
      }

      if (ownerModalRequestedAddonIds.length > 0) {
        return storesApi.requestStoreAddons(savedStore.id, {
          addonIds: ownerModalRequestedAddonIds,
          notes: 'Solicitado desde la configuración de tienda.',
        });
      }

      return savedStore;
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing
          ? 'Tienda, permisos y servicios actualizados correctamente.'
          : canManageAll
            ? 'Tienda artesanal registrada con sus tarifas, permisos y servicios configurados.'
            : 'Tienda artesanal registrada y enviada a revisión del administrador.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stores'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const requestAddonsMutation = useMutation({
    mutationFn: () => {
      if (!requestAddonsTarget || selectedAddonIds.length === 0) {
        throw new Error('Selecciona al menos un servicio adicional para solicitar.');
      }
      return storesApi.requestStoreAddons(requestAddonsTarget.id, {
        addonIds: selectedAddonIds,
        notes: addonRequestNotes,
      });
    },
    onSuccess: () => {
      setRequestAddonsTarget(null);
      setSelectedAddonIds([]);
      setAddonRequestNotes('');
      setFeedback({
        type: 'success',
        message:
          'Solicitud de servicios adicionales enviada al administrador de Suma Kaugsai para aprobación.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'stores'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setSection('brand');
    setForm({
      userId: canManageAll ? (usersList[0]?.id ?? '') : '',
      name: '',
      shortDesc: '',
      description: '',
      culturalFocus: '',
      logoUrl: '',
      coverImageUrl: '',
      city: '',
      department: '',
      address: '',
      contactEmail: '',
      contactPhone: '',
      contactWhatsapp: '',
      businessHours: '',
      socialLinks: {},
      shippingPolicy: '',
      returnPolicy: '',
      allowsNationalShipping: true,
      allowsLocalPickup: false,
      defaultShippingFee: 18000,
      isActive: true,
    });
    setGovForm({
      approvalStatus: 'aprobada',
      approvalNotes: '',
      useGlobalCommission: true,
      commissionPercent: globalStoreCommissionPct,
      fixedFeeAmount: globalStoreFixedFee,
      tariffNotes: '',
      showBrandPublicly: false,
      showContactPublicly: false,
      showAddressPublicly: false,
      showSocialLinksPublicly: false,
      reviewModerationMode: 'heredar_global',
      capabilities: { ...DEFAULT_STORE_CAPABILITIES },
    });
    setModalAddonRows(
      storeAddonsCatalog.map((addon) => ({
        addonId: addon.id,
        addonName: addon.name,
        description: addon.description,
        featureKey: addon.featureKey,
        globalMonthlyPrice: addon.monthlyPrice,
        currency: addon.currency,
        enabled: false,
        status: 'activo',
        useGlobalPrice: true,
        customMonthlyPrice: addon.monthlyPrice,
        notes: '',
      })),
    );
    setOwnerModalRequestedAddonIds([]);
    setModalOpen(true);
  }

  function openEdit(store: StoreAdminItem) {
    setEditing(store);
    setFormError(null);
    setSection('brand');
    setForm({
      userId: store.userId,
      name: store.name,
      shortDesc: store.shortDesc ?? '',
      description: store.description ?? '',
      culturalFocus: store.culturalFocus ?? '',
      logoUrl: store.logoUrl ?? '',
      coverImageUrl: store.coverImageUrl ?? '',
      city: store.city,
      department: store.department ?? '',
      address: store.address ?? '',
      contactEmail: store.contactEmail ?? '',
      contactPhone: store.contactPhone ?? '',
      contactWhatsapp: store.contactWhatsapp ?? '',
      businessHours: store.businessHours ?? '',
      socialLinks: { ...(store.socialLinks ?? {}) },
      shippingPolicy: store.shippingPolicy ?? '',
      returnPolicy: store.returnPolicy ?? '',
      allowsNationalShipping: store.allowsNationalShipping,
      allowsLocalPickup: store.allowsLocalPickup,
      defaultShippingFee: store.defaultShippingFee,
      isActive: store.isActive,
    });
    setGovForm({
      approvalStatus: store.approvalStatus,
      approvalNotes: store.approvalNotes ?? '',
      useGlobalCommission: store.useGlobalCommission,
      commissionPercent: store.commissionPercent ?? globalStoreCommissionPct,
      fixedFeeAmount: store.fixedFeeAmount ?? globalStoreFixedFee,
      tariffNotes: store.tariffNotes ?? '',
      showBrandPublicly: store.showBrandPublicly,
      showContactPublicly: store.showContactPublicly,
      showAddressPublicly: store.showAddressPublicly,
      showSocialLinksPublicly: Boolean(store.showSocialLinksPublicly),
      reviewModerationMode: store.reviewModerationMode,
      capabilities: {
        ...DEFAULT_STORE_CAPABILITIES,
        ...store.capabilities,
        canExportExcel: Boolean(store.capabilities.canExportExcel),
      },
    });
    const existingByAddonId = new Map(store.addons.map((sub) => [sub.addonId, sub]));
    setModalAddonRows(
      storeAddonsCatalog.map((addon) => {
        const sub = existingByAddonId.get(addon.id);
        return {
          addonId: addon.id,
          addonName: addon.name,
          description: addon.description,
          featureKey: addon.featureKey,
          globalMonthlyPrice: addon.monthlyPrice,
          currency: addon.currency,
          enabled: Boolean(sub),
          status: sub?.status ?? 'activo',
          useGlobalPrice: sub?.useGlobalPrice ?? true,
          customMonthlyPrice: sub?.customMonthlyPrice ?? addon.monthlyPrice,
          notes: sub?.notes ?? '',
        };
      }),
    );
    setOwnerModalRequestedAddonIds([]);
    setModalOpen(true);
  }

  function openRequestAddons(store: StoreAdminItem) {
    setRequestAddonsTarget(store);
    setSelectedAddonIds([]);
    setAddonRequestNotes('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">
            {canManageAll ? 'Tiendas Artesanales y Locales' : 'Mis Tiendas y Locales'}
          </h1>
          <p className="text-sm text-brand-ink/70">
            {canManageAll
              ? 'Aprueba tiendas con enfoque cultural, configura tarifas independientes, servicios mensuales y permisos por cada empresa.'
              : 'Administra uno o múltiples locales culturales: logo, portada, contacto, políticas de envío y solicitud de servicios adicionales.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TableExportButton
            fileName="tiendas_artesanales"
            sheetName="Tiendas"
            entityScope="store"
            rows={filteredStores}
            columns={[
              { header: 'Tienda', value: (s) => s.name },
              { header: 'Ciudad', value: (s) => s.city },
              { header: 'Departamento', value: (s) => s.department ?? '' },
              { header: 'Propietario', value: (s) => s.userName },
              { header: 'Correo propietario', value: (s) => s.userEmail },
              { header: 'Estado aprobación', value: (s) => APPROVAL_LABELS[s.approvalStatus] },
              { header: 'Comisión (%)', value: (s) => s.effectiveCommissionPercent },
              { header: 'Tarifa fija (COP)', value: (s) => s.effectiveFixedFee },
              { header: 'Marca pública', value: (s) => s.showBrandPublicly },
              { header: 'Contacto público', value: (s) => s.showContactPublicly },
              { header: 'Productos', value: (s) => s.productsCount },
              { header: 'Activa', value: (s) => s.isActive },
            ]}
          />
          {canCreate && (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Nueva tienda / local
            </Button>
          )}
        </div>
      </div>

      {canManageAll && pendingCount > 0 && (
        <Alert variant="info">
          Tienes <strong>{pendingCount}</strong> tienda(s) pendiente(s) de revisión cultural y
          asignación de tarifas.
        </Alert>
      )}

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Store className="h-5 w-5 text-brand-ochre" />
              Tiendas registradas ({filteredStores.length})
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar tienda, ciudad o dueño..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <div className="w-48">
                <SearchableSelect
                  size="sm"
                  value={approvalFilter}
                  onChange={(val) => setApprovalFilter(val as 'all' | ApprovalStatus)}
                  searchPlaceholder="Buscar estado..."
                  options={[
                    { value: 'all', label: 'Todos los estados' },
                    { value: 'pendiente_revision', label: 'Pendientes revisión' },
                    { value: 'aprobada', label: 'Aprobadas' },
                    { value: 'rechazada', label: 'Rechazadas' },
                    { value: 'suspendida', label: 'Suspendidas' },
                  ]}
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {storesQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando tiendas...
            </div>
          ) : filteredStores.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              {stores.length === 0
                ? 'Aún no hay tiendas registradas. Crea tu primera tienda o local cultural.'
                : 'No se encontraron tiendas con ese filtro.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Tienda / Enfoque Cultural</th>
                    <th className="py-3 pr-4">Propietario</th>
                    <th className="py-3 pr-4">Tarifa y Mensuales</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 pr-4">Productos</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {storesPagination.paginatedItems.map((store) => {
                    const activeAddons = store.addons.filter((a) => a.status === 'activo');
                    const requestedAddons = store.addons.filter((a) => a.status === 'solicitado');
                    const monthlySum = activeAddons.reduce(
                      (sum, a) => sum + a.effectiveMonthlyPrice,
                      0,
                    );

                    return (
                      <tr key={store.id}>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            {resolveMediaUrl(store.logoUrl) ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={resolveMediaUrl(store.logoUrl)!}
                                alt={store.name}
                                className="h-10 w-10 rounded-full object-cover ring-1 ring-brand-forest/15"
                              />
                            ) : (
                              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                                <Store className="h-4 w-4" />
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-medium text-brand-forest">{store.name}</p>
                                {store.isOfficial && (
                                  <Badge variant="default" className="text-[10px]">
                                    Oficial
                                  </Badge>
                                )}
                              </div>
                              <p className="text-[11px] text-brand-ink/65">
                                {store.city}
                                {store.department ? `, ${store.department}` : ''}
                              </p>
                              {store.culturalFocus && (
                                <p className="line-clamp-1 max-w-xs text-[11px] text-brand-ink/60">
                                  {store.culturalFocus}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-medium text-brand-forest">{store.userName}</p>
                          <p className="text-brand-ink/65">{store.userEmail}</p>
                          {canManageAll && (store.contactWhatsapp || store.contactPhone) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-brand-ink/65">
                                {store.contactWhatsapp || store.contactPhone}
                              </span>
                              {(() => {
                                const wa = buildWhatsAppWebUrl(
                                  store.contactWhatsapp || store.contactPhone,
                                  `Hola ${store.userName}, te escribimos desde Suma Kaugsai sobre tu tienda "${store.name}".`,
                                );
                                return wa ? (
                                  <a
                                    href={wa}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded bg-emerald-700/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-700 hover:text-white"
                                    title="Abrir WhatsApp Web"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    WhatsApp Web
                                  </a>
                                ) : null;
                              })()}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-semibold text-brand-forest">
                            {store.effectiveCommissionPercent}% venta{' '}
                            <span className="font-normal text-brand-ink/60">
                              ({store.useGlobalCommission ? 'Global' : 'Personalizada'})
                            </span>
                          </p>
                          {monthlySum > 0 ? (
                            <p className="text-[11px] text-brand-earth">
                              +{formatCurrencyCOP(monthlySum)}/mes ({activeAddons.length} serv.)
                            </p>
                          ) : (
                            <p className="text-[11px] text-brand-ink/55">Sin mensualidad</p>
                          )}
                          {requestedAddons.length > 0 && (
                            <Badge variant="ochre" className="mt-1 text-[10px]">
                              {requestedAddons.length} servicio(s) solicitado(s)
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={APPROVAL_VARIANTS[store.approvalStatus]}>
                            {APPROVAL_LABELS[store.approvalStatus]}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                          {store.productsCount}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {(canManageAll || store.capabilities.canManageBranding) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Editar tienda y marca"
                                onClick={() => openEdit(store)}
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                            )}
                            {!canManageAll && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openRequestAddons(store)}
                              >
                                <Sparkles className="mr-1 h-3.5 w-3.5 text-brand-ochre" />
                                Servicios
                              </Button>
                            )}
                            {canManageAll && (
                              <Button
                                variant={
                                  store.approvalStatus === 'pendiente_revision'
                                    ? 'default'
                                    : 'outline'
                                }
                                size="sm"
                                onClick={() => setGovernanceTarget(store)}
                              >
                                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                                {store.approvalStatus === 'pendiente_revision'
                                  ? 'Revisar / Aprobar'
                                  : 'Tarifas y Permisos'}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination
            page={storesPagination.page}
            totalPages={storesPagination.totalPages}
            totalItems={storesPagination.total}
            pageSize={storesPagination.pageSize}
            onPageChange={storesPagination.setPage}
            onPageSizeChange={storesPagination.setPageSize}
            itemLabel="tiendas"
          />
        </CardContent>
      </Card>

      {/* Modal Crear / Editar Tienda */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar tienda — ${editing.name}` : 'Nueva tienda o local cultural'}
        description="Personaliza la identidad visual, propuesta cultural, contacto y opciones de entrega."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-brand-forest/15 pb-3">
            {(
              [
                ['brand', '1. Identidad y Cultura'],
                ['contact', '2. Contacto y Ubicación'],
                ['operations', '3. Envíos y Políticas'],
                ['permissions', '4. Permisos y Servicios'],
                ['images', '5. Imágenes'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  section === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {formError && <Alert variant="error">{formError}</Alert>}

          {section === 'brand' && (
            <div className="space-y-3">
              {canManageAll && (
                <div className="space-y-1">
                  <Label>Usuario vendedor propietario *</Label>
                  <SearchableSelect
                    value={form.userId}
                    onChange={(val) => setForm((f) => ({ ...f, userId: val }))}
                    placeholder="Selecciona un usuario..."
                    searchPlaceholder="Buscar por nombre o correo..."
                    options={usersList.map((u) => {
                      const displayName = u.profile
                        ? `${u.profile.firstName} ${u.profile.lastName}`.trim()
                        : u.email;
                      return {
                        value: u.id,
                        label: displayName,
                        description: u.email,
                      };
                    })}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nombre comercial de la tienda / local *</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Artesanías Kamëntsá Sibundoy"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Sibundoy"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Propuesta y enfoque cultural *</Label>
                <textarea
                  rows={2}
                  value={form.culturalFocus}
                  onChange={(e) => setForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                  placeholder="Explica qué cultura, tradición o saber ancestral expone esta tienda..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label>Descripción breve</Label>
                <Input
                  value={form.shortDesc}
                  onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
                  placeholder="Resumen corto de la tienda"
                />
              </div>
            </div>
          )}

          {section === 'contact' && (
            <div className="space-y-3">
              <Alert variant="info">
                Por defecto, tus datos de contacto y dirección permanecen ocultos al público
                general; solo se muestran si el administrador de Suma Kaugsai los habilita mediante
                servicio adicional o configuración.
              </Alert>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Departamento</Label>
                  <Input
                    value={form.department}
                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Horarios de atención</Label>
                  <Input
                    value={form.businessHours}
                    onChange={(e) => setForm((f) => ({ ...f, businessHours: e.target.value }))}
                    placeholder="Lun a Sáb · 9:00 a.m. - 6:00 p.m."
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Dirección del local / punto de recogida</Label>
                <Input
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  placeholder="Dirección completa del local o taller"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Correo comercial</Label>
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teléfono</Label>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>WhatsApp</Label>
                  <Input
                    value={form.contactWhatsapp}
                    onChange={(e) => setForm((f) => ({ ...f, contactWhatsapp: e.target.value }))}
                  />
                </div>
              </div>
              <SocialLinksFields
                value={form.socialLinks}
                onChange={(socialLinks) => setForm((f) => ({ ...f, socialLinks }))}
              />
            </div>
          )}

          {section === 'operations' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex items-center gap-2 rounded-lg border border-brand-forest/15 p-3 text-xs font-medium text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.allowsNationalShipping}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, allowsNationalShipping: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Envío nacional
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-brand-forest/15 p-3 text-xs font-medium text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.allowsLocalPickup}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, allowsLocalPickup: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Recogida en local
                </label>
                <div className="space-y-1">
                  <Label>Tarifa envío base (COP)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.defaultShippingFee}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, defaultShippingFee: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Política de envíos y entregas</Label>
                <textarea
                  rows={2}
                  value={form.shippingPolicy}
                  onChange={(e) => setForm((f) => ({ ...f, shippingPolicy: e.target.value }))}
                  placeholder="Tiempos de alistamiento, transportadoras o condiciones..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label>Política de cambios y devoluciones</Label>
                <textarea
                  rows={2}
                  value={form.returnPolicy}
                  onChange={(e) => setForm((f) => ({ ...f, returnPolicy: e.target.value }))}
                  placeholder="Plazos y condiciones para cambios o garantías..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {section === 'permissions' && (
            <div className="space-y-4">
              {/* Resumen comercial en vivo */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-forest/20 bg-brand-sand/35 p-3.5 text-xs">
                <div className="space-y-0.5">
                  <p className="font-semibold text-brand-forest">
                    Comisión por venta:{' '}
                    {govForm.useGlobalCommission
                      ? `${globalStoreCommissionPct}%${globalStoreFixedFee > 0 ? ` + ${formatCurrencyCOP(globalStoreFixedFee, globalCurrency)}` : ''} (Global)`
                      : `${govForm.commissionPercent}%${govForm.fixedFeeAmount > 0 ? ` + ${formatCurrencyCOP(govForm.fixedFeeAmount, globalCurrency)}` : ''} (Personalizada)`}
                  </p>
                  <p className="text-brand-ink/70">
                    Valores iniciales tomados de la configuración global. Los servicios adicionales
                    activos suman un costo mensual fijo.
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={modalActiveMonthlyTotal > 0 ? 'ochre' : 'success'}>
                    Mensualidad adicional: {formatCurrencyCOP(modalActiveMonthlyTotal, globalCurrency)}
                    /mes
                  </Badge>
                  {canManageAll && (
                    <Link
                      href="/admin/configuracion?tab=tariffs"
                      className="text-[11px] font-medium text-brand-forest hover:underline"
                    >
                      Editar tarifas globales →
                    </Link>
                  )}
                </div>
              </div>

              {canManageAll ? (
                <>
                  {/* 1. Tarifa por venta */}
                  <div className="space-y-2.5 rounded-xl border border-brand-forest/15 bg-white p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                      <Percent className="h-3.5 w-3.5 text-brand-earth" />
                      Tarifa por venta
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() =>
                          setGovForm((g) => ({
                            ...g,
                            useGlobalCommission: true,
                            commissionPercent: globalStoreCommissionPct,
                            fixedFeeAmount: globalStoreFixedFee,
                          }))
                        }
                        className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                          govForm.useGlobalCommission
                            ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                            : 'border-brand-forest/15 bg-white'
                        }`}
                      >
                        <p className="font-semibold text-brand-forest">
                          Heredar global ({globalStoreCommissionPct}%)
                        </p>
                        <p className="mt-0.5 text-[11px] text-brand-ink/65">
                          Se actualiza automáticamente si cambias la tarifa global.
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setGovForm((g) => ({ ...g, useGlobalCommission: false }))}
                        className={`rounded-lg border p-2.5 text-left text-xs transition-colors ${
                          !govForm.useGlobalCommission
                            ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                            : 'border-brand-forest/15 bg-white'
                        }`}
                      >
                        <p className="font-semibold text-brand-forest">Tarifa personalizada</p>
                        <p className="mt-0.5 text-[11px] text-brand-ink/65">
                          Define un porcentaje y/o cargo fijo exclusivo para esta tienda.
                        </p>
                      </button>
                    </div>
                    {!govForm.useGlobalCommission && (
                      <div className="grid gap-2.5 pt-1 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Porcentaje comisión (%)</Label>
                          <Input
                            type="number"
                            step="0.1"
                            min={0}
                            max={100}
                            value={govForm.commissionPercent}
                            onChange={(e) =>
                              setGovForm((g) => ({
                                ...g,
                                commissionPercent: Number(e.target.value),
                              }))
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Cargo fijo ({globalCurrency})</Label>
                          <Input
                            type="number"
                            min={0}
                            value={govForm.fixedFeeAmount}
                            onChange={(e) =>
                              setGovForm((g) => ({
                                ...g,
                                fixedFeeAmount: Number(e.target.value),
                              }))
                            }
                            className="h-9 text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 2. Servicios adicionales mensuales */}
                  <div className="space-y-2.5 rounded-xl border border-brand-forest/15 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                        <Sparkles className="h-3.5 w-3.5 text-brand-ochre" />
                        Servicios adicionales mensuales (suman costo mensual)
                      </p>
                      <span className="text-[11px] text-brand-ink/65">
                        {modalAddonRows.filter((r) => r.enabled && r.status === 'activo').length}{' '}
                        activo(s)
                      </span>
                    </div>
                    {modalAddonRows.length === 0 ? (
                      <p className="text-xs text-brand-ink/65">
                        No hay servicios adicionales activos en la configuración global.
                      </p>
                    ) : (
                      <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                        {modalAddonRows.map((row, idx) => (
                          <div
                            key={row.addonId}
                            className={`rounded-lg border p-2.5 text-xs ${
                              row.enabled
                                ? 'border-brand-forest/35 bg-brand-sand/25'
                                : 'border-brand-forest/10 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex cursor-pointer items-center gap-2 font-semibold text-brand-forest">
                                <input
                                  type="checkbox"
                                  checked={row.enabled}
                                  onChange={(e) => toggleModalAddon(idx, e.target.checked)}
                                  className="accent-brand-forest"
                                />
                                <span>{row.addonName}</span>
                              </label>
                              <span className="font-semibold text-brand-earth">
                                +{' '}
                                {formatCurrencyCOP(
                                  row.useGlobalPrice
                                    ? row.globalMonthlyPrice
                                    : Number(row.customMonthlyPrice) || 0,
                                  row.currency,
                                )}
                                /mes
                              </span>
                            </div>
                            {row.description && (
                              <p className="mt-0.5 pl-5 text-[11px] text-brand-ink/65">
                                {row.description}
                              </p>
                            )}
                            {row.enabled && (
                              <div className="mt-2 flex flex-wrap items-center gap-3 pl-5">
                                <label className="flex items-center gap-1.5 text-[11px] text-brand-ink/75">
                                  <input
                                    type="checkbox"
                                    checked={row.useGlobalPrice}
                                    onChange={(e) =>
                                      setModalAddonRows((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? { ...item, useGlobalPrice: e.target.checked }
                                            : item,
                                        ),
                                      )
                                    }
                                    className="accent-brand-forest"
                                  />
                                  Precio global ({formatCurrencyCOP(row.globalMonthlyPrice, row.currency)})
                                </label>
                                {!row.useGlobalPrice && (
                                  <Input
                                    type="number"
                                    min={0}
                                    value={row.customMonthlyPrice}
                                    onChange={(e) =>
                                      setModalAddonRows((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? {
                                                ...item,
                                                customMonthlyPrice: Number(e.target.value),
                                              }
                                            : item,
                                        ),
                                      )
                                    }
                                    className="h-7 w-32 bg-white text-xs"
                                    placeholder="Valor mensual"
                                  />
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Visibilidad pública */}
                  <div className="space-y-2 rounded-xl border border-brand-forest/15 bg-brand-sand/25 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                        <Eye className="h-3.5 w-3.5 text-brand-ochre" />
                        Visibilidad pública de marca y contacto (ocultos por defecto)
                      </p>
                      <Link
                        href="/admin/configuracion?tab=tariffs"
                        className="text-[11px] font-medium text-brand-forest hover:underline"
                      >
                        Ver permisos globales →
                      </Link>
                    </div>
                    <div className="grid gap-2 text-xs sm:grid-cols-2">
                      {(
                        [
                          ['showBrandPublicly', 'Mostrar marca / vitrina'],
                          ['showContactPublicly', 'Mostrar teléfono / WhatsApp'],
                          ['showAddressPublicly', 'Mostrar dirección física'],
                          ['showSocialLinksPublicly', 'Mostrar sitio web y redes'],
                        ] as const
                      ).map(([field, label]) => {
                        const isGlobal = globalStoreVisibility[field];
                        return (
                          <label
                            key={field}
                            title={
                              isGlobal
                                ? 'Activo globalmente en Configuración → Tarifas y Permisos'
                                : undefined
                            }
                            className={`flex items-center justify-between gap-2 rounded-lg border p-2 ${
                              isGlobal
                                ? 'cursor-not-allowed border-emerald-200 bg-emerald-50/70 opacity-85'
                                : 'cursor-pointer border-brand-forest/10 bg-white'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                disabled={isGlobal}
                                checked={isGlobal ? true : govForm[field]}
                                onChange={(e) => {
                                  if (isGlobal) return;
                                  setGovForm((g) => ({ ...g, [field]: e.target.checked }));
                                }}
                                className="accent-brand-forest"
                              />
                              <span>{label}</span>
                            </span>
                            {isGlobal && (
                              <Badge variant="success" className="shrink-0 text-[10px]">
                                Activo global
                              </Badge>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Permisos operativos (capacidades) */}
                  <div className="space-y-2 rounded-xl border border-brand-forest/15 bg-white p-3.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                      <ShieldCheck className="h-3.5 w-3.5 text-brand-forest" />
                      Permisos operativos de la tienda
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {STORE_MODAL_CAPABILITY_LABELS.map((cap) => (
                        <label
                          key={cap.key}
                          className="flex items-start gap-2 rounded-lg border border-brand-forest/10 bg-brand-sand/15 p-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(govForm.capabilities[cap.key])}
                            onChange={(e) =>
                              setGovForm((g) => ({
                                ...g,
                                capabilities: {
                                  ...g.capabilities,
                                  [cap.key]: e.target.checked,
                                },
                              }))
                            }
                            className="mt-0.5 accent-brand-forest"
                          />
                          <span>
                            <strong className="block text-brand-forest">{cap.label}</strong>
                            <span className="text-[11px] text-brand-ink/65">{cap.hint}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                /* Vista para STORE_ADMIN: ver permisos heredados y seleccionar servicios adicionales a solicitar */
                <div className="space-y-3">
                  <Alert variant="info">
                    Por defecto tu tienda opera únicamente con la comisión por venta (sin costos
                    fijos obligatorios) y mantiene ocultos marca, teléfono y dirección. Puedes
                    seleccionar servicios adicionales mensuales opcionales para solicitar su
                    activación al administrador.
                  </Alert>

                  <div className="space-y-2">
                    {storeAddonsCatalog.map((addon) => {
                      const existingSub = editing?.addons.find((a) => a.addonId === addon.id);
                      const isLocked =
                        existingSub?.status === 'activo' || existingSub?.status === 'solicitado';
                      const isChecked =
                        isLocked || ownerModalRequestedAddonIds.includes(addon.id);
                      return (
                        <label
                          key={addon.id}
                          className={`flex items-start justify-between gap-3 rounded-xl border p-3 text-xs ${
                            isChecked
                              ? 'border-brand-forest/35 bg-brand-sand/25'
                              : 'border-brand-forest/15 bg-white'
                          } ${isLocked ? 'opacity-80' : 'cursor-pointer'}`}
                        >
                          <div className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              disabled={isLocked}
                              checked={isChecked}
                              onChange={(e) =>
                                setOwnerModalRequestedAddonIds((prev) =>
                                  e.target.checked
                                    ? [...prev, addon.id]
                                    : prev.filter((id) => id !== addon.id),
                                )
                              }
                              className="mt-0.5 accent-brand-forest"
                            />
                            <div>
                              <p className="font-semibold text-brand-forest">{addon.name}</p>
                              {addon.description && (
                                <p className="mt-0.5 text-[11px] text-brand-ink/65">
                                  {addon.description}
                                </p>
                              )}
                              {existingSub && (
                                <Badge variant="ochre" className="mt-1 text-[10px]">
                                  Estado actual: {existingSub.status}
                                </Badge>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold text-brand-earth">
                            + {formatCurrencyCOP(addon.monthlyPrice, addon.currency)}/mes
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'images' && (
            <div className="space-y-4">
              <Alert variant="info">
                Carga el logo y la imagen de portada de tu tienda. Se mostrarán en la vitrina
                pública cuando la tienda cuente con visibilidad de marca habilitada.
              </Alert>
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageUploadField
                  label="Logo de la tienda"
                  category="products"
                  shape="circle"
                  value={form.logoUrl}
                  onChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
                />
                <ImageUploadField
                  label="Imagen de portada / banner"
                  category="products"
                  value={form.coverImageUrl}
                  onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar tienda
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Solicitar Servicios Adicionales (STORE_ADMIN) */}
      <Modal
        open={Boolean(requestAddonsTarget)}
        onClose={() => setRequestAddonsTarget(null)}
        title={`Servicios adicionales mensuales — ${requestAddonsTarget?.name ?? ''}`}
        description="Selecciona los servicios mensuales que deseas solicitar. El administrador revisará y confirmará la tarifa."
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            {storeAddonsCatalog.map((addon) => {
              const alreadySub = requestAddonsTarget?.addons.find((a) => a.addonId === addon.id);
              const isSelected = selectedAddonIds.includes(addon.id);
              return (
                <button
                  key={addon.id}
                  type="button"
                  disabled={alreadySub?.status === 'activo' || alreadySub?.status === 'solicitado'}
                  onClick={() =>
                    setSelectedAddonIds((prev) =>
                      prev.includes(addon.id)
                        ? prev.filter((id) => id !== addon.id)
                        : [...prev, addon.id],
                    )
                  }
                  className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition-colors ${
                    alreadySub?.status === 'activo'
                      ? 'border-brand-moss/30 bg-brand-moss/5 opacity-80'
                      : isSelected
                        ? 'border-brand-forest bg-brand-forest/5 ring-1 ring-brand-forest/30'
                        : 'border-brand-forest/15 bg-white hover:border-brand-forest/35'
                  }`}
                >
                  <CheckCircle2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      alreadySub?.status === 'activo' || isSelected
                        ? 'text-brand-forest'
                        : 'text-brand-ink/25'
                    }`}
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-brand-forest">{addon.name}</span>
                      <span className="font-semibold text-brand-earth">
                        {formatCurrencyCOP(addon.monthlyPrice, addon.currency)}/mes
                      </span>
                    </div>
                    {addon.description && (
                      <p className="mt-0.5 text-[11px] text-brand-ink/65">{addon.description}</p>
                    )}
                    {alreadySub && (
                      <Badge variant="ochre" className="mt-1 text-[10px]">
                        Estado actual: {alreadySub.status}
                      </Badge>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1">
            <Label>Nota opcional para el administrador</Label>
            <Input
              value={addonRequestNotes}
              onChange={(e) => setAddonRequestNotes(e.target.value)}
              placeholder="Ej: Deseo mostrar nuestro WhatsApp y dirección del taller"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setRequestAddonsTarget(null)}>
              Cerrar
            </Button>
            <Button
              disabled={selectedAddonIds.length === 0 || requestAddonsMutation.isPending}
              onClick={() => requestAddonsMutation.mutate()}
            >
              {requestAddonsMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Enviar solicitud
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Gobernanza / Aprobación Cultural (Admin Suma Kaugsai) */}
      <EntityGovernanceModal
        open={Boolean(governanceTarget)}
        onClose={() => setGovernanceTarget(null)}
        entityType="store"
        store={governanceTarget}
        onSaved={(message) => setFeedback({ type: 'success', message })}
      />
    </div>
  );
}

export default function AdminStoresPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.STORES_MANAGE_ALL,
        PERMISSIONS.STORES_APPROVE,
        PERMISSIONS.STORES_READ_OWN,
      ]}
    >
      <AdminStoresContent />
    </AuthGuard>
  );
}
