'use client';

import {
  PERMISSIONS,
  type PurchaseOrderView,
  type SupplierItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Edit3, Loader2, PackageCheck, Plus, Trash2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { storeApi } from '@/features/store/services/store-api';
import { ApiClientError } from '@/services/api-client';

const PO_STATUS_LABELS: Record<PurchaseOrderView['status'], string> = {
  borrador: 'Borrador',
  emitida: 'Emitida',
  parcialmente_recibida: 'Parcial',
  recibida: 'Recibida',
  cancelada: 'Cancelada',
};

function AdminSuppliersContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageSuppliers = hasPermission(PERMISSIONS.SUPPLIERS_MANAGE);
  const canManagePurchases = hasPermission(PERMISSIONS.PURCHASES_MANAGE);
  const canReceivePurchases = hasPermission(PERMISSIONS.PURCHASES_RECEIVE);

  const [tab, setTab] = useState<'suppliers' | 'orders'>('suppliers');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Supplier modal
  const [supModalOpen, setSupModalOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<SupplierItem | null>(null);
  const [supError, setSupError] = useState<string | null>(null);
  const [supForm, setSupForm] = useState({
    taxId: '',
    name: '',
    contactName: '',
    email: '',
    phone: '',
    suppliedProducts: '',
    rating: 5,
    notes: '',
  });

  // Purchase Order modal
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [poError, setPoError] = useState<string | null>(null);
  const [poForm, setPoForm] = useState({
    supplierId: '',
    productId: '',
    orderedQty: 10,
    unitCost: 25000,
    notes: '',
  });

  const suppliersQuery = useQuery({
    queryKey: ['admin', 'suppliers'],
    queryFn: () => adminAdvancedApi.listSuppliers(),
  });

  const ordersQuery = useQuery({
    queryKey: ['admin', 'purchase-orders'],
    queryFn: () => adminAdvancedApi.listPurchaseOrders(),
  });

  const productsQuery = useQuery({
    queryKey: ['admin', 'products', 'po-select'],
    queryFn: () => storeApi.listAdminProducts({ page: 1, limit: 80 }),
  });

  const saveSupplierMutation = useMutation({
    mutationFn: () => {
      if (editingSup) {
        return adminAdvancedApi.updateSupplier(editingSup.id, {
          ...supForm,
          rating: Number(supForm.rating),
        });
      }
      return adminAdvancedApi.createSupplier({
        ...supForm,
        rating: Number(supForm.rating),
        status: 'activo',
      });
    },
    onSuccess: () => {
      setSupModalOpen(false);
      setEditingSup(null);
      setSupError(null);
      setFeedback({
        type: 'success',
        message: editingSup ? 'Proveedor actualizado.' : 'Proveedor creado correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'suppliers'] });
    },
    onError: (err) => {
      setSupError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteSupplierMutation = useMutation({
    mutationFn: (id: string) => adminAdvancedApi.deleteSupplier(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'suppliers'] });
    },
  });

  const createPoMutation = useMutation({
    mutationFn: () => {
      if (!poForm.supplierId) throw new Error('Selecciona un proveedor.');
      if (!poForm.productId) throw new Error('Selecciona un producto.');
      return adminAdvancedApi.createPurchaseOrder({
        supplierId: poForm.supplierId,
        currency: 'COP',
        notes: poForm.notes,
        items: [
          {
            productId: poForm.productId,
            orderedQty: Number(poForm.orderedQty),
            unitCost: Number(poForm.unitCost),
          },
        ],
      });
    },
    onSuccess: (created) => {
      setPoModalOpen(false);
      setPoError(null);
      setFeedback({
        type: 'success',
        message: `Orden de compra ${created.code} emitida por ${formatCurrencyCOP(created.totalAmount)}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'purchase-orders'] });
    },
    onError: (err) => {
      setPoError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const receivePoMutation = useMutation({
    mutationFn: (id: string) =>
      adminAdvancedApi.receivePurchaseOrder(id, {
        expenseStatus: 'pendiente',
        notes: 'Recepción completa en Maloca',
      }),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Orden ${updated.code} recibida: stock incrementado en Inventario (Kardex) y CxP creada automáticamente en Finanzas.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'purchase-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'finance'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const cancelPoMutation = useMutation({
    mutationFn: (id: string) => adminAdvancedApi.cancelPurchaseOrder(id),
    onSuccess: (updated) => {
      setFeedback({ type: 'success', message: `Orden ${updated.code} cancelada.` });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'purchase-orders'] });
    },
  });

  const suppliers = suppliersQuery.data ?? [];
  const orders = ordersQuery.data ?? [];
  const products = productsQuery.data?.items ?? [];

  function openNewSupplier() {
    setEditingSup(null);
    setSupError(null);
    setSupForm({
      taxId: '',
      name: '',
      contactName: '',
      email: '',
      phone: '',
      suppliedProducts: '',
      rating: 5,
      notes: '',
    });
    setSupModalOpen(true);
  }

  function openEditSupplier(s: SupplierItem) {
    setEditingSup(s);
    setSupError(null);
    setSupForm({
      taxId: s.taxId,
      name: s.name,
      contactName: s.contactName ?? '',
      email: s.email ?? '',
      phone: s.phone ?? '',
      suppliedProducts: s.suppliedProducts ?? '',
      rating: s.rating ?? 5,
      notes: s.notes ?? '',
    });
    setSupModalOpen(true);
  }

  function openNewPo() {
    setPoError(null);
    setPoForm({
      supplierId: suppliers[0]?.id ?? '',
      productId: products[0]?.id ?? '',
      orderedQty: 10,
      unitCost: 25000,
      notes: '',
    });
    setPoModalOpen(true);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Abastecimiento y Compras
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Proveedores y Órdenes de Compra
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Administra artesanos y proveedores; recibir una orden suma inventario (Kardex) y genera
            automáticamente la cuenta por pagar en Finanzas.
          </p>
        </div>

        <div className="flex gap-2">
          {tab === 'suppliers' && canManageSuppliers && (
            <Button onClick={openNewSupplier}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo proveedor
            </Button>
          )}
          {tab === 'orders' && canManagePurchases && (
            <Button onClick={openNewPo}>
              <Plus className="mr-1.5 h-4 w-4" />
              Nueva orden de compra
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15">
        <button
          type="button"
          onClick={() => setTab('suppliers')}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${
            tab === 'suppliers'
              ? 'border-brand-forest text-brand-forest'
              : 'border-transparent text-brand-ink/65'
          }`}
        >
          Proveedores ({suppliers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`border-b-2 px-4 py-2 text-sm font-medium ${
            tab === 'orders'
              ? 'border-brand-forest text-brand-forest'
              : 'border-transparent text-brand-ink/65'
          }`}
        >
          Órdenes de Compra ({orders.length})
        </button>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {tab === 'suppliers' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Directorio de Proveedores</CardTitle>
          </CardHeader>
          <CardContent>
            {suppliersQuery.isLoading ? (
              <div className="flex items-center gap-2 py-6 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando proveedores...
              </div>
            ) : suppliers.length === 0 ? (
              <p className="py-6 text-center text-sm text-brand-ink/65">
                Aún no hay proveedores registrados.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Proveedor / NIT</th>
                      <th className="py-3 pr-4">Contacto</th>
                      <th className="py-3 pr-4">Suministros</th>
                      <th className="py-3 pr-4">Órdenes</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {suppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-brand-forest">{s.name}</p>
                          <p className="font-mono text-xs text-brand-ink/60">{s.taxId}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">
                          <p>{s.contactName ?? '—'}</p>
                          <p>{s.email ?? s.phone ?? ''}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">
                          {s.suppliedProducts ?? '—'}
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium">{s.purchaseOrdersCount}</td>
                        <td className="py-3 pr-4">
                          <Badge variant={s.status === 'activo' ? 'success' : 'muted'}>
                            {s.status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          {canManageSuppliers && (
                            <div className="inline-flex gap-1">
                              <Button variant="ghost" size="sm" onClick={() => openEditSupplier(s)}>
                                <Edit3 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-red-700 hover:bg-red-50"
                                onClick={() => deleteSupplierMutation.mutate(s.id)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Órdenes de Compra</CardTitle>
          </CardHeader>
          <CardContent>
            {orders.length === 0 ? (
              <p className="py-6 text-center text-sm text-brand-ink/65">
                No hay órdenes de compra registradas aún.
              </p>
            ) : (
              <div className="space-y-3">
                {orders.map((po) => (
                  <div
                    key={po.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-brand-forest/15 bg-brand-sand/25 p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-brand-earth">
                          {po.code}
                        </span>
                        <Badge
                          variant={
                            po.status === 'recibida'
                              ? 'success'
                              : po.status === 'cancelada'
                                ? 'muted'
                                : 'ochre'
                          }
                        >
                          {PO_STATUS_LABELS[po.status]}
                        </Badge>
                        <span className="text-xs font-medium text-brand-forest">
                          {po.supplierName}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-brand-forest">
                        {formatCurrencyCOP(po.totalAmount, po.currency)}
                      </p>
                      <div className="text-xs text-brand-ink/70">
                        {po.items.map((it) => (
                          <span key={it.id} className="mr-3">
                            {it.productName} ({it.receivedQty}/{it.orderedQty} uds)
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canReceivePurchases &&
                        (po.status === 'emitida' ||
                          po.status === 'borrador' ||
                          po.status === 'parcialmente_recibida') && (
                          <Button
                            size="sm"
                            disabled={receivePoMutation.isPending}
                            onClick={() => receivePoMutation.mutate(po.id)}
                          >
                            <PackageCheck className="mr-1.5 h-4 w-4" />
                            Recibir a Inventario
                          </Button>
                        )}
                      {canManagePurchases &&
                        (po.status === 'emitida' || po.status === 'borrador') && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-700 hover:bg-red-50"
                            onClick={() => cancelPoMutation.mutate(po.id)}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        )}
                      {po.status === 'recibida' && (
                        <span className="flex items-center gap-1 text-xs font-medium text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" />
                          En inventario y CxP
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Proveedor */}
      <Modal
        open={supModalOpen}
        onClose={() => setSupModalOpen(false)}
        title={editingSup ? 'Editar proveedor' : 'Nuevo proveedor'}
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-3">
          {supError && <Alert variant="error">{supError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>NIT / Identificación fiscal</Label>
              <Input
                value={supForm.taxId}
                onChange={(e) => setSupForm((f) => ({ ...f, taxId: e.target.value }))}
                placeholder="900123456-1"
              />
            </div>
            <div className="space-y-1">
              <Label>Nombre / Razón social</Label>
              <Input
                value={supForm.name}
                onChange={(e) => setSupForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Cooperativa Artesanal Sibundoy"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Contacto</Label>
              <Input
                value={supForm.contactName}
                onChange={(e) => setSupForm((f) => ({ ...f, contactName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Teléfono</Label>
              <Input
                value={supForm.phone}
                onChange={(e) => setSupForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Correo electrónico</Label>
            <Input
              type="email"
              value={supForm.email}
              onChange={(e) => setSupForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Productos / insumos suministrados</Label>
            <Input
              value={supForm.suppliedProducts}
              onChange={(e) => setSupForm((f) => ({ ...f, suppliedProducts: e.target.value }))}
              placeholder="Tejidos, collares, esencias, insumos Maloca"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSupModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={saveSupplierMutation.isPending}
              onClick={() => saveSupplierMutation.mutate()}
            >
              {saveSupplierMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Orden de Compra */}
      <Modal
        open={poModalOpen}
        onClose={() => setPoModalOpen(false)}
        title="Nueva orden de compra"
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-3">
          {poError && <Alert variant="error">{poError}</Alert>}
          <div className="space-y-1">
            <Label>Proveedor</Label>
            <select
              value={poForm.supplierId}
              onChange={(e) => setPoForm((f) => ({ ...f, supplierId: e.target.value }))}
              className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.taxId})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Producto a reabastecer</Label>
            <select
              value={poForm.productId}
              onChange={(e) => setPoForm((f) => ({ ...f, productId: e.target.value }))}
              className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (SKU: {p.sku} · Stock actual: {p.totalStock})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Cantidad solicitada</Label>
              <Input
                type="number"
                min={1}
                value={poForm.orderedQty}
                onChange={(e) => setPoForm((f) => ({ ...f, orderedQty: Number(e.target.value) }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Costo unitario (COP)</Label>
              <Input
                type="number"
                min={0}
                value={poForm.unitCost}
                onChange={(e) => setPoForm((f) => ({ ...f, unitCost: Number(e.target.value) }))}
              />
            </div>
          </div>
          <p className="text-xs font-medium text-brand-forest">
            Total estimado: {formatCurrencyCOP(poForm.orderedQty * poForm.unitCost)}
          </p>
          <div className="space-y-1">
            <Label>Notas (opcional)</Label>
            <Input
              value={poForm.notes}
              onChange={(e) => setPoForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPoModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={createPoMutation.isPending} onClick={() => createPoMutation.mutate()}>
              {createPoMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Emitir orden
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminSuppliersPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[PERMISSIONS.SUPPLIERS_READ, PERMISSIONS.PURCHASES_READ]}
    >
      <AdminSuppliersContent />
    </AuthGuard>
  );
}
