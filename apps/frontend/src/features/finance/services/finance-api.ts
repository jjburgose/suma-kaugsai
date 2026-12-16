import type {
  CashflowSummary,
  ExpenseItem,
  FinancialCategoryItem,
  IncomeItem,
  MarketplaceFinanceOverview,
  PaginatedResult,
  PartnerMonthlyChargeItem,
  PaymentItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateExpenseInput,
  CreateIncomeInput,
  CreatePaymentInput,
  GenerateMonthlyChargesInput,
  ModifyPaymentInput,
  UpdateFinancialEntryStatusInput,
  UpdateMonthlyChargeStatusInput,
  VerifyPaymentInput,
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

export const financeApi = {
  // --- Pagos ---
  listPayments(params?: {
    page?: number;
    limit?: number;
    status?: string;
    reconciled?: boolean;
    scope?: 'mine' | 'all';
    reservationId?: string;
    orderId?: string;
    cabinBookingId?: string;
    search?: string;
  }): Promise<PaginatedResult<PaymentItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (typeof params?.reconciled === 'boolean') {
      sp.set('reconciled', String(params.reconciled));
    }
    if (params?.scope) sp.set('scope', params.scope);
    if (params?.reservationId) sp.set('reservationId', params.reservationId);
    if (params?.orderId) sp.set('orderId', params.orderId);
    if (params?.cabinBookingId) sp.set('cabinBookingId', params.cabinBookingId);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    const qs = sp.toString();
    return apiRequest<PaginatedResult<PaymentItem>>(`/payments${qs ? `?${qs}` : ''}`);
  },

  createPayment(input: CreatePaymentInput): Promise<PaymentItem> {
    return apiRequest<PaymentItem>('/payments', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async uploadProof(paymentId: string, file: File): Promise<PaymentItem> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await authenticatedFetch(`/payments/${paymentId}/proof`, {
      method: 'POST',
      body: formData,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'PROOF_UPLOAD_FAILED',
        body?.error?.message || 'No se pudo cargar el comprobante de pago.',
      );
    }
    return body.data as PaymentItem;
  },

  async getProofBlobUrl(
    paymentId: string,
    proofId: string,
  ): Promise<{ url: string; mimeType: string }> {
    const res = await authenticatedFetch(`/payments/${paymentId}/proof/${proofId}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'PROOF_FETCH_FAILED',
        body?.error?.message || 'No fue posible abrir el comprobante.',
      );
    }
    const blob = await res.blob();
    const mimeType = blob.type || res.headers.get('content-type') || 'application/octet-stream';
    const url = window.URL.createObjectURL(blob);
    return { url, mimeType };
  },

  async downloadProof(paymentId: string, proofId: string, fallbackName: string): Promise<void> {
    const res = await authenticatedFetch(`/payments/${paymentId}/proof/${proofId}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'PROOF_DOWNLOAD_FAILED',
        body?.error?.message || 'No fue posible descargar el comprobante.',
      );
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fallbackName || 'comprobante';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  verifyPayment(id: string, input: VerifyPaymentInput): Promise<PaymentItem> {
    return apiRequest<PaymentItem>(`/payments/${id}/verify`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  reconcilePayment(id: string): Promise<PaymentItem> {
    return apiRequest<PaymentItem>(`/payments/${id}/reconcile`, {
      method: 'POST',
    });
  },

  modifyPayment(id: string, input: ModifyPaymentInput): Promise<PaymentItem> {
    return apiRequest<PaymentItem>(`/payments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  // --- Finanzas ---
  listCategories(type?: 'ingreso' | 'egreso'): Promise<FinancialCategoryItem[]> {
    const qs = type ? `?type=${type}` : '';
    return apiRequest<FinancialCategoryItem[]>(`/finance/categories${qs}`);
  },

  listIncomes(params?: {
    page?: number;
    limit?: number;
    status?: string;
    ceremonyId?: string;
    search?: string;
  }): Promise<PaginatedResult<IncomeItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (params?.ceremonyId) sp.set('ceremonyId', params.ceremonyId);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    const qs = sp.toString();
    return apiRequest<PaginatedResult<IncomeItem>>(`/finance/incomes${qs ? `?${qs}` : ''}`);
  },

  createIncome(input: CreateIncomeInput): Promise<IncomeItem> {
    return apiRequest<IncomeItem>('/finance/incomes', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateIncomeStatus(id: string, input: UpdateFinancialEntryStatusInput): Promise<IncomeItem> {
    return apiRequest<IncomeItem>(`/finance/incomes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  listExpenses(params?: {
    page?: number;
    limit?: number;
    status?: string;
    ceremonyId?: string;
    search?: string;
  }): Promise<PaginatedResult<ExpenseItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (params?.ceremonyId) sp.set('ceremonyId', params.ceremonyId);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    const qs = sp.toString();
    return apiRequest<PaginatedResult<ExpenseItem>>(`/finance/expenses${qs ? `?${qs}` : ''}`);
  },

  createExpense(input: CreateExpenseInput): Promise<ExpenseItem> {
    return apiRequest<ExpenseItem>('/finance/expenses', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateExpenseStatus(id: string, input: UpdateFinancialEntryStatusInput): Promise<ExpenseItem> {
    return apiRequest<ExpenseItem>(`/finance/expenses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  getCashflow(): Promise<CashflowSummary> {
    return apiRequest<CashflowSummary>('/finance/cashflow');
  },

  async exportCsv(): Promise<void> {
    const res = await authenticatedFetch('/finance/export/csv', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new ApiClientError(
        res.status,
        body?.error?.code || 'CSV_EXPORT_FAILED',
        body?.error?.message || 'No fue posible exportar el archivo CSV.',
      );
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finanzas-suma-kaugsai-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  // --- Finanzas Marketplace (Comisiones, Saldos por Girar y Mensualidades) ---
  getMarketplaceOverview(): Promise<MarketplaceFinanceOverview> {
    return apiRequest<MarketplaceFinanceOverview>('/finance/marketplace-overview');
  },

  generateMonthlyCharges(
    input: GenerateMonthlyChargesInput,
  ): Promise<{ billingPeriod: string; createdCount: number; skippedCount: number }> {
    return apiRequest<{ billingPeriod: string; createdCount: number; skippedCount: number }>(
      '/finance/monthly-charges/generate',
      {
        method: 'POST',
        body: JSON.stringify(input),
      },
    );
  },

  updateMonthlyChargeStatus(
    id: string,
    input: UpdateMonthlyChargeStatusInput,
  ): Promise<PartnerMonthlyChargeItem> {
    return apiRequest<PartnerMonthlyChargeItem>(`/finance/monthly-charges/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
