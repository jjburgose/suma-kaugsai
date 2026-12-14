import type {
  CulturalEventAdminItem,
  CulturalEventCategoryItem,
  CulturalEventCheckInResponse,
  CulturalEventPublicItem,
  CulturalEventRegistrationItem,
  CulturalOrganizerItem,
  PublicCulturalEventRegistrationResponse,
} from '@suma-kaugsai/shared-types';
import type {
  ApproveCulturalEventInput,
  CreateCulturalEventCategoryInput,
  CreateCulturalEventInput,
  CreateCulturalOrganizerInput,
  RegisterCulturalEventInput,
  UpdateCulturalEventCategoryInput,
  UpdateCulturalEventInput,
  UpdateCulturalEventRegistrationStatusInput,
  UpdateCulturalOrganizerGovernanceInput,
  UpdateCulturalOrganizerInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const culturalEventsApi = {
  listPublicCategories: () =>
    apiRequest<CulturalEventCategoryItem[]>('/cultural-events/public/categories', {
      skipAuth: true,
    }),

  listPublicEvents: (params?: {
    category?: string;
    modality?: string;
    isFree?: string;
    search?: string;
    includePast?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.category) query.set('category', params.category);
    if (params?.modality) query.set('modality', params.modality);
    if (params?.isFree) query.set('isFree', params.isFree);
    if (params?.search) query.set('search', params.search);
    if (params?.includePast) query.set('includePast', 'true');
    const qs = query.toString();
    return apiRequest<CulturalEventPublicItem[]>(
      `/cultural-events/public${qs ? `?${qs}` : ''}`,
      { skipAuth: true },
    );
  },

  getPublicEventBySlug: (slug: string) =>
    apiRequest<CulturalEventPublicItem>(
      `/cultural-events/public/${encodeURIComponent(slug)}`,
      { skipAuth: true },
    ),

  registerAsGuest: (slug: string, body: RegisterCulturalEventInput) =>
    apiRequest<PublicCulturalEventRegistrationResponse>(
      `/cultural-events/public/${encodeURIComponent(slug)}/register`,
      { method: 'POST', body: JSON.stringify(body), skipAuth: true },
    ),

  registerAuthenticated: (slug: string, body: RegisterCulturalEventInput) =>
    apiRequest<PublicCulturalEventRegistrationResponse>(
      `/cultural-events/${encodeURIComponent(slug)}/register`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  listMyRegistrations: () =>
    apiRequest<CulturalEventRegistrationItem[]>('/cultural-events/my-registrations'),

  listAdminCategories: () =>
    apiRequest<CulturalEventCategoryItem[]>('/cultural-events/admin/categories'),

  createCategory: (body: CreateCulturalEventCategoryInput) =>
    apiRequest<CulturalEventCategoryItem>('/cultural-events/admin/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateCategory: (id: string, body: UpdateCulturalEventCategoryInput) =>
    apiRequest<CulturalEventCategoryItem>(`/cultural-events/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listOrganizers: () =>
    apiRequest<CulturalOrganizerItem[]>('/cultural-events/admin/organizers'),

  createOrganizer: (body: CreateCulturalOrganizerInput) =>
    apiRequest<CulturalOrganizerItem>('/cultural-events/admin/organizers', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateOrganizer: (id: string, body: UpdateCulturalOrganizerInput) =>
    apiRequest<CulturalOrganizerItem>(`/cultural-events/admin/organizers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  updateOrganizerGovernance: (id: string, body: UpdateCulturalOrganizerGovernanceInput) =>
    apiRequest<CulturalOrganizerItem>(`/cultural-events/admin/organizers/${id}/governance`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listAdminEvents: () => apiRequest<CulturalEventAdminItem[]>('/cultural-events/admin'),

  createEvent: (body: CreateCulturalEventInput) =>
    apiRequest<CulturalEventAdminItem>('/cultural-events/admin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateEvent: (id: string, body: UpdateCulturalEventInput) =>
    apiRequest<CulturalEventAdminItem>(`/cultural-events/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  approveEvent: (id: string, body: ApproveCulturalEventInput) =>
    apiRequest<CulturalEventAdminItem>(`/cultural-events/admin/${id}/approval`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listEventRegistrations: (eventId: string) =>
    apiRequest<CulturalEventRegistrationItem[]>(
      `/cultural-events/admin/${eventId}/registrations`,
    ),

  updateRegistrationStatus: (
    registrationId: string,
    body: UpdateCulturalEventRegistrationStatusInput,
  ) =>
    apiRequest<CulturalEventRegistrationItem>(
      `/cultural-events/admin/registrations/${registrationId}/status`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  checkInByQr: (eventId: string, code: string) =>
    apiRequest<CulturalEventCheckInResponse>(`/cultural-events/admin/${eventId}/check-in-qr`, {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
};
