'use client';

import { PERMISSIONS, type InventoryItem } from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownUp, Loader2, Search } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { storeApi } from '@/features/store/services/store-api';
import { INVENTORY_MOVEMENT_LABELS } from '@/features/store/utils/store-labels';
import { useClientPagination } from '@/hooks/use-table-tools';
import { ApiClientError } from '@/services/api-client';

function AdminInventoryContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeStoreId = useAdminWorkspaceStore((s) => s.activeStoreId);
  const scopedStoreId = activeStoreId !== 'all' ? activeStoreId : undefined;
  const canAdjust =
    hasPermission(PERMISSIONS.INVENTORY_ADJUST) ||
    hasPermission(PERMISSIONS.INVENTORY_ADJUST_OWN);

  const [tab, setTab] = useState<'stock' | 'kardex'>('stock');
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [kardexPage, setKardexPage] = useState(1);
  const [kardexPageSize, setKardexPageSize] = useState(20);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<
    'entrada_compra' | 'entrada_devolucion' | 'entrada_ajuste' | 'salida_ajuste'
  >('entrada_ajuste');
  const [adjustQty, setAdjustQty] = useState(1);
  const [adjustNotes, setAdjustNotes] = useState('');

  const inventoryQuery = useQuery({
    queryKey: ['admin', 'inventory', { search, lowStockOnly, scopedStoreId }],
    queryFn: () => storeApi.listInventory({ search, lowStockOnly, storeId: scopedStoreId }),
  });

  const movementsQuery = useQuery({
    queryKey: ['admin', 'inventory-movements', { scopedStoreId, kardexPage, kardexPageSize }],
    queryFn: () =>
      storeApi.listInventoryMovements({
        page: kardexPage,
        limit: kardexPageSize,
        storeId: scopedStoreId,
      }),
    enabled: tab === 'kardex',
  });

  const adjustMutation = useMutation({
    mutationFn: () => {
      if (!adjustTarget) throw new Error('Sin inventario seleccionado');
      return storeApi.adjustInventory({
        inventoryId: adjustTarget.id,
        type: adjustType,
        quantity: Number(adjustQty),
        notes: adjustNotes,
      });
    },
    onSuccess: (updated) => {
      setAdjustTarget(null);
      setAdjustNotes('');
      setFeedback({
        type: 'success',
        message: `Stock de ${updated.skuKey} actualizado a ${updated.stockActual} unidad(es).`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'inventory-movements'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const items = inventoryQuery.data ?? [];
  const movements = movementsQuery.data?.items ?? [];
  const stockPagination = useClientPagination(items, 10);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Control Transaccional (FOR UPDATE)
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">
            Inventario y Kardex
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Existencias en tiempo real, alertas de stock mínimo y trazabilidad inmutable de
            movimientos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'stock' ? (
            <TableExportButton
              fileName="inventario_existencias"
              sheetName="Existencias"
              entityScope="store"
              rows={items}
              columns={[
                { header: 'SKU', value: (i) => i.skuKey },
                { header: 'Producto', value: (i) => i.productName },
                { header: 'Variante', value: (i) => i.variantName ?? '' },
                { header: 'Tienda', value: (i) => i.storeName ?? 'Tienda Oficial' },
                { header: 'Ubicación', value: (i) => i.locationCode },
                { header: 'Stock actual', value: (i) => i.stockActual },
                { header: 'Stock mínimo', value: (i) => i.stockMinimo },
                { header: 'Alerta stock bajo', value: (i) => i.isLowStock },
              ]}
            />
          ) : (
            <TableExportButton
              fileName="kardex_movimientos"
              sheetName="Kardex"
              entityScope="store"
              fetchRows={async () => {
                const res = await storeApi.listInventoryMovements({
                  page: 1,
                  limit: 100,
                  storeId: scopedStoreId,
                });
                return res.items;
              }}
              columns={[
                { header: 'SKU', value: (m) => m.skuKey },
                { header: 'Producto', value: (m) => m.productName },
                { header: 'Tienda', value: (m) => m.storeName ?? 'Tienda Oficial' },
                { header: 'Tipo', value: (m) => INVENTORY_MOVEMENT_LABELS[m.type] },
                { header: 'Stock anterior', value: (m) => m.previousStock },
                { header: 'Cantidad', value: (m) => m.quantity },
                { header: 'Nuevo stock', value: (m) => m.newStock },
                { header: 'Responsable', value: (m) => m.responsibleEmail },
                { header: 'Notas', value: (m) => m.notes ?? '' },
                { header: 'Fecha', value: (m) => new Date(m.createdAt).toLocaleString('es-CO') },
              ]}
            />
          )}
          <Button
            size="sm"
            variant={tab === 'stock' ? 'default' : 'outline'}
            onClick={() => setTab('stock')}
          >
            Existencias
          </Button>
          <Button
            size="sm"
            variant={tab === 'kardex' ? 'default' : 'outline'}
            onClick={() => setTab('kardex')}
          >
            Kardex (Movimientos)
          </Button>
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {tab === 'stock' ? (
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-wrap items-center gap-4">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por SKU, producto o ubicación..."
                  className="pl-9"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-brand-forest">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                  className="accent-brand-forest"
                />
                <span>Solo alertas de stock mínimo</span>
              </label>
            </div>
          </CardHeader>

          <CardContent>
            {inventoryQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando inventario...
              </div>
            ) : items.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                No hay registros de inventario para mostrar.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">SKU / Producto</th>
                      <th className="py-3 pr-4">Ubicación</th>
                      <th className="py-3 pr-4">Stock actual</th>
                      <th className="py-3 pr-4">Mínimo</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {stockPagination.paginatedItems.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-3 pr-4">
                          <p className="font-mono text-xs font-semibold text-brand-earth">
                            {inv.skuKey}
                          </p>
                          <p className="font-medium text-brand-forest">
                            {inv.productName}
                            {inv.variantName ? ` — ${inv.variantName}` : ''}
                          </p>
                          {inv.storeName && (
                            <p className="text-[11px] text-brand-ink/55">{inv.storeName}</p>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">{inv.locationCode}</td>
                        <td className="py-3 pr-4">
                          <Badge variant={inv.isLowStock ? 'danger' : 'success'} className="gap-1">
                            {inv.isLowStock && <AlertTriangle className="h-3 w-3" />}
                            {inv.stockActual} u.
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/70">{inv.stockMinimo} u.</td>
                        <td className="py-3 text-right">
                          {canAdjust && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setAdjustTarget(inv);
                                setAdjustQty(1);
                                setAdjustNotes('');
                              }}
                              className="gap-1.5"
                            >
                              <ArrowDownUp className="h-3.5 w-3.5" />
                              Ajustar
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={stockPagination.page}
              totalPages={stockPagination.totalPages}
              totalItems={stockPagination.total}
              pageSize={stockPagination.pageSize}
              onPageChange={stockPagination.setPage}
              onPageSizeChange={stockPagination.setPageSize}
              itemLabel="SKUs"
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Movimientos Recientes (Kardex)</CardTitle>
          </CardHeader>
          <CardContent>
            {movementsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando Kardex...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-2.5 pr-4">SKU / Producto</th>
                      <th className="py-2.5 pr-4">Tipo</th>
                      <th className="py-2.5 pr-4">Cambio</th>
                      <th className="py-2.5 pr-4">Responsable</th>
                      <th className="py-2.5">Fecha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10 text-xs">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4">
                          <p className="font-mono font-semibold text-brand-earth">{m.skuKey}</p>
                          <p className="text-brand-forest">{m.productName}</p>
                          {m.storeName && (
                            <p className="text-[10px] text-brand-ink/55">{m.storeName}</p>
                          )}
                        </td>
                        <td className="py-2.5 pr-4">
                          <Badge variant={m.type.startsWith('entrada') ? 'success' : 'ochre'}>
                            {INVENTORY_MOVEMENT_LABELS[m.type]}
                          </Badge>
                        </td>
                        <td className="py-2.5 pr-4 font-mono">
                          {m.previousStock} → <strong>{m.newStock}</strong> ({m.quantity})
                        </td>
                        <td className="py-2.5 pr-4 text-brand-ink/75">{m.responsibleEmail}</td>
                        <td className="py-2.5 text-brand-ink/60">
                          {new Date(m.createdAt).toLocaleString('es-CO')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <TablePagination
              page={movementsQuery.data?.pagination.page ?? kardexPage}
              totalPages={movementsQuery.data?.pagination.totalPages ?? 1}
              totalItems={movementsQuery.data?.pagination.total ?? movements.length}
              pageSize={kardexPageSize}
              onPageChange={setKardexPage}
              onPageSizeChange={(next) => {
                setKardexPageSize(next);
                setKardexPage(1);
              }}
              itemLabel="movimientos"
            />
          </CardContent>
        </Card>
      )}

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Ajustar stock · ${adjustTarget?.skuKey ?? ''}`}
        description={`Stock actual: ${adjustTarget?.stockActual ?? 0} unidad(es).`}
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <Label>Tipo de movimiento</Label>
            <select
              value={adjustType}
              onChange={(e) =>
                setAdjustType(
                  e.target.value as
                    | 'entrada_compra'
                    | 'entrada_devolucion'
                    | 'entrada_ajuste'
                    | 'salida_ajuste',
                )
              }
              className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
            >
              <option value="entrada_ajuste">Entrada · Ajuste (+)</option>
              <option value="entrada_compra">Entrada · Compra (+)</option>
              <option value="entrada_devolucion">Entrada · Devolución (+)</option>
              <option value="salida_ajuste">Salida · Ajuste (-)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label>Cantidad</Label>
            <Input
              type="number"
              min={1}
              value={adjustQty}
              onChange={(e) => setAdjustQty(Math.max(1, Number(e.target.value)))}
            />
          </div>
          <div className="space-y-1">
            <Label>Motivo / Observación (obligatorio)</Label>
            <Input
              value={adjustNotes}
              onChange={(e) => setAdjustNotes(e.target.value)}
              placeholder="Ej: Conteo físico semanal o ingreso de lote artesanal"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAdjustTarget(null)}>
              Cancelar
            </Button>
            <Button
              disabled={adjustMutation.isPending || adjustNotes.trim().length < 3}
              onClick={() => adjustMutation.mutate()}
            >
              {adjustMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Aplicar ajuste
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminInventoryPage() {
  return (
    <AuthGuard requiredAnyPermission={[PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_READ_OWN]}>
      <AdminInventoryContent />
    </AuthGuard>
  );
}
