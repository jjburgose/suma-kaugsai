'use client';

import {
  PERMISSIONS,
  type RoleDetail,
  type UserListItem,
} from '@suma-kaugsai/shared-types';
import {
  createUserAdminSchema,
  updateUserAdminSchema,
} from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  Loader2,
  Mail,
  MailCheck,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { adminApi } from '@/features/admin/services/admin-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

function UsersManagementContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const currentUser = useAuthStore((s) => s.user);

  const canCreate = hasPermission(PERMISSIONS.USERS_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.USERS_UPDATE);
  const canDelete = hasPermission(PERMISSIONS.USERS_DELETE);
  const canReadRoles = hasPermission(PERMISSIONS.ROLES_READ);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [search, setSearch] = useState('');
  const [roleCode, setRoleCode] = useState('');
  const [isActiveFilter, setIsActiveFilter] = useState<'' | 'true' | 'false'>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modales
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserListItem | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserListItem | null>(null);

  // Estado formulario crear
  const [createForm, setCreateForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
    avatarUrl: '',
    isActive: true,
    roleIds: [] as string[],
    sendInvitationEmail: true,
  });
  const [createError, setCreateError] = useState<string | null>(null);

  // Estado formulario editar
  const [editForm, setEditForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    avatarUrl: '',
    isActive: true,
    emailVerified: true,
    roleIds: [] as string[],
  });
  const [editError, setEditError] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', { page, pageSize, search, roleCode, isActiveFilter }],
    queryFn: () =>
      adminApi.listUsers({
        page,
        limit: pageSize,
        search,
        roleCode,
        isActive: isActiveFilter,
      }),
  });

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: () => adminApi.listRoles(),
    enabled: canReadRoles,
  });

  const roles: RoleDetail[] = rolesQuery.data ?? [];

  const createMutation = useMutation({
    mutationFn: () => {
      const parsed = createUserAdminSchema.safeParse(createForm);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return adminApi.createUser(parsed.data);
    },
    onSuccess: () => {
      setCreateOpen(false);
      setCreateError(null);
      setCreateForm({
        email: '',
        password: '',
        firstName: '',
        lastName: '',
        phone: '',
        avatarUrl: '',
        isActive: true,
        roleIds: [],
        sendInvitationEmail: true,
      });
      setFeedback({ type: 'success', message: 'Usuario creado exitosamente.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard-summary'] });
    },
    onError: (err) => {
      setCreateError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: () => {
      if (!editingUser) throw new Error('Usuario no seleccionado');
      const parsed = updateUserAdminSchema.safeParse(editForm);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return adminApi.updateUser(editingUser.id, parsed.data);
    },
    onSuccess: () => {
      setEditingUser(null);
      setEditError(null);
      setFeedback({ type: 'success', message: 'Usuario actualizado correctamente.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard-summary'] });
    },
    onError: (err) => {
      setEditError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteUser(id),
    onSuccess: (res) => {
      setDeletingUser(null);
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard-summary'] });
    },
    onError: (err) => {
      setDeletingUser(null);
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const sendInviteMutation = useMutation({
    mutationFn: (id: string) => adminApi.sendUserInvitation(id),
    onSuccess: (res) => {
      setFeedback({ type: res.delivered ? 'success' : 'error', message: res.message });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openEditModal(user: UserListItem) {
    setEditError(null);
    setEditingUser(user);
    setEditForm({
      firstName: user.profile?.firstName ?? '',
      lastName: user.profile?.lastName ?? '',
      phone: user.profile?.phone ?? '',
      avatarUrl: user.profile?.avatarUrl ?? '',
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      roleIds: user.roles.map((r) => r.id),
    });
  }

  function toggleRole(list: string[], roleId: string): string[] {
    return list.includes(roleId) ? list.filter((id) => id !== roleId) : [...list, roleId];
  }

  const pagination = usersQuery.data?.pagination;
  const users = usersQuery.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Administración de Identidad
          </p>
          <h1 className="font-serif text-4xl font-semibold text-brand-forest">Usuarios</h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Gestión de cuentas, roles asignados y estado operativo (sin acceso a datos médicos).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TableExportButton
            fileName="usuarios_plataforma"
            sheetName="Usuarios"
            fetchRows={async () => {
              const res = await adminApi.listUsers({
                page: 1,
                limit: 100,
                search,
                roleCode,
                isActive: isActiveFilter,
              });
              return res.items;
            }}
            columns={[
              {
                header: 'Nombre',
                value: (u) =>
                  u.profile ? `${u.profile.firstName} ${u.profile.lastName}`.trim() : 'Sin perfil',
              },
              { header: 'Correo', value: (u) => u.email },
              { header: 'Teléfono', value: (u) => u.profile?.phone ?? '' },
              { header: 'Roles', value: (u) => u.roles.map((r) => r.name).join(', ') },
              { header: 'Activo', value: (u) => u.isActive },
              {
                header: 'Último acceso',
                value: (u) => (u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('es-CO') : 'Nunca'),
              },
            ]}
          />
          {canCreate && (
            <Button
              onClick={() => {
                setCreateError(null);
                setCreateOpen(true);
              }}
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              Nuevo usuario
            </Button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type}>{feedback.message}</Alert>
      )}

      <Card>
        <CardHeader className="pb-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-brand-ink/45" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nombre, correo o documento..."
                className="pl-9"
              />
            </div>

            <div className="md:col-span-3">
              <SearchableSelect
                value={roleCode}
                onChange={(val) => {
                  setRoleCode(val);
                  setPage(1);
                }}
                placeholder="Todos los roles"
                searchPlaceholder="Buscar rol..."
                options={[
                  { value: '', label: 'Todos los roles' },
                  ...roles.map((r) => ({ value: r.code, label: r.name })),
                ]}
              />
            </div>

            <div className="md:col-span-3">
              <select
                value={isActiveFilter}
                onChange={(e) => {
                  setIsActiveFilter(e.target.value as '' | 'true' | 'false');
                  setPage(1);
                }}
                className="flex h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm text-brand-ink"
              >
                <option value="">Todos los estados</option>
                <option value="true">Solo activos</option>
                <option value="false">Solo inactivos</option>
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {usersQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando usuarios...
            </div>
          ) : usersQuery.error ? (
            <Alert variant="error">
              Error al consultar usuarios: {(usersQuery.error as Error).message}
            </Alert>
          ) : users.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              No se encontraron usuarios con los filtros actuales.
            </p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Usuario</th>
                      <th className="py-3 pr-4">Roles</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 pr-4">Último acceso</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-brand-sand/25">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-sand text-xs font-semibold text-brand-forest">
                              {resolveMediaUrl(u.profile?.avatarUrl) ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={resolveMediaUrl(u.profile?.avatarUrl)!}
                                  alt={u.profile?.firstName || u.email}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                (u.profile?.firstName?.[0] || u.email[0]).toUpperCase()
                              )}
                            </span>
                            <div>
                              <p className="font-medium text-brand-forest">
                                {u.profile
                                  ? `${u.profile.firstName} ${u.profile.lastName}`
                                  : 'Sin perfil'}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-xs text-brand-ink/65">{u.email}</p>
                                {u.emailVerified ? (
                                  <Badge variant="success" className="gap-1 px-1.5 py-0 text-[10px]">
                                    <MailCheck className="h-2.5 w-2.5" />
                                    Verificado
                                  </Badge>
                                ) : (
                                  <Badge variant="ochre" className="px-1.5 py-0 text-[10px]">
                                    Correo pendiente
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {u.roles.map((r) => (
                              <Badge key={r.id} variant="default">
                                {r.name}
                              </Badge>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          {u.isActive ? (
                            <Badge variant="success" className="gap-1">
                              <UserCheck className="h-3 w-3" />
                              Activo
                            </Badge>
                          ) : (
                            <Badge variant="danger" className="gap-1">
                              <UserX className="h-3 w-3" />
                              Inactivo
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/65">
                          {u.lastLoginAt
                            ? new Date(u.lastLoginAt).toLocaleString('es-CO')
                            : 'Nunca'}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {canUpdate && u.isActive && (
                              <Button
                                variant="ghost"
                                size="sm"
                                disabled={sendInviteMutation.isPending}
                                onClick={() => sendInviteMutation.mutate(u.id)}
                                title="Enviar enlace de invitación / acceso por correo"
                              >
                                <Mail className="h-4 w-4 text-brand-earth" />
                              </Button>
                            )}
                            {canUpdate && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditModal(u)}
                                title="Editar usuario"
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                            )}
                            {canDelete && u.id !== currentUser?.id && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeletingUser(u)}
                                className="text-red-700 hover:bg-red-50 hover:text-red-800"
                                title="Eliminar usuario"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {pagination && (
                <TablePagination
                  page={pagination.page}
                  totalPages={pagination.totalPages}
                  totalItems={pagination.total}
                  pageSize={pageSize}
                  onPageChange={setPage}
                  onPageSizeChange={(next) => {
                    setPageSize(next);
                    setPage(1);
                  }}
                  itemLabel="usuarios"
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Modal Crear Usuario */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Crear usuario"
        description="Registra una nueva cuenta administrativa, de Taita, colaborador o cliente."
      >
        <div className="space-y-4">
          {createError && <Alert variant="error">{createError}</Alert>}
          <ImageUploadField
            label="Foto de perfil (opcional)"
            category="avatars"
            shape="circle"
            value={createForm.avatarUrl}
            onChange={(url) => setCreateForm((f) => ({ ...f, avatarUrl: url }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input
                value={createForm.firstName}
                onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Apellido</Label>
              <Input
                value={createForm.lastName}
                onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Correo electrónico</Label>
            <Input
              type="email"
              value={createForm.email}
              onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Contraseña inicial</Label>
            <Input
              type="password"
              placeholder="Mín. 10 caracteres, mayúscula, número y símbolo"
              value={createForm.password}
              onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
            />
          </div>
          <div className="space-y-1">
            <Label>Teléfono (opcional)</Label>
            <Input
              value={createForm.phone}
              onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <div className="space-y-2">
            <Label>Roles asignados</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((role) => (
                <label
                  key={role.id}
                  className="flex items-center gap-2 rounded-md border border-brand-forest/15 bg-white px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={createForm.roleIds.includes(role.id)}
                    onChange={() =>
                      setCreateForm((f) => ({
                        ...f,
                        roleIds: toggleRole(f.roleIds, role.id),
                      }))
                    }
                    className="accent-brand-forest"
                  />
                  <span>{role.name}</span>
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 px-3 py-2 text-xs text-brand-forest">
            <input
              type="checkbox"
              checked={createForm.sendInvitationEmail}
              onChange={(e) =>
                setCreateForm((f) => ({ ...f, sendInvitationEmail: e.target.checked }))
              }
              className="accent-brand-forest"
            />
            <span>
              Enviar correo de invitación con enlace seguro (48h) para que el usuario defina su
              propia contraseña
            </span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Crear usuario
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Editar Usuario */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Editar usuario"
        description={editingUser?.email}
      >
        <div className="space-y-4">
          {editError && <Alert variant="error">{editError}</Alert>}
          <ImageUploadField
            label="Foto de perfil"
            category="avatars"
            shape="circle"
            value={editForm.avatarUrl}
            onChange={(url) => setEditForm((f) => ({ ...f, avatarUrl: url }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input
                value={editForm.firstName}
                onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Apellido</Label>
              <Input
                value={editForm.lastName}
                onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Teléfono</Label>
            <Input
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-brand-forest">
            <input
              type="checkbox"
              checked={editForm.isActive}
              onChange={(e) => setEditForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="accent-brand-forest"
            />
            <span>Cuenta activa (al desactivar se revocan las sesiones activas)</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-brand-forest">
            <input
              type="checkbox"
              checked={editForm.emailVerified}
              onChange={(e) => setEditForm((f) => ({ ...f, emailVerified: e.target.checked }))}
              className="accent-brand-forest"
            />
            <span>Correo electrónico verificado (habilita reservas, compras y aprobación de aliados)</span>
          </label>
          {canReadRoles && (
            <div className="space-y-2">
              <Label>Roles asignados</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {roles.map((role) => (
                  <label
                    key={role.id}
                    className="flex items-center gap-2 rounded-md border border-brand-forest/15 bg-white px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={editForm.roleIds.includes(role.id)}
                      onChange={() =>
                        setEditForm((f) => ({
                          ...f,
                          roleIds: toggleRole(f.roleIds, role.id),
                        }))
                      }
                      className="accent-brand-forest"
                    />
                    <span>{role.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditingUser(null)}>
              Cancelar
            </Button>
            <Button
              disabled={updateMutation.isPending}
              onClick={() => updateMutation.mutate()}
            >
              {updateMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar cambios
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Confirmar Eliminación */}
      <Modal
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        title="Eliminar usuario"
        description="Esta acción realiza una eliminación lógica y revoca inmediatamente las sesiones activas."
      >
        <div className="space-y-4">
          <p className="text-sm text-brand-ink/80">
            ¿Confirmas que deseas eliminar la cuenta{' '}
            <strong className="text-brand-forest">{deletingUser?.email}</strong>?
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeletingUser(null)}>
              Cancelar
            </Button>
            <Button
              variant="earth"
              disabled={deleteMutation.isPending}
              onClick={() => deletingUser && deleteMutation.mutate(deletingUser.id)}
            >
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar eliminación
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminUsersPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.USERS_READ}>
      <UsersManagementContent />
    </AuthGuard>
  );
}
