import type { BankAccountItem, BillingProfileItem } from '@suma-kaugsai/shared-types';
import type {
  AssignEntityBillingInput,
  CreateBankAccountInput,
  CreateBillingProfileInput,
  UpdateBillingProfileInput,
  VerifyBillingDocumentInput,
} from '@suma-kaugsai/shared-validation';
import { useAuthStore } from '@/features/auth/store/auth-store';
import { ApiClientError, apiRequest, refreshSessionRequest } from '@/services/api-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

async function authenticatedFetch(path: string, init: RequestInit): Promise<Response> {
  const buildHeaders = (): HeadersInit => {
    const token = useAuthStore.getState().accessToken;
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    };
  };

  let res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (res.status === 401) {
    const refreshed = await refreshSessionRequest();
    if (refreshed?.accessToken) {
      res = await fetch(`${API_BASE_URL}${path}`, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(),
      });
    }
  }
  return res;
}

export const billingApi = {
  listProfiles(): Promise<BillingProfileItem[]> {
    return apiRequest<BillingProfileItem[]>('/billing/profiles');
  },

  createProfile(input: CreateBillingProfileInput): Promise<BillingProfileItem> {
    return apiRequest<BillingProfileItem>('/billing/profiles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateProfile(id: string, input: UpdateBillingProfileInput): Promise<BillingProfileItem> {
    return apiRequest<BillingProfileItem>(`/billing/profiles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  async uploadDocument(
    profileId: string,
    docType: 'rut' | 'chamber',
    file: File,
  ): Promise<BillingProfileItem> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await authenticatedFetch(`/billing/profiles/${profileId}/documents/${docType}`, {
      method: 'POST',
      body: formData,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'DOC_UPLOAD_FAILED',
        body?.error?.message || 'No se pudo cargar el soporte documental.',
      );
    }
    return body.data as BillingProfileItem;
  },

  async downloadDocument(profileId: string, docType: 'rut' | 'chamber'): Promise<void> {
    const res = await authenticatedFetch(`/billing/profiles/${profileId}/documents/${docType}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'DOC_DOWNLOAD_FAILED',
        body?.error?.message || 'No se pudo descargar el documento.',
      );
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${docType}-${profileId.slice(0, 8)}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  verifyProfile(id: string, input: VerifyBillingDocumentInput): Promise<BillingProfileItem> {
    return apiRequest<BillingProfileItem>(`/billing/profiles/${id}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  addBankAccount(profileId: string, input: CreateBankAccountInput): Promise<BankAccountItem> {
    return apiRequest<BankAccountItem>(`/billing/profiles/${profileId}/bank-accounts`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteBankAccount(accountId: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/billing/bank-accounts/${accountId}`, {
      method: 'DELETE',
    });
  },

  verifyBankAccount(
    accountId: string,
    input: VerifyBillingDocumentInput,
  ): Promise<BankAccountItem> {
    return apiRequest<BankAccountItem>(`/billing/bank-accounts/${accountId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  assignEntity(input: AssignEntityBillingInput): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/billing/assign-entity', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
