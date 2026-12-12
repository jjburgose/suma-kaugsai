'use client';

import {
  CEREMONY_SERVICE_CATEGORIES,
  PERMISSIONS,
  SERVICE_SCOPES,
  type CeremonyServiceCategory,
  type ServiceCatalogItem,
  type ServiceScope,
} from '@suma-kaugsai/shared-types';
import { createServiceCatalogSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Loader2, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  CEREMONY_SERVICE_CATEGORY_LABELS,
  SERVICE_SCOPE_LABELS,
} from '@/features/finance/utils/finance-labels';
import { ApiClientError } from '@/services/api-client';

interface ServiceCatalogManagerProps {
  defaultScope: 'ceremonia' | 'cabana';
  title: string;
  description: string;
  defaultCategory: CeremonyServiceCategory;
}

export function ServiceCatalogManager({
  defaultScope,
  title,
  description,
  defaultCategory,
}: ServiceCatalogManagerProps) {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);

  const canManageGlobal =
    hasPermission(PERMISSIONS.CEREMONIES_CREATE) ||
    hasPermission(PERMISSIONS.CEREMONIES_UPDATE) ||
    hasPermission(PERMISSIONS.CABINS_MANAGE_ALL);

  const canCreate =
    canManageGlobal ||
    (defaultScope === 'cabana' && hasPermission(PERMISSIONS.CABINS_CREATE));
  const canEdit =
    canManageGlobal ||
    (defaultScope === 'cabana' && hasPermission(PERMISSIONS.CABINS_UPDATE_OWN));
  const canDelete = canManageGlobal;

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CeremonyServiceCategory | ''>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCatalogItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: defaultCategory,
    scope: defaultScope as ServiceScope,
    description: '',
    defaultPrice: 0,
    defaultCapacity: '',
    isActive: true,
  });

  const catalogQuery = useQuery({
    queryKey: ['admin', 'service-catalog', defaultScope],
    queryFn: () => ceremoniesApi.listServiceCatalog(true, defaultScope),
  });

  const items = useMemo(() => catalogQuery.data ?? [], [catalogQuery.data]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [items, search, categoryFilter]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const resolvedScope: ServiceScope = canManageGlobal ? form.scope : defaultScope;
      const base = {
        ...(form.code.trim() ? { code: form.code.trim().toUpperCase() } : {}),
        name: form.name.trim(),
        category: form.category,
        scope: resolvedScope,
        description: form.description.trim(),
        defaultPrice: Number(form.defaultPrice),
        defaultCapacity:
          resolvedScope !== 'cabana' && form.defaultCapacity.trim()
            ? Number(form.defaultCapacity)
            : null,
        isActive: form.isActive,
      };

      if (editing) {
        return ceremoniesApi.updateServiceCatalog(editing.id, {
          name: base.name,
          category: base.category,
          scope: base.scope,
          description: base.description,
          defaultPrice: base.defaultPrice,
          defaultCapacity: base.defaultCapacity,
          isActive: base.isActive,
        });
      }

      const parsed = createServiceCatalogSchema.safeParse(base);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return ceremoniesApi.createServiceCatalog(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing
          ? 'Servicio actualizado correctamente.'
          : 'Servicio creado y disponible en el catálogo.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'service-catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ceremony-service-catalog'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ceremoniesApi.deleteServiceCatalog(id),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Servicio archivado del catálogo.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'service-catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ceremony-service-catalog'] });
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
    setForm({
      code: '',
      name: '',
      category: defaultCategory,
      scope: defaultScope,
      description: '',
      defaultPrice: 0,
      defaultCapacity: '',
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(item: ServiceCatalogItem) {
    setEditing(item);
    setFormError(null);
    setForm({
      code: item.code,
      name: item.name,
      category: item.category,
      scope: item.scope,
      description: item.description ?? '',
      defaultPrice: item.defaultPrice,
      defaultCapacity: item.defaultCapacity !== null ? String(item.defaultCapacity) : '',
      isActive: item.isActive,
    });
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">{title}</h1>
          <p className="text-sm text-brand-ink/70">{description}</p>
        </div>

        {canCreate && (
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Nuevo servicio
          </Button>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.message}
        </Alert>
      )}

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Sparkles className="h-5 w-5 text-brand-ochre" />
              Servicios disponibles ({filteredItems.length})
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar servicio..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) =>
                  setCategoryFilter(e.target.value as CeremonyServiceCategory | '')
                }
                className="h-9 rounded-md border border-brand-forest/20 bg-white px-2.5 text-xs text-brand-forest"
              >
                <option value="">Todas las categorías</option>
                {CEREMONY_SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CEREMONY_SERVICE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-brand-ink/65">
            Se muestran los servicios clasificados como{' '}
            <strong>{SERVICE_SCOPE_LABELS[defaultScope]}</strong> y los compartidos (
            <strong>{SERVICE_SCOPE_LABELS.ambos}</strong>). Al crear uno nuevo se asigna{' '}
            <strong>{SERVICE_SCOPE_LABELS[defaultScope]}</strong> por defecto.
          </p>
        </CardHeader>
        <CardContent>
          {catalogQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando servicios...
            </div>
          ) : filteredItems.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              No hay servicios que coincidan con la búsqueda.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Servicio</th>
                    <th className="py-3 pr-4">Categoría</th>
                    <th className="py-3 pr-4">Clasificación</th>
                    <th className="py-3 pr-4">Tarifa sugerida</th>
                    {defaultScope === 'ceremonia' && <th className="py-3 pr-4">Cupo sugerido</th>}
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {filteredItems.map((item) => {
                    const canEditThis =
                      canEdit && (canManageGlobal || item.scope === 'cabana');
                    return (
                      <tr key={item.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-brand-forest">{item.name}</p>
                          <p className="font-mono text-[11px] text-brand-ink/55">{item.code}</p>
                          {item.description && (
                            <p className="text-xs text-brand-ink/70">{item.description}</p>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <Badge variant="muted">
                            {CEREMONY_SERVICE_CATEGORY_LABELS[item.category]}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <Badge variant={item.scope === 'ambos' ? 'ochre' : 'default'}>
                            {SERVICE_SCOPE_LABELS[item.scope]}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-xs font-medium text-brand-forest">
                          {item.defaultPrice === 0
                            ? 'Incluido ($0)'
                            : formatCurrencyCOP(item.defaultPrice)}
                        </td>
                        {defaultScope === 'ceremonia' && (
                          <td className="py-3 pr-4 text-xs text-brand-ink/75">
                            {item.defaultCapacity !== null
                              ? `${item.defaultCapacity} cupos`
                              : 'Sin límite'}
                          </td>
                        )}
                        <td className="py-3 pr-4">
                          <Badge variant={item.isActive ? 'success' : 'muted'}>
                            {item.isActive ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canEditThis && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEdit(item)}
                                title="Editar servicio"
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteMutation.mutate(item.id)}
                                className="text-red-700 hover:bg-red-50"
                                title="Archivar servicio"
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
        </CardContent>
      </Card>

      {/* Modal Crear / Editar Servicio */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar servicio' : 'Nuevo servicio'}
        description={`Clasificación por defecto: ${SERVICE_SCOPE_LABELS[defaultScope]}.`}
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-3">
          {formError && <Alert variant="error">{formError}</Alert>}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Clasificación / Ámbito</Label>
              <select
                value={form.scope}
                disabled={!canManageGlobal}
                onChange={(e) =>
                  setForm((f) => ({ ...f, scope: e.target.value as ServiceScope }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm disabled:bg-brand-sand/40"
              >
                {SERVICE_SCOPES.map((sc) => (
                  <option key={sc} value={sc}>
                    {SERVICE_SCOPE_LABELS[sc]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Categoría</Label>
              <select
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    category: e.target.value as CeremonyServiceCategory,
                  }))
                }
                className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
              >
                {CEREMONY_SERVICE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CEREMONY_SERVICE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Nombre del servicio *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder={
                  defaultScope === 'cabana'
                    ? 'Ej: Chimenea con leña incluida'
                    : 'Ej: Alimentación vegetariana completa'
                }
              />
            </div>
            <div className="space-y-1">
              <Label>Código interno (opcional)</Label>
              <Input
                disabled={Boolean(editing)}
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                placeholder="Se autogenera si queda vacío"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label>Descripción</Label>
            <Input
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Qué incluye este servicio"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Tarifa sugerida (COP)</Label>
              <Input
                type="number"
                min={0}
                value={form.defaultPrice}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultPrice: Number(e.target.value) }))
                }
              />
            </div>
            {form.scope !== 'cabana' && (
              <div className="space-y-1">
                <Label>Cupo sugerido (opcional)</Label>
                <Input
                  type="number"
                  min={1}
                  placeholder="Sin límite"
                  value={form.defaultCapacity}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, defaultCapacity: e.target.value }))
                  }
                />
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 pt-1 text-xs font-medium text-brand-forest">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="accent-brand-forest"
            />
            Servicio activo y visible para asignar
          </label>

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar servicio
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
