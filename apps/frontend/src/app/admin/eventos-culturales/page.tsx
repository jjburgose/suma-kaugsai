'use client';

import {
  PERMISSIONS,
  type ApprovalStatus,
  type CulturalEventAdminItem,
  type CulturalEventModality,
  type CulturalEventRegistrationItem,
  type CulturalEventRegistrationMode,
  type CulturalEventRegistrationStatus,
  type CulturalEventStatus,
  type CulturalOrganizerItem,
} from '@suma-kaugsai/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  Ban,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Loader2,
  Mail,
  Music,
  Phone,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Users,
  XCircle,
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
import { QrCameraScanner, QrShareModal } from '@/components/ui/qr-code-card';
import { TableExportButton, TablePagination } from '@/components/ui/table-pagination';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import { culturalEventsApi } from '@/features/cultural-events/services/cultural-events-api';
import { useClientPagination } from '@/hooks/use-table-tools';
import { formatHumanDateTime } from '@/lib/date-format';
import type { ExcelColumn } from '@/lib/excel-export';
import { ApiClientError } from '@/services/api-client';

type Tab = 'eventos' | 'organizadores' | 'categorias';
type EventLifecycleTab = 'activos' | 'finalizados';

const REGISTRATION_STATUS_LABELS: Record<CulturalEventRegistrationStatus, string> = {
  confirmada: 'Confirmada',
  asistio: 'Asistió',
  pendiente_pago: 'Pendiente pago',
  lista_espera: 'Lista de espera',
  cancelada: 'Cancelada',
};

const REGISTRATION_STATUS_VARIANTS: Record<
  CulturalEventRegistrationStatus,
  'default' | 'earth' | 'ochre' | 'success' | 'danger' | 'muted'
