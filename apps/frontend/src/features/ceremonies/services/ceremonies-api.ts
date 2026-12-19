import type {
  CeremonyItem,
  HealthScreeningDecryptedResponse,
  HealthScreeningMeta,
  MalocaItem,
  NotificationItem,
  PaginatedResult,
  ReservationDetail,
  ReservationListItem,
  SensitiveAccessLogItem,
  ServiceCatalogItem,
  ServiceScope,
  TaitaAdminItem,
  TaitaPublicItem,
} from '@suma-kaugsai/shared-types';
import type {
  AttendanceInput,
  CancelReservationInput,
  CreateCeremonyInput,
  CreateHealthScreeningInput,
  CreateMalocaInput,
  CreateReservationInput,
  CreateServiceCatalogInput,
  CreateTaitaInput,
  PublishCeremonyInput,
  ReviewDecisionInput,
  UpdateCeremonyInput,
  UpdateHealthScreeningReviewInput,
  UpdateMalocaInput,
  UpdateServiceCatalogInput,
  UpdateTaitaInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const ceremoniesApi = {
  // --- Público ---
  listPublicTaitas(): Promise<TaitaPublicItem[]> {
    return apiRequest<TaitaPublicItem[]>('/taitas/public', { skipAuth: true });
  },

  listPublicCeremonies(): Promise<CeremonyItem[]> {
    return apiRequest<CeremonyItem[]>('/ceremonies/public', { skipAuth: true });
  },

  getPublicCeremony(slugOrId: string): Promise<CeremonyItem> {
    return apiRequest<CeremonyItem>(`/ceremonies/public/${encodeURIComponent(slugOrId)}`, {
      skipAuth: true,
    });
  },

  // --- Admin Taitas ---
  listAdminTaitas(): Promise<TaitaAdminItem[]> {
    return apiRequest<TaitaAdminItem[]>('/taitas');
  },

  createTaita(input: CreateTaitaInput): Promise<TaitaAdminItem> {
    return apiRequest<TaitaAdminItem>('/taitas', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateTaita(id: string, input: UpdateTaitaInput): Promise<TaitaAdminItem> {
    return apiRequest<TaitaAdminItem>(`/taitas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteTaita(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/taitas/${id}`, { method: 'DELETE' });
  },

  // --- Admin / Taita Ceremonias ---
  listAdminCeremonies(status?: string): Promise<CeremonyItem[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<CeremonyItem[]>(`/ceremonies${qs}`);
  },

  createCeremony(input: CreateCeremonyInput): Promise<CeremonyItem> {
    return apiRequest<CeremonyItem>('/ceremonies', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCeremony(id: string, input: UpdateCeremonyInput): Promise<CeremonyItem> {
    return apiRequest<CeremonyItem>(`/ceremonies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  publishCeremony(id: string, input: PublishCeremonyInput): Promise<CeremonyItem> {
    return apiRequest<CeremonyItem>(`/ceremonies/${id}/publish`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteCeremony(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/ceremonies/${id}`, { method: 'DELETE' });
  },

  // --- Catálogo Reutilizable de Servicios Ceremoniales y Cabañas ---
  listServiceCatalog(includeInactive = false, scope?: ServiceScope): Promise<ServiceCatalogItem[]> {
    const sp = new URLSearchParams();
    if (includeInactive) sp.set('includeInactive', 'true');
    if (scope) sp.set('scope', scope);
    const qs = sp.toString();
    return apiRequest<ServiceCatalogItem[]>(`/ceremony-services/catalog${qs ? `?${qs}` : ''}`);
  },

  createServiceCatalog(input: CreateServiceCatalogInput): Promise<ServiceCatalogItem> {
    return apiRequest<ServiceCatalogItem>('/ceremony-services/catalog', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateServiceCatalog(id: string, input: UpdateServiceCatalogInput): Promise<ServiceCatalogItem> {
    return apiRequest<ServiceCatalogItem>(`/ceremony-services/catalog/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteServiceCatalog(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/ceremony-services/catalog/${id}`, {
      method: 'DELETE',
    });
  },

  // --- Malocas (Sedes / Espacios Ceremoniales) ---
  listPublicMalocas(): Promise<MalocaItem[]> {
    return apiRequest<MalocaItem[]>('/malocas/public', { skipAuth: true });
  },

  listAdminMalocas(includeInactive = true): Promise<MalocaItem[]> {
    const qs = includeInactive ? '?includeInactive=true' : '';
    return apiRequest<MalocaItem[]>(`/malocas${qs}`);
  },

  createMaloca(input: CreateMalocaInput): Promise<MalocaItem> {
    return apiRequest<MalocaItem>('/malocas', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateMaloca(id: string, input: UpdateMalocaInput): Promise<MalocaItem> {
    return apiRequest<MalocaItem>(`/malocas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteMaloca(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/malocas/${id}`, { method: 'DELETE' });
  },

  listDeletedMalocas(): Promise<MalocaItem[]> {
    return apiRequest<MalocaItem[]>('/malocas?onlyDeleted=true');
  },

  restoreMaloca(id: string): Promise<MalocaItem> {
    return apiRequest<MalocaItem>(`/malocas/${id}/restore`, { method: 'POST' });
  },

  // --- Reservas ---
  listReservations(params?: {
    page?: number;
    limit?: number;
    status?: string;
    ceremonyId?: string;
    search?: string;
    scope?: 'mine' | 'all';
  }): Promise<PaginatedResult<ReservationListItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (params?.ceremonyId) sp.set('ceremonyId', params.ceremonyId);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.scope) sp.set('scope', params.scope);
    const qs = sp.toString();
    return apiRequest<PaginatedResult<ReservationListItem>>(`/reservations${qs ? `?${qs}` : ''}`);
  },

  getReservation(id: string): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}`);
  },

  createReservation(input: CreateReservationInput): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>('/reservations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  startReview(id: string): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}/start-review`, { method: 'POST' });
  },

  approveReservation(id: string, input: ReviewDecisionInput): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  rejectReservation(id: string, input: ReviewDecisionInput): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  cancelReservation(id: string, input: CancelReservationInput): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  markAttendance(id: string, input: AttendanceInput): Promise<ReservationDetail> {
    return apiRequest<ReservationDetail>(`/reservations/${id}/attendance`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  // --- Tamizaje Confidencial de Salud (Módulo Segregado) ---
  createHealthScreening(input: CreateHealthScreeningInput): Promise<HealthScreeningMeta> {
    return apiRequest<HealthScreeningMeta>('/health-screenings', {
      method: 'POST',
      body: JSON.stringify(input),
      cache: 'no-store',
    });
  },

  readHealthScreeningByReservation(
    reservationId: string,
    reason?: string,
  ): Promise<HealthScreeningDecryptedResponse> {
    const qs = reason ? `?reason=${encodeURIComponent(reason)}` : '';
    return apiRequest<HealthScreeningDecryptedResponse>(
      `/health-screenings/${reservationId}${qs}`,
      { cache: 'no-store' },
    );
  },

  updateHealthScreeningReview(
    id: string,
    input: UpdateHealthScreeningReviewInput,
  ): Promise<HealthScreeningMeta> {
    return apiRequest<HealthScreeningMeta>(`/health-screenings/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
      cache: 'no-store',
    });
  },

  revokeHealthScreeningConsent(id: string): Promise<{ message: string; purgedAt: string }> {
    return apiRequest<{ message: string; purgedAt: string }>(
      `/health-screenings/${id}/revoke-consent`,
      { method: 'POST', cache: 'no-store' },
    );
  },

  listHealthScreeningAccessLogs(id: string): Promise<SensitiveAccessLogItem[]> {
    return apiRequest<SensitiveAccessLogItem[]>(`/health-screenings/${id}/access-logs`, {
      cache: 'no-store',
    });
  },

  // --- Notificaciones ---
  listOwnNotifications(): Promise<NotificationItem[]> {
    return apiRequest<NotificationItem[]>('/notifications');
  },

  markNotificationRead(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/notifications/${id}/read`, { method: 'PATCH' });
  },
};
