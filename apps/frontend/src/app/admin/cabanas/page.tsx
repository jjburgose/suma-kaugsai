'use client';

import {
  CABIN_AVAILABILITY_STATUSES,
  CEREMONY_SERVICE_CATEGORIES,
  PERMISSIONS,
  type CabinAdminItem,
  type CabinAvailabilityStatus,
  type CabinHostAdminItem,
  type CeremonyServiceCategory,
  type PaymentItem,
  type ReviewModerationMode,
  type ServiceCatalogItem,
} from '@suma-kaugsai/shared-types';
import {
  createCabinHostSchema,
  createCabinSchema,
} from '@suma-kaugsai/shared-validation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BedDouble,
  Building2,
  CalendarDays,
  Edit3,
  ImagePlus,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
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
import { adminApi } from '@/features/admin/services/admin-api';
import { useAdminWorkspaceStore } from '@/features/admin/store/workspace-store';
import { AuthGuard } from '@/features/auth/components/auth-guard';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { cabinsApi } from '@/features/cabins/services/cabins-api';
import { ceremoniesApi } from '@/features/ceremonies/services/ceremonies-api';
import { formatCurrencyCOP } from '@/features/ceremonies/utils/status-labels';
import {
  AdminRowPaymentsCell,
  QuickVerifyPaymentModal,
} from '@/features/finance/components/payment-records-box';
import {
  ProofPreviewModal,
  type ProofPreviewTarget,
} from '@/features/finance/components/proof-preview-modal';
import { financeApi } from '@/features/finance/services/finance-api';
import {
  CABIN_AVAILABILITY_LABELS,
  CABIN_AVAILABILITY_VARIANTS,
  CABIN_BOOKING_STATUS_LABELS,
  CABIN_BOOKING_STATUS_VARIANTS,
  CEREMONY_SERVICE_CATEGORY_LABELS,
} from '@/features/finance/utils/finance-labels';
import { useClientPagination } from '@/hooks/use-table-tools';
import { resolveMediaUrl, uploadMediaImage } from '@/lib/media';
import { ApiClientError } from '@/services/api-client';

interface CabinServiceDraft {
  id?: string;
  catalogId: string | null;
  name: string;
  category: CeremonyServiceCategory;
  description: string;
  price: number;
  isIncluded: boolean;
  isActive: boolean;
}

type CabinModalSection = 'general' | 'rates' | 'services' | 'photos';

const CABIN_MODAL_SECTIONS: Array<{ id: CabinModalSection; label: string }> = [
  { id: 'general', label: '1. General y Ubicación' },
  { id: 'rates', label: '2. Capacidad y Tarifa' },
  { id: 'services', label: '3. Servicios' },
  { id: 'photos', label: '4. Fotografías' },
];

type HostModalSection = 'public' | 'private';