> = {
  confirmada: 'default',
  asistio: 'success',
  pendiente_pago: 'ochre',
  lista_espera: 'muted',
  cancelada: 'danger',
};

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isEventFinished(ev: CulturalEventAdminItem): boolean {
  if (ev.status === 'completado' || ev.status === 'cancelado' || ev.status === 'cerrado') {
    return true;
  }
  return new Date(ev.endAt).getTime() < Date.now();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printAttendeesList(
  event: CulturalEventAdminItem,
  registrations: CulturalEventRegistrationItem[],
) {
  const win = window.open('', '_blank', 'width=980,height=860');
  if (!win) return;

  const activeRegs = registrations.filter((r) => r.status !== 'cancelada');
  const totalSpots = activeRegs.reduce((acc, r) => acc + r.attendeesCount, 0);
  const attendedSpots = registrations
    .filter((r) => r.status === 'asistio')
    .reduce((acc, r) => acc + r.attendeesCount, 0);
  const confirmedSpots = registrations
    .filter((r) => r.status === 'confirmada')
    .reduce((acc, r) => acc + r.attendeesCount, 0);
  const cancelledSpots = registrations
    .filter((r) => r.status === 'cancelada')
    .reduce((acc, r) => acc + r.attendeesCount, 0);

  const rowsHtml = registrations
    .map(
      (r, idx) => `
      <tr class="${r.status === 'cancelada' ? 'cancelled' : ''}">
        <td class="num">${idx + 1}</td>
        <td class="mono">${escapeHtml(r.code)}</td>
        <td>
          <strong>${escapeHtml(r.guestFullName)}</strong>
          ${r.notes ? `<div class="note">Nota: ${escapeHtml(r.notes)}</div>` : ''}
        </td>
        <td class="contact">
          <div><strong>Cel:</strong> ${escapeHtml(r.guestPhone || 'Sin teléfono')}</div>
          <div><strong>Correo:</strong> ${escapeHtml(r.guestEmail)}</div>
        </td>
        <td class="center">${r.attendeesCount}</td>
        <td class="center"><span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(REGISTRATION_STATUS_LABELS[r.status] ?? r.status)}</span></td>
        <td class="check-col">${r.status === 'asistio' ? '✓' : '☐'}</td>
      </tr>`,
    )
    .join('');

  win.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Listado de Asistentes — ${escapeHtml(event.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; color: #1f2937; margin: 0; padding: 24px; background: #fff; }
    .header { border-bottom: 3px solid #1f4037; padding-bottom: 14px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .brand { font-size: 11px; font-weight: 700; letter-spacing: 0.16em; color: #8c5e3c; text-transform: uppercase; }
    h1 { margin: 4px 0 6px; font-family: Georgia, serif; font-size: 22px; color: #1f4037; }
    .meta { font-size: 12px; color: #4b5563; line-height: 1.5; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
    .kpi { border: 1px solid #d1d5db; border-radius: 10px; padding: 10px 12px; background: #f8f5ef; }
    .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #8c5e3c; font-weight: 700; }
    .kpi-val { font-size: 18px; font-weight: 800; color: #1f4037; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { background: #1f4037; color: #fff; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    td { border-bottom: 1px solid #e5e7eb; padding: 8px 10px; vertical-align: top; }
    tr.cancelled { opacity: 0.55; text-decoration: line-through; background: #fef2f2; }
    .num { width: 28px; color: #6b7280; }
    .mono { font-family: Consolas, monospace; font-size: 11px; white-space: nowrap; }
    .contact { font-size: 12px; line-height: 1.45; }
    .note { font-size: 11px; color: #6b7280; margin-top: 2px; }
    .center { text-align: center; }
    .check-col { text-align: center; font-size: 16px; width: 64px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10px; font-weight: 700; }
    .badge-asistio { background: #dcfce7; color: #166534; }
    .badge-confirmada { background: #e0f2fe; color: #075985; }
    .badge-pendiente_pago { background: #fef3c7; color: #92400e; }
    .badge-cancelada { background: #fee2e2; color: #991b1b; }
    .badge-lista_espera { background: #f3f4f6; color: #374151; }
    .footer { margin-top: 18px; font-size: 11px; color: #6b7280; display: flex; justify-content: space-between; border-top: 1px solid #e5e7eb; padding-top: 10px; }
    @media print { body { padding: 8px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Suma Kaugsai · Listado Oficial de Asistentes</div>
      <h1>${escapeHtml(event.title)}</h1>
      <div class="meta">
        <strong>Fecha:</strong> ${escapeHtml(formatHumanDateTime(event.startAt))} — ${escapeHtml(formatHumanDateTime(event.endAt))}<br />
        <strong>Lugar:</strong> ${escapeHtml(event.locationName)} (${escapeHtml(event.city)}) · <strong>Organiza:</strong> ${escapeHtml(event.organizerName)}
      </div>
    </div>
    <div class="meta" style="text-align:right;">
      Impreso el:<br />
      <strong>${escapeHtml(formatHumanDateTime(new Date().toISOString()))}</strong>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Cupos inscritos</div><div class="kpi-val">${totalSpots}${event.maxCapacity ? ` / ${event.maxCapacity}` : ''}</div></div>
    <div class="kpi"><div class="kpi-label">Confirmados</div><div class="kpi-val">${confirmedSpots}</div></div>
    <div class="kpi"><div class="kpi-label">Asistieron</div><div class="kpi-val">${attendedSpots}</div></div>
    <div class="kpi"><div class="kpi-label">Cancelados</div><div class="kpi-val">${cancelledSpots}</div></div>
  </div>

  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Código</th>
        <th>Asistente</th>
        <th>Celular y Correo</th>
        <th class="center">Cupos</th>
        <th class="center">Estado</th>
        <th class="center">Ingreso</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" class="center">Sin registros para mostrar.</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <span>Suma Kaugsai — Agenda Cultural Viva</span>
    <span>Total registros en hoja: ${registrations.length}</span>
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

function AdminCulturalEventsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const isGlobalApprover = hasPermission(PERMISSIONS.CULTURAL_EVENTS_APPROVE);
  const canManageCategories = hasPermission(PERMISSIONS.CULTURAL_EVENTS_CATEGORIES_MANAGE);
  const canManageOrganizers = hasPermission(PERMISSIONS.CULTURAL_EVENTS_ORGANIZERS_MANAGE);

  const [tab, setTab] = useState<Tab>('eventos');
  const [eventLifecycleTab, setEventLifecycleTab] = useState<EventLifecycleTab>('activos');
  const [eventSearch, setEventSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // Modales
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventModalTab, setEventModalTab] = useState<'info' | 'lugar' | 'inscripcion' | 'media'>(
    'info',
  );
  const [editingEvent, setEditingEvent] = useState<CulturalEventAdminItem | null>(null);
  const [registrationsEvent, setRegistrationsEvent] = useState<CulturalEventAdminItem | null>(null);
  const [qrEvent, setQrEvent] = useState<CulturalEventAdminItem | null>(null);
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [governanceOrg, setGovernanceOrg] = useState<CulturalOrganizerItem | null>(null);
  const [govModalTab, setGovModalTab] = useState<'aprobacion' | 'servicios'>('aprobacion');
  const [catModalOpen, setCatModalOpen] = useState(false);

  // Filtros y check-in QR dentro del modal de asistentes
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [attendeeStatusFilter, setAttendeeStatusFilter] = useState<string>('todos');
  const [qrCheckInInput, setQrCheckInInput] = useState('');
  const [showCameraScanner, setShowCameraScanner] = useState(false);
  const [checkInFeedback, setCheckInFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  // Formulario Evento
  const [evForm, setEvForm] = useState({
    organizerId: '',
    categoryId: '',
    title: '',
    summary: '',
    description: '',
    coverImageUrl: '',
    modality: 'presencial' as CulturalEventModality,
    city: '',
    department: '',
    locationName: '',
    addressDetails: '',
    startAt: '',
    endAt: '',
    isFree: true,
    price: 0,
    maxCapacity: '',
    registrationMode: 'abierta_sin_registro' as CulturalEventRegistrationMode,
    requirements: '',
    status: 'publicado' as CulturalEventStatus,
    isFeatured: false,
  });

  // Formulario Organizador
  const [orgForm, setOrgForm] = useState({
    name: '',
    city: '',
    department: '',
    culturalFocus: '',
    shortDesc: '',
    contactWhatsapp: '',
  });

  // Formulario Gobernanza Organizador
  const [govForm, setGovForm] = useState({
    approvalStatus: 'aprobada' as ApprovalStatus,
    approvalNotes: '',
    useGlobalCommission: true,
    commissionPercent: '',
    publicationFeeOverride: '',
    showBrandPublicly: false,
    showContactPublicly: false,
    showSocialLinksPublicly: false,
    canUseGuestRegistration: true,
    canCollectOnlinePayments: false,
    canFeatureOnHome: false,
    canExportExcel: true,
  });

  // Formulario Categoría
  const [catForm, setCatForm] = useState({
    name: '',
    description: '',
    sortOrder: 0,
  });

  const eventsQuery = useQuery({
    queryKey: ['admin', 'cultural-events'],
    queryFn: () => culturalEventsApi.listAdminEvents(),
  });

  const organizersQuery = useQuery({
    queryKey: ['admin', 'cultural-organizers'],
    queryFn: () => culturalEventsApi.listOrganizers(),
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'cultural-categories'],
    queryFn: () => culturalEventsApi.listAdminCategories(),
  });

  const registrationsQuery = useQuery({
    queryKey: ['admin', 'cultural-events', 'registrations', registrationsEvent?.id],
    queryFn: () => culturalEventsApi.listEventRegistrations(registrationsEvent!.id),
    enabled: Boolean(registrationsEvent?.id),
  });

  const allEvents = useMemo(() => eventsQuery.data ?? [], [eventsQuery.data]);

  const { activeEvents, finishedEvents, globalStats } = useMemo(() => {
    const active: CulturalEventAdminItem[] = [];
    const finished: CulturalEventAdminItem[] = [];
    let occupiedSpots = 0;
    let confirmedSpots = 0;
    let attendedSpots = 0;
    let cancelledSpots = 0;

    for (const ev of allEvents) {
      if (isEventFinished(ev)) {
        finished.push(ev);
      } else {
        active.push(ev);
      }
      occupiedSpots += ev.occupiedSpots;
      confirmedSpots += ev.confirmedSpots;
      attendedSpots += ev.attendedSpots;
      cancelledSpots += ev.cancelledSpots;
    }

    return {
      activeEvents: active,
      finishedEvents: finished,
      globalStats: {
        activeCount: active.length,
        finishedCount: finished.length,
        occupiedSpots,
        confirmedSpots,
        attendedSpots,
        cancelledSpots,
      },
    };
  }, [allEvents]);

  const filteredEvents = useMemo(() => {
    const source = eventLifecycleTab === 'activos' ? activeEvents : finishedEvents;
    const q = normalizeSearch(eventSearch);
    if (!q) return source;
    return source.filter((ev) => {
      const haystack = normalizeSearch(
        `${ev.title} ${ev.category.name} ${ev.organizerName} ${ev.city} ${ev.locationName} ${ev.modality} ${ev.status} ${ev.approvalStatus}`,
      );
      return haystack.includes(q);
    });
  }, [activeEvents, finishedEvents, eventLifecycleTab, eventSearch]);

  const eventsPagination = useClientPagination(filteredEvents, 10);

  const eventExcelColumns = useMemo<Array<ExcelColumn<CulturalEventAdminItem>>>(
    () => [
      { header: 'Evento', value: (ev) => ev.title, width: 34 },
      { header: 'Categoría', value: (ev) => ev.category.name, width: 26 },
      { header: 'Organizador', value: (ev) => ev.organizerName, width: 24 },
      {
        header: 'Vigencia',
        value: (ev) => (isEventFinished(ev) ? 'Finalizado' : 'Activo'),
        width: 14,
      },
      { header: 'Estado', value: (ev) => ev.status, width: 14 },
      { header: 'Aprobación', value: (ev) => ev.approvalStatus, width: 16 },
      { header: 'Inicio', value: (ev) => formatHumanDateTime(ev.startAt), width: 28 },
      { header: 'Fin', value: (ev) => formatHumanDateTime(ev.endAt), width: 28 },
      { header: 'Modalidad', value: (ev) => ev.modality, width: 14 },
      { header: 'Ciudad', value: (ev) => ev.city, width: 16 },
      { header: 'Lugar', value: (ev) => ev.locationName, width: 24 },
      {
        header: 'Aporte (COP)',
        value: (ev) => (ev.isFree ? 0 : ev.price),
        width: 14,
      },
      {
        header: 'Aforo máx.',
        value: (ev) => (ev.maxCapacity !== null ? ev.maxCapacity : 'Libre'),
        width: 12,
      },
      { header: 'Inscritos', value: (ev) => ev.occupiedSpots, width: 12 },
      { header: 'Confirmados', value: (ev) => ev.confirmedSpots, width: 14 },
      { header: 'Asistieron', value: (ev) => ev.attendedSpots, width: 12 },
      { header: 'Cancelados', value: (ev) => ev.cancelledSpots, width: 12 },
    ],
    [],
  );

  const allRegistrations = useMemo(
    () => registrationsQuery.data ?? [],
    [registrationsQuery.data],
  );

  const attendeeStats = useMemo(() => {
    let totalActive = 0;
    let confirmed = 0;
    let attended = 0;
    let pendingPayment = 0;
    let cancelled = 0;

    for (const r of allRegistrations) {
      if (r.status === 'cancelada') {
        cancelled += r.attendeesCount;
      } else {
        totalActive += r.attendeesCount;
        if (r.status === 'confirmada') confirmed += r.attendeesCount;
        if (r.status === 'asistio') attended += r.attendeesCount;
        if (r.status === 'pendiente_pago') pendingPayment += r.attendeesCount;
      }
    }
    return { totalActive, confirmed, attended, pendingPayment, cancelled };
  }, [allRegistrations]);

  const filteredRegistrations = useMemo(() => {
    const q = normalizeSearch(attendeeSearch);
    return allRegistrations.filter((r) => {
      if (attendeeStatusFilter !== 'todos' && r.status !== attendeeStatusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearch(
        `${r.guestFullName} ${r.guestEmail} ${r.guestPhone ?? ''} ${r.code} ${r.notes ?? ''}`,
      );
      return haystack.includes(q);
    });
  }, [allRegistrations, attendeeSearch, attendeeStatusFilter]);

  const attendeeExcelColumns = useMemo<Array<ExcelColumn<CulturalEventRegistrationItem>>>(
    () => [
      { header: 'Código', value: (r) => r.code, width: 22 },
      { header: 'Nombre completo', value: (r) => r.guestFullName, width: 28 },
      { header: 'Celular / Teléfono', value: (r) => r.guestPhone ?? '', width: 18 },
      { header: 'Correo electrónico', value: (r) => r.guestEmail, width: 30 },
      { header: 'Cupos', value: (r) => r.attendeesCount, width: 10 },
      { header: 'Aporte (COP)', value: (r) => r.totalAmount, width: 14 },
      {
        header: 'Estado',
        value: (r) => REGISTRATION_STATUS_LABELS[r.status] ?? r.status,
        width: 16,
      },
      { header: 'Fecha inscripción', value: (r) => formatHumanDateTime(r.createdAt), width: 26 },
      {
        header: 'Check-in',
        value: (r) => (r.checkedInAt ? formatHumanDateTime(r.checkedInAt) : ''),
        width: 26,
      },
      { header: 'Notas', value: (r) => r.notes ?? '', width: 28 },
    ],
    [],
  );

  const saveEventMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        organizerId: evForm.organizerId || undefined,
        categoryId: evForm.categoryId,
        title: evForm.title,
        summary: evForm.summary,
        description: evForm.description,
        coverImageUrl: evForm.coverImageUrl,
        galleryUrls: [],
        modality: evForm.modality,
        city: evForm.city,
        department: evForm.department,
        locationName: evForm.locationName,
        addressDetails: evForm.addressDetails,
        startAt: new Date(evForm.startAt).toISOString(),
        endAt: new Date(evForm.endAt).toISOString(),
        isFree: evForm.isFree,
        price: evForm.isFree ? 0 : Number(evForm.price) || 0,
        currency: 'COP',
        maxCapacity: evForm.maxCapacity ? Number(evForm.maxCapacity) : null,
        registrationMode: evForm.registrationMode,
        requirements: evForm.requirements,
        status: evForm.status,
        isFeatured: evForm.isFeatured,
      };
      if (editingEvent) {
        return culturalEventsApi.updateEvent(editingEvent.id, payload);
      }
      return culturalEventsApi.createEvent(payload);
    },
    onSuccess: () => {
      setEventModalOpen(false);
      setEditingEvent(null);
      setFeedback({ type: 'success', message: 'Evento cultural guardado correctamente.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-events'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cultural-events'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const approveEventMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'aprobada' | 'rechazada' }) =>
      culturalEventsApi.approveEvent(id, {
        approvalStatus: status,
        publishImmediately: status === 'aprobada',
      }),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Aprobación cultural actualizada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-events'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'cultural-events'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const createOrgMutation = useMutation({
    mutationFn: () => culturalEventsApi.createOrganizer(orgForm),
    onSuccess: () => {
      setOrgModalOpen(false);
      setOrgForm({
        name: '',
        city: '',
        department: '',
        culturalFocus: '',
        shortDesc: '',
        contactWhatsapp: '',
      });
      setFeedback({ type: 'success', message: 'Perfil de Organizador Cultural creado.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-organizers'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const saveGovMutation = useMutation({
    mutationFn: () =>
      culturalEventsApi.updateOrganizerGovernance(governanceOrg!.id, {
        approvalStatus: govForm.approvalStatus,
        approvalNotes: govForm.approvalNotes,
        useGlobalCommission: govForm.useGlobalCommission,
        commissionPercent: govForm.commissionPercent ? Number(govForm.commissionPercent) : null,
        publicationFeeOverride: govForm.publicationFeeOverride
          ? Number(govForm.publicationFeeOverride)
          : null,
        showBrandPublicly: govForm.showBrandPublicly,
        showContactPublicly: govForm.showContactPublicly,
        showSocialLinksPublicly: govForm.showSocialLinksPublicly,
        capabilities: {
          canUseGuestRegistration: govForm.canUseGuestRegistration,
          canCollectOnlinePayments: govForm.canCollectOnlinePayments,
          canFeatureOnHome: govForm.canFeatureOnHome,
          canExportExcel: govForm.canExportExcel,
        },
      }),
    onSuccess: () => {
      setGovernanceOrg(null);
      setFeedback({
        type: 'success',
        message: 'Gobernanza y servicios del organizador actualizados.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-organizers'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: () =>
      culturalEventsApi.createCategory({
        name: catForm.name,
        description: catForm.description,
        sortOrder: Number(catForm.sortOrder) || 0,
        isActive: true,
      }),
    onSuccess: () => {
      setCatModalOpen(false);
      setCatForm({ name: '', description: '', sortOrder: 0 });
      setFeedback({ type: 'success', message: 'Categoría cultural agregada al catálogo.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-categories'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const updateRegStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'asistio' | 'confirmada' | 'cancelada' }) =>
      culturalEventsApi.updateRegistrationStatus(id, { status }),
    onSuccess: (updated) => {
      const label = REGISTRATION_STATUS_LABELS[updated.status] ?? updated.status;
      setCheckInFeedback({
        type: updated.status === 'cancelada' ? 'info' : 'success',
        message: `Estado de ${updated.guestFullName} (${updated.code}) actualizado a "${label}".`,
      });
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'cultural-events', 'registrations', registrationsEvent?.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-events'] });
    },
    onError: (err) => {
      setCheckInFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const checkInQrMutation = useMutation({
    mutationFn: (rawCode: string) =>
      culturalEventsApi.checkInByQr(registrationsEvent!.id, rawCode),
    onSuccess: (res) => {
      setQrCheckInInput('');
      setShowCameraScanner(false);
      setCheckInFeedback({
        type: res.alreadyCheckedIn ? 'info' : 'success',
        message: res.message,
      });
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'cultural-events', 'registrations', registrationsEvent?.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cultural-events'] });
    },
    onError: (err) => {
      setCheckInFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  function openRegistrationsModal(ev: CulturalEventAdminItem) {
    setRegistrationsEvent(ev);
    setAttendeeSearch('');
    setAttendeeStatusFilter('todos');
    setQrCheckInInput('');
    setShowCameraScanner(false);
    setCheckInFeedback(null);
  }

  function openNewEvent() {
    setEditingEvent(null);
    const defaultCat = categoriesQuery.data?.[0]?.id ?? '';
    const defaultOrg = organizersQuery.data?.[0]?.id ?? '';
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const end = new Date(tomorrow.getTime() + 3 * 60 * 60 * 1000);
    setEvForm({
      organizerId: defaultOrg,
      categoryId: defaultCat,
      title: '',
      summary: '',
      description: '',
      coverImageUrl: '',
      modality: 'presencial',
      city: 'Sibundoy',
      department: 'Putumayo',
      locationName: '',
      addressDetails: '',
      startAt: tomorrow.toISOString().slice(0, 16),
      endAt: end.toISOString().slice(0, 16),
      isFree: true,
      price: 0,
      maxCapacity: '40',
      registrationMode: 'abierta_sin_registro',
      requirements: '',
      status: 'publicado',
      isFeatured: false,
    });
    setEventModalTab('info');
    setEventModalOpen(true);
  }

  function openEditEvent(ev: CulturalEventAdminItem) {
    setEditingEvent(ev);
    setEvForm({
      organizerId: ev.organizerId,
      categoryId: ev.category.id,
      title: ev.title,
      summary: ev.summary ?? '',
      description: ev.description,
      coverImageUrl: ev.coverImageUrl ?? '',
      modality: ev.modality,
      city: ev.city,
      department: ev.department ?? '',
      locationName: ev.locationName,
      addressDetails: ev.addressDetails ?? '',
      startAt: new Date(ev.startAt).toISOString().slice(0, 16),
      endAt: new Date(ev.endAt).toISOString().slice(0, 16),
      isFree: ev.isFree,
      price: ev.price,
      maxCapacity: ev.maxCapacity !== null ? String(ev.maxCapacity) : '',
      registrationMode: ev.registrationMode,
      requirements: ev.requirements ?? '',
      status: ev.status,
      isFeatured: ev.isFeatured,
    });
    setEventModalTab('info');
    setEventModalOpen(true);
  }

  function openGovernanceModal(org: CulturalOrganizerItem) {
    setGovernanceOrg(org);
    setGovModalTab('aprobacion');
    setGovForm({
      approvalStatus: org.approvalStatus,
      approvalNotes: org.approvalNotes ?? '',
      useGlobalCommission: org.useGlobalCommission,
      commissionPercent: org.commissionPercent !== null ? String(org.commissionPercent) : '',
      publicationFeeOverride:
        org.publicationFeeOverride !== null ? String(org.publicationFeeOverride) : '',
      showBrandPublicly: org.showBrandPublicly,
      showContactPublicly: org.showContactPublicly,
      showSocialLinksPublicly: org.showSocialLinksPublicly,
      canUseGuestRegistration: org.capabilities.canUseGuestRegistration,
      canCollectOnlinePayments: org.capabilities.canCollectOnlinePayments,
      canFeatureOnHome: org.capabilities.canFeatureOnHome,
      canExportExcel: org.capabilities.canExportExcel,
    });
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-semibold text-brand-forest">
              Eventos Culturales
            </h1>
            <p className="text-sm text-brand-ink/70">
              Agenda de música tradicional, talleres y encuentros comunitarios, control de
              asistencia por QR, organizadores aliados y categorías curadas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {tab === 'eventos' && (
              <Button onClick={openNewEvent}>
                <Plus className="mr-1.5 h-4 w-4" />
                Nuevo Evento Cultural
              </Button>
            )}
            {tab === 'organizadores' && (
              <Button onClick={() => setOrgModalOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Nuevo Organizador
              </Button>
            )}
            {tab === 'categorias' && canManageCategories && (
              <Button onClick={() => setCatModalOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" />
                Nueva Categoría Cultural
              </Button>
            )}
          </div>
        </div>

        {feedback && <Alert variant={feedback.type}>{feedback.message}</Alert>}

        <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-3">
          <Button
            variant={tab === 'eventos' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('eventos')}
          >
            <Music className="mr-1.5 h-4 w-4" />
            Eventos ({allEvents.length})
          </Button>
          <Button
            variant={tab === 'organizadores' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setTab('organizadores')}
          >
            <Users className="mr-1.5 h-4 w-4" />
            Organizadores ({organizersQuery.data?.length ?? 0})
          </Button>
          {canManageCategories && (
            <Button
              variant={tab === 'categorias' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab('categorias')}
            >
              <Tag className="mr-1.5 h-4 w-4" />
              Categorías Curadas ({categoriesQuery.data?.length ?? 0})
            </Button>
          )}
        </div>

        {tab === 'eventos' && (
          <div className="space-y-5">
            {/* Tarjetas resumen KPI */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800">
                  Eventos Activos
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-emerald-950">
                  {globalStats.activeCount}
                </p>
              </div>
              <div className="rounded-xl border border-brand-forest/15 bg-brand-sand/40 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink/70">
                  Finalizados
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-brand-forest">
                  {globalStats.finishedCount}
                </p>
              </div>
              <div className="rounded-xl border border-brand-forest/15 bg-white p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-earth">
                  Total Inscritos
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-brand-forest">
                  {globalStats.occupiedSpots}
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-800">
                  Confirmados
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-sky-950">
                  {globalStats.confirmedSpots}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-white p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                  Asistieron
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-emerald-800">
                  {globalStats.attendedSpots}
                </p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-red-700">
                  Cancelados
                </p>
                <p className="mt-1 font-serif text-2xl font-bold text-red-800">
                  {globalStats.cancelledSpots}
                </p>
              </div>
            </div>

            <Card>
              <CardContent className="space-y-4 pt-6">
                {/* Pestañas Activos / Finalizados + Buscador + Exportar Excel */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEventLifecycleTab('activos');
                        eventsPagination.setPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                        eventLifecycleTab === 'activos'
                          ? 'bg-brand-forest text-white shadow-xs'
                          : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Activos ({activeEvents.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEventLifecycleTab('finalizados');
                        eventsPagination.setPage(1);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                        eventLifecycleTab === 'finalizados'
                          ? 'bg-brand-forest text-white shadow-xs'
                          : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                      }`}
                    >
                      <Archive className="h-3.5 w-3.5" />
                      Finalizados ({finishedEvents.length})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-ink/45" />
                      <Input
                        value={eventSearch}
                        onChange={(e) => {
                          setEventSearch(e.target.value);
                          eventsPagination.setPage(1);
                        }}
                        placeholder="Buscar evento, ciudad, organizador..."
                        className="h-9 pl-9 text-xs"
                      />
                    </div>
                    <TableExportButton
                      fileName={`eventos_culturales_${eventLifecycleTab}`}
                      sheetName={eventLifecycleTab === 'activos' ? 'Eventos Activos' : 'Finalizados'}
                      columns={eventExcelColumns}
                      rows={filteredEvents}
                      entityScope="cultural_organizer"
                      label="Exportar Excel"
                    />
                  </div>
                </div>

                {eventsQuery.isLoading ? (
                  <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Cargando eventos...
                  </div>
                ) : filteredEvents.length === 0 ? (
                  <p className="py-10 text-center text-sm text-brand-ink/70">
                    {eventSearch
                      ? 'No se encontraron eventos que coincidan con tu búsqueda.'
                      : eventLifecycleTab === 'activos'
                        ? 'No hay eventos culturales activos en este momento.'
                        : 'Aún no hay eventos culturales finalizados.'}
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-brand-forest/15 text-xs uppercase text-brand-earth">
                          <tr>
                            <th className="py-3 pr-4">Evento / Categoría</th>
                            <th className="py-3 pr-4">Organizador</th>
                            <th className="py-3 pr-4">Fecha / Modalidad</th>
                            <th className="py-3 pr-4">Aporte / Asistencia</th>
                            <th className="py-3 pr-4">Vigencia / Estado</th>
                            <th className="py-3 text-right">Acciones</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-brand-forest/10">
                          {eventsPagination.paginatedItems.map((ev) => {
                            const finished = isEventFinished(ev);
                            return (
                              <tr key={ev.id} className="hover:bg-brand-sand/20">
                                <td className="py-3 pr-4">
                                  <p className="font-semibold text-brand-forest">{ev.title}</p>
                                  <p className="text-xs text-brand-ink/65">{ev.category.name}</p>
                                </td>
                                <td className="py-3 pr-4 text-xs">{ev.organizerName}</td>
                                <td className="py-3 pr-4 text-xs">
                                  <p className="font-medium text-brand-forest">
                                    {formatHumanDateTime(ev.startAt)}
                                  </p>
                                  <p className="text-brand-ink/60">
                                    {ev.modality} · {ev.city}
                                  </p>
                                </td>
                                <td className="py-3 pr-4 text-xs">
                                  <p className="font-semibold text-brand-forest">
                                    {ev.isFree ? 'Gratuito' : formatCurrencyCOP(ev.price)}
                                  </p>
                                  <p className="font-medium text-brand-ink/80">
                                    {ev.occupiedSpots}
                                    {ev.maxCapacity ? `/${ev.maxCapacity}` : ''} inscritos
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-brand-ink/65">
                                    <span className="text-sky-700">
                                      {ev.confirmedSpots} conf.
                                    </span>{' '}
                                    ·{' '}
                                    <span className="text-emerald-700">
                                      {ev.attendedSpots} asist.
                                    </span>
                                    {ev.cancelledSpots > 0 && (
                                      <>
                                        {' '}
                                        ·{' '}
                                        <span className="text-red-700">
                                          {ev.cancelledSpots} canc.
                                        </span>
                                      </>
                                    )}
                                  </p>
                                </td>
                                <td className="py-3 pr-4">
                                  <div className="flex flex-wrap gap-1">
                                    <Badge variant={finished ? 'muted' : 'success'}>
                                      {finished ? 'Finalizado' : 'Activo'}
                                    </Badge>
                                    <Badge variant="muted">{ev.status}</Badge>
                                    <Badge
                                      variant={
                                        ev.approvalStatus === 'aprobada'
                                          ? 'success'
                                          : ev.approvalStatus === 'rechazada'
                                            ? 'danger'
                                            : 'ochre'
                                      }
                                    >
                                      {ev.approvalStatus}
                                    </Badge>
                                  </div>
                                </td>
                                <td className="py-3 text-right">
                                  <div className="flex justify-end gap-1.5">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openRegistrationsModal(ev)}
                                      title="Ver inscritos, imprimir listado y check-in QR"
                                    >
                                      <ClipboardList className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => setQrEvent(ev)}
                                      title="Descargar afiche QR del evento"
                                    >
                                      <QrCode className="h-3.5 w-3.5 text-brand-forest" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => openEditEvent(ev)}
                                      title="Editar evento"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </Button>
                                    {isGlobalApprover && ev.approvalStatus !== 'aprobada' && (
                                      <Button
                                        size="sm"
                                        onClick={() =>
                                          approveEventMutation.mutate({
                                            id: ev.id,
                                            status: 'aprobada',
                                          })
                                        }
                                        title="Aprobar y publicar"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                    {isGlobalApprover &&
                                      ev.approvalStatus === 'pendiente_revision' && (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() =>
                                            approveEventMutation.mutate({
                                              id: ev.id,
                                              status: 'rechazada',
                                            })
                                          }
                                          title="Rechazar"
                                        >
                                          <XCircle className="h-3.5 w-3.5 text-red-600" />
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

                    <TablePagination
                      page={eventsPagination.page}
                      totalPages={eventsPagination.totalPages}
                      totalItems={eventsPagination.total}
                      pageSize={eventsPagination.pageSize}
                      onPageChange={eventsPagination.setPage}
                      onPageSizeChange={eventsPagination.setPageSize}
                      itemLabel="eventos culturales"
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'organizadores' && (
          <div className="grid gap-4 md:grid-cols-2">
            {organizersQuery.data?.map((org) => (
              <Card key={org.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div>
                    <CardTitle className="text-lg text-brand-forest">{org.name}</CardTitle>
                    <p className="text-xs text-brand-ink/65">
                      {org.city}
                      {org.department ? `, ${org.department}` : ''} · {org.ownerEmail}
                    </p>
                  </div>
                  <Badge
                    variant={
                      org.approvalStatus === 'aprobada'
                        ? 'success'
                        : org.approvalStatus === 'rechazada'
                          ? 'danger'
                          : 'ochre'
                    }
                  >
                    {org.approvalStatus}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-brand-ink/80">
                  {org.culturalFocus && <p>{org.culturalFocus}</p>}
                  <div className="flex flex-wrap gap-1.5">
                    {org.capabilities.canUseGuestRegistration && (
                      <Badge variant="muted">Inscripción sin cuenta</Badge>
                    )}
                    {org.capabilities.canCollectOnlinePayments && (
                      <Badge variant="muted">Recaudo en línea</Badge>
                    )}
                    {org.showBrandPublicly && <Badge variant="muted">Marca pública</Badge>}
                    {org.showContactPublicly && <Badge variant="muted">Contacto visible</Badge>}
                  </div>
                  {canManageOrganizers && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openGovernanceModal(org)}
                    >
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      Gobernanza, Tarifas y Servicios
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {tab === 'categorias' && (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {categoriesQuery.data?.map((cat) => (
              <Card key={cat.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base text-brand-forest">{cat.name}</CardTitle>
                    <Badge variant={cat.isActive ? 'success' : 'muted'}>
                      {cat.eventsCount ?? 0} eventos
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="text-xs text-brand-ink/75">
                  {cat.description || 'Categoría cultural curada de Suma Kaugsai.'}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Modal Crear / Editar Evento (Organizado por pestañas) */}
      <Modal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? 'Editar Evento Cultural' : 'Nuevo Evento Cultural'}
        description="Completa la información del evento organizada por secciones."
        maxWidthClassName="max-w-3xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveEventMutation.mutate();
          }}
        >
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['info', '1. Información'],
                ['lugar', '2. Fecha y Lugar'],
                ['inscripcion', '3. Cupos y Aporte'],
                ['media', '4. Portada'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setEventModalTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  eventModalTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {eventModalTab === 'info' && (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Categoría cultural *</Label>
                  <select
                    required
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={evForm.categoryId}
                    onChange={(e) => setEvForm((f) => ({ ...f, categoryId: e.target.value }))}
                  >
                    <option value="">Selecciona categoría...</option>
                    {categoriesQuery.data?.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                {(organizersQuery.data?.length ?? 0) > 0 && (
                  <div className="space-y-1">
                    <Label>Organizador</Label>
                    <select
                      className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                      value={evForm.organizerId}
                      onChange={(e) => setEvForm((f) => ({ ...f, organizerId: e.target.value }))}
                    >
                      <option value="">Organizador predeterminado</option>
                      {organizersQuery.data?.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <Label>Título del evento *</Label>
                <Input
                  required
                  value={evForm.title}
                  onChange={(e) => setEvForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Ej. Encuentro de Música Tradicional y Flautas Andinas"
                />
              </div>

              <div className="space-y-1">
                <Label>Resumen corto</Label>
                <Input
                  value={evForm.summary}
                  onChange={(e) => setEvForm((f) => ({ ...f, summary: e.target.value }))}
                />
              </div>

              <div className="space-y-1">
                <Label>Descripción completa *</Label>
                <textarea
                  required
                  rows={5}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={evForm.description}
                  onChange={(e) => setEvForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
            </div>
          )}

          {eventModalTab === 'lugar' && (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Fecha y hora de inicio *</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={evForm.startAt}
                    onChange={(e) => setEvForm((f) => ({ ...f, startAt: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Fecha y hora de finalización *</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={evForm.endAt}
                    onChange={(e) => setEvForm((f) => ({ ...f, endAt: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Modalidad</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={evForm.modality}
                    onChange={(e) =>
                      setEvForm((f) => ({ ...f, modality: e.target.value as CulturalEventModality }))
                    }
                  >
                    <option value="presencial">Presencial</option>
                    <option value="virtual">Virtual</option>
                    <option value="hibrido">Híbrido</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    required
                    value={evForm.city}
                    onChange={(e) => setEvForm((f) => ({ ...f, city: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Departamento</Label>
                  <Input
                    value={evForm.department}
                    onChange={(e) => setEvForm((f) => ({ ...f, department: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Nombre del lugar *</Label>
                <Input
                  required
                  value={evForm.locationName}
                  onChange={(e) => setEvForm((f) => ({ ...f, locationName: e.target.value }))}
                  placeholder="Maloca o salón cultural"
                />
              </div>

              <div className="space-y-1">
                <Label>Dirección o indicaciones de llegada</Label>
                <Input
                  value={evForm.addressDetails}
                  onChange={(e) => setEvForm((f) => ({ ...f, addressDetails: e.target.value }))}
                />
              </div>
            </div>
          )}

          {eventModalTab === 'inscripcion' && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Modo de inscripción</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={evForm.registrationMode}
                    onChange={(e) =>
                      setEvForm((f) => ({
                        ...f,
                        registrationMode: e.target.value as CulturalEventRegistrationMode,
                      }))
                    }
                  >
                    <option value="abierta_sin_registro">Abierta sin registro</option>
                    <option value="solo_registrados">Solo Clientes registrados</option>
                    <option value="informativo">Solo informativo</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Aforo máximo (vacío = entrada libre)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={evForm.maxCapacity}
                    onChange={(e) => setEvForm((f) => ({ ...f, maxCapacity: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-3">
                  <Label>Aporte / Precio (COP)</Label>
                  <label className="flex items-center gap-2 text-xs text-brand-forest">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-forest"
                      checked={evForm.isFree}
                      onChange={(e) => setEvForm((f) => ({ ...f, isFree: e.target.checked }))}
                    />
                    Evento gratuito (sin costo de inscripción)
                  </label>
                  {!evForm.isFree && (
                    <Input
                      type="number"
                      min={0}
                      value={evForm.price}
                      onChange={(e) => setEvForm((f) => ({ ...f, price: Number(e.target.value) }))}
                      placeholder="Ej. 25000"
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Estado de publicación</Label>
                  <select
                    className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                    value={evForm.status}
                    onChange={(e) =>
                      setEvForm((f) => ({ ...f, status: e.target.value as CulturalEventStatus }))
                    }
                  >
                    <option value="borrador">Borrador</option>
                    <option value="publicado">Publicado</option>
                    <option value="cerrado">Cerrado</option>
                    <option value="completado">Completado</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                  <label className="flex items-center gap-2 pt-1 text-xs text-brand-forest">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-forest"
                      checked={evForm.isFeatured}
                      onChange={(e) => setEvForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                    />
                    Destacar en la página principal
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Recomendaciones y requisitos</Label>
                <textarea
                  rows={3}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2.5 text-sm"
                  value={evForm.requirements}
                  onChange={(e) => setEvForm((f) => ({ ...f, requirements: e.target.value }))}
                  placeholder="Ropa sugerida, materiales incluidos, etc."
                />
              </div>
            </div>
          )}

          {eventModalTab === 'media' && (
            <div className="space-y-4">
              <ImageUploadField
                label="Imagen de portada del evento"
                category="events"
                value={evForm.coverImageUrl}
                onChange={(url) => setEvForm((f) => ({ ...f, coverImageUrl: url }))}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button type="button" variant="outline" onClick={() => setEventModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saveEventMutation.isPending}>
              {saveEventMutation.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Guardar evento
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Inscritos, Check-in QR, Impresión y Exportación Excel */}
      <Modal
        open={Boolean(registrationsEvent)}
        onClose={() => setRegistrationsEvent(null)}
        title={`Asistentes · ${registrationsEvent?.title ?? ''}`}
        description={
          registrationsEvent
            ? `${formatHumanDateTime(registrationsEvent.startAt)} · ${registrationsEvent.locationName} (${registrationsEvent.city})`
            : undefined
        }
        maxWidthClassName="max-w-4xl"
      >
        <div className="space-y-4">
          {/* Resumen KPI del evento */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <div className="rounded-lg border border-brand-forest/15 bg-brand-sand/30 p-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase text-brand-earth">Inscritos</p>
              <p className="font-serif text-xl font-bold text-brand-forest">
                {attendeeStats.totalActive}
                {registrationsEvent?.maxCapacity ? `/${registrationsEvent.maxCapacity}` : ''}
              </p>
            </div>
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase text-sky-800">Confirmados</p>
              <p className="font-serif text-xl font-bold text-sky-900">
                {attendeeStats.confirmed}
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase text-emerald-800">Asistieron</p>
              <p className="font-serif text-xl font-bold text-emerald-900">
                {attendeeStats.attended}
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase text-amber-800">Pend. pago</p>
              <p className="font-serif text-xl font-bold text-amber-900">
                {attendeeStats.pendingPayment}
              </p>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50/70 p-2.5 text-center">
              <p className="text-[10px] font-semibold uppercase text-red-700">Cancelados</p>
              <p className="font-serif text-xl font-bold text-red-800">
                {attendeeStats.cancelled}
              </p>
            </div>
          </div>

          {/* Check-in rápido por código QR */}
          <div className="space-y-2.5 rounded-xl border border-brand-forest/20 bg-brand-cream/50 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-forest">
                <ScanLine className="h-4 w-4 text-brand-earth" />
                Validación de ingreso por Código QR
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShowCameraScanner((prev) => !prev)}
                className="h-8 gap-1.5 bg-white text-xs"
              >
                <Camera className="h-3.5 w-3.5" />
                {showCameraScanner ? 'Cerrar cámara' : 'Escanear con cámara'}
              </Button>
            </div>

            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!qrCheckInInput.trim() || !registrationsEvent) return;
                checkInQrMutation.mutate(qrCheckInInput.trim());
              }}
            >
              <Input
                value={qrCheckInInput}
                onChange={(e) => setQrCheckInInput(e.target.value)}
                placeholder="Escanea el QR o escribe el código (ej. EVT-20261214-44F29A)"
                className="h-9 flex-1 bg-white font-mono text-xs"
              />
              <Button
                type="submit"
                size="sm"
                disabled={checkInQrMutation.isPending || !qrCheckInInput.trim()}
              >
                {checkInQrMutation.isPending ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                Validar ingreso
              </Button>
            </form>

            {showCameraScanner && (
              <QrCameraScanner
                onDetected={(raw) => {
                  setQrCheckInInput(raw);
                  if (registrationsEvent) {
                    checkInQrMutation.mutate(raw);
                  }
                }}
                onClose={() => setShowCameraScanner(false)}
              />
            )}

            {checkInFeedback && (
              <Alert variant={checkInFeedback.type}>{checkInFeedback.message}</Alert>
            )}
          </div>

          {/* Buscador, filtro, Excel e Imprimir listado */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-ink/45" />
                <Input
                  value={attendeeSearch}
                  onChange={(e) => setAttendeeSearch(e.target.value)}
                  placeholder="Buscar por nombre, celular, correo o código..."
                  className="h-9 pl-8 text-xs"
                />
              </div>
              <select
                value={attendeeStatusFilter}
                onChange={(e) => setAttendeeStatusFilter(e.target.value)}
                className="h-9 rounded-lg border border-brand-forest/20 bg-white px-2.5 text-xs text-brand-forest"
              >
                <option value="todos">Todos los estados</option>
                <option value="confirmada">Confirmados</option>
                <option value="asistio">Asistieron</option>
                <option value="pendiente_pago">Pendiente pago</option>
                <option value="cancelada">Cancelados</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <TableExportButton
                fileName={`asistentes_${registrationsEvent?.slug ?? 'evento'}`}
                sheetName="Asistentes"
                columns={attendeeExcelColumns}
                rows={filteredRegistrations}
                entityScope="cultural_organizer"
                label="Excel"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!registrationsEvent || filteredRegistrations.length === 0}
                onClick={() => {
                  if (registrationsEvent) {
                    printAttendeesList(registrationsEvent, filteredRegistrations);
                  }
                }}
                className="gap-1.5"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir listado
              </Button>
            </div>
          </div>

          {/* Listado de asistentes con celular y correo muy visibles */}
          {registrationsQuery.isLoading ? (
            <div className="flex items-center gap-2 py-8 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando asistentes...
            </div>
          ) : filteredRegistrations.length === 0 ? (
            <p className="py-8 text-center text-sm text-brand-ink/70">
              {allRegistrations.length === 0
                ? 'Aún no hay personas inscritas en este evento.'
                : 'No hay asistentes que coincidan con el filtro aplicado.'}
            </p>
          ) : (
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {filteredRegistrations.map((r) => {
                const isCancelled = r.status === 'cancelada';
                return (
                  <div
                    key={r.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      isCancelled
                        ? 'border-red-200/80 bg-red-50/40 opacity-85'
                        : 'border-brand-forest/15 bg-white shadow-2xs'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-brand-forest">
                          {r.guestFullName}
                        </p>
                        <span className="rounded bg-brand-sand/70 px-2 py-0.5 font-mono text-xs font-bold text-brand-earth">
                          {r.code}
                        </span>
                        <Badge variant={REGISTRATION_STATUS_VARIANTS[r.status] ?? 'muted'}>
                          {REGISTRATION_STATUS_LABELS[r.status] ?? r.status}
                        </Badge>
                        <span className="text-xs font-medium text-brand-ink/70">
                          · {r.attendeesCount} cupo(s)
                        </span>
                      </div>

                      {/* Celular y Correo bien visibles */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-brand-cream/65 px-2.5 py-1.5 text-sm">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-brand-forest">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-brand-earth" />
                          {r.guestPhone ? (
                            <a href={`tel:${r.guestPhone}`} className="hover:underline">
                              {r.guestPhone}
                            </a>
                          ) : (
                            <span className="font-normal text-brand-ink/50">Sin celular</span>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-brand-ink">
                          <Mail className="h-3.5 w-3.5 shrink-0 text-brand-earth" />
                          <a href={`mailto:${r.guestEmail}`} className="hover:underline">
                            {r.guestEmail}
                          </a>
                        </span>
                      </div>

                      {r.notes && (
                        <p className="text-xs text-brand-ink/70">
                          <strong>Nota:</strong> {r.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.status !== 'asistio' && !isCancelled && (
                        <Button
                          size="sm"
                          disabled={updateRegStatusMutation.isPending}
                          onClick={() =>
                            updateRegStatusMutation.mutate({ id: r.id, status: 'asistio' })
                          }
                          className="gap-1 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Asistió
                        </Button>
                      )}
                      {(isCancelled || r.status === 'pendiente_pago') && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updateRegStatusMutation.isPending}
                          onClick={() =>
                            updateRegStatusMutation.mutate({ id: r.id, status: 'confirmada' })
                          }
                          className="gap-1 text-xs"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {isCancelled ? 'Reactivar' : 'Confirmar'}
                        </Button>
                      )}
                      {!isCancelled && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updateRegStatusMutation.isPending}
                          onClick={() =>
                            updateRegStatusMutation.mutate({ id: r.id, status: 'cancelada' })
                          }
                          className="gap-1 border-red-200 text-xs text-red-700 hover:bg-red-50 hover:text-red-800"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          Cancelar
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Afiche QR del Evento */}
      {qrEvent && (
        <QrShareModal
          open={Boolean(qrEvent)}
          onClose={() => setQrEvent(null)}
          badge="Agenda Cultural Suma Kaugsai"
          title={qrEvent.title}
          subtitle={`${formatHumanDateTime(qrEvent.startAt)} · ${qrEvent.city}`}
          qrValue={
            typeof window !== 'undefined'
              ? `${window.location.origin}/eventos-culturales/${qrEvent.slug}`
              : `/eventos-culturales/${qrEvent.slug}`
          }
          displayCodeOrUrl={
            typeof window !== 'undefined'
              ? `${window.location.origin}/eventos-culturales/${qrEvent.slug}`
              : `/eventos-culturales/${qrEvent.slug}`
          }
          footerNote="Escanea con tu celular para ver detalles e inscribirte a este evento"
          fileName={`QR-Evento-${qrEvent.slug}`}
        />
      )}

      {/* Modal Crear Organizador */}
      <Modal
        open={orgModalOpen}
        onClose={() => setOrgModalOpen(false)}
        title="Nuevo Perfil de Organizador Cultural"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createOrgMutation.mutate();
          }}
        >
          <div className="space-y-1">
            <Label>Nombre del colectivo / organizador *</Label>
            <Input
              required
              value={orgForm.name}
              onChange={(e) => setOrgForm((f) => ({ ...f, name: e.target.value }))}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label>Ciudad *</Label>
              <Input
                required
                value={orgForm.city}
                onChange={(e) => setOrgForm((f) => ({ ...f, city: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>WhatsApp</Label>
              <Input
                value={orgForm.contactWhatsapp}
                onChange={(e) => setOrgForm((f) => ({ ...f, contactWhatsapp: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Enfoque cultural *</Label>
            <textarea
              required
              rows={3}
              className="w-full rounded-lg border border-brand-forest/20 bg-white p-2 text-sm"
              value={orgForm.culturalFocus}
              onChange={(e) => setOrgForm((f) => ({ ...f, culturalFocus: e.target.value }))}
              placeholder="Describe la propuesta cultural (música tradicional, talleres, artes...)"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOrgModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createOrgMutation.isPending}>
              Guardar organizador
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Gobernanza Organizador (Organizado por pestañas) */}
      <Modal
        open={Boolean(governanceOrg)}
        onClose={() => setGovernanceOrg(null)}
        title={`Gobernanza y Servicios · ${governanceOrg?.name ?? ''}`}
        maxWidthClassName="max-w-2xl"
      >
        <form
          className="space-y-4 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            saveGovMutation.mutate();
          }}
        >
          <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-2.5">
            {(
              [
                ['aprobacion', '1. Aprobación y Tarifas'],
                ['servicios', '2. Servicios y Privacidad'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setGovModalTab(key)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  govModalTab === key
                    ? 'bg-brand-forest text-white'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {govModalTab === 'aprobacion' && (
            <div className="space-y-3.5">
              <div className="space-y-1">
                <Label>Estado de aprobación cultural</Label>
                <select
                  className="w-full rounded-lg border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  value={govForm.approvalStatus}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, approvalStatus: e.target.value as ApprovalStatus }))
                  }
                >
                  <option value="aprobada">Aprobada</option>
                  <option value="pendiente_revision">Pendiente de revisión</option>
                  <option value="rechazada">Rechazada</option>
                  <option value="suspendida">Suspendida</option>
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Comisión por entrada (%)</Label>
                  <Input
                    type="number"
                    value={govForm.commissionPercent}
                    onChange={(e) =>
                      setGovForm((f) => ({ ...f, commissionPercent: e.target.value }))
                    }
                    placeholder="Global por defecto"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Tarifa publicación por evento (COP)</Label>
                  <Input
                    type="number"
                    value={govForm.publicationFeeOverride}
                    onChange={(e) =>
                      setGovForm((f) => ({ ...f, publicationFeeOverride: e.target.value }))
                    }
                    placeholder="0 = cortesía"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Notas de aprobación</Label>
                <textarea
                  rows={2}
                  className="w-full rounded-lg border border-brand-forest/20 bg-white p-2 text-sm"
                  value={govForm.approvalNotes}
                  onChange={(e) => setGovForm((f) => ({ ...f, approvalNotes: e.target.value }))}
                />
              </div>
            </div>
          )}

          {govModalTab === 'servicios' && (
            <div className="space-y-2.5 rounded-xl border border-brand-forest/15 bg-brand-cream/40 p-4 text-xs">
              <p className="font-semibold uppercase text-brand-earth">
                Servicios y capacidades habilitadas
              </p>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.canUseGuestRegistration}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, canUseGuestRegistration: e.target.checked }))
                  }
                />
                Inscripciones abiertas sin registro
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.canCollectOnlinePayments}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, canCollectOnlinePayments: e.target.checked }))
                  }
                />
                Recaudo en línea para eventos pagos
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.showBrandPublicly}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, showBrandPublicly: e.target.checked }))
                  }
                />
                Mostrar nombre del colectivo públicamente
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.showContactPublicly}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, showContactPublicly: e.target.checked }))
                  }
                />
                Mostrar WhatsApp y correo públicamente
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.canFeatureOnHome}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, canFeatureOnHome: e.target.checked }))
                  }
                />
                Permitir destacar eventos en portada
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={govForm.canExportExcel}
                  onChange={(e) =>
                    setGovForm((f) => ({ ...f, canExportExcel: e.target.checked }))
                  }
                />
                Permitir exportar tablas y asistentes a Excel
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button type="button" variant="outline" onClick={() => setGovernanceOrg(null)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saveGovMutation.isPending}>
              Guardar gobernanza
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Nueva Categoría */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Nueva Categoría Cultural Curada"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createCategoryMutation.mutate();
          }}
        >
          <div className="space-y-1">
            <Label>Nombre de la categoría *</Label>
            <Input
              required
              value={catForm.name}
              onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ej. Medicina Tradicional y Botánica Cultural"
            />
          </div>
          <div className="space-y-1">
            <Label>Descripción</Label>
            <textarea
              rows={3}
              className="w-full rounded-lg border border-brand-forest/20 bg-white p-2 text-sm"
              value={catForm.description}
              onChange={(e) => setCatForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createCategoryMutation.isPending}>
              Guardar categoría
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export default function AdminCulturalEventsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CULTURAL_EVENTS_READ,
        PERMISSIONS.CULTURAL_EVENTS_MANAGE_ALL,
        PERMISSIONS.CULTURAL_EVENTS_READ_OWN,
      ]}
    >
      <AdminCulturalEventsContent />
    </AuthGuard>
  );
}
