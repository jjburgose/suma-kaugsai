'use client';

import {
  PERMISSIONS,
  type CleansingCategory,
  type CleansingModality,
  type CleansingPricingMode,
  type CleansingRequestItem,
  type CleansingRequestStatus,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Flame,
  HeartHandshake,
  Loader2,
  Lock,
  Mail,
  MessageSquareLock,
  Phone,
  Plus,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  cleansingsApi,
  type TaitaCleansingConfigItem,
} from '@/features/spiritual-cleansings/services/cleansings-api';
import { formatHumanDate, formatHumanDateTime } from '@/lib/date-format';
import { ApiClientError } from '@/services/api-client';

type Tab = 'solicitudes' | 'servicios' | 'taitas';

function AdminCleansingsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const canManageServices = hasPermission(PERMISSIONS.CLEANSINGS_SERVICES_MANAGE);
  const canWriteNotes = hasPermission(PERMISSIONS.CLEANSINGS_NOTES_OWN);

  const [tab, setTab] = useState<Tab>('solicitudes');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [managingRequest, setManagingRequest] = useState<CleansingRequestItem | null>(null);
  const [manageTab, setManageTab] = useState<'agenda' | 'aporte'>('agenda');
  const [statusForm, setStatusForm] = useState({
    status: 'agendada' as CleansingRequestStatus,
    scheduledAt: '',
    quotedAmount: '',
    adminNotes: '',
  });
  const [notesRequest, setNotesRequest] = useState<CleansingRequestItem | null>(null);
  const [newNoteText, setNewNoteText] = useState('');
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [serviceModalTab, setServiceModalTab] = useState<'info' | 'tarifa'>('info');
  const [serviceForm, setServiceForm] = useState({
    name: '',
    category: 'individual' as CleansingCategory,
    description: '',
    preparationNotes: '',
    durationMinutes: 60,
    modality: 'presencial_maloca' as CleansingModality,
    pricingMode: 'por_definir' as CleansingPricingMode,
    price: 0,
  });

  const requestsQuery = useQuery({
    queryKey: ['admin', 'cleansings', 'requests'],
    queryFn: () => cleansingsApi.listAdminOrTaitaRequests(),
  });

  const servicesQuery = useQuery({
    queryKey: ['admin', 'cleansings', 'services'],
    queryFn: () => cleansingsApi.listAdminServices(),
    enabled: canManageServices,
  });

  const taitasQuery = useQuery({
    queryKey: ['admin', 'cleansings', 'taitas'],
    queryFn: () => cleansingsApi.listTaitasConfig(),
    enabled: canManageServices,
  });

  const notesQuery = useQuery({
    queryKey: ['admin', 'cleansings', 'notes', notesRequest?.id],
    queryFn: () => cleansingsApi.listNotes(notesRequest!.id),
    enabled: Boolean(notesRequest?.id),
  });

  const updateStatusMutation = useMutation({
    mutationFn: () =>
      cleansingsApi.updateRequestStatus(managingRequest!.id, {
        status: statusForm.status,
        scheduledAt: statusForm.scheduledAt ? new Date(statusForm.scheduledAt).toISOString() : null,
        quotedAmount: statusForm.quotedAmount ? Number(statusForm.quotedAmount) : undefined,
        adminNotes: statusForm.adminNotes,
      }),
    onSuccess: () => {
      setManagingRequest(null);
      setFeedback({ type: 'success', message: 'Solicitud actualizada y Cliente notificado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cleansings', 'requests'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: () => cleansingsApi.addNote(notesRequest!.id, { note: newNoteText }),
    onSuccess: () => {
      setNewNoteText('');
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'cleansings', 'notes', notesRequest?.id],
      });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const createServiceMutation = useMutation({
    mutationFn: () =>
      cleansingsApi.createService({
        ...serviceForm,
        durationMinutes: Number(serviceForm.durationMinutes) || 60,
        price: Number(serviceForm.price) || 0,
        currency: 'COP',
        isActive: true,
        isPublic: true,
        sortOrder: 0,
      }),
    onSuccess: () => {
      setServiceModalOpen(false);
      setFeedback({ type: 'success', message: 'Servicio de limpia espiritual creado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cleansings', 'services'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const toggleTaitaMutation = useMutation({
    mutationFn: (taita: TaitaCleansingConfigItem) =>
      cleansingsApi.updateTaitaProfile(taita.id, {
        offersSpiritualCleansings: !taita.offersSpiritualCleansings,
        cleansingSummary: taita.cleansingSummary ?? '',
        cleansingModalities: taita.cleansingModalities,
        cleansingPreparation: taita.cleansingPreparation ?? '',
      }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Disponibilidad de limpias del Taita actualizada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cleansings', 'taitas'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openManage(req: CleansingRequestItem) {
    setManagingRequest(req);
    setManageTab('agenda');
    setStatusForm({
      status: req.status,
      scheduledAt: req.scheduledAt ? new Date(req.scheduledAt).toISOString().slice(0, 16) : '',
      quotedAmount: req.quotedAmount > 0 ? String(req.quotedAmount) : '',
      adminNotes: req.adminNotes ?? '',
    });
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-semibold text-brand-forest">
              Limpias Espirituales
            </h1>
            <p className="text-sm text-brand-ink/70">
              Gestión confidencial de solicitudes asignadas por Taita, catálogo de servicios y
              disponibilidad.
            </p>
          </div>
          {tab === 'servicios' && canManageServices && (
            <Button
              onClick={() => {
                setServiceModalTab('info');
                setServiceModalOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Nuevo tipo de limpia
            </Button>
          )}
        </div>

        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-3">
          <Button
            variant={tab === 'solicitudes' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('solicitudes')}
          >
            <Flame className="mr-1.5 h-4 w-4" />
            Solicitudes ({requestsQuery.data?.length ?? 0})
          </Button>
          {canManageServices && (
            <>
              <Button
                variant={tab === 'servicios' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTab('servicios')}
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Catálogo ({servicesQuery.data?.length ?? 0})
              </Button>
              <Button
                variant={tab === 'taitas' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setTab('taitas')}
              >
                <HeartHandshake className="mr-1.5 h-4 w-4" />
                Taitas habilitados ({taitasQuery.data?.length ?? 0})
              </Button>
            </>
          )}
        </div>

        {tab === 'solicitudes' && (
          <div className="space-y-4">
            {requestsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" /> Cargando solicitudes cifradas...
              </div>
            ) : (requestsQuery.data?.length ?? 0) === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-brand-ink/70">
                  No hay solicitudes de limpiezas espirituales registradas aún.
                </CardContent>
              </Card>
            ) : (
              requestsQuery.data?.map((req) => (
                <Card key={req.id}>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand-earth">
                          {req.code}
                        </span>
                        <Badge
                          variant={
                            req.status === 'realizada' || req.status === 'confirmada'
                              ? 'success'
                              : req.status === 'cancelada'
                                ? 'danger'
                                : 'ochre'
                          }
                        >
                          {req.status}
                        </Badge>
                      </div>
                      <CardTitle className="mt-1 text-lg text-brand-forest">
                        {req.serviceName}
                      </CardTitle>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-brand-ink/80">
                        <span>
                          Cliente: <strong className="text-brand-forest">{req.clientName}</strong>
                        </span>
                        {req.clientPhone && (
                          <a
                            href={`tel:${req.clientPhone}`}
                            className="inline-flex items-center gap-1 font-semibold text-brand-forest hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5 text-brand-earth" />
                            {req.clientPhone}
                          </a>
                        )}
                        <a
                          href={`mailto:${req.clientEmail}`}
                          className="inline-flex items-center gap-1 text-brand-ink/80 hover:underline"
                        >
                          <Mail className="h-3.5 w-3.5 text-brand-earth" />
                          {req.clientEmail}
                        </a>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => openManage(req)}>
                        <Calendar className="mr-1.5 h-3.5 w-3.5" />
                        Agendar / Estado
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setNotesRequest(req)}>
                        <MessageSquareLock className="mr-1.5 h-3.5 w-3.5" />
                        Notas ({req.notesCount ?? 0})
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs text-brand-ink/80">
                    {/* Bloque destacado del Taita asignado y sus datos de contacto */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-ochre/35 bg-brand-sand/45 px-3.5 py-2.5">
                      <div className="flex items-center gap-2">
                        <Flame className="h-4 w-4 shrink-0 text-brand-earth" />
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-earth">
                            Taita asignado
                          </p>
                          <p className="font-serif text-base font-semibold text-brand-forest">
                            {/^\s*taita\b/i.test(req.taitaName)
                              ? req.taitaName
                              : `Taita ${req.taitaName}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        {req.taitaPhone && (
                          <a
                            href={`tel:${req.taitaPhone}`}
                            className="inline-flex items-center gap-1.5 font-semibold text-brand-forest hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5 text-brand-earth" />
                            {req.taitaPhone}
                          </a>
                        )}
                        {req.taitaEmail && (
                          <a
                            href={`mailto:${req.taitaEmail}`}
                            className="inline-flex items-center gap-1.5 font-medium text-brand-ink hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5 text-brand-earth" />
                            {req.taitaEmail}
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4">
                      <span>
                        Fecha preferida: <strong>{formatHumanDate(req.preferredDate)}</strong> (
                        {req.preferredTimeSlot})
                      </span>
                      {req.scheduledAt && (
                        <span>
                          Cita agendada: <strong>{formatHumanDateTime(req.scheduledAt)}</strong>
                        </span>
                      )}
                      {req.quotedAmount > 0 && (
                        <span>
                          Aporte acordado: <strong>{formatCurrencyCOP(req.quotedAmount)}</strong>
                        </span>
                      )}
                    </div>
                    {req.intention && (
                      <div className="rounded-xl border border-brand-forest/15 bg-brand-cream/60 p-3">
                        <p className="mb-1 flex items-center gap-1 font-semibold text-brand-forest">
                          <Lock className="h-3.5 w-3.5 text-brand-earth" />
                          Intención confidencial (descifrada):
                        </p>
                        <p className="whitespace-pre-line">{req.intention}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'servicios' && (
          <div className="grid gap-4 md:grid-cols-2">
            {servicesQuery.data?.map((s) => (
              <Card key={s.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-lg text-brand-forest">{s.name}</CardTitle>
                    <Badge variant={s.isActive ? 'success' : 'muted'}>
                      {s.pricingMode === 'tarifa_fija' ? formatCurrencyCOP(s.price) : s.pricingMode}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs text-brand-ink/75">
                  <p>{s.description}</p>
                  <p className="text-brand-earth">
                    Duración: {s.durationMinutes} min · Modalidad: {s.modality}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {tab === 'taitas' && (
          <div className="grid gap-4 md:grid-cols-2">
            {taitasQuery.data?.map((t) => (
              <Card key={t.id}>
                <CardContent className="flex items-center justify-between gap-4 py-4">
                  <div>
                    <p className="font-serif text-lg font-semibold text-brand-forest">
                      {t.publicName}
                    </p>
                    <p className="text-xs text-brand-ink/65">
                      {t.offersSpiritualCleansings
                        ? 'Habilitado para recibir solicitudes de limpias'
                        : 'No habilitado actualmente para limpias'}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={t.offersSpiritualCleansings ? 'outline' : 'default'}
                    onClick={() => toggleTaitaMutation.mutate(t)}
                  >
                    {t.offersSpiritualCleansings ? 'Deshabilitar' : 'Habilitar'}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Modal Agendar / Estado (Organizado por pestañas) */}
      <Modal
        open={Boolean(managingRequest)}
        onClose={() => setManagingRequest(null)}
        title={`Gestionar solicitud ${managingRequest?.code ?? ''}`}
        maxWidthClassName="max-w-2xl"
      >
        <form
          className="space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            updateStatusMutation.mutate();
          }}
        >
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['agenda', '1. Estado y Agenda'],
                ['aporte', '2. Aporte y Observaciones'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setManageTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  manageTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {manageTab === 'agenda' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <Label>Estado</Label>
                <select
                  className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  value={statusForm.status}
                  onChange={(e) =>
                    setStatusForm((f) => ({
                      ...f,
                      status: e.target.value as CleansingRequestStatus,
                    }))
                  }
                >
                  <option value="solicitada">Solicitada</option>
                  <option value="en_valoracion">En valoración</option>
                  <option value="agendada">Agendada</option>
                  <option value="pendiente_pago">Pendiente de pago / aporte</option>
                  <option value="confirmada">Confirmada</option>
                  <option value="reprogramada">Reprogramada</option>
                  <option value="realizada">Realizada</option>
                  <option value="cancelada">Cancelada</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Fecha y hora confirmada</Label>
                <Input
                  type="datetime-local"
                  value={statusForm.scheduledAt}
                  onChange={(e) => setStatusForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                />
              </div>
            </div>
          )}

          {manageTab === 'aporte' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <Label>Aporte acordado (COP, opcional)</Label>
                <Input
                  type="number"
                  min={0}
                  value={statusForm.quotedAmount}
                  onChange={(e) => setStatusForm((f) => ({ ...f, quotedAmount: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Observaciones logísticas</Label>
                <textarea
                  rows={4}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={statusForm.adminNotes}
                  onChange={(e) => setStatusForm((f) => ({ ...f, adminNotes: e.target.value }))}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button type="button" variant="outline" onClick={() => setManagingRequest(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={updateStatusMutation.isPending}>
              Guardar cambios
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Notas Privadas Cifradas del Taita */}
      <Modal
        open={Boolean(notesRequest)}
        onClose={() => setNotesRequest(null)}
        title={`Notas privadas cifradas · ${notesRequest?.code ?? ''}`}
      >
        <div className="space-y-4">
          {notesQuery.isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (notesQuery.data?.length ?? 0) === 0 ? (
            <p className="text-xs text-brand-ink/70">Sin notas privadas registradas aún.</p>
          ) : (
            <div className="space-y-2">
              {notesQuery.data?.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-brand-forest/15 bg-brand-cream/50 p-3 text-xs"
                >
                  <p className="font-semibold text-brand-forest">
                    {n.taitaName} · {new Date(n.createdAt).toLocaleString('es-CO')}
                  </p>
                  <p className="mt-1 whitespace-pre-line">{n.note}</p>
                </div>
              ))}
            </div>
          )}

          {canWriteNotes && (
            <form
              className="space-y-2 border-t border-brand-forest/15 pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newNoteText.trim()) return;
                addNoteMutation.mutate();
              }}
            >
              <Label>Agregar nota confidencial (AES-256-GCM)</Label>
              <textarea
                rows={3}
                className="w-full rounded-lg border border-brand-forest/20 bg-white p-2 text-sm"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={addNoteMutation.isPending}>
                Guardar nota cifrada
              </Button>
            </form>
          )}
        </div>
      </Modal>

      {/* Modal Crear Servicio (Organizado por pestañas) */}
      <Modal
        open={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title="Nuevo Tipo de Limpia Espiritual"
        maxWidthClassName="max-w-2xl"
      >
        <form
          className="space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            createServiceMutation.mutate();
          }}
        >
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['info', '1. Información y Modalidad'],
                ['tarifa', '2. Preparación y Tarifa'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setServiceModalTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  serviceModalTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {serviceModalTab === 'info' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <Label>Nombre *</Label>
                <Input
                  required
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Categoría</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={serviceForm.category}
                    onChange={(e) =>
                      setServiceForm((f) => ({
                        ...f,
                        category: e.target.value as CleansingCategory,
                      }))
                    }
                  >
                    <option value="individual">Individual</option>
                    <option value="pareja_familia">Pareja / Familia</option>
                    <option value="espacio_hogar">Hogar / Espacio</option>
                    <option value="distancia">A distancia</option>
                    <option value="otro">Otro</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Modalidad</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={serviceForm.modality}
                    onChange={(e) =>
                      setServiceForm((f) => ({
                        ...f,
                        modality: e.target.value as CleansingModality,
                      }))
                    }
                  >
                    <option value="presencial_maloca">Presencial en Maloca</option>
                    <option value="domicilio">Domicilio</option>
                    <option value="virtual">Virtual</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Duración (min)</Label>
                  <Input
                    type="number"
                    min={15}
                    value={serviceForm.durationMinutes}
                    onChange={(e) =>
                      setServiceForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Descripción *</Label>
                <textarea
                  required
                  rows={4}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
            </div>
          )}

          {serviceModalTab === 'tarifa' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <Label>Preparación recomendada</Label>
                <textarea
                  rows={3}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={serviceForm.preparationNotes}
                  onChange={(e) =>
                    setServiceForm((f) => ({ ...f, preparationNotes: e.target.value }))
                  }
                  placeholder="Indicaciones previas para el Cliente..."
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Esquema de tarifa</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={serviceForm.pricingMode}
                    onChange={(e) =>
                      setServiceForm((f) => ({
                        ...f,
                        pricingMode: e.target.value as CleansingPricingMode,
                      }))
                    }
                  >
                    <option value="por_definir">Por definir con el Taita</option>
                    <option value="aporte_voluntario">Aporte voluntario</option>
                    <option value="tarifa_fija">Tarifa fija</option>
                  </select>
                </div>
                {serviceForm.pricingMode === 'tarifa_fija' && (
                  <div className="space-y-1">
                    <Label>Valor COP</Label>
                    <Input
                      type="number"
                      min={0}
                      value={serviceForm.price}
                      onChange={(e) =>
                        setServiceForm((f) => ({ ...f, price: Number(e.target.value) }))
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button type="button" variant="outline" onClick={() => setServiceModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createServiceMutation.isPending}>
              Guardar servicio
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export default function AdminCleansingsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CLEANSINGS_READ_ALL,
        PERMISSIONS.CLEANSINGS_MANAGE_ALL,
        PERMISSIONS.CLEANSINGS_SERVICES_MANAGE,
        PERMISSIONS.CLEANSINGS_READ_ASSIGNED,
      ]}
    >
      <AdminCleansingsContent />
    </AuthGuard>
  );
}