function AdminCabinsContent() {
  const queryClient = useQueryClient();
  const hasPermission = useAuthStore((s) => s.hasPermission);
  const activeCabinHostId = useAdminWorkspaceStore((s) => s.activeCabinHostId);

  const canManageAll = hasPermission(PERMISSIONS.CABINS_MANAGE_ALL);
  const canManageHosts = hasPermission(PERMISSIONS.CABINS_HOSTS_MANAGE);
  const canCreateCabin = canManageAll || hasPermission(PERMISSIONS.CABINS_CREATE);
  const canUpdateCabin = canManageAll || hasPermission(PERMISSIONS.CABINS_UPDATE_OWN);
  const canManageAvail = canManageAll || hasPermission(PERMISSIONS.CABINS_MANAGE_AVAILABILITY);
  const canListUsers = hasPermission(PERMISSIONS.USERS_READ);
  const canReadPayments = hasPermission(PERMISSIONS.PAYMENTS_READ);
  const canVerifyPayments = hasPermission(PERMISSIONS.PAYMENTS_VERIFY);

  const [activeTab, setActiveTab] = useState<'cabins' | 'bookings' | 'hosts'>('cabins');
  const [cabinSearch, setCabinSearch] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<CabinAvailabilityStatus | ''>('');
  const [bookingSearch, setBookingSearch] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );
  const [previewTarget, setPreviewTarget] = useState<ProofPreviewTarget | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<{
    payment: PaymentItem;
    approve: boolean;
  } | null>(null);

  // --- Modal Cabaña (4 secciones compactas) ---
  const [cabinModalOpen, setCabinModalOpen] = useState(false);
  const [cabinSection, setCabinSection] = useState<CabinModalSection>('general');
  const [editingCabin, setEditingCabin] = useState<CabinAdminItem | null>(null);
  const [cabinError, setCabinError] = useState<string | null>(null);
  const [galleryUploading, setGalleryUploading] = useState(false);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const [cabinForm, setCabinForm] = useState({
    hostId: '',
    name: '',
    shortDesc: '',
    description: '',
    city: '',
    department: '',
    approxLocation: '',
    exactAddress: '',
    arrivalInstructions: '',
    coverImageUrl: '',
    galleryUrls: [] as string[],
    maxGuests: 4,
    bedrooms: 1,
    beds: 2,
    bathrooms: 1,
    pricePerNight: 180000,
    availabilityStatus: 'disponible' as CabinAvailabilityStatus,
    isPublic: true,
    reviewModerationMode: 'heredar_global' as ReviewModerationMode,
    exposeHostPhone: false,
    exposeHostAddress: false,
    services: [] as CabinServiceDraft[],
  });

  // --- Modal Entidad Anfitriona ---
  const [hostModalOpen, setHostModalOpen] = useState(false);
  const [hostSection, setHostSection] = useState<HostModalSection>('public');
  const [editingHost, setEditingHost] = useState<CabinHostAdminItem | null>(null);
  const [hostError, setHostError] = useState<string | null>(null);
  const [hostForm, setHostForm] = useState({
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

  // Queries
  const cabinsQuery = useQuery({
    queryKey: ['admin', 'cabins'],
    queryFn: () => cabinsApi.listAdminCabins(),
  });

  const hostsQuery = useQuery({
    queryKey: ['admin', 'cabin-hosts'],
    queryFn: () => cabinsApi.listHosts(true),
  });

  const bookingsQuery = useQuery({
    queryKey: ['admin', 'cabin-bookings'],
    queryFn: () => cabinsApi.listBookings(),
  });

  const catalogQuery = useQuery({
    queryKey: ['admin', 'service-catalog', 'cabana'],
    queryFn: () => ceremoniesApi.listServiceCatalog(true, 'cabana'),
  });

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', 'for-cabin-hosts'],
    queryFn: () => adminApi.listUsers({ page: 1, limit: 100 }),
    enabled: canManageHosts && canListUsers,
  });

  const adminPaymentsQuery = useQuery({
    queryKey: ['admin', 'payments', 'for-cabins'],
    queryFn: () => financeApi.listPayments({ page: 1, limit: 100 }),
    enabled: canReadPayments,
  });

  const paymentsByBooking = useMemo(() => {
    const map = new Map<string, PaymentItem[]>();
    for (const p of adminPaymentsQuery.data?.items ?? []) {
      if (!p.cabinBookingId) continue;
      const list = map.get(p.cabinBookingId) ?? [];
      list.push(p);
      map.set(p.cabinBookingId, list);
    }
    return map;
  }, [adminPaymentsQuery.data]);

  const cabins = useMemo(() => cabinsQuery.data ?? [], [cabinsQuery.data]);
  const hosts = hostsQuery.data ?? [];
  const bookings = useMemo(() => bookingsQuery.data ?? [], [bookingsQuery.data]);
  const catalogItems = catalogQuery.data ?? [];
  const activeCatalogItems = catalogItems.filter((c) => c.isActive);
  const usersList = usersQuery.data?.items ?? [];

  const filteredCabins = useMemo(() => {
    const q = cabinSearch.trim().toLowerCase();
    return cabins.filter((c) => {
      if (activeCabinHostId !== 'all' && c.hostId !== activeCabinHostId) return false;
      if (availabilityFilter && c.availabilityStatus !== availabilityFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        (c.department ?? '').toLowerCase().includes(q) ||
        c.host.name.toLowerCase().includes(q)
      );
    });
  }, [cabins, cabinSearch, availabilityFilter, activeCabinHostId]);

  const filteredBookings = useMemo(() => {
    const q = bookingSearch.trim().toLowerCase();
    return bookings.filter((b) => {
      if (activeCabinHostId !== 'all') {
        const cabin = cabins.find((c) => c.id === b.cabinId);
        if (cabin && cabin.hostId !== activeCabinHostId) return false;
      }
      if (!q) return true;
      return (
        b.code.toLowerCase().includes(q) ||
        b.cabinName.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        b.guestEmail.toLowerCase().includes(q) ||
        b.hostName.toLowerCase().includes(q)
      );
    });
  }, [bookings, bookingSearch, activeCabinHostId, cabins]);

  const cabinsPagination = useClientPagination(filteredCabins, 9);
  const bookingsPagination = useClientPagination(filteredBookings, 10);
  const hostsPagination = useClientPagination(hosts, 10);

  // --- Mutations ---
  const saveCabinMutation = useMutation({
    mutationFn: () => {
      const normalizedServices = cabinForm.services.map((s, idx) => ({
        ...(s.id ? { id: s.id } : {}),
        catalogId: s.catalogId || null,
        name: s.name.trim(),
        category: s.category,
        description: s.description.trim() || '',
        price: s.isIncluded ? 0 : Number(s.price),
        isIncluded: s.isIncluded,
        sortOrder: idx,
        isActive: s.isActive,
      }));

      const payload = {
        ...(cabinForm.hostId ? { hostId: cabinForm.hostId } : {}),
        name: cabinForm.name.trim(),
        shortDesc: cabinForm.shortDesc.trim(),
        description: cabinForm.description.trim(),
        city: cabinForm.city.trim(),
        department: cabinForm.department.trim(),
        approxLocation: cabinForm.approxLocation.trim(),
        exactAddress: cabinForm.exactAddress.trim(),
        arrivalInstructions: cabinForm.arrivalInstructions.trim(),
        coverImageUrl: cabinForm.coverImageUrl || undefined,
        galleryUrls: cabinForm.galleryUrls,
        maxGuests: Number(cabinForm.maxGuests),
        bedrooms: Number(cabinForm.bedrooms),
        beds: Number(cabinForm.beds),
        bathrooms: Number(cabinForm.bathrooms),
        pricePerNight: Number(cabinForm.pricePerNight),
        currency: 'COP',
        availabilityStatus: cabinForm.availabilityStatus,
        isPublic: cabinForm.isPublic,
        ...(canManageAll
          ? {
              reviewModerationMode: cabinForm.reviewModerationMode,
              exposeHostPhone: cabinForm.exposeHostPhone,
              exposeHostAddress: cabinForm.exposeHostAddress,
            }
          : {}),
        services: normalizedServices,
      };

      if (editingCabin) {
        return cabinsApi.updateCabin(editingCabin.id, payload);
      }

      const parsed = createCabinSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return cabinsApi.createCabin(parsed.data);
    },
    onSuccess: () => {
      setCabinModalOpen(false);
      setEditingCabin(null);
      setCabinError(null);
      setFeedback({
        type: 'success',
        message: editingCabin ? 'Cabaña actualizada correctamente.' : 'Cabaña creada correctamente.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabins'] });
    },
    onError: (err) => {
      setCabinError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const availabilityMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: CabinAvailabilityStatus }) =>
      cabinsApi.updateAvailability(id, status),
    onSuccess: (updated) => {
      setFeedback({
        type: 'success',
        message: `Estado de "${updated.name}" actualizado a ${CABIN_AVAILABILITY_LABELS[updated.availabilityStatus]}.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabins'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const deleteCabinMutation = useMutation({
    mutationFn: (id: string) => cabinsApi.deleteCabin(id),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Cabaña eliminada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabins'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  const saveHostMutation = useMutation({
    mutationFn: () => {
      const payload = {
        userId: hostForm.userId,
        name: hostForm.name.trim(),
        shortDesc: hostForm.shortDesc.trim(),
        city: hostForm.city.trim(),
        department: hostForm.department.trim(),
        logoUrl: hostForm.logoUrl || undefined,
        exactAddress: hostForm.exactAddress.trim(),
        contactEmail: hostForm.contactEmail.trim(),
        contactPhone: hostForm.contactPhone.trim(),
        contactWhatsapp: hostForm.contactWhatsapp.trim(),
        isActive: hostForm.isActive,
      };

      if (editingHost) {
        return cabinsApi.updateHost(editingHost.id, payload);
      }

      const parsed = createCabinHostSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues.map((i) => i.message).join(' · '));
      }
      return cabinsApi.createHost(parsed.data);
    },
    onSuccess: () => {
      setHostModalOpen(false);
      setEditingHost(null);
      setHostError(null);
      setFeedback({
        type: 'success',
        message: editingHost
          ? 'Entidad anfitriona actualizada.'
          : 'Entidad anfitriona creada y vinculada al usuario.',
      });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-hosts'] });
    },
    onError: (err) => {
      setHostError(err instanceof ApiClientError ? err.message : (err as Error).message);
    },
  });

  const cancelBookingMutation = useMutation({
    mutationFn: (id: string) => cabinsApi.cancelBooking(id, 'Cancelada desde administración'),
    onSuccess: () => {
      setFeedback({ type: 'success', message: 'Reserva de cabaña cancelada.' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cabin-bookings'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        message: err instanceof ApiClientError ? err.message : (err as Error).message,
      });
    },
  });

  // --- Helpers ---
  function openCreateCabin() {
    setEditingCabin(null);
    setCabinError(null);
    setCabinSection('general');
    const scopedHost =
      activeCabinHostId !== 'all' ? hosts.find((h) => h.id === activeCabinHostId) : undefined;
    const defaultHost = scopedHost ?? hosts.find((h) => h.isActive) ?? hosts[0];
    setCabinForm({
      hostId: defaultHost?.id ?? '',
      name: '',
      shortDesc: '',
      description: '',
      city: defaultHost?.city ?? '',
      department: defaultHost?.department ?? '',
      approxLocation: '',
      exactAddress: defaultHost?.exactAddress ?? '',
      arrivalInstructions: '',
      coverImageUrl: '',
      galleryUrls: [],
      maxGuests: 4,
      bedrooms: 1,
      beds: 2,
      bathrooms: 1,
      pricePerNight: 180000,
      availabilityStatus: 'disponible',
      isPublic: true,
      reviewModerationMode: 'heredar_global',
      exposeHostPhone: false,
      exposeHostAddress: false,
      services: [],
    });
    setCabinModalOpen(true);
  }

  function openEditCabin(cabin: CabinAdminItem) {
    setEditingCabin(cabin);
    setCabinError(null);
    setCabinSection('general');
    setCabinForm({
      hostId: cabin.hostId,
      name: cabin.name,
      shortDesc: cabin.shortDesc ?? '',
      description: cabin.description,
      city: cabin.city,
      department: cabin.department ?? '',
      approxLocation: cabin.approxLocation ?? '',
      exactAddress: cabin.exactAddress,
      arrivalInstructions: cabin.arrivalInstructions ?? '',
      coverImageUrl: cabin.coverImageUrl ?? '',
      galleryUrls: cabin.galleryUrls ?? [],
      maxGuests: cabin.maxGuests,
      bedrooms: cabin.bedrooms,
      beds: cabin.beds,
      bathrooms: cabin.bathrooms,
      pricePerNight: cabin.pricePerNight,
      availabilityStatus: cabin.availabilityStatus,
      isPublic: cabin.isPublic,
      reviewModerationMode: cabin.reviewModerationMode ?? 'heredar_global',
      exposeHostPhone: Boolean(cabin.exposeHostPhone),
      exposeHostAddress: Boolean(cabin.exposeHostAddress),
      services: (cabin.services ?? []).map((s) => ({
        id: s.id,
        catalogId: s.catalogId,
        name: s.name,
        category: s.category,
        description: s.description ?? '',
        price: s.price,
        isIncluded: s.isIncluded,
        isActive: s.isActive,
      })),
    });
    setCabinModalOpen(true);
  }

  function openCreateHost() {
    setEditingHost(null);
    setHostError(null);
    setHostSection('public');
    setHostForm({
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
    setHostModalOpen(true);
  }

  function openEditHost(host: CabinHostAdminItem) {
    setEditingHost(host);
    setHostError(null);
    setHostSection('public');
    setHostForm({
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
    setHostModalOpen(true);
  }

  async function handleGalleryUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setCabinError(null);
    setGalleryUploading(true);
    try {
      const remaining = Math.max(0, 12 - cabinForm.galleryUrls.length);
      const selected = Array.from(files).slice(0, remaining);
      const uploaded: string[] = [];
      for (const file of selected) {
        const res = await uploadMediaImage(file, 'cabins');
        uploaded.push(res.url);
      }
      setCabinForm((prev) => ({
        ...prev,
        coverImageUrl: prev.coverImageUrl || uploaded[0] || '',
        galleryUrls: [...prev.galleryUrls, ...uploaded].slice(0, 12),
      }));
    } catch (err) {
      setCabinError(err instanceof Error ? err.message : 'No se pudieron subir las fotografías.');
    } finally {
      setGalleryUploading(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }

  function addServiceFromCatalog(item: ServiceCatalogItem) {
    setCabinForm((f) => ({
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
          isActive: true,
        },
      ],
    }));
  }

  function addCustomCabinService() {
    setCabinForm((f) => ({
      ...f,
      services: [
        ...f.services,
        {
          catalogId: null,
          name: '',
          category: 'comodidades',
          description: '',
          price: 0,
          isIncluded: true,
          isActive: true,
        },
      ],
    }));
  }

  const currentSectionIdx = CABIN_MODAL_SECTIONS.findIndex((s) => s.id === cabinSection);
  const hasOwnHost = hosts.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-brand-forest">
            Alojamiento y Cabañas
          </h1>
          <p className="text-sm text-brand-ink/70">
            Administra cabañas, entidades anfitrionas, tarifas, disponibilidad, servicios
            clasificados y reservas con privacidad de contacto hasta confirmar el pago.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canManageHosts && (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/cabanas/entidades">
                <Building2 className="mr-1.5 h-4 w-4 text-brand-forest" />
                Entidades ({hosts.length})
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/cabanas/servicios">
              <Sparkles className="mr-1.5 h-4 w-4 text-brand-ochre" />
              Servicios ({catalogItems.length})
            </Link>
          </Button>
          {activeTab === 'cabins' && canCreateCabin && (
            <Button onClick={openCreateCabin} disabled={!canManageAll && !hasOwnHost}>
              <Plus className="mr-2 h-4 w-4" />
              Nueva cabaña
            </Button>
          )}
          {activeTab === 'hosts' && canManageHosts && (
            <Button onClick={openCreateHost}>
              <Plus className="mr-2 h-4 w-4" />
              Nueva entidad anfitriona
            </Button>
          )}
        </div>
      </div>

      {!canManageAll && !hostsQuery.isLoading && !hasOwnHost && (
        <Alert variant="info">
          Tu cuenta aún no está vinculada a una Entidad Anfitriona. Solicita al Administrador
          general que te asocie a una empresa o entidad administradora de cabañas para comenzar a
          publicar.
        </Alert>
      )}

      {/* Pestañas */}
      <div className="flex flex-wrap gap-2 border-b border-brand-forest/15 pb-3">
        <Button
          variant={activeTab === 'cabins' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveTab('cabins')}
        >
          <BedDouble className="mr-2 h-4 w-4" />
          Cabañas ({cabins.length})
        </Button>
        <Button
          variant={activeTab === 'bookings' ? 'default' : 'outline'}
          size="sm"
          onClick={() => setActiveTab('bookings')}
        >
          <CalendarDays className="mr-2 h-4 w-4" />
          Reservas ({bookings.length})
        </Button>
        {canManageHosts && (
          <Button
            variant={activeTab === 'hosts' ? 'default' : 'outline'}
            size="sm"
            onClick={() => setActiveTab('hosts')}
          >
            <Building2 className="mr-2 h-4 w-4" />
            Entidades Anfitrionas ({hosts.length})
          </Button>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'success' ? 'success' : 'error'}>
          {feedback.message}
        </Alert>
      )}

      {/* TAB 1: CABAÑAS */}
      {activeTab === 'cabins' && (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-xl">
                {canManageAll ? 'Todas las cabañas registradas' : 'Mis cabañas administradas'} (
                {filteredCabins.length})
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <TableExportButton
                  fileName="cabanas_registradas"
                  sheetName="Cabañas"
                  entityScope="cabin_host"
                  rows={filteredCabins}
                  columns={[
                    { header: 'Cabaña', value: (c) => c.name },
                    { header: 'Entidad anfitriona', value: (c) => c.host.name },
                    { header: 'Ciudad', value: (c) => c.city },
                    { header: 'Departamento', value: (c) => c.department ?? '' },
                    { header: 'Tarifa noche (COP)', value: (c) => c.pricePerNight },
                    { header: 'Huéspedes máx.', value: (c) => c.maxGuests },
                    { header: 'Habitaciones', value: (c) => c.bedrooms },
                    { header: 'Camas', value: (c) => c.beds },
                    { header: 'Baños', value: (c) => c.bathrooms },
                    { header: 'Disponibilidad', value: (c) => CABIN_AVAILABILITY_LABELS[c.availabilityStatus] },
                    { header: 'Pública', value: (c) => c.isPublic },
                    { header: 'Calificación', value: (c) => c.ratingAvg },
                  ]}
                />
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                  <Input
                    value={cabinSearch}
                    onChange={(e) => setCabinSearch(e.target.value)}
                    placeholder="Buscar cabaña, ciudad o entidad..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
                <div className="w-44">
                  <SearchableSelect
                    size="sm"
                    value={availabilityFilter}
                    onChange={(val) => setAvailabilityFilter(val as CabinAvailabilityStatus | '')}
                    searchPlaceholder="Buscar estado..."
                    options={[
                      { value: '', label: 'Todos los estados' },
                      ...CABIN_AVAILABILITY_STATUSES.map((st) => ({
                        value: st,
                        label: CABIN_AVAILABILITY_LABELS[st],
                      })),
                    ]}
                  />
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {cabinsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando cabañas...
              </div>
            ) : filteredCabins.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                {cabins.length === 0
                  ? 'No hay cabañas registradas aún. Haz clic en "Nueva cabaña" para publicar el primer espacio.'
                  : 'No se encontraron cabañas con los filtros seleccionados.'}
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {cabinsPagination.paginatedItems.map((cabin) => {
                  const coverSrc = resolveMediaUrl(cabin.coverImageUrl ?? cabin.galleryUrls[0]);
                  return (
                    <div
                      key={cabin.id}
                      className="flex flex-col overflow-hidden rounded-xl border border-brand-forest/15 bg-white shadow-xs"
                    >
                      <div className="relative h-44 bg-brand-sand/50">
                        {coverSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={coverSrc}
                            alt={cabin.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-brand-forest/40">
                            <BedDouble className="h-10 w-10" />
                          </div>
                        )}
                        <div className="absolute left-3 top-3 flex gap-1.5">
                          <Badge variant={CABIN_AVAILABILITY_VARIANTS[cabin.availabilityStatus]}>
                            {CABIN_AVAILABILITY_LABELS[cabin.availabilityStatus]}
                          </Badge>
                          {!cabin.isPublic && <Badge variant="muted">Oculta</Badge>}
                        </div>
                        <div className="absolute bottom-3 right-3 rounded-full bg-brand-forest/90 px-2.5 py-1 text-xs font-semibold text-white">
                          {formatCurrencyCOP(cabin.pricePerNight)} / noche
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col space-y-3 p-4">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-lg font-semibold text-brand-forest">
                              {cabin.name}
                            </h3>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-ochre">
                              <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-500" />
                              {cabin.ratingCount > 0 ? cabin.ratingAvg.toFixed(1) : 'Nueva'}
                            </span>
                          </div>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-brand-ink/70">
                            <MapPin className="h-3.5 w-3.5 text-brand-ochre" />
                            {cabin.city}
                            {cabin.department ? `, ${cabin.department}` : ''}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-brand-ink/60">
                            <Building2 className="h-3.5 w-3.5" />
                            {cabin.host.name}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs text-brand-ink/75">
                          <span className="inline-flex items-center gap-1 rounded-md bg-brand-sand/50 px-2 py-0.5">
                            <Users className="h-3 w-3" /> {cabin.maxGuests} huéspedes
                          </span>
                          <span className="rounded-md bg-brand-sand/50 px-2 py-0.5">
                            {cabin.bedrooms} hab · {cabin.beds} camas · {cabin.bathrooms} baños
                          </span>
                          <span className="rounded-md bg-brand-sand/50 px-2 py-0.5">
                            {cabin.services.length} servicio(s)
                          </span>
                        </div>

                        <p className="flex items-start gap-1.5 rounded-md bg-brand-cream/70 p-2 text-[11px] text-brand-ink/70">
                          <Lock className="mt-0.5 h-3 w-3 shrink-0 text-brand-forest" />
                          <span className="line-clamp-2">
                            <strong>Privado:</strong> {cabin.exactAddress}
                          </span>
                        </p>

                        {/* Cambio rápido de disponibilidad */}
                        {canManageAvail && (
                          <div className="space-y-1 pt-1">
                            <Label className="text-[11px] text-brand-ink/65">
                              Estado rápido de disponibilidad
                            </Label>
                            <select
                              value={cabin.availabilityStatus}
                              disabled={availabilityMutation.isPending}
                              onChange={(e) =>
                                availabilityMutation.mutate({
                                  id: cabin.id,
                                  status: e.target.value as CabinAvailabilityStatus,
                                })
                              }
                              className="h-9 w-full rounded-md border border-brand-forest/20 bg-white px-2.5 text-xs font-medium text-brand-forest"
                            >
                              {CABIN_AVAILABILITY_STATUSES.map((st) => (
                                <option key={st} value={st}>
                                  {CABIN_AVAILABILITY_LABELS[st]}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="mt-auto flex items-center justify-end gap-2 border-t border-brand-forest/10 pt-3">
                          {canUpdateCabin && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEditCabin(cabin)}
                            >
                              <Edit3 className="mr-1.5 h-3.5 w-3.5" />
                              Editar
                            </Button>
                          )}
                          {canManageAll && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-700 hover:bg-red-50"
                              onClick={() => deleteCabinMutation.mutate(cabin.id)}
                              title="Eliminar cabaña (solo Admin general)"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <TablePagination
              page={cabinsPagination.page}
              totalPages={cabinsPagination.totalPages}
              totalItems={cabinsPagination.total}
              pageSize={cabinsPagination.pageSize}
              pageSizeOptions={[6, 9, 18, 36]}
              onPageChange={cabinsPagination.setPage}
              onPageSizeChange={cabinsPagination.setPageSize}
              itemLabel="cabañas"
            />
          </CardContent>
        </Card>
      )}

      {/* TAB 2: RESERVAS DE CABAÑAS */}
      {activeTab === 'bookings' && (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-xl">
                Reservas de Cabañas ({filteredBookings.length})
              </CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <TableExportButton
                  fileName="reservas_cabanas"
                  sheetName="Reservas Cabañas"
                  entityScope="cabin_host"
                  rows={filteredBookings}
                  columns={[
                    { header: 'Código', value: (b) => b.code },
                    { header: 'Cabaña', value: (b) => b.cabinName },
                    { header: 'Entidad', value: (b) => b.hostName },
                    { header: 'Ciudad', value: (b) => b.cabinCity },
                    { header: 'Huésped', value: (b) => b.guestName },
                    { header: 'Correo', value: (b) => b.guestEmail },
                    { header: 'Check-in', value: (b) => b.checkIn.slice(0, 10) },
                    { header: 'Check-out', value: (b) => b.checkOut.slice(0, 10) },
                    { header: 'Noches', value: (b) => b.nights },
                    { header: 'Huéspedes', value: (b) => b.guests },
                    { header: 'Total (COP)', value: (b) => b.totalAmount },
                    { header: 'Estado', value: (b) => CABIN_BOOKING_STATUS_LABELS[b.status] },
                  ]}
                />
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-brand-ink/45" />
                  <Input
                    value={bookingSearch}
                    onChange={(e) => setBookingSearch(e.target.value)}
                    placeholder="Buscar por código, cabaña o huésped..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>
              </div>
            </div>
            <p className="text-xs text-brand-ink/65">
              Los datos exactos de ubicación y contacto de la entidad anfitriona se liberan al
              huésped únicamente cuando el pago es verificado y la reserva pasa a &ldquo;Confirmada&rdquo;.
            </p>
          </CardHeader>
          <CardContent>
            {bookingsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando reservas...
              </div>
            ) : filteredBookings.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                {bookings.length === 0
                  ? 'No hay reservas de cabañas registradas aún.'
                  : 'No se encontraron reservas con ese criterio.'}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-brand-forest/15 text-xs uppercase text-brand-ink/60">
                      <th className="py-3 pr-4">Código / Cabaña</th>
                      <th className="py-3 pr-4">Huésped</th>
                      <th className="py-3 pr-4">Estancia</th>
                      <th className="py-3 pr-4">Total</th>
                      <th className="py-3 pr-4">Estado</th>
                      {canReadPayments && <th className="py-3 pr-4">Pagos y Comprobante</th>}
                      <th className="py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-forest/10">
                    {bookingsPagination.paginatedItems.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 pr-4">
                          <p className="font-mono text-xs font-semibold text-brand-forest">
                            {b.code}
                          </p>
                          <p className="text-xs font-medium text-brand-ink">{b.cabinName}</p>
                          <p className="text-[11px] text-brand-ink/60">
                            {b.cabinCity} · {b.hostName}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          <p className="font-medium text-brand-forest">{b.guestName}</p>
                          <p className="text-brand-ink/65">{b.guestEmail}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-brand-ink/80">
                          <p>
                            {b.checkIn.slice(0, 10)} → {b.checkOut.slice(0, 10)}
                          </p>
                          <p className="text-[11px] text-brand-ink/60">
                            {b.nights} noche(s) · {b.guests} huésped(es)
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-brand-forest">
                          {formatCurrencyCOP(b.totalAmount)}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge variant={CABIN_BOOKING_STATUS_VARIANTS[b.status]}>
                            {CABIN_BOOKING_STATUS_LABELS[b.status]}
                          </Badge>
                        </td>
                        {canReadPayments && (
                          <td className="py-3 pr-4">
                            <AdminRowPaymentsCell
                              payments={paymentsByBooking.get(b.id) ?? []}
                              canVerify={canVerifyPayments}
                              onPreview={setPreviewTarget}
                              onVerify={setVerifyTarget}
                              onError={(message) => setFeedback({ type: 'error', message })}
                            />
                          </td>
                        )}
                        <td className="py-3 text-right">
                          {b.status === 'pendiente_pago' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-red-700 hover:bg-red-50"
                              onClick={() => cancelBookingMutation.mutate(b.id)}
                            >
                              Cancelar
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
              page={bookingsPagination.page}
              totalPages={bookingsPagination.totalPages}
              totalItems={bookingsPagination.total}
              pageSize={bookingsPagination.pageSize}
              onPageChange={bookingsPagination.setPage}
              onPageSizeChange={bookingsPagination.setPageSize}
              itemLabel="reservas"
            />
          </CardContent>
        </Card>
      )}

      {/* TAB 3: ENTIDADES ANFITRIONAS */}
      {activeTab === 'hosts' && canManageHosts && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-xl">
                Entidades y Empresas Anfitrionas ({hosts.length})
              </CardTitle>
              <p className="text-xs text-brand-ink/65">
                Vincula cada empresa o entidad administradora de cabañas a un usuario registrado (con
                rol <code className="font-mono">CABIN_ADMIN</code>) para que gestione sus propios
                espacios. Sus datos de contacto permanecen ocultos hasta que el cliente pague.
              </p>
            </div>
            <TableExportButton
              fileName="entidades_anfitrionas_cabanas"
              sheetName="Entidades"
              entityScope="cabin_host"
              rows={hosts}
              columns={[
                { header: 'Entidad', value: (h) => h.name },
                { header: 'Usuario vinculado', value: (h) => h.userName },
                { header: 'Correo', value: (h) => h.userEmail },
                { header: 'Ciudad', value: (h) => h.city },
                { header: 'Departamento', value: (h) => h.department ?? '' },
                { header: 'Cabañas', value: (h) => h.cabinsCount },
                { header: 'Activa', value: (h) => h.isActive },
              ]}
            />
          </CardHeader>
          <CardContent>
            {hostsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-brand-forest">
                <Loader2 className="h-4 w-4 animate-spin" />
                Cargando entidades...
              </div>
            ) : hosts.length === 0 ? (
              <p className="py-8 text-center text-sm text-brand-ink/65">
                No hay entidades anfitrionas creadas todavía. Crea una para vincular cabañas.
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
                    {hostsPagination.paginatedItems.map((host) => (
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
                            {host.contactPhone} · {host.contactEmail}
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
                          <Button variant="ghost" size="sm" onClick={() => openEditHost(host)}>
                            <Edit3 className="h-4 w-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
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
      )}

      {/* MODAL CABAÑA (4 SECCIONES COMPACTAS) */}
      <Modal
        open={cabinModalOpen}
        onClose={() => setCabinModalOpen(false)}
        title={editingCabin ? `Editar cabaña: ${editingCabin.name}` : 'Nueva cabaña'}
        description="Completa las 4 secciones compactas para publicar o actualizar tu espacio."
        maxWidthClassName="max-w-3xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5 border-b border-brand-forest/15 pb-3">
            {CABIN_MODAL_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setCabinSection(sec.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  cabinSection === sec.id
                    ? 'bg-brand-forest text-white shadow-xs'
                    : 'bg-brand-sand/60 text-brand-forest hover:bg-brand-sand'
                }`}
              >
                {sec.label}
              </button>
            ))}
          </div>

          {cabinError && <Alert variant="error">{cabinError}</Alert>}

          {/* SECCIÓN 1: GENERAL Y UBICACIÓN */}
          {cabinSection === 'general' && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {(canManageAll || hosts.length > 1) && (
                  <div className="space-y-1">
                    <Label>Entidad anfitriona *</Label>
                    <SearchableSelect
                      value={cabinForm.hostId}
                      onChange={(val) => setCabinForm((f) => ({ ...f, hostId: val }))}
                      placeholder="Selecciona una entidad..."
                      searchPlaceholder="Buscar entidad o ciudad..."
                      options={hosts.map((h) => ({
                        value: h.id,
                        label: h.name,
                        description: h.city,
                      }))}
                    />
                  </div>
                )}
                <div className={`space-y-1 ${canManageAll || hosts.length > 1 ? '' : 'sm:col-span-2'}`}>
                  <Label>Nombre de la cabaña *</Label>
                  <Input
                    value={cabinForm.name}
                    onChange={(e) => setCabinForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Cabaña El Colibrí del Bosque"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Ciudad / Municipio *</Label>
                  <Input
                    value={cabinForm.city}
                    onChange={(e) => setCabinForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Sibundoy"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Departamento</Label>
                  <Input
                    value={cabinForm.department}
                    onChange={(e) => setCabinForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Sector aproximado (público)</Label>
                  <Input
                    value={cabinForm.approxLocation}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, approxLocation: e.target.value }))
                    }
                    placeholder="Ej: A 10 min del parque central"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-brand-ochre/35 bg-brand-sand/30 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-brand-forest">
                  <Lock className="h-3.5 w-3.5 text-brand-ochre" />
                  Datos privados de llegada (visibles para el huésped SOLO tras confirmar el pago)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Dirección exacta *</Label>
                    <Input
                      value={cabinForm.exactAddress}
                      onChange={(e) =>
                        setCabinForm((f) => ({ ...f, exactAddress: e.target.value }))
                      }
                      placeholder="Vereda, km, referencia exacta"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Indicaciones de llegada (opcional)</Label>
                    <Input
                      value={cabinForm.arrivalInstructions}
                      onChange={(e) =>
                        setCabinForm((f) => ({ ...f, arrivalInstructions: e.target.value }))
                      }
                      placeholder="Ej: Portón de madera frente a la quebrada"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Resumen corto</Label>
                <Input
                  value={cabinForm.shortDesc}
                  onChange={(e) => setCabinForm((f) => ({ ...f, shortDesc: e.target.value }))}
                  placeholder="Frase atractiva para la tarjeta del catálogo"
                />
              </div>

              <div className="space-y-1">
                <Label>Descripción completa *</Label>
                <textarea
                  rows={3}
                  value={cabinForm.description}
                  onChange={(e) => setCabinForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                  placeholder="Describe los espacios, vistas, entorno natural y reglas de la estancia..."
                />
              </div>
            </div>
          )}

          {/* SECCIÓN 2: CAPACIDAD, TARIFA Y ESTADO */}
          {cabinSection === 'rates' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Tarifa por noche (COP) *</Label>
                  <Input
                    type="number"
                    min={0}
                    value={cabinForm.pricePerNight}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, pricePerNight: Number(e.target.value) }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Estado de disponibilidad</Label>
                  <select
                    value={cabinForm.availabilityStatus}
                    onChange={(e) =>
                      setCabinForm((f) => ({
                        ...f,
                        availabilityStatus: e.target.value as CabinAvailabilityStatus,
                      }))
                    }
                    className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                  >
                    {CABIN_AVAILABILITY_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {CABIN_AVAILABILITY_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label>Huéspedes máx.</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={cabinForm.maxGuests}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, maxGuests: Number(e.target.value) }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Habitaciones</Label>
                  <Input
                    type="number"
                    min={1}
                    max={30}
                    value={cabinForm.bedrooms}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, bedrooms: Number(e.target.value) }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Camas</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={cabinForm.beds}
                    onChange={(e) => setCabinForm((f) => ({ ...f, beds: Number(e.target.value) }))}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Baños</Label>
                  <Input
                    type="number"
                    min={1}
                    max={20}
                    value={cabinForm.bathrooms}
                    onChange={(e) =>
                      setCabinForm((f) => ({ ...f, bathrooms: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-brand-forest/15 bg-brand-sand/30 p-3 text-xs font-medium text-brand-forest">
                <input
                  type="checkbox"
                  checked={cabinForm.isPublic}
                  onChange={(e) => setCabinForm((f) => ({ ...f, isPublic: e.target.checked }))}
                  className="accent-brand-forest"
                />
                Publicar esta cabaña en el catálogo público (las cabañas &ldquo;Inactivas&rdquo; se
                ocultan automáticamente)
              </label>

              {canManageAll && (
                <div className="space-y-3 rounded-lg border border-brand-ochre/35 bg-brand-sand/25 p-3">
                  <p className="text-xs font-semibold text-brand-forest">
                    Control Suma Kaugsai: visibilidad puntual y moderación de reseñas
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>Moderación de calificaciones en esta cabaña</Label>
                      <select
                        value={cabinForm.reviewModerationMode}
                        onChange={(e) =>
                          setCabinForm((f) => ({
                            ...f,
                            reviewModerationMode: e.target.value as ReviewModerationMode,
                          }))
                        }
                        className="h-10 w-full rounded-md border border-brand-forest/20 bg-white px-3 text-sm"
                      >
                        <option value="heredar_global">Heredar configuración global</option>
                        <option value="revision_manual">Revisión manual por Suma Kaugsai</option>
                        <option value="automatica">Publicación automática</option>
                      </select>
                    </div>
                    <div className="flex flex-col justify-center gap-2 pt-2 sm:pt-5">
                      <label className="flex items-center gap-2 text-xs text-brand-forest">
                        <input
                          type="checkbox"
                          checked={cabinForm.exposeHostPhone}
                          onChange={(e) =>
                            setCabinForm((f) => ({ ...f, exposeHostPhone: e.target.checked }))
                          }
                          className="accent-brand-forest"
                        />
                        Mostrar teléfono/WhatsApp del anfitrión en esta ficha
                      </label>
                      <label className="flex items-center gap-2 text-xs text-brand-forest">
                        <input
                          type="checkbox"
                          checked={cabinForm.exposeHostAddress}
                          onChange={(e) =>
                            setCabinForm((f) => ({ ...f, exposeHostAddress: e.target.checked }))
                          }
                          className="accent-brand-forest"
                        />
                        Mostrar dirección pública del anfitrión en esta ficha
                      </label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECCIÓN 3: FOTOGRAFÍAS */}
          {cabinSection === 'photos' && (
            <div className="space-y-4">
              <ImageUploadField
                label="Fotografía principal (portada)"
                category="cabins"
                value={cabinForm.coverImageUrl}
                onChange={(url) => setCabinForm((f) => ({ ...f, coverImageUrl: url }))}
                helperText="Se mostrará como imagen destacada en el listado público de cabañas."
              />

              <div className="space-y-2 rounded-lg border border-brand-forest/15 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-brand-forest">
                      Galería de fotografías ({cabinForm.galleryUrls.length}/12)
                    </p>
                    <p className="text-[11px] text-brand-ink/60">
                      Sube varias fotos del interior, exterior, habitaciones y entorno natural.
                    </p>
                  </div>
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleGalleryUpload(e.target.files)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={galleryUploading || cabinForm.galleryUrls.length >= 12}
                    onClick={() => galleryInputRef.current?.click()}
                  >
                    {galleryUploading ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    Agregar fotos
                  </Button>
                </div>

                {cabinForm.galleryUrls.length > 0 && (
                  <div className="grid grid-cols-3 gap-2 pt-2 sm:grid-cols-4">
                    {cabinForm.galleryUrls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="group relative aspect-video overflow-hidden rounded-md border border-brand-forest/15 bg-brand-sand/40"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveMediaUrl(url) ?? url}
                          alt={`Foto ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCabinForm((prev) => ({
                              ...prev,
                              galleryUrls: prev.galleryUrls.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute right-1 top-1 rounded-full bg-brand-ink/75 p-1 text-white hover:bg-red-600"
                          title="Quitar foto"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECCIÓN 4: SERVICIOS CLASIFICADOS */}
          {cabinSection === 'services' && (
            <div className="space-y-3">
              <div className="rounded-lg bg-brand-sand/40 p-3">
                <p className="mb-2 text-xs font-semibold text-brand-forest">
                  Agregar rápidamente desde el catálogo clasificado:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeCatalogItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => addServiceFromCatalog(item)}
                      className="rounded-full border border-brand-forest/20 bg-white px-2.5 py-1 text-xs text-brand-forest transition-colors hover:bg-brand-forest hover:text-white"
                    >
                      + {item.name}{' '}
                      <span className="opacity-70">
                        ({CEREMONY_SERVICE_CATEGORY_LABELS[item.category]})
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={addCustomCabinService}
                    className="rounded-full border border-dashed border-brand-ochre bg-brand-ochre/10 px-2.5 py-1 text-xs font-semibold text-brand-forest hover:bg-brand-ochre/20"
                  >
                    + Servicio personalizado
                  </button>
                </div>
              </div>

              {cabinForm.services.length === 0 ? (
                <p className="py-4 text-center text-xs text-brand-ink/60">
                  Aún no has agregado servicios o comodidades a esta cabaña.
                </p>
              ) : (
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                  {cabinForm.services.map((srv, idx) => (
                    <div
                      key={idx}
                      className="grid gap-2 rounded-lg border border-brand-forest/15 bg-white p-2.5 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <Input
                          value={srv.name}
                          onChange={(e) =>
                            setCabinForm((f) => ({
                              ...f,
                              services: f.services.map((s, i) =>
                                i === idx ? { ...s, name: e.target.value } : s,
                              ),
                            }))
                          }
                          placeholder="Nombre del servicio"
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <select
                          value={srv.category}
                          onChange={(e) =>
                            setCabinForm((f) => ({
                              ...f,
                              services: f.services.map((s, i) =>
                                i === idx
                                  ? { ...s, category: e.target.value as CeremonyServiceCategory }
                                  : s,
                              ),
                            }))
                          }
                          className="h-9 w-full rounded-md border border-brand-forest/20 bg-white px-2 text-xs"
                        >
                          {CEREMONY_SERVICE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {CEREMONY_SERVICE_CATEGORY_LABELS[cat]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2 sm:col-span-4">
                        <label className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-brand-forest">
                          <input
                            type="checkbox"
                            checked={srv.isIncluded}
                            onChange={(e) =>
                              setCabinForm((f) => ({
                                ...f,
                                services: f.services.map((s, i) =>
                                  i === idx
                                    ? {
                                        ...s,
                                        isIncluded: e.target.checked,
                                        price: e.target.checked ? 0 : s.price,
                                      }
                                    : s,
                                ),
                              }))
                            }
                            className="accent-brand-forest"
                          />
                          Incluido
                        </label>
                        {!srv.isIncluded && (
                          <Input
                            type="number"
                            min={0}
                            value={srv.price}
                            onChange={(e) =>
                              setCabinForm((f) => ({
                                ...f,
                                services: f.services.map((s, i) =>
                                  i === idx ? { ...s, price: Number(e.target.value) } : s,
                                ),
                              }))
                            }
                            placeholder="COP"
                            className="h-9 text-xs"
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCabinForm((f) => ({
                              ...f,
                              services: f.services.filter((_, i) => i !== idx),
                            }))
                          }
                          className="rounded p-1 text-red-700 hover:bg-red-50"
                          title="Eliminar servicio"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer de navegación del modal */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setCabinModalOpen(false)}>
              Cancelar
            </Button>
            <div className="flex items-center gap-2">
              {currentSectionIdx > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCabinSection(CABIN_MODAL_SECTIONS[currentSectionIdx - 1].id)}
                >
                  ← Anterior
                </Button>
              )}
              {currentSectionIdx < CABIN_MODAL_SECTIONS.length - 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCabinSection(CABIN_MODAL_SECTIONS[currentSectionIdx + 1].id)}
                >
                  Siguiente →
                </Button>
              )}
              <Button disabled={saveCabinMutation.isPending} onClick={() => saveCabinMutation.mutate()}>
                {saveCabinMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Guardar cabaña
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      {/* MODAL ENTIDAD ANFITRIONA (2 SECCIONES COMPACTAS) */}
      <Modal
        open={hostModalOpen}
        onClose={() => setHostModalOpen(false)}
        title={editingHost ? 'Editar entidad anfitriona' : 'Nueva entidad anfitriona'}
        description="Asocia una empresa o administrador de cabañas a un usuario existente."
        maxWidthClassName="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex gap-1.5 border-b border-brand-forest/15 pb-3">
            <button
              type="button"
              onClick={() => setHostSection('public')}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                hostSection === 'public'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest'
              }`}
            >
              1. Perfil Público y Usuario
            </button>
            <button
              type="button"
              onClick={() => setHostSection('private')}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                hostSection === 'private'
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-sand/60 text-brand-forest'
              }`}
            >
              2. Contacto Privado (post-pago)
            </button>
          </div>

          {hostError && <Alert variant="error">{hostError}</Alert>}

          {hostSection === 'public' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Usuario administrador vinculado *</Label>
                <select
                  value={hostForm.userId}
                  onChange={(e) => setHostForm((f) => ({ ...f, userId: e.target.value }))}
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
                    value={hostForm.name}
                    onChange={(e) => setHostForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ej: Eco-Refugio Valle de Sibundoy"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Ciudad *</Label>
                  <Input
                    value={hostForm.city}
                    onChange={(e) => setHostForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="Ej: Sibundoy"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label>Breve descripción pública de la entidad *</Label>
                <textarea
                  rows={2}
                  value={hostForm.shortDesc}
                  onChange={(e) => setHostForm((f) => ({ ...f, shortDesc: e.target.value }))}
                  placeholder="Presentación breve visible en el catálogo (sin teléfonos ni correo)"
                  className="w-full rounded-md border border-brand-forest/20 bg-white px-3 py-2 text-sm"
                />
              </div>

              <ImageUploadField
                label="Logo o imagen de la entidad (opcional)"
                category="cabins"
                value={hostForm.logoUrl}
                onChange={(url) => setHostForm((f) => ({ ...f, logoUrl: url }))}
              />
            </div>
          ) : (
            <div className="space-y-3">
              <Alert variant="info">
                Estos datos se mantienen ocultos en las búsquedas públicas y solo se entregan al
                huésped cuando su pago es verificado.
              </Alert>
              <div className="space-y-1">
                <Label>Dirección exacta principal *</Label>
                <Input
                  value={hostForm.exactAddress}
                  onChange={(e) => setHostForm((f) => ({ ...f, exactAddress: e.target.value }))}
                  placeholder="Dirección completa de la sede o recepción"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Correo de contacto *</Label>
                  <Input
                    type="email"
                    value={hostForm.contactEmail}
                    onChange={(e) => setHostForm((f) => ({ ...f, contactEmail: e.target.value }))}
                    placeholder="reservas@entidad.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Teléfono *</Label>
                  <Input
                    value={hostForm.contactPhone}
                    onChange={(e) => setHostForm((f) => ({ ...f, contactPhone: e.target.value }))}
                    placeholder="+57 300 000 0000"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>WhatsApp (opcional)</Label>
                  <Input
                    value={hostForm.contactWhatsapp}
                    onChange={(e) =>
                      setHostForm((f) => ({ ...f, contactWhatsapp: e.target.value }))
                    }
                    placeholder="+57 300 000 0000"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Departamento</Label>
                  <Input
                    value={hostForm.department}
                    onChange={(e) => setHostForm((f) => ({ ...f, department: e.target.value }))}
                    placeholder="Ej: Putumayo"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-brand-forest">
                <input
                  type="checkbox"
                  checked={hostForm.isActive}
                  onChange={(e) => setHostForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="accent-brand-forest"
                />
                Entidad activa
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-brand-forest/15 pt-3">
            <Button variant="outline" onClick={() => setHostModalOpen(false)}>
              Cancelar
            </Button>
            <Button disabled={saveHostMutation.isPending} onClick={() => saveHostMutation.mutate()}>
              {saveHostMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar entidad
            </Button>
          </div>
        </div>
      </Modal>

      <QuickVerifyPaymentModal
        target={verifyTarget}
        onClose={() => setVerifyTarget(null)}
        onSuccess={(updated) =>
          setFeedback({
            type: 'success',
            message:
              updated.status === 'verificado'
                ? `Pago ${updated.referenceCode} verificado y reserva de cabaña confirmada.`
                : `Pago ${updated.referenceCode} marcado como rechazado.`,
          })
        }
      />

      <ProofPreviewModal target={previewTarget} onClose={() => setPreviewTarget(null)} />
    </div>
  );
}

export default function AdminCabinsPage() {
  return (
    <AuthGuard
      requiredAnyPermission={[
        PERMISSIONS.CABINS_READ,
        PERMISSIONS.CABINS_READ_OWN,
        PERMISSIONS.CABINS_MANAGE_ALL,
      ]}
    >
      <AdminCabinsContent />
    </AuthGuard>
  );
}
