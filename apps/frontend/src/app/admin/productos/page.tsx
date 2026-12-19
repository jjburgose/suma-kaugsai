'use client';

import {
  PERMISSIONS,
  type ProductItem,
  type ProductPermissionRequestItem,
  type ProductPermissionRequestStatus,
  type ProductStatus,
} from '@suma-kaugsai/shared-types';
import { createProductSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  FolderPlus,
  Loader2,
  Percent,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import {
  ProductImagesField,
  type ProductImageDraft,
} from '@/components/ui/product-images-field';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storeApi } from '@/features/store/services/store-api';
import { PRODUCT_STATUS_LABELS } from '@/features/store/utils/store-labels';
import { storesApi } from '@/features/stores/services/stores-api';
import { formatHumanDate, formatHumanDateTime } from '@/lib/date-format';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

type PageTab = 'productos' | 'solicitudes';
type ProductModalTab = 'info' | 'media' | 'permisos';

const REQ_STATUS_LABELS: Record<ProductPermissionRequestStatus, string> = {
  pendiente_revision: 'Pendiente revisión',
  aprobada: 'Aprobada y vigente',
  rechazada: 'Rechazada',
  expirada: 'Expirada (auto)',
  revocada: 'Desactivada',
};

const REQ_STATUS_VARIANTS: Record<
  ProductPermissionRequestStatus,
  'ochre' | 'success' | 'danger' | 'muted'
> = {
  pendiente_revision: 'ochre',
  aprobada: 'success',
  rechazada: 'danger',
  expirada: 'muted',
  revocada: 'muted',
};

function renderPermissionChips(req: ProductPermissionRequestItem) {
  const items: string[] = [];
  if (req.requestBrand) items.push('Marca/Nombre');
  if (req.requestContact) items.push('Tel/WhatsApp');
  if (req.requestAddress) items.push('Dirección');
  if (req.requestSocialLinks) items.push('Redes sociales');
  if (req.requestFeatured) items.push('Destacado');
  return items;
}

function AdminProductsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const isGlobalAdmin =
    hasPermission(PERMISSIONS.PRODUCTS_UPDATE) ||
    hasPermission(PERMISSIONS.STORES_MANAGE_ALL) ||
    hasPermission(PERMISSIONS.STORES_APPROVE);
  const canCreate =
    hasPermission(PERMISSIONS.PRODUCTS_CREATE) || hasPermission(PERMISSIONS.PRODUCTS_CREATE_OWN);
  const canUpdate =
    hasPermission(PERMISSIONS.PRODUCTS_UPDATE) || hasPermission(PERMISSIONS.PRODUCTS_UPDATE_OWN);
  const canDelete =
    hasPermission(PERMISSIONS.PRODUCTS_DELETE) || hasPermission(PERMISSIONS.PRODUCTS_DELETE_OWN);
  const canManageCategories = hasPermission(PERMISSIONS.CATEGORIES_MANAGE);

  const [pageTab, setPageTab] = useState<PageTab>('productos');
  const [search, setSearch] = useState('');
  const [categoryIdFilter, setCategoryIdFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modal producto (en pestañas)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<ProductModalTab>('info');
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    storeId: '',
    categoryId: '',
    name: '',
    sku: '',
    shortDesc: '',
    description: '',
    price: 50000,
    promoPrice: '',
    regulatoryNote: '',
    status: 'activo' as ProductStatus,
    isVisible: true,
    isFeatured: false,
    exposeStoreName: false,
    exposeStorePhone: false,
    exposeStoreAddress: false,
    exposeStoreSocialLinks: false,
    specialCommissionPercent: '',
    specialDurationDays: '30',
    initialStock: 10,
    stockMinimo: 3,
    images: [] as ProductImageDraft[],
  });

  // Formulario solicitud de permisos especiales por producto (para vendedor)
  const [reqForm, setReqForm] = useState({
    requestBrand: false,
    requestContact: false,
    requestAddress: false,
    requestSocialLinks: false,
    requestFeatured: false,
    justification: '',
  });

  // Modales administrativos de revisión y extensión de vigencia
  const [reviewTarget, setReviewTarget] = useState<ProductPermissionRequestItem | null>(null);
  const [reviewForm, setReviewForm] = useState({
    decision: 'aprobada' as 'aprobada' | 'rechazada',
    approvedCommissionPercent: '',
    durationDays: 30,
    reviewNotes: '',
  });

  const [extendTarget, setExtendTarget] = useState<{
    productId: string;
    productName: string;
    currentCommission: number | null;
    currentExpiresAt: string | null;
  } | null>(null);
  const [extendForm, setExtendForm] = useState({
    extraDays: 30,
    commissionPercent: '',
    notes: '',
  });

  // Modal categoría
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');

  const storesQuery = useQuery({
    queryKey: ['admin', 'stores'],
    queryFn: () => storesApi.listAdminStores(),
  });

  const tariffsQuery = useQuery({
    queryKey: ['admin', 'marketplace', 'tariffs'],
    queryFn: () => storesApi.getTariffsOverview(),
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: () => storeApi.listAdminCategories(),
  });

  const scopedStoreId = activeStoreId !== 'all' ? activeStoreId : undefined;

  const productsQuery = useQuery({
    queryKey: ['admin', 'products', { search, categoryIdFilter, scopedStoreId, page, pageSize }],
    queryFn: () =>
      storeApi.listAdminProducts({
        page,
        limit: pageSize,
        search,
        categoryId: categoryIdFilter || undefined,
        storeId: scopedStoreId,
      }),
  });

  const permissionRequestsQuery = useQuery({
    queryKey: ['admin', 'product-permission-requests'],
    queryFn: () => storeApi.listProductPermissionRequests(),
  });

  const stores = useMemo(() => storesQuery.data ?? [], [storesQuery.data]);
  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data?.items ?? [];
  const permissionRequests = useMemo(
    () => permissionRequestsQuery.data ?? [],
    [permissionRequestsQuery.data],
  );
  const pendingRequestsCount = useMemo(
    () => permissionRequests.filter((r) => r.status === 'pendiente_revision').length,
    [permissionRequests],
  );

  const selectedStoreForForm = useMemo(
    () => stores.find((s) => s.id === form.storeId) ?? null,
    [stores, form.storeId],
  );

  const globalSurcharge =
    tariffsQuery.data?.tariffs.productSpecialCommissionSurchargePercent ?? 3;
  const globalDurationDays =
    tariffsQuery.data?.tariffs.productSpecialDefaultDurationDays ?? 30;
  const globalStoreDefaults = tariffsQuery.data?.tariffs.storeDefaultPermissions;

  const formInheritedGlobal = useMemo(
    () => ({
      showBrandPublicly: Boolean(
        editing?.permissionsSummary?.inheritedFromGlobal?.showBrandPublicly ??
          selectedStoreForForm?.inheritedFromGlobal?.showBrandPublicly ??
          globalStoreDefaults?.showBrandPublicly,
      ),
      showContactPublicly: Boolean(
        editing?.permissionsSummary?.inheritedFromGlobal?.showContactPublicly ??
          selectedStoreForForm?.inheritedFromGlobal?.showContactPublicly ??
          globalStoreDefaults?.showContactPublicly,
      ),
      showAddressPublicly: Boolean(
        editing?.permissionsSummary?.inheritedFromGlobal?.showAddressPublicly ??
          selectedStoreForForm?.inheritedFromGlobal?.showAddressPublicly ??
          globalStoreDefaults?.showAddressPublicly,
      ),
      showSocialLinksPublicly: Boolean(
        editing?.permissionsSummary?.inheritedFromGlobal?.showSocialLinksPublicly ??
          selectedStoreForForm?.inheritedFromGlobal?.showSocialLinksPublicly ??
          globalStoreDefaults?.showSocialLinksPublicly,
      ),
    }),
    [editing, selectedStoreForForm, globalStoreDefaults],
  );

  const formInheritedEffective = useMemo(
    () => ({
      showBrandPublicly: Boolean(
        formInheritedGlobal.showBrandPublicly ||
          editing?.permissionsSummary?.inheritedFromStore.showBrandPublicly ||
          selectedStoreForForm?.showBrandPublicly,
      ),
      showContactPublicly: Boolean(
        formInheritedGlobal.showContactPublicly ||
          editing?.permissionsSummary?.inheritedFromStore.showContactPublicly ||
          selectedStoreForForm?.showContactPublicly,
      ),
      showAddressPublicly: Boolean(
        formInheritedGlobal.showAddressPublicly ||
          editing?.permissionsSummary?.inheritedFromStore.showAddressPublicly ||
          selectedStoreForForm?.showAddressPublicly,
      ),
      showSocialLinksPublicly: Boolean(
        formInheritedGlobal.showSocialLinksPublicly ||
          editing?.permissionsSummary?.inheritedFromStore.showSocialLinksPublicly ||
          selectedStoreForForm?.showSocialLinksPublicly,
      ),
    }),
    [formInheritedGlobal, editing, selectedStoreForForm],
  );

  const saveProductMutation = useMutation({
    mutationFn: () => {
      const adminOverrides = isGlobalAdmin
        ? {
            exposeStoreName: formInheritedEffective.showBrandPublicly
              ? false
              : form.exposeStoreName,
            exposeStorePhone: formInheritedEffective.showContactPublicly
              ? false
              : form.exposeStorePhone,
            exposeStoreAddress: formInheritedEffective.showAddressPublicly
              ? false
              : form.exposeStoreAddress,
            exposeStoreSocialLinks: formInheritedEffective.showSocialLinksPublicly
              ? false
              : form.exposeStoreSocialLinks,
            specialCommissionPercent: form.specialCommissionPercent
              ? Number(form.specialCommissionPercent)
              : null,
            specialDurationDays: form.specialDurationDays
              ? Number(form.specialDurationDays)
              : null,
          }
        : {};
      if (editing) {
        return storeApi.updateProduct(editing.id, {
          ...(form.storeId ? { storeId: form.storeId } : {}),
          categoryId: form.categoryId,
          name: form.name,
          shortDesc: form.shortDesc,
          description: form.description,
          price: Number(form.price),
          promoPrice: form.promoPrice ? Number(form.promoPrice) : null,
          regulatoryNote: form.regulatoryNote,
          status: form.status,
          isVisible: form.isVisible,
          isFeatured: form.isFeatured,
          ...adminOverrides,
          images: form.images,
        });
      }
      const parsed = createProductSchema.safeParse({
        ...form,
        storeId: form.storeId || undefined,
        price: Number(form.price),
        promoPrice: form.promoPrice ? Number(form.promoPrice) : null,
        initialStock: Number(form.initialStock),
        stockMinimo: Number(form.stockMinimo),
        ...adminOverrides,
        images: form.images,
        variants: [],
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return storeApi.createProduct(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing ? 'Producto actualizado.' : 'Producto e inventario creados exitosamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const requestSpecialPermsMutation = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error('Guarda el producto primero.');
      return storeApi.createProductPermissionRequest(editing.id, reqForm);
    },
    onSuccess: (created) => {
      setFormError(null);
      setFeedback({
        type: 'success',
        message: `Solicitud enviada al administrador (${created.proposedCommissionPercent}% comisión propuesta, vigencia ${created.durationDays} días).`,
      });
      setModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product-permission-requests'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const reviewRequestMutation = useMutation({
    mutationFn: () => {
      if (!reviewTarget) throw new Error('Sin solicitud');
      return storeApi.reviewProductPermissionRequest(reviewTarget.id, {
        decision: reviewForm.decision,
        approvedCommissionPercent: reviewForm.approvedCommissionPercent
          ? Number(reviewForm.approvedCommissionPercent)
          : null,
        durationDays: Number(reviewForm.durationDays) || 30,
        reviewNotes: reviewForm.reviewNotes,
      });
    },
    onSuccess: (res) => {
      setReviewTarget(null);
      setFeedback({
        type: 'success',
        message:
          res.status === 'aprobada'
            ? `Permisos especiales aprobados para "${res.productName}" al ${res.approvedCommissionPercent}% hasta ${res.expiresAt ? formatHumanDate(res.expiresAt) : 'N/A'}.`
            : `Solicitud de "${res.productName}" rechazada.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product-permission-requests'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const extendMutation = useMutation({
    mutationFn: () => {
      if (!extendTarget) throw new Error('Sin producto');
      return storeApi.extendProductSpecialPermissions(extendTarget.productId, {
        extraDays: Number(extendForm.extraDays) || 30,
        commissionPercent: extendForm.commissionPercent
          ? Number(extendForm.commissionPercent)
          : null,
        notes: extendForm.notes,
      });
    },
    onSuccess: (updated) => {
      setExtendTarget(null);
      setModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Vigencia extendida para "${updated.name}". Vence el ${updated.specialPermissionsExpiresAt ? formatHumanDate(updated.specialPermissionsExpiresAt) : 'N/A'}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product-permission-requests'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: ({ productId, reason }: { productId: string; reason?: string }) =>
      storeApi.revokeProductSpecialPermissions(productId, { reason }),
    onSuccess: (updated) => {
      setModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Permisos especiales desactivados en "${updated.name}". El producto volvió a heredar los permisos y comisión estándar de su tienda.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'product-permission-requests'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const createCatMutation = useMutation({
    mutationFn: () => storeApi.createCategory({ name: catName, sortOrder: 10, isActive: true }),
    onSuccess: () => {
      setCatOpen(false);
      setCatName('');
      setFeedback({ type: 'success', message: 'Categoría creada correctamente.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => storeApi.deleteProduct(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openCreate() {
    const defaultStoreId =
      scopedStoreId ?? stores.find((s) => s.approvalStatus === 'aprobada')?.id ?? stores[0]?.id ?? '';
    setEditing(null);
    setFormError(null);
    setModalTab('info');
    setForm({
      storeId: defaultStoreId,
      categoryId: categories[0]?.id ?? '',
      name: '',
      sku: '',
      shortDesc: '',
      description: '',
      price: 50000,
      promoPrice: '',
      regulatoryNote: '',
      status: 'activo',
      isVisible: true,
      isFeatured: false,
      exposeStoreName: false,
      exposeStorePhone: false,
      exposeStoreAddress: false,
      exposeStoreSocialLinks: false,
      specialCommissionPercent: '',
      specialDurationDays: String(globalDurationDays),
      initialStock: 10,
      stockMinimo: 3,
      images: [],
    });
    setModalOpen(true);
  }

  function openEdit(p: ProductItem, initialTab: ProductModalTab = 'info') {
    setEditing(p);
    setFormError(null);
    setModalTab(initialTab);
    setForm({
      storeId: p.storeId ?? '',
      categoryId: p.categoryId,
      name: p.name,
      sku: p.sku,
      shortDesc: p.shortDesc ?? '',
      description: p.description,
      price: p.price,
      promoPrice: p.promoPrice !== null ? String(p.promoPrice) : '',
      regulatoryNote: p.regulatoryNote ?? '',
      status: p.status,
      isVisible: p.isVisible,
      isFeatured: p.isFeatured,
      exposeStoreName: Boolean(p.exposeStoreName),
      exposeStorePhone: Boolean(p.exposeStorePhone),
      exposeStoreAddress: Boolean(p.exposeStoreAddress),
      exposeStoreSocialLinks: Boolean(p.exposeStoreSocialLinks),
      specialCommissionPercent:
        p.specialCommissionPercent !== null && p.specialCommissionPercent !== undefined
          ? String(p.specialCommissionPercent)
          : '',
      specialDurationDays: String(globalDurationDays),
      initialStock: p.totalStock,
      stockMinimo: 3,
      images: p.images.map((img, idx) => ({
        url: img.url,
        altText: img.altText ?? '',
        sortOrder: img.sortOrder ?? idx,
        isPrimary: img.isPrimary,
      })),
    });
    setReqForm({
      requestBrand: false,
      requestContact: false,
      requestAddress: false,
      requestSocialLinks: false,
      requestFeatured: false,
      justification: '',
    });
    setModalOpen(true);
  }

  function openReviewModal(req: ProductPermissionRequestItem) {
    setReviewTarget(req);
    setReviewForm({
      decision: 'aprobada',
      approvedCommissionPercent: String(req.proposedCommissionPercent),
      durationDays: req.durationDays || 30,
      reviewNotes: '',
    });
  }

  function openExtendModal(params: {
    productId: string;
    productName: string;
    currentCommission: number | null;
    currentExpiresAt: string | null;
  }) {
    setExtendTarget(params);
    setExtendForm({
      extraDays: globalDurationDays,
      commissionPercent: params.currentCommission !== null ? String(params.currentCommission) : '',
      notes: '',
    });
  }

  const editingSummary = editing?.permissionsSummary;
  const storeBasePctForModal =
    editingSummary?.storeBaseCommissionPercent ??
    (selectedStoreForForm?.isOfficial
      ? 0
      : selectedStoreForForm?.effectiveCommissionPercent ??
        tariffsQuery.data?.tariffs.storeDefaultCommissionPercent ??
        10);
  const estimatedRequestCommission = Math.min(
    100,
    Math.round((storeBasePctForModal + globalSurcharge) * 100) / 100,
  );
  const hasAnyReqChecked =
    reqForm.requestBrand ||
    reqForm.requestContact ||
    reqForm.requestAddress ||
    reqForm.requestSocialLinks ||
    reqForm.requestFeatured;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Tienda Artesanal
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Productos</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Cada producto hereda automáticamente los permisos de su tienda. Puedes solicitar
            permisos especiales con vigencia de {globalDurationDays} días y comisión diferencial.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TableExportButton
            fileName="productos_tienda_cultural"
            sheetName="Productos"
            entityScope="store"
            fetchRows={async () => {
              const res = await storeApi.listAdminProducts({
                page: 1,
                limit: 100,
                search,
                categoryId: categoryIdFilter || undefined,
                storeId: scopedStoreId,
              });
              return res.items;
            }}
            columns={[
              { header: 'SKU', value: (p) => p.sku },
              { header: 'Producto', value: (p) => p.name },
              { header: 'Tienda', value: (p) => p.storeName ?? 'Tienda Oficial' },
              { header: 'Categoría', value: (p) => p.categoryName },
              { header: 'Precio (COP)', value: (p) => p.price },
              { header: 'Precio Promo (COP)', value: (p) => p.promoPrice ?? '' },
              { header: 'Precio Efectivo (COP)', value: (p) => p.effectivePrice },
              { header: 'Stock', value: (p) => p.totalStock },
              {
                header: 'Comisión Efectiva (%)',
                value: (p) => p.permissionsSummary?.effectiveCommissionPercent ?? '',
              },
              {
                header: 'Permiso Especial Vigente Hasta',
                value: (p) =>
                  p.permissionsSummary?.specialPermissions.active &&
                  p.permissionsSummary?.specialPermissions.expiresAt
                    ? formatHumanDate(p.permissionsSummary.specialPermissions.expiresAt)
                    : 'Hereda tienda',
              },
              { header: 'Estado', value: (p) => PRODUCT_STATUS_LABELS[p.status] },
              { header: 'Visible', value: (p) => p.isVisible },
            ]}
          />
          {canManageCategories && (
            <Button variant="outline" onClick={() => setCatOpen(true)} className="gap-1.5">
              <FolderPlus className="h-4 w-4" />
              Nueva categoría
            </Button>
          )}
          {canCreate && (
            <Button onClick={openCreate} className="gap-1.5">
              <Plus className="h-4 w-4" />
              Nuevo producto
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {/* Pestañas principales */}
      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-3">
        <Button
          size="sm"
          variant={pageTab === 'productos' ? 'default' : 'outline'}
          onClick={() => setPageTab('productos')}
        >
          <Store className="mr-1.5 h-4 w-4" />
          Catálogo de Productos ({productsQuery.data?.pagination.total ?? products.length})
        </Button>
        <Button
          size="sm"
          variant={pageTab === 'solicitudes' ? 'default' : 'outline'}
          onClick={() => setPageTab('solicitudes')}
        >
          <Sparkles className="mr-1.5 h-4 w-4" />
          Solicitudes de Permisos Especiales ({pendingRequestsCount} pendientes)
        </Button>
      </div>

      {pageTab === 'productos' && (
        <Card>
          <CardHeader className="pb-4">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="relative md:col-span-7">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Buscar por nombre o SKU..."
                  className="pl-9"
                />
              </div>
              <div className="md:col-span-5">
                <SearchableSelect
                  value={categoryIdFilter}
                  onChange={(val) => {
                    setCategoryIdFilter(val);
                    setPage(1);
                  }}
                  placeholder={`Todas las categorías (${categories.length})`}
                  searchPlaceholder="Buscar categoría..."
                  options={[
                    { value: '', label: `Todas las categorías (${categories.length})` },
                    ...categories.map((c) => ({
                      value: c.id,
                      label: `${c.name} (${c.productsCount})`,
                    })),
                  ]}
                />
              </div>
            </div>
          </CardHeader>

          <CardContent>
            {productsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando productos...
              </div>
            ) : productsQuery.isError ? (
              <Alert variant="error">
                No se pudo cargar el catálogo de productos:{' '}
                {productsQuery.error instanceof ApiClientError
                  ? productsQuery.error.message
                  : (productsQuery.error as Error)?.message || 'Error inesperado'}
              </Alert>
            ) : products.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                Aún no hay productos registrados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Producto / SKU</th>
                      <th className="py-3 pr-4">Tienda</th>
                      <th className="py-3 pr-4">Permisos y Comisión</th>
                      <th className="py-3 pr-4">Precio</th>
                      <th className="py-3 pr-4">Stock</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {products.map((p) => {
                      const thumb = resolveMediaUrl(
                        p.images.find((i) => i.isPrimary)?.url ?? p.images[0]?.url,
                      );
                      const sum = p.permissionsSummary;
                      const specialActive = Boolean(sum?.specialPermissions.active);
                      return (
                        <tr key={p.id}>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-brand-forest/15 bg-brand-sand/40 text-xs text-brand-forest/40">
                                {thumb ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={thumb}
                                    alt={p.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  'IMG'
                                )}
                              </div>
                              <div>
                                <p className="font-medium text-brand-forest">{p.name}</p>
                                <p className="font-mono text-xs text-brand-ink/55">
                                  {p.sku} · {p.categoryName}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs text-brand-ink/75">
                            <p className="font-medium text-brand-forest">
                              {p.storeName ?? 'Tienda Oficial'}
                            </p>
                            {p.storeCity && (
                              <p className="text-[11px] text-brand-ink/55">{p.storeCity}</p>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs">
                            {specialActive ? (
                              <div className="space-y-0.5">
                                <Badge variant="ochre" className="gap-1">
                                  <Sparkles className="h-3 w-3" />
                                  Especial · {sum?.effectiveCommissionPercent}%
                                </Badge>
                                {sum?.specialPermissions.expiresAt && (
                                  <p className="text-[11px] font-medium text-brand-earth">
                                    Vence: {formatHumanDate(sum.specialPermissions.expiresAt)} (
                                    {sum.specialPermissions.daysRemaining ?? 0} d.)
                                  </p>
                                )}
                              </div>
                            ) : sum?.pendingRequest ? (
                              <div className="space-y-0.5">
                                <Badge variant="ochre">Solicitud pendiente</Badge>
                                <p className="text-[11px] text-brand-ink/65">
                                  Propuesta: {sum.pendingRequest.proposedCommissionPercent}%
                                </p>
                              </div>
                            ) : (
                              <div className="space-y-0.5">
                                <Badge variant="muted">Hereda tienda</Badge>
                                <p className="text-[11px] text-brand-ink/65">
                                  Comisión: {sum?.storeBaseCommissionPercent ?? 10}%
                                </p>
                              </div>
                            )}
                          </td>
                          <td className="py-3 pr-4 text-xs font-medium">
                            {formatCurrencyCOP(p.effectivePrice)}
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={p.totalStock <= 0 ? 'danger' : 'success'}>
                              {p.totalStock} u.
                            </Badge>
                          </td>
                          <td className="py-3 pr-4">
                            <Badge variant={p.status === 'activo' ? 'default' : 'muted'}>
                              {PRODUCT_STATUS_LABELS[p.status]}
                            </Badge>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex gap-1">
                              {canUpdate && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    title="Permisos, visibilidad y tarifa"
                                    onClick={() => openEdit(p, 'permisos')}
                                  >
                                    <ShieldCheck className="h-4 w-4 text-brand-forest" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    title="Editar producto"
                                    onClick={() => openEdit(p, 'info')}
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => deleteMutation.mutate(p.id)}
                                  className="text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-4 w-4" />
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
              page={productsQuery.data?.pagination.page ?? page}
              totalPages={productsQuery.data?.pagination.totalPages ?? 1}
              totalItems={productsQuery.data?.pagination.total ?? products.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
              itemLabel="productos"
            />
          </CardContent>
        </Card>
      )}

      {pageTab === 'solicitudes' && (
        <Card>
          <CardContent className="space-y-3 pt-6">
            {permissionRequestsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando solicitudes...
              </div>
            ) : permissionRequestsQuery.isError ? (
              <Alert variant="error">
                No se pudieron cargar las solicitudes de permisos:{' '}
                {permissionRequestsQuery.error instanceof ApiClientError
                  ? permissionRequestsQuery.error.message
                  : (permissionRequestsQuery.error as Error)?.message || 'Error inesperado'}
              </Alert>
            ) : permissionRequests.length === 0 ? (
              <p className="py-10 text-center text-sm text-brand-ink/65">
                Aún no hay solicitudes de permisos especiales por producto.
              </p>
            ) : (
              permissionRequests.map((req) => {
                const perms = renderPermissionChips(req);
                return (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-forest/15 bg-white p-4 text-xs"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={REQ_STATUS_VARIANTS[req.status]}>
                          {REQ_STATUS_LABELS[req.status]}
                        </Badge>
                        <span className="font-mono font-semibold text-brand-earth">
                          {req.productSku}
                        </span>
                        <span className="text-brand-ink/60">
                          Solicitado: {formatHumanDate(req.createdAt)}
                        </span>
                      </div>

                      <p className="font-serif text-lg font-semibold text-brand-forest">
                        {req.productName}{' '}
                        <span className="font-sans text-xs font-normal text-brand-ink/70">
                          · Tienda: <strong>{req.storeName}</strong>
                        </span>
                      </p>

                      <div className="flex flex-wrap gap-1.5">
                        {perms.map((pLabel) => (
                          <Badge key={pLabel} variant="muted">
                            {pLabel}
                          </Badge>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-brand-ink/80">
                        <span>
                          Comisión propuesta: <strong>{req.proposedCommissionPercent}%</strong>
                        </span>
                        {req.approvedCommissionPercent !== null && (
                          <span>
                            Comisión aplicada: <strong>{req.approvedCommissionPercent}%</strong>
                          </span>
                        )}
                        <span>
                          Vigencia: <strong>{req.durationDays} días</strong>
                        </span>
                        {req.expiresAt && (
                          <span className="text-brand-earth">
                            Vence: <strong>{formatHumanDateTime(req.expiresAt)}</strong>
                          </span>
                        )}
                      </div>

                      {req.justification && (
                        <p className="rounded bg-brand-cream/60 px-2.5 py-1.5 text-brand-ink/80">
                          <strong>Motivo:</strong> {req.justification}
                        </p>
                      )}
                      {req.reviewNotes && (
                        <p className="text-brand-ink/70">
                          <strong>Nota de revisión:</strong> {req.reviewNotes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isGlobalAdmin && req.status === 'pendiente_revision' && (
                        <Button size="sm" onClick={() => openReviewModal(req)}>
                          <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                          Revisar solicitud
                        </Button>
                      )}
                      {isGlobalAdmin &&
                        (req.status === 'aprobada' || req.status === 'expirada') && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              openExtendModal({
                                productId: req.productId,
                                productName: req.productName,
                                currentCommission: req.approvedCommissionPercent,
                                currentExpiresAt: req.expiresAt,
                              })
                            }
                          >
                            <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
                            Extender vigencia
                          </Button>
                        )}
                      {req.status === 'aprobada' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={revokeMutation.isPending}
                          onClick={() =>
                            revokeMutation.mutate({
                              productId: req.productId,
                              reason: 'Desactivado desde bandeja de solicitudes',
                            })
                          }
                          className="border-red-200 text-red-700 hover:bg-red-50"
                        >
                          <Ban className="mr-1.5 h-3.5 w-3.5" />
                          Desactivar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Crear / Editar Producto (Organizado en pestañas) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Editar producto · ${editing.name}` : 'Nuevo producto'}
        description="Completa los datos organizados por pestañas. Todo producto hereda los permisos de su tienda."
        maxWidthClassName="max-w-3xl"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          {/* Barra de pestañas */}
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['info', '1. Información y Precio'],
                ['media', '2. Inventario e Imágenes'],
                ['permisos', '3. Permisos, Visibilidad y Tarifa'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setModalTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  modalTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {modalTab === 'info' && (
            <div className="space-y-4">
              {stores.length > 0 && (
                <div className="space-y-1">
                  <Label className="flex items-center gap-1.5">
                    <Store className="h-3.5 w-3.5 text-brand-earth" />
                    Tienda / Local
                  </Label>
                  <SearchableSelect
                    value={form.storeId}
                    onChange={(val) => setForm((f) => ({ ...f, storeId: val }))}
                    disabled={Boolean(editing) && !isGlobalAdmin}
                    placeholder="Selecciona tienda..."
                    searchPlaceholder="Buscar tienda o ciudad..."
                    options={stores.map((s) => ({
                      value: s.id,
                      label: s.name,
                      description: `${s.city}${s.department ? `, ${s.department}` : ''}`,
                    }))}
                  />
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Categoría</Label>
                  <SearchableSelect
                    value={form.categoryId}
                    onChange={(val) => setForm((f) => ({ ...f, categoryId: val }))}
                    placeholder="Selecciona categoría..."
                    searchPlaceholder="Buscar categoría..."
                    options={categories.map((c) => ({
                      value: c.id,
                      label: c.name,
                    }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>SKU</Label>
                  <Input
                    disabled={Boolean(editing)}
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
                    placeholder="EJ: ART-MOCHILA-01"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Nombre del producto</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>

              <div className="space-y-1">
                <Label>Descripción corta</Label>
                <Input
                  value={form.shortDesc}
                  onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
                />
              </div>

              <div className="space-y-1">
                <Label>Descripción detallada</Label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Precio (COP)</Label>
                  <Input
                    type="number"
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Precio promo (opcional)</Label>
                  <Input
                    type="number"
                    value={form.promoPrice}
                    onChange={(e) => setForm((f) => ({ ...f, promoPrice: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Estado</Label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ProductStatus }))}
                    className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                  >
                    <option value="activo">Activo</option>
                    <option value="borrador">Borrador</option>
                    <option value="agotado">Agotado</option>
                    <option value="inactivo">Inactivo</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Nota regulatoria / cultural (opcional)</Label>
                <Input
                  value={form.regulatoryNote}
                  onChange={(e) => setForm((f) => ({ ...f, regulatoryNote: e.target.value }))}
                  placeholder="Ej: Producto artesanal hecho a mano en Putumayo."
                />
              </div>
            </div>
          )}

          {modalTab === 'media' && (
            <div className="space-y-4">
              {!editing && (
                <div className="grid gap-3 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Stock inicial</Label>
                    <Input
                      type="number"
                      min={0}
                      value={form.initialStock}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, initialStock: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Stock mínimo (alerta)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={form.stockMinimo}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, stockMinimo: Number(e.target.value) }))
                      }
                    />
                  </div>
                </div>
              )}

              <ProductImagesField
                value={form.images}
                onChange={(images) => setForm((f) => ({ ...f, images }))}
              />
            </div>
          )}

          {modalTab === 'permisos' && (
            <div className="space-y-4 text-xs">
              {/* Tarjeta de comisión efectiva y vigencia */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/30 p-3.5">
                  <p className="flex items-center gap-1.5 font-semibold uppercase text-brand-earth">
                    <Percent className="h-3.5 w-3.5" />
                    Comisión aplicada a este producto
                  </p>
                  <p className="mt-1 font-serif text-2xl font-bold text-brand-forest">
                    {editingSummary?.effectiveCommissionPercent ?? storeBasePctForModal}%
                  </p>
                  <p className="text-brand-ink/70">
                    Comisión estándar de la tienda: <strong>{storeBasePctForModal}%</strong>
                  </p>
                </div>

                <div className="rounded-xl border border-brand-forest/15 bg-brand-cream/50 p-3.5">
                  <p className="flex items-center gap-1.5 font-semibold uppercase text-brand-earth">
                    <Clock className="h-3.5 w-3.5" />
                    Vigencia de permisos especiales
                  </p>
                  {editingSummary?.specialPermissions.active ? (
                    <>
                      <p className="mt-1 font-semibold text-emerald-800">
                        Activos · Quedan {editingSummary.specialPermissions.daysRemaining ?? 0}{' '}
                        día(s)
                      </p>
                      {editingSummary.specialPermissions.expiresAt && (
                        <p className="text-brand-ink/75">
                          Vence el{' '}
                          <strong>
                            {formatHumanDateTime(editingSummary.specialPermissions.expiresAt)}
                          </strong>
                          . Se desactivan automáticamente al cumplir el plazo.
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="mt-1 font-semibold text-brand-forest">
                        Heredando permisos de la tienda
                      </p>
                      <p className="text-brand-ink/70">
                        Sin recargo adicional sobre la tarifa de tu tienda.
                      </p>
                    </>
                  )}
                </div>
              </div>

              {/* Matriz de herencia actual Global -> Tienda -> Producto */}
              <div className="rounded-xl border border-brand-forest/15 bg-white p-3.5">
                <p className="mb-2 font-semibold uppercase text-brand-earth">
                  Estado efectivo de permisos en este producto
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    {
                      label: 'Mostrar nombre y logo de la tienda',
                      fromGlobal: formInheritedGlobal.showBrandPublicly,
                      inherited: formInheritedEffective.showBrandPublicly,
                      special: Boolean(
                        editingSummary?.specialPermissions.active &&
                          editingSummary.specialPermissions.exposeStoreName,
                      ),
                    },
                    {
                      label: 'Mostrar teléfono / WhatsApp',
                      fromGlobal: formInheritedGlobal.showContactPublicly,
                      inherited: formInheritedEffective.showContactPublicly,
                      special: Boolean(
                        editingSummary?.specialPermissions.active &&
                          editingSummary.specialPermissions.exposeStorePhone,
                      ),
                    },
                    {
                      label: 'Mostrar dirección física',
                      fromGlobal: formInheritedGlobal.showAddressPublicly,
                      inherited: formInheritedEffective.showAddressPublicly,
                      special: Boolean(
                        editingSummary?.specialPermissions.active &&
                          editingSummary.specialPermissions.exposeStoreAddress,
                      ),
                    },
                    {
                      label: 'Mostrar redes sociales',
                      fromGlobal: formInheritedGlobal.showSocialLinksPublicly,
                      inherited: formInheritedEffective.showSocialLinksPublicly,
                      special: Boolean(
                        editingSummary?.specialPermissions.active &&
                          editingSummary.specialPermissions.exposeStoreSocialLinks,
                      ),
                    },
                    {
                      label: 'Destacado en portada / catálogo',
                      fromGlobal: false,
                      inherited: false,
                      special: Boolean(
                        editingSummary?.specialPermissions.active &&
                          editingSummary.specialPermissions.isFeatured,
                      ),
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-2 rounded-lg bg-brand-cream/40 px-2.5 py-2"
                    >
                      <span className="font-medium text-brand-forest">{row.label}</span>
                      {row.fromGlobal ? (
                        <Badge variant="success">Activo global</Badge>
                      ) : row.inherited ? (
                        <Badge variant="success">Heredado tienda</Badge>
                      ) : row.special ? (
                        <Badge variant="ochre">Especial activo</Badge>
                      ) : (
                        <Badge variant="muted">Oculto / Estándar</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Controles directos para Administrador Global */}
              {isGlobalAdmin ? (
                <div className="space-y-3 rounded-xl border border-brand-ochre/35 bg-brand-sand/30 p-4">
                  <div className="space-y-1">
                    <p className="font-semibold text-brand-forest">
                      Configuración directa de permisos especiales (Administrador Suma Kaugsai)
                    </p>
                    <p className="text-[11px] text-brand-ink/70">
                      Los permisos que ya aplican a nivel <strong>Global</strong> o de{' '}
                      <strong>Tienda</strong> aparecen marcados y bloqueados automáticamente (no
                      generan comisión diferencial ni vigencia de 30 días).
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: 'exposeStoreName',
                          label: 'Mostrar marca / tienda en este producto',
                          fromGlobal: formInheritedGlobal.showBrandPublicly,
                          inherited: formInheritedEffective.showBrandPublicly,
                        },
                        {
                          key: 'exposeStorePhone',
                          label: 'Mostrar teléfono / WhatsApp',
                          fromGlobal: formInheritedGlobal.showContactPublicly,
                          inherited: formInheritedEffective.showContactPublicly,
                        },
                        {
                          key: 'exposeStoreAddress',
                          label: 'Mostrar dirección física',
                          fromGlobal: formInheritedGlobal.showAddressPublicly,
                          inherited: formInheritedEffective.showAddressPublicly,
                        },
                        {
                          key: 'exposeStoreSocialLinks',
                          label: 'Mostrar redes sociales',
                          fromGlobal: formInheritedGlobal.showSocialLinksPublicly,
                          inherited: formInheritedEffective.showSocialLinksPublicly,
                        },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        title={
                          item.fromGlobal
                            ? 'Activo desde Configuración Global → Tarifas y Permisos'
                            : item.inherited
                              ? 'Heredado desde los permisos de la tienda'
                              : undefined
                        }
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-brand-forest ${
                          item.inherited
                            ? 'cursor-not-allowed border-emerald-200 bg-emerald-50/70 opacity-85'
                            : 'cursor-pointer border-brand-forest/15 bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={item.inherited}
                            checked={item.inherited ? true : form[item.key]}
                            onChange={(e) => {
                              if (item.inherited) return;
                              setForm((f) => ({ ...f, [item.key]: e.target.checked }));
                            }}
                            className="accent-brand-forest"
                          />
                          <span>{item.label}</span>
                        </span>
                        {item.inherited && (
                          <Badge variant="success" className="shrink-0 text-[10px]">
                            {item.fromGlobal ? 'Global' : 'Tienda'}
                          </Badge>
                        )}
                      </label>
                    ))}
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-brand-forest/15 bg-white px-2.5 py-1.5 text-brand-forest">
                      <input
                        type="checkbox"
                        checked={form.isFeatured}
                        onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                        className="accent-brand-forest"
                      />
                      Destacar producto en portada
                    </label>
                  </div>

                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Comisión diferencial para este producto (%)</Label>
                      <Input
                        type="number"
                        step="0.5"
                        min={0}
                        max={100}
                        value={form.specialCommissionPercent}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, specialCommissionPercent: e.target.value }))
                        }
                        placeholder={`Sugerida: ${estimatedRequestCommission}%`}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label>Vigencia al activar / actualizar (días)</Label>
                      <Input
                        type="number"
                        min={1}
                        max={365}
                        value={form.specialDurationDays}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, specialDurationDays: e.target.value }))
                        }
                      />
                    </div>
                  </div>

                  {editing && editingSummary?.specialPermissions.active && (
                    <div className="flex flex-wrap gap-2 border-t border-brand-forest/15 pt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openExtendModal({
                            productId: editing.id,
                            productName: editing.name,
                            currentCommission:
                              editingSummary.specialPermissions.commissionPercent,
                            currentExpiresAt: editingSummary.specialPermissions.expiresAt,
                          })
                        }
                      >
                        <CalendarClock className="mr-1.5 h-3.5 w-3.5" />
                        Extender vigencia manualmente
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokeMutation.isPending}
                        onClick={() =>
                          revokeMutation.mutate({
                            productId: editing.id,
                            reason: 'Revocado desde edición de producto',
                          })
                        }
                        className="border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Ban className="mr-1.5 h-3.5 w-3.5" />
                        Revocar permisos especiales
                      </Button>
                    </div>
                  )}
                </div>
              ) : !editing ? (
                <Alert variant="info">
                  Al crear el producto, heredará automáticamente los permisos de tu tienda. Una vez
                  creado, podrás solicitar aquí permisos especiales puntuales si los necesitas.
                </Alert>
              ) : editingSummary?.pendingRequest ? (
                <Alert variant="info">
                  Ya tienes una solicitud <strong>pendiente de revisión</strong> enviada el{' '}
                  {formatHumanDate(editingSummary.pendingRequest.createdAt)} con comisión propuesta
                  del <strong>{editingSummary.pendingRequest.proposedCommissionPercent}%</strong>{' '}
                  y vigencia de <strong>{editingSummary.pendingRequest.durationDays} días</strong>.
                </Alert>
              ) : (
                <div className="space-y-3 rounded-xl border border-brand-ochre/40 bg-brand-sand/30 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-brand-forest">
                      Solicitar permisos especiales para este producto
                    </p>
                    <Badge variant="ochre">
                      Nueva comisión estimada: {estimatedRequestCommission}% · {globalDurationDays}{' '}
                      días
                    </Badge>
                  </div>
                  <p className="text-brand-ink/75">
                    Los permisos que tu tienda ya incluye no generan recargo. Si solicitas visibilidad
                    adicional o destacado solo para este producto, se aplicará una comisión
                    diferencial de <strong>{estimatedRequestCommission}%</strong> (+{globalSurcharge}
                    % sobre tu tienda) durante <strong>{globalDurationDays} días</strong>, con
                    desactivación automática al vencer.
                  </p>

                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          key: 'requestBrand',
                          label: 'Mostrar marca / tienda en este producto',
                          fromGlobal: formInheritedGlobal.showBrandPublicly,
                          inherited: formInheritedEffective.showBrandPublicly,
                        },
                        {
                          key: 'requestContact',
                          label: 'Mostrar teléfono / WhatsApp directo',
                          fromGlobal: formInheritedGlobal.showContactPublicly,
                          inherited: formInheritedEffective.showContactPublicly,
                        },
                        {
                          key: 'requestAddress',
                          label: 'Mostrar dirección física',
                          fromGlobal: formInheritedGlobal.showAddressPublicly,
                          inherited: formInheritedEffective.showAddressPublicly,
                        },
                        {
                          key: 'requestSocialLinks',
                          label: 'Mostrar redes sociales',
                          fromGlobal: formInheritedGlobal.showSocialLinksPublicly,
                          inherited: formInheritedEffective.showSocialLinksPublicly,
                        },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-brand-forest ${
                          item.inherited
                            ? 'cursor-not-allowed border-emerald-200 bg-emerald-50/70 opacity-85'
                            : 'cursor-pointer border-brand-forest/15 bg-white'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={item.inherited}
                            checked={item.inherited ? true : reqForm[item.key]}
                            onChange={(e) => {
                              if (item.inherited) return;
                              setReqForm((r) => ({ ...r, [item.key]: e.target.checked }));
                            }}
                            className="accent-brand-forest"
                          />
                          <span>{item.label}</span>
                        </span>
                        {item.inherited && (
                          <Badge variant="success" className="shrink-0 text-[10px]">
                            {item.fromGlobal ? 'Global' : 'Tienda'}
                          </Badge>
                        )}
                      </label>
                    ))}
                    <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-brand-forest/15 bg-white px-2.5 py-1.5 text-brand-forest">
                      <input
                        type="checkbox"
                        checked={reqForm.requestFeatured}
                        onChange={(e) =>
                          setReqForm((r) => ({ ...r, requestFeatured: e.target.checked }))
                        }
                        className="accent-brand-forest"
                      />
                      Destacar en portada / catálogo
                    </label>
                  </div>

                  <div className="space-y-1">
                    <Label>Justificación o notas para el administrador (opcional)</Label>
                    <textarea
                      rows={2}
                      value={reqForm.justification}
                      onChange={(e) =>
                        setReqForm((r) => ({ ...r, justification: e.target.value }))
                      }
                      placeholder="Ej: Lanzamiento de edición especial para feria artesanal..."
                      className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {editingSummary?.specialPermissions.active && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={revokeMutation.isPending}
                        onClick={() =>
                          revokeMutation.mutate({
                            productId: editing.id,
                            reason: 'Desactivado voluntariamente por el vendedor',
                          })
                        }
                        className="border-red-200 text-red-700 hover:bg-red-50"
                      >
                        <Ban className="mr-1.5 h-3.5 w-3.5" />
                        Desactivar permisos especiales
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      disabled={requestSpecialPermsMutation.isPending || !hasAnyReqChecked}
                      onClick={() => requestSpecialPermsMutation.mutate()}
                    >
                      {requestSpecialPermsMutation.isPending ? (
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                      )}
                      Enviar solicitud ({estimatedRequestCommission}%)
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={saveProductMutation.isPending}
              onClick={() => saveProductMutation.mutate()}
            >
              {saveProductMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar producto
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Revisar Solicitud de Permisos Especiales (Admin) */}
      <Modal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Revisar solicitud · ${reviewTarget?.productName ?? ''}`}
        description={`Tienda: ${reviewTarget?.storeName ?? ''} · Solicitante: ${reviewTarget?.requestedByName ?? ''}`}
        maxWidthClassName="max-w-lg"
      >
        {reviewTarget && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-brand-forest/15 bg-brand-cream/50 p-3">
              <p className="font-semibold text-brand-forest">Permisos solicitados:</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {renderPermissionChips(reviewTarget).map((label) => (
                  <Badge key={label} variant="ochre">
                    {label}
                  </Badge>
                ))}
              </div>
              {reviewTarget.justification && (
                <p className="mt-2 text-brand-ink/80">
                  <strong>Justificación:</strong> {reviewTarget.justification}
                </p>
              )}
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setReviewForm((f) => ({ ...f, decision: 'aprobada' }))}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold ${
                  reviewForm.decision === 'aprobada'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-brand-forest/15 bg-white text-brand-ink/70'
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                Aprobar permisos
              </button>
              <button
                type="button"
                onClick={() => setReviewForm((f) => ({ ...f, decision: 'rechazada' }))}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold ${
                  reviewForm.decision === 'rechazada'
                    ? 'border-red-600 bg-red-50 text-red-900'
                    : 'border-brand-forest/15 bg-white text-brand-ink/70'
                }`}
              >
                <XCircle className="h-4 w-4" />
                Rechazar
              </button>
            </div>

            {reviewForm.decision === 'aprobada' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Comisión diferencial aplicada (%)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    min={0}
                    max={100}
                    value={reviewForm.approvedCommissionPercent}
                    onChange={(e) =>
                      setReviewForm((f) => ({ ...f, approvedCommissionPercent: e.target.value }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Vigencia (días)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={reviewForm.durationDays}
                    onChange={(e) =>
                      setReviewForm((f) => ({
                        ...f,
                        durationDays: Number(e.target.value) || 30,
                      }))
                    }
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <Label>Notas de revisión para el vendedor</Label>
              <textarea
                rows={2}
                value={reviewForm.reviewNotes}
                onChange={(e) => setReviewForm((f) => ({ ...f, reviewNotes: e.target.value }))}
                placeholder="Observaciones o condiciones..."
                className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
              <Button variant="outline" onClick={() => setReviewTarget(null)}>
                Cancelar
              </Button>
              <Button
                disabled={reviewRequestMutation.isPending}
                onClick={() => reviewRequestMutation.mutate()}
              >
                {reviewRequestMutation.isPending && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Confirmar decisión
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Extender Vigencia Manualmente (Admin) */}
      <Modal
        open={Boolean(extendTarget)}
        onClose={() => setExtendTarget(null)}
        title={`Extender vigencia · ${extendTarget?.productName ?? ''}`}
        description={
          extendTarget?.currentExpiresAt
            ? `Vencimiento actual: ${formatHumanDateTime(extendTarget.currentExpiresAt)}`
            : 'Se activará a partir de hoy.'
        }
        maxWidthClassName="max-w-md"
      >
        <div className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Días adicionales a extender</Label>
              <Input
                type="number"
                min={1}
                max={365}
                value={extendForm.extraDays}
                onChange={(e) =>
                  setExtendForm((f) => ({ ...f, extraDays: Number(e.target.value) || 30 }))
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Comisión (%) (opcional)</Label>
              <Input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={extendForm.commissionPercent}
                onChange={(e) =>
                  setExtendForm((f) => ({ ...f, commissionPercent: e.target.value }))
                }
                placeholder="Mantener actual"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Nota de extensión</Label>
            <Input
              value={extendForm.notes}
              onChange={(e) => setExtendForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Ej: Extensión autorizada por campaña cultural"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setExtendTarget(null)}>
              Cancelar
            </Button>
            <Button disabled={extendMutation.isPending} onClick={() => extendMutation.mutate()}>
              {extendMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Extender vigencia (+{extendForm.extraDays} días)
            </Button>
          </div>
        </div>
      </Modal>

      <Modal open={catOpen} onClose={() => setCatOpen(false)} title="Nueva categoría">
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Nombre</Label>
            <Input
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Ej: Instrumentos tradicionales"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCatOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={createCatMutation.isPending || catName.trim().length < 2}
              onClick={() => createCatMutation.mutate()}
            >
              Crear
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminProductsPage() {
  return (
    <AuthGuard requiredAnyPermission={[PERMISSIONS.PRODUCTS_READ, PERMISSIONS.PRODUCTS_READ_OWN]}>
      <AdminProductsContent />
    </AuthGuard>
  );
}
