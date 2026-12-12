'use client';

import { PERMISSIONS, type CabinHostAdminItem } from '@suma-kaugsai/shared-types';
import { createCabinHostSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Edit3, Loader2, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { adminApi } from '@/features/admin/services/admin-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

type HostModalSection = 'public' | 'private';

function AdminCabinHostsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canListUsers = hasPermission(PERMISSIONS.USERS_READ);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [section, setSection] = useState<HostModalSection>('public');
  const [editing, setEditing] = useState<CabinHostAdminItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    userId: '',
    name: '',
    shortDesc: '',
    city: '',
    department: '',
    logoUrl: '',
    exactAddress: '',
    contactEmail: '',
    contactPhone: '',
    contactWhatsapp: '',
    isActive: true,
  });

  const hostsQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts'],
    queryFn: () => cabinsApi.listHosts(true),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'for-cabin-hosts'],
    queryFn: () => adminApi.listUsers({ page: 1, limit: 100 }),
    enabled: canListUsers,
  });

  const hosts = useMemo(() => hostsQuery.data ?? [], [hostsQuery.data]);
  const usersList = usersQuery.data?.items ?? [];

  const filteredHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hosts.filter((h) => {
      if (statusFilter === 'active' && !h.isActive) return false;
      if (statusFilter === 'inactive' && h.isActive) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        (h.department ?? '').toLowerCase().includes(q) ||
        h.userName.toLowerCase().includes(q) ||
        h.userEmail.toLowerCase().includes(q)
      );
    });
  }, [hosts, search, statusFilter]);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        userId: form.userId,
        name: form.name.trim(),
        shortDesc: form.shortDesc.trim(),
        city: form.city.trim(),
        department: form.department.trim(),
        logoUrl: form.logoUrl || undefined,
        exactAddress: form.exactAddress.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone.trim(),
        contactWhatsapp: form.contactWhatsapp.trim(),
        isActive: form.isActive,
      };

      if (editing) {
        return cabinsApi.updateHost(editing.id, payload);
      }

      const parsed = createCabinHostSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return cabinsApi.createHost(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing
          ? 'Entidad anfitriona actualizada correctamente.'
          : 'Entidad anfitriona creada y vinculada al usuario.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setSection('public');
    setForm({
      userId: usersList[0]?.id ?? '',
      name: '',
      shortDesc: '',
      city: '',
      department: '',
      logoUrl: '',
      exactAddress: '',
      contactEmail: '',
      contactPhone: '',
      contactWhatsapp: '',
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(host: CabinHostAdminItem) {
    setEditing(host);
    setFormError(null);
    setSection('public');
    setForm({
      userId: host.userId,
      name: host.name,
      shortDesc: host.shortDesc ?? '',
      city: host.city,
      department: host.department ?? '',
      logoUrl: host.logoUrl ?? '',
      exactAddress: host.exactAddress ?? '',
      contactEmail: host.contactEmail ?? '',
      contactPhone: host.contactPhone ?? '',
      contactWhatsapp: host.contactWhatsapp ?? '',
      isActive: host.isActive,
    });
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">
            Entidades Anfitrionas
          </h1>
          <p className="text-sm text-brand-ink/70">
            Registra empresas o entidades administradoras de cabañas y vincúlalas a un usuario
            (rol <code className="font-mono">CABIN_ADMIN</code>). Sus contactos permanecen ocultos
            hasta que se confirme el pago.
          </p>
        </div>

        <Button onClick={openCreate}>
          <Plus className="mr-2 h-4 w-4" />
          Nueva entidad anfitriona
        </Button>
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
              <Building2 className="h-5 w-5 text-brand-ochre" />
              Entidades registradas ({filteredHosts.length})
            </CardTitle>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar entidad, ciudad o usuario..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                }
                className="h-9 rounded-md border border-brand-forest/20 bg-white px-2.5 text-xs text-brand-forest"
              >
                <option value="all">Todas</option>
                <option value="active">Activas</option>
                <option value="inactive">Inactivas</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {hostsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando entidades...
            </div>
          ) : filteredHosts.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              {hosts.length === 0
                ? 'Aún no hay entidades anfitrionas creadas. Crea la primera para vincular cabañas.'
                : 'No se encontraron entidades con ese criterio de búsqueda.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Entidad / Descripción</th>
                    <th className="py-3 pr-4">Usuario vinculado</th>
                    <th className="py-3 pr-4">Ubicación y Contacto (Privado)</th>
                    <th className="py-3 pr-4">Cabañas</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {filteredHosts.map((host) => (
                    <tr key={host.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2.5">
                          {resolveMediaUrl(host.logoUrl) ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={resolveMediaUrl(host.logoUrl)!}
                              alt={host.name}
                              className="h-9 w-9 rounded-full object-cover ring-1 ring-brand-forest/15"
                            />
                          ) : (
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-sand text-brand-forest">
                              <Building2 className="h-4 w-4" />
                            </span>
                          )}
                          <div>
                            <p className="font-medium text-brand-forest">{host.name}</p>
                            <p className="line-clamp-1 max-w-xs text-xs text-brand-ink/65">
                              {host.shortDesc}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-xs">
                        <p className="font-medium text-brand-forest">{host.userName}</p>
                        <p className="text-brand-ink/65">{host.userEmail}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-brand-ink/75">
                        <p className="font-medium">
                          {host.city}
                          {host.department ? `, ${host.department}` : ''}
                        </p>
                        <p className="text-[11px] text-brand-ink/60">
                          {host.contactPhone || 'Sin teléfono'} ·{' '}
                          {host.contactEmail || 'Sin correo'}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                        {host.cabinsCount}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={host.isActive ? 'success' : 'muted'}>
                          {host.isActive ? 'Activa' : 'Inactiva'}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(host)}>
                          <Edit3 className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Entidad Anfitriona (2 secciones compactas) */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar entidad anfitriona' : 'Nueva entidad anfitriona'}
        description="Asocia una empresa o administrador de cabañas a un usuario existente."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex gap-1.5 border-b border-brand-forest/15 pb-3">
            <button
              type="button"
              onClick={() => setSection('public')}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                section === 'public'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest'
              }`}
            >
              1. Perfil Público y Usuario
            </button>
            <button
              type="button"
              onClick={() => setSection('private')}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                section === 'private'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest'
              }`}
            >
              2. Contacto Privado (post-pago)
            </button>
          </div>

          {formError && <Alert variant="error">{formError}</Alert>}

          {section === 'public' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Usuario administrador vinculado *</Label>
                <select
                  value={form.userId}
                  onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
                  className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                >
                  <option value="">Selecciona un usuario...</option>
                  {usersList.map((u) => {
                    const displayName = u.profile
                      ? `${u.profile.firstName} ${u.profile.lastName}`.trim()
                      : u.email;
                    return (
                      <option key={u.id} value={u.id}>
                        {displayName} — {u.email} ({u.roles.map((r) => r.code).join(', ')})
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-brand-ink/60">
                  Recuerda asignar el rol <code className="font-mono">CABIN_ADMIN</code> a este
                  usuario en <em>Usuarios</em> para que gestione sus cabañas.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nombre de la empresa / entidad *</Label>
                  <Input
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Eco-Refugio Valle de Sibundoy"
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
                <Label>Breve descripción pública de la entidad</Label>
                <textarea
                  rows={2}
                  value={form.shortDesc}
                  onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
                  placeholder="Presentación breve visible en el catálogo (sin teléfonos ni correo)"
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <ImageUploadField
                label="Logo o imagen de la entidad (opcional)"
                category="cabins"
                value={form.logoUrl}
                onChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <Alert variant="info">
                Estos datos se mantienen ocultos en las búsquedas públicas y solo se entregan al
                huésped cuando su pago es verificado.
              </Alert>
              <div className="space-y-1">
                <Label>Dirección exacta principal</Label>
                <Input
                  value={form.exactAddress}
                  onChange={(e) => setForm((f) => ({ ...f, exactAddress: e.target.value }))}
                  placeholder="Dirección completa de la sede o recepción"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Correo de contacto</Label>
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
                    placeholder="reservas@entidad.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teléfono</Label>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                    placeholder="+57 300 000 0000"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>WhatsApp (opcional)</Label>
                  <Input
                    value={form.contactWhatsapp}
                    onChange={(e) => setForm((f) => ({ ...f, contactWhatsapp: e.target.value }))}
                    placeholder="+57 300 000 0000"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Departamento</Label>
                  <Input
                    value={form.department}
                    onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="accent-brand-forest"
                />
                Entidad activa
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar entidad
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminCabinHostsPage() {
  return (
    <AuthGuard requiredPermission={PERMISSIONS.CABINS_HOSTS_MANAGE}>
      <AdminCabinHostsContent />
    </AuthGuard>
  );
}
