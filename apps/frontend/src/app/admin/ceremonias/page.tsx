'use client';

import {
  CEREMONY_SERVICE_CATEGORIES,
  PERMISSIONS,
  type CeremonyItem,
  type CeremonyServiceCategory,
  type MalocaItem,
  type ServiceCatalogItem,
  type TaitaAdminItem,
} from '@suma-kaugsai/shared-types';
import { createCeremonySchema } from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Edit3,
  Globe,
  Home,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ImageUploadField } from '@/components/ui/image-upload-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { adminAdvancedApi } from '@/features/admin-advanced/services/admin-advanced-api';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { CeremonyGuidanceField } from '@/features/ceremonies/components/ceremony-guidance-field';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import {
  CEREMONY_GUIDANCE_SETTING_KEY,
  getDefaultGuidanceItems,
  normalizeCeremonyGuidanceCatalog,
  parseGuidanceTextToItems,
  serializeGuidanceItemsToText,
} from '@/features/ceremonies/utils/ceremony-guidance';
import {
  CEREMONY_STATUS_LABELS,
  formatCurrencyCOP,
} from '@/features/ceremonies/utils/status-labels';
import { CEREMONY_SERVICE_CATEGORY_LABELS } from '@/features/finance/utils/finance-labels';
import { useClientPagination } from '@/hooks/use-table-tools';
import { resolveMediaUrl } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

interface CeremonyServiceDraft {
  id?: string;
  catalogId?: string | null;
  name: string;
  category: CeremonyServiceCategory;
  description: string;
  price: number;
  isIncluded: boolean;
  isRequired: boolean;
  maxCapacity: string;
  isActive: boolean;
}

const MODAL_SECTIONS = [
  { id: 'general', label: '1. General y Portada' },
  { id: 'schedule', label: '2. Maloca y Fechas' },
  { id: 'pricing', label: '3. Aporte y Servicios' },
  { id: 'guides', label: '4. Guías y Preparación' },
] as const;

type ModalSectionId = (typeof MODAL_SECTIONS)[number]['id'];

