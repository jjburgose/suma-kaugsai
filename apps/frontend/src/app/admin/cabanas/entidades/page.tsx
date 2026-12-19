'use client';

import {
  PERMISSIONS,
  type ApprovalStatus,
  type CabinHostAdminItem,
} from '@suma-kaugsai/shared-types';
import { createCabinHostSchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CheckCircle2,
  Edit3,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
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
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { EntityGovernanceModal } from '@/features/stores/components/entity-governance-modal';
import { storesApi } from '@/features/stores/services/stores-api';
import { useClientPagination } from '@/hooks/use-table-tools';
import { buildWhatsAppWebUrl, cleanSocialLinksMap } from '@/lib/contact-links';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

type HostModalSection = 'public' | 'private' | 'policies' | 'images';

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

function AdminCabinHostsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageAll = hasPermission(PERMISSIONS.CABINS_HOSTS_MANAGE);
  const canCreate =
    canManageAll || hasPermission(PERMISSIONS.CABINS_HOSTS_CREATE_OWN);
  const canListUsers = hasPermission(PERMISSIONS.USERS_READ) && canManageAll;

  const [search, setSearch] = useState('');
  const [approvalFilter, setApprovalFilter] = useState<'all' | ApprovalStatus>('all');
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
    culturalFocus: '',
    city: '',
    department: '',
    logoUrl: '',
    coverImageUrl: '',
    exactAddress: '',
    contactEmail: '',
    contactPhone: '',
    contactWhatsapp: '',
    socialLinks: {} as Record<string, string>,
    checkInTime: '15:00',
    checkOutTime: '12:00',
    policies: '',
    isActive: true,
  });

  const [governanceTarget, setGovernanceTarget] = useState<CabinHostAdminItem | null>(null);
  const [requestAddonsTarget, setRequestAddonsTarget] = useState<CabinHostAdminItem | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [addonRequestNotes, setAddonRequestNotes] = useState('');

  const hostsQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts'],
    queryFn: () => cabinsApi.listHosts(true),
  });

  const tariffsQuery = useQuery({
    queryKey: ['admin', 'marketplace', 'tariffs'],
    queryFn: () => storesApi.getTariffsOverview(),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'for-cabin-hosts'],
    queryFn: () => adminApi.listUsers({ page: 1, limit: 100 }),
    enabled: canListUsers,
  });

  const hosts = useMemo(() => hostsQuery.data ?? [], [hostsQuery.data]);
  const usersList = usersQuery.data?.items ?? [];
  const cabinAddonsCatalog = useMemo(
    () =>
      (tariffsQuery.data?.addons ?? []).filter(
        (a) => a.isActive && (a.scope === 'cabana' || a.scope === 'ambos'),
      ),
    [tariffsQuery.data],
  );

  const pendingCount = useMemo(
    () => hosts.filter((h) => h.approvalStatus === 'pendiente_revision').length,
    [hosts],
  );

  const filteredHosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hosts.filter((h) => {
      if (approvalFilter !== 'all' && h.approvalStatus !== approvalFilter) return false;
      if (!q) return true;
      return (
        h.name.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        (h.department ?? '').toLowerCase().includes(q) ||
        h.userName.toLowerCase().includes(q) ||
        h.userEmail.toLowerCase().includes(q)
      );
    });
  }, [hosts, search, approvalFilter]);

  const hostsPagination = useClientPagination(filteredHosts, 10);

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        ...(canManageAll && form.userId ? { userId: form.userId } : {}),
        name: form.name.trim(),
        shortDesc: form.shortDesc.trim(),
        culturalFocus: form.culturalFocus.trim(),
        city: form.city.trim(),
        department: form.department.trim(),
        logoUrl: form.logoUrl || '',
        coverImageUrl: form.coverImageUrl || '',
        exactAddress: form.exactAddress.trim(),
        contactEmail: form.contactEmail.trim(),
        contactPhone: form.contactPhone.trim(),
        contactWhatsapp: form.contactWhatsapp.trim(),
        socialLinks: cleanSocialLinksMap(form.socialLinks),
        checkInTime: form.checkInTime.trim(),
        checkOutTime: form.checkOutTime.trim(),
        policies: form.policies.trim(),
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
          : canManageAll
            ? 'Entidad anfitriona creada y vinculada al usuario.'
            : 'Nueva entidad de cabañas creada y enviada a revisión del administrador.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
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
      return cabinsApi.requestHostAddons(requestAddonsTarget.id, {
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
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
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
    setSection('public');
    setForm({
      userId: canManageAll ? (usersList[0]?.id ?? '') : '',
      name: '',
      shortDesc: '',
      culturalFocus: '',
      city: '',
      department: '',
      logoUrl: '',
      coverImageUrl: '',
      exactAddress: '',
      contactEmail: '',
      contactPhone: '',
      contactWhatsapp: '',
      socialLinks: {},
      checkInTime: '15:00',
      checkOutTime: '12:00',
      policies: '',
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
      culturalFocus: host.culturalFocus ?? '',
      city: host.city,
      department: host.department ?? '',
      logoUrl: host.logoUrl ?? '',
      coverImageUrl: host.coverImageUrl ?? '',
      exactAddress: host.exactAddress ?? '',
      contactEmail: host.contactEmail ?? '',
      contactPhone: host.contactPhone ?? '',
      contactWhatsapp: host.contactWhatsapp ?? '',
      socialLinks: { ...(host.socialLinks ?? {}) },
      checkInTime: host.checkInTime ?? '15:00',
      checkOutTime: host.checkOutTime ?? '12:00',
      policies: host.policies ?? '',
      isActive: host.isActive,
    });
    setModalOpen(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">
            {canManageAll ? 'Entidades Anfitrionas de Cabañas' : 'Mis Entidades de Cabañas'}
          </h1>
          <p className="text-sm text-brand-ink/70">
            {canManageAll
              ? 'Aprueba entidades o personas que alquilan cabañas, configura tarifas independientes, servicios mensuales y permisos.'
              : 'Administra una o múltiples entidades/complejos de cabañas: marca, logo, horarios, políticas y datos privados post-pago.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <TableExportButton
            fileName="entidades_cabanas"
            sheetName="Entidades Cabañas"
            entityScope="cabin_host"
            rows={filteredHosts}
            columns={[
              { header: 'Entidad', value: (h) => h.name },
              { header: 'Ciudad', value: (h) => h.city },
              { header: 'Departamento', value: (h) => h.department ?? '' },
              { header: 'Responsable', value: (h) => h.userName },
              { header: 'Correo', value: (h) => h.userEmail },
              { header: 'Estado aprobación', value: (h) => APPROVAL_LABELS[h.approvalStatus] },
              { header: 'Comisión (%)', value: (h) => h.effectiveCommissionPercent },
              { header: 'Cabañas', value: (h) => h.cabinsCount },
              { header: 'Marca pública', value: (h) => h.showBrandPublicly },
              { header: 'Contacto público', value: (h) => h.showContactPublicly },
              { header: 'Activa', value: (h) => h.isActive },
            ]}
          />
          {canCreate && (
            <Button onClick={openCreate}>
              <Plus className="mr-2 h-4 w-4" />
              Nueva entidad anfitriona
            </Button>
          )}
        </div>
      </div>

      {canManageAll && pendingCount > 0 && (
        <Alert variant="info">
          Tienes <strong>{pendingCount}</strong> entidad(es) anfitriona(s) pendiente(s) de
          aprobación y asignación de tarifas.
        </Alert>
      )}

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
          {hostsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
              <Loader2 className="h-4 w-4 animate-spin" />
              Cargando entidades...
            </div>
          ) : filteredHosts.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/65">
              {hosts.length === 0
                ? 'Aún no hay entidades anfitrionas creadas. Crea la primera para vincular tus cabañas.'
                : 'No se encontraron entidades con ese criterio de búsqueda.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                    <th className="py-3 pr-4">Entidad / Ubicación</th>
                    <th className="py-3 pr-4">Responsable</th>
                    <th className="py-3 pr-4">Tarifa y Mensuales</th>
                    <th className="py-3 pr-4">Cabañas</th>
                    <th className="py-3 pr-4">Estado</th>
                    <th className="py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-forest/10">
                  {hostsPagination.paginatedItems.map((host) => {
                    const activeAddons = (host.addons ?? []).filter((a) => a.status === 'activo');
                    const requestedAddons = (host.addons ?? []).filter(
                      (a) => a.status === 'solicitado',
                    );
                    const monthlySum = activeAddons.reduce(
                      (sum, a) => sum + a.effectiveMonthlyPrice,
                      0,
                    );

                    return (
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
                              <p className="text-[11px] text-brand-ink/65">
                                {host.city}
                                {host.department ? `, ${host.department}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-medium text-brand-forest">{host.userName}</p>
                          <p className="text-brand-ink/65">{host.userEmail}</p>
                          {canManageAll && (host.contactWhatsapp || host.contactPhone) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] text-brand-ink/65">
                                {host.contactWhatsapp || host.contactPhone}
                              </span>
                              {(() => {
                                const wa = buildWhatsAppWebUrl(
                                  host.contactWhatsapp || host.contactPhone,
                                  `Hola ${host.userName}, te escribimos desde Suma Kaugsai sobre tu entidad de cabañas "${host.name}".`,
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
                            {host.effectiveCommissionPercent}% reserva{' '}
                            <span className="font-normal text-brand-ink/60">
                              ({host.useGlobalCommission ? 'Global' : 'Personalizada'})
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
                              {requestedAddons.length} solicitado(s)
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                          {host.cabinsCount}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={APPROVAL_VARIANTS[host.approvalStatus]}>
                            {APPROVAL_LABELS[host.approvalStatus]}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {(canManageAll || host.capabilities?.canManageBranding) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Editar entidad"
                                onClick={() => openEdit(host)}
                              >
                                <Edit3 className="h-4 w-4" />
                              </Button>
                            )}
                            {!canManageAll && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setRequestAddonsTarget(host);
                                  setSelectedAddonIds([]);
                                  setAddonRequestNotes('');
                                }}
                              >
                                <Sparkles className="mr-1 h-3.5 w-3.5 text-brand-ochre" />
                                Servicios
                              </Button>
                            )}
                            {canManageAll && (
                              <Button
                                variant={
                                  host.approvalStatus === 'pendiente_revision'
                                    ? 'default'
                                    : 'outline'
                                }
                                size="sm"
                                onClick={() => setGovernanceTarget(host)}
                              >
                                <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                                {host.approvalStatus === 'pendiente_revision'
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
            page={hostsPagination.page}
            totalPages={hostsPagination.totalPages}
            totalItems={hostsPagination.total}
            pageSize={hostsPagination.pageSize}
            onPageChange={hostsPagination.setPage}
            onPageSizeChange={hostsPagination.setPageSize}
            itemLabel="entidades"
          />
        </CardContent>
      </Card>

      {/* Modal Crear / Editar Entidad Anfitriona */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar entidad anfitriona' : 'Nueva entidad anfitriona'}
        description="Configura la identidad visual, contacto privado post-pago y reglas de alojamiento."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-brand-forest/15 pb-3">
            {(
              [
                ['public', '1. Identidad y Marca'],
                ['private', '2. Contacto Privado (post-pago)'],
                ['policies', '3. Horarios y Políticas'],
                ['images', '4. Imágenes'],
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

          {section === 'public' && (
            <div className="space-y-3">
              {canManageAll && (
                <div className="space-y-1">
                  <Label>Usuario administrador vinculado *</Label>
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
                <Label>Enfoque natural / cultural del alojamiento</Label>
                <textarea
                  rows={2}
                  value={form.culturalFocus}
                  onChange={(e) => setForm((f) => ({ ...f, culturalFocus: e.target.value }))}
                  placeholder="Describe la propuesta natural, ecoturística o cultural de tus cabañas..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-1">
                <Label>Breve descripción pública</Label>
                <Input
                  value={form.shortDesc}
                  onChange={(e) => setForm((f) => ({ ...f, shortDesc: e.target.value }))}
                  placeholder="Presentación breve sin teléfonos ni correo"
                />
              </div>
            </div>
          )}

          {section === 'private' && (
            <div className="space-y-3">
              <Alert variant="info">
                Estos datos se mantienen ocultos en las búsquedas públicas y solo se entregan al
                huésped cuando su pago es verificado (salvo servicio adicional activo).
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
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teléfono</Label>
                  <Input
                    value={form.contactPhone}
                    onChange={(e) => setForm((f) => ({ ...f, contactPhone: e.target.value }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>WhatsApp (opcional)</Label>
                  <Input
                    value={form.contactWhatsapp}
                    onChange={(e) => setForm((f) => ({ ...f, contactWhatsapp: e.target.value }))}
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
              <SocialLinksFields
                value={form.socialLinks}
                onChange={(socialLinks) => setForm((f) => ({ ...f, socialLinks }))}
              />
            </div>
          )}

          {section === 'policies' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Hora estándar Check-in</Label>
                  <Input
                    value={form.checkInTime}
                    onChange={(e) => setForm((f) => ({ ...f, checkInTime: e.target.value }))}
                    placeholder="15:00"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Hora estándar Check-out</Label>
                  <Input
                    value={form.checkOutTime}
                    onChange={(e) => setForm((f) => ({ ...f, checkOutTime: e.target.value }))}
                    placeholder="12:00"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Reglas de estadía y política de cancelación</Label>
                <textarea
                  rows={3}
                  value={form.policies}
                  onChange={(e) => setForm((f) => ({ ...f, policies: e.target.value }))}
                  placeholder="Normas de convivencia, mascotas, horarios de silencio y cancelaciones..."
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {section === 'images' && (
            <div className="space-y-4">
              <Alert variant="info">
                Carga el logo y la imagen de portada de tu entidad anfitriona. Se mostrarán en la
                vitrina pública cuando cuente con visibilidad de marca habilitada.
              </Alert>
              <div className="grid gap-4 sm:grid-cols-2">
                <ImageUploadField
                  label="Logo de la entidad"
                  category="cabins"
                  shape="circle"
                  value={form.logoUrl}
                  onChange={(url) => setForm((f) => ({ ...f, logoUrl: url }))}
                />
                <ImageUploadField
                  label="Imagen de portada / paisaje"
                  category="cabins"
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
              Guardar entidad
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal Solicitar Servicios Adicionales (CABIN_ADMIN) */}
      <Modal
        open={Boolean(requestAddonsTarget)}
        onClose={() => setRequestAddonsTarget(null)}
        title={`Servicios adicionales mensuales — ${requestAddonsTarget?.name ?? ''}`}
        description="Selecciona los servicios mensuales que deseas solicitar para esta entidad."
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            {cabinAddonsCatalog.map((addon) => {
              const alreadySub = requestAddonsTarget?.addons?.find((a) => a.addonId === addon.id);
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
              placeholder="Ej: Quiero activar vitrina de marca y posicionamiento destacado"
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

      {/* Modal Gobernanza / Aprobación (Admin Suma Kaugsai) */}
      <EntityGovernanceModal
        open={Boolean(governanceTarget)}
        onClose={() => setGovernanceTarget(null)}
        entityType="cabin_host"
        cabinHost={governanceTarget}
        onSaved={(message) => setFeedback({ type: 'success', message })}
      />
    </div>
  );
}

export default function AdminCabinHostsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CABINS_HOSTS_MANAGE,
        PERMISSIONS.CABINS_HOSTS_CREATE_OWN,
        PERMISSIONS.CABINS_HOSTS_UPDATE_OWN,
        PERMISSIONS.CABINS_READ_OWN,
      ]}
    >
      <AdminCabinHostsContent />
    </AuthGuard>
  );
}
