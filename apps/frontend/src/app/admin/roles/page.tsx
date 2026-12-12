'use client';

import {
  PERMISSIONS,
  type PermissionItem,
  type RoleDetail,
} from '@suma-kaugsai/shared-types';
import { createRoleSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Plus, Save, Search, Shield, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { adminApi } from '@/features/admin/services/admin-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cn } from '@/lib/utils';
import { ApiClientError } from '@/services/api-client';

function RolesManagementContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManage = hasPermission(PERMISSIONS.ROLES_MANAGE);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [draftPermissionIds, setDraftPermissionIds] = useState<string[]>([]);
  const [permSearch, setPermSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ code: '', name: '', description: '' });
  const [createError, setCreateError] = useState<string | null>(null);

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: () => adminApi.listRoles(),
  });

  const permissionsQuery = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: () => adminApi.listPermissions(),
  });

  const roles: RoleDetail[] = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const allPermissions: PermissionItem[] = useMemo(
    () => permissionsQuery.data ?? [],
    [permissionsQuery.data],
  );

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
    [roles, selectedRoleId],
  );

  useEffect(() => {
    if (!selectedRole) return;
    if (!selectedRoleId) setSelectedRoleId(selectedRole.id);
    setDraftPermissionIds(selectedRole.permissions.map((p) => p.id));
  }, [selectedRole, selectedRoleId]);

  const groupedPermissions = useMemo(() => {
    const term = permSearch.trim().toLowerCase();
    const filtered = term
      ? allPermissions.filter(
          (p) =>
            p.code.toLowerCase().includes(term) ||
            p.module.toLowerCase().includes(term) ||
            (p.description?.toLowerCase().includes(term) ?? false),
        )
      : allPermissions;

    const map = new Map<string, PermissionItem[]>();
    for (const perm of filtered) {
      const list = map.get(perm.module) ?? [];
      list.push(perm);
      map.set(perm.module, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [allPermissions, permSearch]);

  const isDirty = useMemo(() => {
    if (!selectedRole) return false;
    const orig = new Set(selectedRole.permissions.map((p) => p.id));
    if (orig.size !== draftPermissionIds.length) return true;
    return draftPermissionIds.some((id) => !orig.has(id));
  }, [selectedRole, draftPermissionIds]);

  const savePermissionsMutation = useMutation({
    mutationFn: () => {
      if (!selectedRole) throw new Error('Selecciona un rol');
      return adminApi.updateRolePermissions(selectedRole.id, draftPermissionIds);
    },
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Permisos del rol "${updated.name}" actualizados (${updated.permissions.length} permisos activos).`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: () => {
      const parsed = createRoleSchema.safeParse({
        ...createForm,
        permissionIds: [],
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return adminApi.createRole(parsed.data);
    },
    onSuccess: (created) => {
      setCreateOpen(false);
      setCreateError(null);
      setCreateForm({ code: '', name: '', description: '' });
      setSelectedRoleId(created.id);
      setFeedback({
        type: 'success',
        message: `Rol "${created.name}" creado. Ahora puedes asignar sus permisos.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
    },
    onError: (err) => {
      setCreateError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteRoleMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteRole(id),
    onSuccess: (res) => {
      setSelectedRoleId(null);
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function togglePermission(id: string) {
    if (!canManage) return;
    setDraftPermissionIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  }

  function toggleModule(items: PermissionItem[]) {
    if (!canManage) return;
    const ids = items.map((i) => i.id);
    const allSelected = ids.every((id) => draftPermissionIds.includes(id));
    if (allSelected) {
      setDraftPermissionIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setDraftPermissionIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Control de Acceso Granular (RBAC)
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Roles y Permisos</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Administra roles dinámicos y la matriz de capacidades verificada en el servidor.
          </p>
        </div>

        {canManage && (
          <Button
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="gap-2"
          >
            <Plus className="h-4 w-4" />
            Nuevo rol personalizado
          </Button>
        )}
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      {rolesQuery.isLoading || permissionsQuery.isLoading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando roles y catálogo de permisos...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lista de roles */}
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="text-xl">Roles ({roles.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {roles.map((role) => {
                const isSelected = role.id === selectedRole?.id;
                return (
                  <button
                    key={role.id}
                    type="button"
                    onClick={() => {
                      setSelectedRoleId(role.id);
                      setFeedback(null);
                    }}
                    className={cn(
                      'w-full rounded-lg border p-3.5 text-left transition-colors',
                      isSelected
                        ? 'border-brand-forest bg-brand-forest/5 shadow-xs'
                        : 'border-brand-forest/15 bg-white hover:bg-brand-sand/40',
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-brand-forest">{role.name}</span>
                      <Badge variant={role.isSystem ? 'default' : 'earth'}>
                        {role.isSystem ? 'Sistema' : 'Custom'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] text-brand-ink/55">{role.code}</p>
                    <div className="mt-2 flex items-center justify-between text-xs text-brand-ink/70">
                      <span>{role.permissions.length} permisos</span>
                      <span>{role.usersCount} usuario(s)</span>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* Matriz de permisos del rol seleccionado */}
          <Card className="lg:col-span-8">
            {selectedRole ? (
              <>
                <CardHeader className="border-b border-brand-forest/10 pb-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <Shield className="h-5 w-5 text-brand-forest" />
                        <CardTitle>{selectedRole.name}</CardTitle>
                      </div>
                      {selectedRole.description && (
                        <p className="mt-1 text-sm text-brand-ink/70">
                          {selectedRole.description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {canManage && !selectedRole.isSystem && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={deleteRoleMutation.isPending}
                          onClick={() => deleteRoleMutation.mutate(selectedRole.id)}
                          className="text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="mr-1.5 h-4 w-4" />
                          Eliminar rol
                        </Button>
                      )}
                      {canManage && (
                        <Button
                          size="sm"
                          disabled={!isDirty || savePermissionsMutation.isPending}
                          onClick={() => savePermissionsMutation.mutate()}
                          className="gap-1.5"
                        >
                          {savePermissionsMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Save className="h-4 w-4" />
                          )}
                          Guardar permisos ({draftPermissionIds.length})
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="relative mt-4">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
                    <Input
                      value={permSearch}
                      onChange={(e) => setPermSearch(e.target.value)}
                      placeholder="Filtrar permisos por módulo o código (ej: health_screenings, payments)..."
                      className="pl-9"
                    />
                  </div>
                </CardHeader>

                <CardContent className="max-h-[65vh] space-y-5 overflow-y-auto pt-5">
                  {groupedPermissions.map(([moduleName, items]) => {
                    const selectedCount = items.filter((i) =>
                      draftPermissionIds.includes(i.id),
                    ).length;
                    const allSelected = selectedCount === items.length;

                    return (
                      <div
                        key={moduleName}
                        className="rounded-lg border border-brand-forest/15 bg-brand-cream/60 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-brand-forest">
                              {moduleName}
                            </h3>
                            <Badge variant="muted">
                              {selectedCount}/{items.length}
                            </Badge>
                          </div>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => toggleModule(items)}
                              className="text-xs font-medium text-brand-earth hover:underline"
                            >
                              {allSelected ? 'Desmarcar módulo' : 'Marcar módulo'}
                            </button>
                          )}
                        </div>

                        <div className="grid gap-2 sm:grid-cols-2">
                          {items.map((perm) => {
                            const checked = draftPermissionIds.includes(perm.id);
                            return (
                              <button
                                key={perm.id}
                                type="button"
                                disabled={!canManage}
                                onClick={() => togglePermission(perm.id)}
                                className={cn(
                                  'flex items-start gap-2.5 rounded-md border px-3 py-2 text-left text-xs transition-colors',
                                  checked
                                    ? 'border-brand-forest/40 bg-brand-forest/10 text-brand-forest'
                                    : 'border-brand-forest/10 bg-white text-brand-ink/75 hover:bg-brand-sand/40',
                                  !canManage && 'cursor-default opacity-80',
                                )}
                              >
                                <span
                                  className={cn(
                                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                                    checked
                                      ? 'border-brand-forest bg-brand-forest text-white'
                                      : 'border-brand-forest/30 bg-white',
                                  )}
                                >
                                  {checked && <Check className="h-3 w-3" />}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate font-mono font-medium">
                                    {perm.code}
                                  </span>
                                  {perm.description && (
                                    <span className="block text-[11px] text-brand-ink/60">
                                      {perm.description}
                                    </span>
                                  )}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </>
            ) : (
              <CardContent className="py-12 text-center text-sm text-brand-ink/65">
                Selecciona un rol para inspeccionar sus permisos.
              </CardContent>
            )}
          </Card>
        </div>
      )}

      {/* Modal Crear Rol */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Crear rol personalizado"
        description="Define un nuevo rol y luego selecciona sus permisos granulares en la matriz."
      >
        <div className="space-y-4">
          {createError && <Alert variant="error">{createError}</Alert>}
          <div className="space-y-1">
            <Label>Código (MAYÚSCULAS_CON_GUION_BAJO)</Label>
            <Input
              placeholder="EJ: COORDINADOR_LOGISTICA"
              value={createForm.code}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
              }
            />
          </div>
          <div className="space-y-1">
            <Label>Nombre visible</Label>
            <Input
              placeholder="Coordinador de Logística"
              value={createForm.name}
              onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Descripción (opcional)</Label>
            <Input
              placeholder="Alcance operativo del rol"
              value={createForm.description}
              onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={createRoleMutation.isPending}
              onClick={() => createRoleMutation.mutate()}
            >
              {createRoleMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear rol
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminRolesPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.ROLES_READ}>
      <RolesManagementContent />
    </AuthGuard>
  );
}
