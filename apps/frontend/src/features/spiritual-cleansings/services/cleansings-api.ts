import type {
  CleansingModality,
  CleansingRequestItem,
  CleansingTaitaNoteItem,
  CleansingTaitaPublicItem,
  SpiritualCleansingServiceItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateCleansingRequestInput,
  CreateCleansingServiceInput,
  CreateCleansingTaitaNoteInput,
  UpdateCleansingRequestStatusInput,
  UpdateCleansingServiceInput,
  UpdateTaitaCleansingProfileInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export interface TaitaCleansingConfigItem {
  id: string;
  publicName: string;
  isPublic: boolean;
  offersSpiritualCleansings: boolean;
  cleansingSummary: string | null;
  cleansingModalities: CleansingModality[];
  cleansingPreparation: string | null;
}

export const cleansingsApi = {
  listPublicServices: () =>
    apiRequest<SpiritualCleansingServiceItem[]>('/spiritual-cleansings/public/services', {
      skipAuth: true,
    }),

  listPublicTaitas: () =>
    apiRequest<CleansingTaitaPublicItem[]>('/spiritual-cleansings/public/taitas', {
      skipAuth: true,
    }),

  createRequest: (body: CreateCleansingRequestInput) =>
    apiRequest<CleansingRequestItem>('/spiritual-cleansings/requests', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  listMyRequests: () =>
    apiRequest<CleansingRequestItem[]>('/spiritual-cleansings/my-requests'),

  listAdminServices: () =>
    apiRequest<SpiritualCleansingServiceItem[]>('/spiritual-cleansings/admin/services'),

  createService: (body: CreateCleansingServiceInput) =>
    apiRequest<SpiritualCleansingServiceItem>('/spiritual-cleansings/admin/services', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateService: (id: string, body: UpdateCleansingServiceInput) =>
    apiRequest<SpiritualCleansingServiceItem>(`/spiritual-cleansings/admin/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listTaitasConfig: () =>
    apiRequest<TaitaCleansingConfigItem[]>('/spiritual-cleansings/admin/taitas'),

  updateTaitaProfile: (taitaId: string, body: UpdateTaitaCleansingProfileInput) =>
    apiRequest<TaitaCleansingConfigItem>(
      `/spiritual-cleansings/admin/taitas/${taitaId}/profile`,
      { method: 'PATCH', body: JSON.stringify(body) },
    ),

  listAdminOrTaitaRequests: () =>
    apiRequest<CleansingRequestItem[]>('/spiritual-cleansings/admin/requests'),

  updateRequestStatus: (id: string, body: UpdateCleansingRequestStatusInput) =>
    apiRequest<CleansingRequestItem>(`/spiritual-cleansings/admin/requests/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  listNotes: (requestId: string) =>
    apiRequest<CleansingTaitaNoteItem[]>(
      `/spiritual-cleansings/admin/requests/${requestId}/notes`,
    ),

  addNote: (requestId: string, body: CreateCleansingTaitaNoteInput) =>
    apiRequest<CleansingTaitaNoteItem>(
      `/spiritual-cleansings/admin/requests/${requestId}/notes`,
      { method: 'POST', body: JSON.stringify(body) },
    ),
};
