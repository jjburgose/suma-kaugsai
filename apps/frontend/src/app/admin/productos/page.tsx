'use client';

import { PERMISSIONS, type ProductItem, type ProductStatus } from '@suma-kaugsai/shared-types';
import { createProductSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Eye, FolderPlus, Loader2, Plus, Search, Store, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function AdminProductsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const isGlobalAdmin =
    hasPermission(PERMISSIONS.PRODUCTS_UPDATE) || hasPermission(PERMISSIONS.STORES_MANAGE_ALL);
  const canCreate =
    hasPermission(PERMISSIONS.PRODUCTS_CREATE) || hasPermission(PERMISSIONS.PRODUCTS_CREATE_OWN);
  const canUpdate =
    hasPermission(PERMISSIONS.PRODUCTS_UPDATE) || hasPermission(PERMISSIONS.PRODUCTS_UPDATE_OWN);
  const canDelete =
    hasPermission(PERMISSIONS.PRODUCTS_DELETE) || hasPermission(PERMISSIONS.PRODUCTS_DELETE_OWN);
  const canManageCategories = hasPermission(PERMISSIONS.CATEGORIES_MANAGE);

  const [search, setSearch] = useState('');
  const [categoryIdFilter, setCategoryIdFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modal producto
  const [modalOpen, setModalOpen] = useState(false);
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
    initialStock: 10,
    stockMinimo: 3,
    images: [] as ProductImageDraft[],
  });

  // Modal categoría
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');

  const storesQuery = useQuery({
    queryKey: ['admin', 'stores'],
    queryFn: () => storesApi.listAdminStores(),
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

  const saveProductMutation = useMutation({
    mutationFn: () => {
      const adminOverrides = isGlobalAdmin
        ? {
            exposeStoreName: form.exposeStoreName,
            exposeStorePhone: form.exposeStorePhone,
            exposeStoreAddress: form.exposeStoreAddress,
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

  const stores = storesQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const products = productsQuery.data?.items ?? [];

  function openCreate() {
    const defaultStoreId =
      scopedStoreId ?? stores.find((s) => s.approvalStatus === 'aprobada')?.id ?? stores[0]?.id ?? '';
    setEditing(null);
    setFormError(null);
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
      initialStock: 10,
      stockMinimo: 3,
      images: [],
    });
    setModalOpen(true);
  }

  function openEdit(p: ProductItem) {
    setEditing(p);
    setFormError(null);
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
      initialStock: p.totalStock,
      stockMinimo: 3,
      images: p.images.map((img, idx) => ({
        url: img.url,
        altText: img.altText ?? '',
        sortOrder: img.sortOrder ?? idx,
        isPrimary: img.isPrimary,
      })),
    });
    setModalOpen(true);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Tienda Artesanal
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Productos</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Administra el catálogo de artesanías, libros y elementos culturales con control de stock.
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
                    <th className="py-3 pr-4">Categoría</th>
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
                    const hasOverrides =
                      p.exposeStoreName || p.exposeStorePhone || p.exposeStoreAddress;
                    return (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-brand-forest/15 bg-brand-sand/40 text-xs text-brand-forest/40">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={thumb} alt={p.name} className="h-full w-full object-cover" />
                            ) : (
                              'IMG'
                            )}
                          </div>
                          <div>
                            <p className="font-medium text-brand-forest">{p.name}</p>
                            <p className="font-mono text-xs text-brand-ink/55">{p.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/75">
                        <p className="font-medium text-brand-forest">
                          {p.storeName ?? 'Tienda Oficial'}
                        </p>
                        {isGlobalAdmin && hasOverrides && (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-brand-ochre/15 px-1.5 py-0.5 text-[10px] font-medium text-brand-earth">
                            <Eye className="h-3 w-3" />
                            Visibilidad puntual
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/75">{p.categoryName}</td>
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
                            <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                              <Edit3 className="h-4 w-4" />
                            </Button>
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar producto' : 'Nuevo producto'}
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}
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

          {!editing && (
            <div className="grid gap-3 sm:grid-cols-2">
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
                  onChange={(e) => setForm((f) => ({ ...f, stockMinimo: Number(e.target.value) }))}
                />
              </div>
            </div>
          )}

          <ProductImagesField
            value={form.images}
            onChange={(images) => setForm((f) => ({ ...f, images }))}
          />

          <div className="space-y-1">
            <Label>Nota regulatoria / cultural (opcional)</Label>
            <Input
              value={form.regulatoryNote}
              onChange={(e) => setForm((f) => ({ ...f, regulatoryNote: e.target.value }))}
              placeholder="Ej: Producto artesanal hecho a mano en Putumayo."
            />
          </div>

          {isGlobalAdmin && (
            <div className="space-y-2 rounded-lg border border-brand-ochre/35 bg-brand-sand/30 p-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-forest">
                <Eye className="h-3.5 w-3.5 text-brand-earth" />
                Visibilidad comercial puntual en este producto (Admin Suma Kaugsai)
              </p>
              <p className="text-[11px] text-brand-ink/70">
                Por defecto los datos del local permanecen ocultos. Activa estas opciones solo si
                deseas exponerlos públicamente en la ficha de este producto.
              </p>
              <div className="grid gap-2 pt-1 sm:grid-cols-3">
                <label className="flex items-center gap-2 text-xs text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.exposeStoreName}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, exposeStoreName: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Mostrar tienda / marca
                </label>
                <label className="flex items-center gap-2 text-xs text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.exposeStorePhone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, exposeStorePhone: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Mostrar teléfono / WhatsApp
                </label>
                <label className="flex items-center gap-2 text-xs text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.exposeStoreAddress}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, exposeStoreAddress: e.target.checked }))
                    }
                    className="accent-brand-forest"
                  />
                  Mostrar dirección física
                </label>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={saveProductMutation.isPending}
              onClick={() => saveProductMutation.mutate()}
            >
              {saveProductMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar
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
