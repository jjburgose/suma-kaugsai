import type { MemoryItem } from '@suma-kaugsai/shared-types';
import type { CreateMemoryInput, UpdateMemoryInput } from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export interface LinkableMemorySourcesResponse {
  ceremonies: Array<{
    id: string;
    slug: string;
    title: string;
    date: string;
    status: string;
  }>;
  culturalEvents: Array<{
    id: string;
    slug: string;
    title: string;
    date: string;
    status: string;
  }>;
}

export const memoriesApi = {
  listPublic: (params?: {
    sourceType?: 'ceremonia' | 'evento_cultural';
    ceremonyId?: string;
    culturalEventId?: string;
    search?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.sourceType) query.set('sourceType', params.sourceType);
    if (params?.ceremonyId) query.set('ceremonyId', params.ceremonyId);
    if (params?.culturalEventId) query.set('culturalEventId', params.culturalEventId);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return apiRequest<MemoryItem[]>(`/memories/public${qs ? `?${qs}` : ''}`, {
      skipAuth: true,
    });
  },

  getPublicBySlug: (slug: string) =>
    apiRequest<MemoryItem>(`/memories/public/${encodeURIComponent(slug)}`, {
      skipAuth: true,
    }),

  listAdmin: () => apiRequest<MemoryItem[]>('/memories/admin'),

  listLinkableSources: () =>
    apiRequest<LinkableMemorySourcesResponse>('/memories/admin/sources'),

  create: (body: CreateMemoryInput) =>
    apiRequest<MemoryItem>('/memories/admin', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  update: (id: string, body: UpdateMemoryInput) =>
    apiRequest<MemoryItem>(`/memories/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  remove: (id: string) =>
    apiRequest<{ ok: true }>(`/memories/admin/${id}`, {
      method: 'DELETE',
    }),
};
