import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  MediaUploadResponse,
} from '@suma-kaugsai/shared-types';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError, refreshSessionRequest } from '@/services/api-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export type MediaCategory =
  | 'avatars'
  | 'products'
  | 'taitas'
  | 'ceremonies'
  | 'branding'
  | 'malocas'
  | 'cabins'
  | 'events'
  | 'memories';

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url || !url.trim()) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith('/api/')) return `${API_ORIGIN}${url}`;
  if (url.startsWith('/')) return url;
  return `${API_ORIGIN}/${url}`;
}

export async function uploadMediaImage(
  file: File,
  category: MediaCategory,
): Promise<MediaUploadResponse> {
  const buildForm = () => {
    const fd = new FormData();
    fd.append('file', file);
    return fd;
  };

  const doUpload = (token: string | null) =>
    fetch(`${API_BASE_URL}/media/upload?category=${encodeURIComponent(category)}`, {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: buildForm(),
    });

  let res = await doUpload(useAuthStore.getState().accessToken);

  if (res.status === 401) {
    const refreshed = await refreshSessionRequest();
    if (refreshed?.accessToken) {
      res = await doUpload(refreshed.accessToken);
    }
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body as ApiErrorResponse | null;
    throw new ApiClientError(
      res.status,
      err?.error?.code || 'UPLOAD_FAILED',
      err?.error?.message || 'No se pudo subir la imagen.',
      err?.error?.details,
    );
  }

  return (body as ApiSuccessResponse<MediaUploadResponse>).data;
}
