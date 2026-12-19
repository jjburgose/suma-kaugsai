import type {
  CabinAdminItem,
  CabinAvailabilityStatus,
  CabinBookingItem,
  CabinHostAdminItem,
  CabinPublicDetail,
  CabinPublicItem,
  CabinReviewItem,
  CeremonyServiceCategory,
  PublicCabinHostDetail,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCabinBookingInput,
  CreateCabinHostInput,
  CreateCabinInput,
  CreateCabinReviewInput,
  RequestEntityAddonsInput,
  UpdateCabinHostGovernanceInput,
  UpdateCabinHostInput,
  UpdateCabinInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export interface SearchPublicCabinsParams {
  page?: number;
  limit?: number;
  search?: string;
  city?: string;
  hostName?: string;
  minGuests?: number;
  maxPrice?: number;
  minRating?: number;
  serviceCategory?: CeremonyServiceCategory;
  onlyAvailable?: boolean;
}

export const cabinsApi = {
  // --- Público (sin exponer dirección exacta ni contactos del anfitrión) ---
  searchPublic(params?: SearchPublicCabinsParams): Promise<CabinPublicItem[]> {
    const sp = new URLSearchParams();
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.city?.trim()) sp.set('city', params.city.trim());
    if (params?.hostName?.trim()) sp.set('host', params.hostName.trim());
    if (params?.minGuests) sp.set('minGuests', String(params.minGuests));
    if (params?.maxPrice) sp.set('maxPrice', String(params.maxPrice));
    if (params?.minRating) sp.set('minRating', String(params.minRating));
    if (params?.serviceCategory) sp.set('serviceCategory', params.serviceCategory);
    if (params?.onlyAvailable) sp.set('onlyAvailable', 'true');
    const qs = sp.toString();
    return apiRequest<CabinPublicItem[]>(
      `/cabins/public${qs ? `?${qs}` : ''}`,
      { skipAuth: true },
    );
  },

  getPublicDetail(slugOrId: string): Promise<CabinPublicDetail> {
    return apiRequest<CabinPublicDetail>(`/cabins/public/${encodeURIComponent(slugOrId)}`, {
      skipAuth: true,
    });
  },

  getPublicHostDetail(slug: string): Promise<PublicCabinHostDetail> {
    return apiRequest<PublicCabinHostDetail>(
      `/cabins/hosts/public/${encodeURIComponent(slug)}`,
      { skipAuth: true },
    );
  },

  // --- Entidades Anfitrionas (Admin / CABIN_ADMIN propio) ---
  listHosts(includeInactive = true): Promise<CabinHostAdminItem[]> {
    const qs = includeInactive ? '?includeInactive=true' : '';
    return apiRequest<CabinHostAdminItem[]>(`/cabins/hosts${qs}`);
  },

  createHost(input: CreateCabinHostInput): Promise<CabinHostAdminItem> {
    return apiRequest<CabinHostAdminItem>('/cabins/hosts', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateHost(id: string, input: UpdateCabinHostInput): Promise<CabinHostAdminItem> {
    return apiRequest<CabinHostAdminItem>(`/cabins/hosts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  requestHostAddons(id: string, input: RequestEntityAddonsInput): Promise<CabinHostAdminItem> {
    return apiRequest<CabinHostAdminItem>(`/cabins/hosts/${id}/addons/request`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateHostGovernance(
    id: string,
    input: UpdateCabinHostGovernanceInput,
  ): Promise<CabinHostAdminItem> {
    return apiRequest<CabinHostAdminItem>(`/cabins/hosts/${id}/governance`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  // --- Cabañas (Admin / CABIN_ADMIN propio) ---
  listAdminCabins(): Promise<CabinAdminItem[]> {
    return apiRequest<CabinAdminItem[]>('/cabins');
  },

  createCabin(input: CreateCabinInput): Promise<CabinAdminItem> {
    return apiRequest<CabinAdminItem>('/cabins', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCabin(id: string, input: UpdateCabinInput): Promise<CabinAdminItem> {
    return apiRequest<CabinAdminItem>(`/cabins/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  updateAvailability(
    id: string,
    availabilityStatus: CabinAvailabilityStatus,
  ): Promise<CabinAdminItem> {
    return apiRequest<CabinAdminItem>(`/cabins/${id}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({ availabilityStatus }),
    });
  },

  deleteCabin(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/cabins/${id}`, { method: 'DELETE' });
  },

  // --- Reservas de Cabañas (con desbloqueo post-pago) ---
  listBookings(scope?: 'mine' | 'all'): Promise<CabinBookingItem[]> {
    const qs = scope ? `?scope=${scope}` : '';
    return apiRequest<CabinBookingItem[]>(`/cabins/bookings${qs}`);
  },

  createBooking(input: CreateCabinBookingInput): Promise<CabinBookingItem> {
    return apiRequest<CabinBookingItem>('/cabins/bookings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  cancelBooking(id: string, reason?: string): Promise<CabinBookingItem> {
    return apiRequest<CabinBookingItem>(`/cabins/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  // --- Calificaciones y Reseñas Verificadas ---
  createReview(cabinId: string, input: CreateCabinReviewInput): Promise<CabinReviewItem> {
    return apiRequest<CabinReviewItem>(`/cabins/${cabinId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
