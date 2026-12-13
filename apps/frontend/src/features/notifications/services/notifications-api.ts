import type { NotificationItem } from '@suma-kaugsai/shared-types';
import { apiRequest } from '@/services/api-client';

export const notificationsApi = {
  listOwn: () => apiRequest<NotificationItem[]>('/notifications'),

  markAsRead: (id: string) =>
    apiRequest<{ message: string }>(`/notifications/${id}/read`, {
      method: 'PATCH',
    }),

  markAllAsRead: () =>
    apiRequest<{ updatedCount: number; message: string }>('/notifications/read-all', {
      method: 'PATCH',
    }),
};
