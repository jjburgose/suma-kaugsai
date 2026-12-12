import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  AuthSessionResponse,
} from '@suma-kaugsai/shared-types';
import { useAuthStore } from '@/features/auth/store/auth-store';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown[],
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface ApiRequestOptions extends RequestInit {
  skipAuth?: boolean;
  skipRefreshRetry?: boolean;
}

let inFlightRefresh: Promise<AuthSessionResponse | null> | null = null;

export async function refreshSessionRequest(): Promise<AuthSessionResponse | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });
        if (!res.ok) {
          useAuthStore.getState().clearSession();
          return null;
        }
        const json = (await res.json()) as ApiSuccessResponse<AuthSessionResponse>;
        useAuthStore.getState().setSession(json.data.accessToken, json.data.user);
        return json.data;
      } catch {
        useAuthStore.getState().clearSession();
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

export async function apiRequest<T>(path: string, options?: ApiRequestOptions): Promise<T> {
  const { skipAuth = false, skipRefreshRetry = false, ...init } = options ?? {};

  const buildHeaders = (): HeadersInit => {
    const token = !skipAuth ? useAuthStore.getState().accessToken : null;
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    };
  };

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (response.status === 401 && !skipAuth && !skipRefreshRetry && !path.startsWith('/auth/')) {
    const refreshed = await refreshSessionRequest();
    if (refreshed?.accessToken) {
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(),
      });
    }
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const errBody = body as ApiErrorResponse | null;
    throw new ApiClientError(
      response.status,
      errBody?.error?.code || 'REQUEST_FAILED',
      errBody?.error?.message || 'Error al comunicarse con el servidor.',
      errBody?.error?.details,
    );
  }

  return (body as ApiSuccessResponse<T>).data;
}