function toLocalDatetimeInput(iso: string): string {
  const d = new Date(iso);
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

function AdminCeremoniesContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canCreate = hasPermission(PERMISSIONS.CEREMONIES_CREATE);
  const canUpdate = hasPermission(PERMISSIONS.CEREMONIES_UPDATE);
  const canPublish = hasPermission(PERMISSIONS.CEREMONIES_PUBLISH);
  const canDelete = hasPermission(PERMISSIONS.CEREMONIES_DELETE);
  const canReadTaitas = hasPermission(PERMISSIONS.TAITAS_READ);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSection, setModalSection] = useState<ModalSectionId>('general');
  const [editing, setEditing] = useState<CeremonyItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const now = new Date();
  const defaultStart = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const defaultEnd = new Date(defaultStart.getTime() + 12 * 60 * 60 * 1000);

  const [form, setForm] = useState({
    title: '',
    summary: '',
    description: '',
    coverImageUrl: '',
    malocaId: '' as string,
    startAt: toLocalDatetimeInput(defaultStart.toISOString()),
    endAt: toLocalDatetimeInput(defaultEnd.toISOString()),
    durationHours: 12,
    location: 'Putumayo · Colombia',
    locationDetails: '',
    maxCapacity: 15,
    price: 350000,
    preparationItems: [] as string[],
    requirementItems: [] as string[],
    conditionItems: [] as string[],
    bookingOpenAt: toLocalDatetimeInput(now.toISOString()),
    bookingCloseAt: toLocalDatetimeInput(defaultStart.toISOString()),
    allowPartialPayment: false,
    minDepositPercent: 50,
    isFeatured: false,
    taitaIds: [] as string[],
    services: [] as CeremonyServiceDraft[],
  });

  const ceremoniesQuery = useQuery({
    queryKey: ['admin', 'ceremonies'],
    queryFn: () => ceremoniesApi.listAdminCeremonies(),
  });

  const malocasQuery = useQuery({
    queryKey: ['admin', 'malocas', 'active'],
    queryFn: () => ceremoniesApi.listAdminMalocas(false),
  });

  const catalogQuery = useQuery({
    queryKey: ['admin', 'service-catalog', 'ceremonia'],
    queryFn: () => ceremoniesApi.listServiceCatalog(true, 'ceremonia'),
  });

  const taitasQuery = useQuery({
    queryKey: ['admin', 'taitas'],
    queryFn: () => ceremoniesApi.listAdminTaitas(),
    enabled: canReadTaitas,
  });

  const publicSettingsQuery = useQuery({
    queryKey: ['public', 'settings'],
    queryFn: () => adminAdvancedApi.listPublicSettings(),
    staleTime: 60_000,
  });

  const guidanceCatalog = normalizeCeremonyGuidanceCatalog(
    publicSettingsQuery.data?.[CEREMONY_GUIDANCE_SETTING_KEY],
  );

  const saveMutation = useMutation({
    mutationFn: () => {
      const normalizedServices = form.services.map((s, idx) => ({
        ...(s.id ? { id: s.id } : {}),
        catalogId: s.catalogId || null,
        name: s.name.trim(),
        category: s.category,
        description: s.description.trim() || '',
        price: s.isIncluded ? 0 : Number(s.price),
        isIncluded: s.isIncluded,
        isRequired: s.isIncluded ? false : s.isRequired,
        maxCapacity: s.maxCapacity.trim() ? Number(s.maxCapacity) : null,
        sortOrder: idx,
        isActive: s.isActive,
      }));

      const { preparationItems, requirementItems, conditionItems, ...restForm } = form;

      const payload = {
        ...restForm,
        preparationInfo: serializeGuidanceItemsToText(preparationItems),
        requirements: serializeGuidanceItemsToText(requirementItems),
        conditions: serializeGuidanceItemsToText(conditionItems),
        malocaId: form.malocaId || null,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
        bookingOpenAt: new Date(form.bookingOpenAt).toISOString(),
        bookingCloseAt: new Date(form.bookingCloseAt).toISOString(),
        durationHours: Number(form.durationHours),
        maxCapacity: Number(form.maxCapacity),
        price: Number(form.price),
        minDepositPercent: Number(form.minDepositPercent),
        currency: 'COP',
        services: normalizedServices,
      };

      if (editing) {
        return ceremoniesApi.updateCeremony(editing.id, payload);
      }
      const parsed = createCeremonySchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return ceremoniesApi.createCeremony(parsed.data);
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditing(null);
      setFormError(null);
      setFeedback({
        type: 'success',
        message: editing
          ? 'Ceremonia y servicios actualizados.'
          : 'Ceremonia creada en estado borrador.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ceremonies'] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const publishMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'publicada' | 'borrador' | 'cerrada' }) =>
      ceremoniesApi.publishCeremony(id, { status }),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Ceremonia "${updated.title}" actualizada a estado ${CEREMONY_STATUS_LABELS[updated.status]}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ceremonies'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => ceremoniesApi.deleteCeremony(id),
    onSuccess: (res) => {
      setFeedback({ type: 'success', message: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'ceremonies'] });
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
    setModalSection('general');
    const n = new Date();
    const s = new Date(n.getTime() + 7 * 24 * 60 * 60 * 1000);
    const e = new Date(s.getTime() + 12 * 60 * 60 * 1000);
    const firstMaloca = malocas[0];
    setForm({
      title: '',
      summary: '',
      description: '',
      coverImageUrl: '',
      malocaId: firstMaloca?.id ?? '',
      startAt: toLocalDatetimeInput(s.toISOString()),
      endAt: toLocalDatetimeInput(e.toISOString()),
      durationHours: 12,
      location: firstMaloca ? `${firstMaloca.name} · ${firstMaloca.location}` : 'Putumayo · Colombia',
      locationDetails: firstMaloca?.addressDetails ?? '',
      maxCapacity: firstMaloca?.maxCapacity ?? 15,
      price: 350000,
      preparationItems: getDefaultGuidanceItems(guidanceCatalog, 'preparation'),
      requirementItems: getDefaultGuidanceItems(guidanceCatalog, 'requirements'),
      conditionItems: getDefaultGuidanceItems(guidanceCatalog, 'conditions'),
      bookingOpenAt: toLocalDatetimeInput(n.toISOString()),
      bookingCloseAt: toLocalDatetimeInput(s.toISOString()),
      allowPartialPayment: false,
      minDepositPercent: 50,
      isFeatured: false,
      taitaIds: firstMaloca?.taitaId ? [firstMaloca.taitaId] : [],
      services: [],
    });
    setModalOpen(true);
  }

  function openEdit(c: CeremonyItem) {
    setEditing(c);
    setFormError(null);
    setModalSection('general');
    setForm({
      title: c.title,
      summary: c.summary ?? '',
      description: c.description,
      coverImageUrl: c.coverImageUrl ?? '',
      malocaId: c.malocaId ?? '',
      startAt: toLocalDatetimeInput(c.startAt),
      endAt: toLocalDatetimeInput(c.endAt),
      durationHours: c.durationHours,
      location: c.location,
      locationDetails: c.locationDetails ?? '',
      maxCapacity: c.maxCapacity,
      price: c.price,
      preparationItems: parseGuidanceTextToItems(c.preparationInfo),
      requirementItems: parseGuidanceTextToItems(c.requirements),
      conditionItems: parseGuidanceTextToItems(c.conditions),
      bookingOpenAt: toLocalDatetimeInput(c.bookingOpenAt),
      bookingCloseAt: toLocalDatetimeInput(c.bookingCloseAt),
      allowPartialPayment: c.allowPartialPayment,
      minDepositPercent: c.minDepositPercent,
      isFeatured: c.isFeatured,
      taitaIds: c.taitas.map((t) => t.taitaId),
      services: (c.services ?? []).map((s) => ({
        id: s.id,
        catalogId: s.catalogId,
        name: s.name,
        category: s.category,
        description: s.description ?? '',
        price: s.price,
        isIncluded: s.isIncluded,
        isRequired: s.isRequired,
        maxCapacity: s.maxCapacity !== null ? String(s.maxCapacity) : '',
        isActive: s.isActive,
      })),
    });
    setModalOpen(true);
  }

  function handleSelectMaloca(nextMalocaId: string) {
    const selected = malocas.find((m) => m.id === nextMalocaId);
    setForm((f) => ({
      ...f,
      malocaId: nextMalocaId,
      ...(selected
        ? {
            location: `${selected.name} · ${selected.location}`,
            locationDetails: selected.addressDetails ?? f.locationDetails,
            maxCapacity: selected.maxCapacity,
            ...(selected.taitaId && f.taitaIds.length === 0
              ? { taitaIds: [selected.taitaId] }
              : {}),
          }
        : {}),
    }));
  }

  function addServiceFromCatalog(item: ServiceCatalogItem) {
    setForm((f) => ({
      ...f,
      services: [
        ...f.services,
        {
          catalogId: item.id,
          name: item.name,
          category: item.category,
          description: item.description ?? '',
          price: item.defaultPrice,
          isIncluded: item.defaultPrice === 0,
          isRequired: false,
          maxCapacity: item.defaultCapacity !== null ? String(item.defaultCapacity) : '',
          isActive: true,
        },
      ],
    }));
  }

  function addCustomService() {
    setForm((f) => ({
      ...f,
      services: [
        ...f.services,
        {
          catalogId: null,
          name: '',
          category: 'otro',
          description: '',
          price: 0,
          isIncluded: false,
          isRequired: false,
          maxCapacity: '',
          isActive: true,
        },
      ],
    }));
  }

  function updateServiceDraft(index: number, patch: Partial<CeremonyServiceDraft>) {
    setForm((f) => ({
      ...f,
      services: f.services.map((s, idx) => (idx === index ? { ...s, ...patch } : s)),
    }));
  }

  function removeServiceDraft(index: number) {
    setForm((f) => ({
      ...f,
      services: f.services.filter((_, idx) => idx !== index),
    }));
  }

  const ceremonies = ceremoniesQuery.data ?? [];
  const ceremoniesPagination = useClientPagination(ceremonies, 10);
  const malocas: MalocaItem[] = malocasQuery.data ?? [];
  const catalogItems = catalogQuery.data ?? [];
  const activeCatalogItems = catalogItems.filter((c) => c.isActive);
  const taitas: TaitaAdminItem[] = taitasQuery.data ?? [];

  const inactiveLinkedMaloca =
    editing?.maloca && !malocas.some((m) => m.id === editing.maloca?.id)
      ? editing.maloca
      : null;

  const selectedMaloca =
    malocas.find((m) => m.id === form.malocaId) ??
    (inactiveLinkedMaloca && form.malocaId === inactiveLinkedMaloca.id
      ? inactiveLinkedMaloca
      : null);
  const selectedMalocaIsInactive = Boolean(
    inactiveLinkedMaloca && form.malocaId === inactiveLinkedMaloca.id,
  );
  const currentSectionIdx = MODAL_SECTIONS.findIndex((s) => s.id === modalSection);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-earth">
            Agenda Ceremonial
          </p>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest sm:text-4xl">
            Ceremonias
          </h1>
          <p className="mt-1 text-sm text-brand-ink/70">
            Configura ceremonias asociadas a tus Malocas, servicios incluidos/opcionales y anticipos
            parciales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <TableExportButton
            fileName="ceremonias_agenda"
            sheetName="Ceremonias"
            rows={ceremonies}
            columns={[
              { header: 'Ceremonia', value: (c) => c.title },
              { header: 'Maloca', value: (c) => c.maloca?.name ?? '' },
              { header: 'Ubicación', value: (c) => c.location },
              { header: 'Taitas', value: (c) => c.taitas.map((t) => t.publicName).join(', ') },
              { header: 'Fecha inicio', value: (c) => new Date(c.startAt).toLocaleString('es-CO') },
              { header: 'Ocupados', value: (c) => c.occupiedSpots },
              { header: 'Capacidad', value: (c) => c.maxCapacity },
              { header: 'Aporte (COP)', value: (c) => c.price },
              { header: 'Estado', value: (c) => CEREMONY_STATUS_LABELS[c.status] },
            ]}
          />
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/malocas" className="gap-1.5">
              <Home className="h-4 w-4" />
              Malocas ({malocas.length})
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/ceremonias/servicios" className="gap-1.5">
              <Sparkles className="h-4 w-4 text-brand-ochre" />
              Servicios ({catalogItems.length})
            </Link>
          </Button>
          {canCreate && (
            <Button onClick={openCreate} className="gap-2">
              <Plus className="h-4 w-4" />
              Nueva ceremonia
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

      <Card>
          <CardHeader>
            <CardTitle className="text-xl">Ceremonias ({ceremonies.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {ceremoniesQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando ceremonias...
              </div>
            ) : ceremonies.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                No hay ceremonias creadas aún.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Ceremonia / Maloca</th>
                      <th className="py-3 pr-4">Fecha</th>
                      <th className="py-3 pr-4">Cupos</th>
                      <th className="py-3 pr-4">Aporte y Servicios</th>
                      <th className="py-3 pr-4">Estado</th>
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {ceremoniesPagination.paginatedItems.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-brand-forest">{c.title}</p>
                          <p className="text-xs text-brand-ink/60">
                            {c.maloca ? `${c.maloca.name} · ` : ''}
                            {c.location}
                            {c.taitas.length > 0
                              ? ` · ${c.taitas.map((t) => t.publicName).join(', ')}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/75">
                          {new Date(c.startAt).toLocaleString('es-CO')}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <span className="font-semibold text-brand-forest">
                            {c.occupiedSpots}/{c.maxCapacity}
                          </span>
                          {c.waitlistCount > 0 && (
                            <span className="ml-1.5 text-brand-earth">
                              (+{c.waitlistCount} espera)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-medium text-brand-forest">
                            {formatCurrencyCOP(c.price, c.currency)}
                          </p>
                          <p className="text-[11px] text-brand-ink/60">
                            {c.services?.length ?? 0} servicio(s)
                            {c.allowPartialPayment ? ` · Anticipo ${c.minDepositPercent}%` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            variant={
                              c.status === 'publicada'
                                ? 'success'
                                : c.status === 'borrador'
                                  ? 'ochre'
                                  : 'muted'
                            }
                          >
                            {CEREMONY_STATUS_LABELS[c.status]}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {canPublish && c.status !== 'publicada' && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  publishMutation.mutate({ id: c.id, status: 'publicada' })
                                }
                              >
                                <Globe className="mr-1 h-3.5 w-3.5" />
                                Publicar
                              </Button>
                            )}
                            {canPublish && c.status === 'publicada' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  publishMutation.mutate({ id: c.id, status: 'cerrada' })
                                }
                                title="Cerrar inscripciones"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                            )}
                            {canUpdate && (
                              <Button variant="ghost" size="sm" onClick={() => openEdit(c)}>
                                <Edit3 className="h-4 w-4" />
                              </Button>
                            )}
                            {canDelete && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => deleteMutation.mutate(c.id)}
                                className="text-red-700 hover:bg-red-50"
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
            )}
            <TablePagination
              page={ceremoniesPagination.page}
              totalPages={ceremoniesPagination.totalPages}
              totalItems={ceremoniesPagination.total}
              pageSize={ceremoniesPagination.pageSize}
              onPageChange={ceremoniesPagination.setPage}
              onPageSizeChange={ceremoniesPagination.setPageSize}
              itemLabel="ceremonias"
            />
          </CardContent>
        </Card>

      {/* Modal Ceremonia organizado por 4 secciones compactas */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar ceremonia' : 'Nueva ceremonia'}
        description="Navega por las 4 secciones para completar la ceremonia sin desplazarte extensamente."
        maxWidthClassName="max-w-3xl"
      >
        <div className="space-y-4">
          {/* Selector de secciones */}
          <div className="flex flex-wrap gap-1.5 border-b border-brand-forest/15 pb-3">
            {MODAL_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setModalSection(sec.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  modalSection === sec.id
                    ? 'bg-brand-forest text-white shadow-xs'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {formError && <Alert variant="error">{formError}</Alert>}

          {/* SECCIÓN 1: GENERAL Y PORTADA */}
          {modalSection === 'general' && (
            <div className="grid gap-4 sm:grid-cols-12">
              <div className="space-y-3 sm:col-span-7">
                <div className="space-y-1">
                  <Label>Título de la ceremonia</Label>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Ej: Encuentro de Palabra y Armonización — Luna Llena"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Resumen corto</Label>
                  <Input
                    value={form.summary}
                    onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                    placeholder="Frase breve visible en el calendario"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Descripción completa</Label>
                  <textarea
                    rows={4}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                    className="accent-brand-forest"
                  />
                  Destacar en la portada principal
                </label>
              </div>
              <div className="sm:col-span-5">
                <ImageUploadField
                  label="Portada (opcional)"
                  category="ceremonies"
                  shape="landscape"
                  value={form.coverImageUrl}
                  onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
                  helperText="Opcional. Si no cargas una imagen propia, se mostrará por defecto la imagen de la Maloca vinculada."
                />
              </div>
            </div>
          )}

          {/* SECCIÓN 2: MALOCA Y FECHAS */}
          {modalSection === 'schedule' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-brand-forest/20 bg-brand-sand/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="flex items-center gap-1.5 text-brand-forest">
                    <Home className="h-4 w-4 text-brand-earth" />
                    Seleccionar Maloca (autocompleta lugar y capacidad)
                  </Label>
                  <Link
                    href="/admin/malocas"
                    className="text-xs font-medium text-brand-earth hover:underline"
                  >
                    + Crear o gestionar Malocas
                  </Link>
                </div>
                <div className="mt-2">
                  <SearchableSelect
                    value={form.malocaId}
                    onChange={handleSelectMaloca}
                    placeholder="Ubicación personalizada (sin Maloca vinculada)"
                    searchPlaceholder="Buscar Maloca por nombre o ciudad..."
                    options={[
                      { value: '', label: 'Ubicación personalizada (sin Maloca vinculada)' },
                      ...(inactiveLinkedMaloca
                        ? [
                            {
                              value: inactiveLinkedMaloca.id,
                              label: `${inactiveLinkedMaloca.name} (Inactiva)`,
                              description: `${inactiveLinkedMaloca.location} · Cap. ${inactiveLinkedMaloca.maxCapacity} · Solo lectura en esta ceremonia`,
                            },
                          ]
                        : []),
                      ...malocas.map((m) => ({
                        value: m.id,
                        label: m.name,
                        description: `${m.location} · Cap. ${m.maxCapacity}`,
                      })),
                    ]}
                  />
                </div>
                {selectedMaloca && (
                  <div className="mt-2.5 flex items-center gap-3 rounded-md bg-white p-2 text-xs">
                    {resolveMediaUrl(selectedMaloca.coverImageUrl) && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={resolveMediaUrl(selectedMaloca.coverImageUrl)!}
                        alt={selectedMaloca.name}
                        className="h-11 w-14 shrink-0 rounded object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-brand-forest">
                        {selectedMaloca.name}
                        {selectedMalocaIsInactive && (
                          <span className="ml-1.5 rounded bg-brand-sand px-1.5 py-0.5 text-[10px] font-medium text-brand-ink/70">
                            Inactiva
                          </span>
                        )}
                      </p>
                      <p className="flex items-center gap-1 truncate text-brand-ink/65">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {selectedMaloca.location} · Capacidad sugerida {selectedMaloca.maxCapacity}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Ubicación visible</Label>
                  <Input
                    value={form.location}
                    onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label>Capacidad máx.</Label>
                    <Input
                      type="number"
                      min={1}
                      value={form.maxCapacity}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, maxCapacity: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Duración (h)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={form.durationHours}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, durationHours: Number(e.target.value) }))
                      }
                    />
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Inicio de la ceremonia</Label>
                  <Input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm((f) => ({ ...f, startAt: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Finalización</Label>
                  <Input
                    type="datetime-local"
                    value={form.endAt}
                    onChange={(e) => setForm((f) => ({ ...f, endAt: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Apertura de inscripciones</Label>
                  <Input
                    type="datetime-local"
                    value={form.bookingOpenAt}
                    onChange={(e) => setForm((f) => ({ ...f, bookingOpenAt: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Cierre de inscripciones</Label>
                  <Input
                    type="datetime-local"
                    value={form.bookingCloseAt}
                    onChange={(e) => setForm((f) => ({ ...f, bookingCloseAt: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN 3: APORTE Y SERVICIOS */}
          {modalSection === 'pricing' && (
            <div className="space-y-3">
              <div className="grid gap-3 rounded-lg border border-brand-forest/15 bg-brand-sand/30 p-3 sm:grid-cols-12 sm:items-end">
                <div className="space-y-1 sm:col-span-4">
                  <Label>Aporte base (COP)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.price}
                    onChange={(e) => setForm((f) => ({ ...f, price: Number(e.target.value) }))}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-8">
                  <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
                    <input
                      type="checkbox"
                      checked={form.allowPartialPayment}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, allowPartialPayment: e.target.checked }))
                      }
                      className="accent-brand-forest"
                    />
                    Permitir anticipo parcial
                  </label>
                  {form.allowPartialPayment && (
                    <div className="flex items-center gap-2">
                      <Label className="text-xs">Mín. (%):</Label>
                      <Input
                        type="number"
                        min={10}
                        max={100}
                        className="h-8 w-20"
                        value={form.minDepositPercent}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, minDepositPercent: Number(e.target.value) }))
                        }
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5 rounded-lg border border-brand-forest/20 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-brand-forest">
                    Servicios de esta ceremonia ({form.services.length})
                  </p>
                  <Button type="button" size="sm" variant="outline" onClick={addCustomService}>
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    Personalizado
                  </Button>
                </div>

                {activeCatalogItems.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeCatalogItems.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => addServiceFromCatalog(cat)}
                        className="rounded-full border border-brand-forest/20 bg-brand-sand/50 px-2.5 py-1 text-[11px] text-brand-forest hover:bg-brand-forest hover:text-white"
                      >
                        + {cat.name}
                        {cat.defaultPrice > 0
                          ? ` (${formatCurrencyCOP(cat.defaultPrice)})`
                          : ' (Incluido)'}
                      </button>
                    ))}
                  </div>
                )}

                {form.services.length > 0 && (
                  <div className="max-h-52 space-y-2 overflow-y-auto pr-1 pt-1">
                    {form.services.map((srv, idx) => (
                      <div
                        key={srv.id ?? `draft-${idx}`}
                        className="space-y-2 rounded-md border border-brand-forest/15 bg-brand-cream/40 p-2.5 text-xs"
                      >
                        <div className="grid gap-2 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <Input
                              className="h-8 text-xs"
                              value={srv.name}
                              onChange={(e) => updateServiceDraft(idx, { name: e.target.value })}
                              placeholder="Nombre del servicio"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <select
                              value={srv.category}
                              onChange={(e) =>
                                updateServiceDraft(idx, {
                                  category: e.target.value as CeremonyServiceCategory,
                                })
                              }
                              className="h-8 w-full rounded-md border border-brand-forest/20 bg-white px-2 text-xs"
                            >
                              {CEREMONY_SERVICE_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {CEREMONY_SERVICE_CATEGORY_LABELS[cat]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <Input
                              type="number"
                              className="h-8 text-xs"
                              disabled={srv.isIncluded}
                              value={srv.isIncluded ? 0 : srv.price}
                              onChange={(e) =>
                                updateServiceDraft(idx, { price: Number(e.target.value) })
                              }
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <Input
                              type="number"
                              className="h-8 text-xs"
                              placeholder="Cupo"
                              value={srv.maxCapacity}
                              onChange={(e) =>
                                updateServiceDraft(idx, { maxCapacity: e.target.value })
                              }
                            />
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-4">
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={srv.isIncluded}
                                onChange={(e) =>
                                  updateServiceDraft(idx, {
                                    isIncluded: e.target.checked,
                                    price: e.target.checked ? 0 : srv.price,
                                  })
                                }
                                className="accent-brand-forest"
                              />
                              Incluido ($0)
                            </label>
                            {!srv.isIncluded && (
                              <label className="flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={srv.isRequired}
                                  onChange={(e) =>
                                    updateServiceDraft(idx, { isRequired: e.target.checked })
                                  }
                                  className="accent-brand-forest"
                                />
                                Obligatorio
                              </label>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeServiceDraft(idx)}
                            className="text-xs font-medium text-red-700 hover:underline"
                          >
                            Quitar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 4: GUÍAS Y PREPARACIÓN */}
          {modalSection === 'guides' && (
            <div className="space-y-3">
              {taitas.length > 0 && (
                <div className="space-y-1.5">
                  <Label>Taitas asignados ({form.taitaIds.length})</Label>
                  <div className="grid max-h-28 gap-2 overflow-y-auto sm:grid-cols-2">
                    {taitas.map((t) => (
                      <label
                        key={t.id}
                        className="flex items-center gap-2 rounded-md border border-brand-forest/15 bg-white px-3 py-2 text-xs font-medium"
                      >
                        <input
                          type="checkbox"
                          checked={form.taitaIds.includes(t.id)}
                          onChange={() =>
                            setForm((f) => ({
                              ...f,
                              taitaIds: f.taitaIds.includes(t.id)
                                ? f.taitaIds.filter((id) => id !== t.id)
                                : [...f.taitaIds, t.id],
                            }))
                          }
                          className="accent-brand-forest"
                        />
                        <span>{t.publicName}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-brand-forest/15 bg-brand-sand/30 px-3 py-2 text-xs text-brand-ink/75">
                <span>
                  Los ítems predeterminados provienen de la configuración global; aquí puedes
                  quitar, editar o agregar puntos solo para esta ceremonia.
                </span>
                <Link
                  href="/admin/configuracion?tab=ceremonies"
                  className="shrink-0 font-semibold text-brand-forest hover:underline"
                >
                  Configurar catálogo global →
                </Link>
              </div>

              <CeremonyGuidanceField
                label="Guía de preparación"
                helperText="Dieta previa, vestimenta y elementos a llevar."
                placeholder="Agregar recomendación personalizada para esta ceremonia..."
                items={form.preparationItems}
                presets={guidanceCatalog.preparation}
                onChange={(preparationItems) => setForm((f) => ({ ...f, preparationItems }))}
              />

              <CeremonyGuidanceField
                label="Requisitos"
                helperText="Condiciones previas requeridas para participar."
                placeholder="Agregar requisito personalizado para esta ceremonia..."
                items={form.requirementItems}
                presets={guidanceCatalog.requirements}
                onChange={(requirementItems) => setForm((f) => ({ ...f, requirementItems }))}
              />

              <CeremonyGuidanceField
                label="Condiciones / Normas"
                helperText="Normas de convivencia, confirmación y cancelación."
                placeholder="Agregar condición o norma personalizada para esta ceremonia..."
                items={form.conditionItems}
                presets={guidanceCatalog.conditions}
                onChange={(conditionItems) => setForm((f) => ({ ...f, conditionItems }))}
              />
            </div>
          )}

          {/* Barra inferior fija de navegación entre secciones */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <div className="flex items-center gap-2">
              {currentSectionIdx > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalSection(MODAL_SECTIONS[currentSectionIdx - 1].id)}
                >
                  ← Anterior
                </Button>
              )}
              {currentSectionIdx < MODAL_SECTIONS.length - 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalSection(MODAL_SECTIONS[currentSectionIdx + 1].id)}
                >
                  Siguiente →
                </Button>
              )}
              <Button disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
                {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar ceremonia
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default function AdminCeremoniesPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[PERMISSIONS.CEREMONIES_READ, PERMISSIONS.CEREMONIES_READ_ASSIGNED]}
    >
      <AdminCeremoniesContent />
    </AuthGuard>
  );
}
