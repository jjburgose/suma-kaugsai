import type {
  AuditLogItem,
  ContactMessageItem,
  CrmNoteItem,
  CrmParticipantItem,
  CrmSegmentsSummary,
  EmailTransportStatus,
  FaqAdminItem,
  PaginatedResult,
  PurchaseOrderView,
  ReportsSummary,
  SensitiveAccessLogItem,
  SettingItem,
  SupplierItem,
  TaitaObservationView,
  TaitaPanelCeremonyItem,
  TaitaPanelParticipantItem,
  TestSmtpResponse,
  TestimonialAdminItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateContactMessageInput,
  CreateCrmNoteInput,
  CreateFaqInput,
  CreatePurchaseOrderInput,
  CreateSupplierInput,
  CreateTaitaObservationInput,
  CreateTestimonialInput,
  ReceivePurchaseOrderInput,
  TestSmtpEmailInput,
  UpdateContactMessageStatusInput,
  UpdateFaqInput,
  UpdateMailTransportConfigInput,
  UpdateSettingBatchInput,
  UpdateSupplierInput,
  UpdateTestimonialInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const adminAdvancedApi = {
  // --- Proveedores y Órdenes de Compra ---
  listSuppliers(search?: string): Promise<SupplierItem[]> {
    const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiRequest<SupplierItem[]>(`/suppliers${qs}`);
  },
  createSupplier(input: CreateSupplierInput): Promise<SupplierItem> {
    return apiRequest<SupplierItem>('/suppliers', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateSupplier(id: string, input: UpdateSupplierInput): Promise<SupplierItem> {
    return apiRequest<SupplierItem>(`/suppliers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteSupplier(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/suppliers/${id}`, { method: 'DELETE' });
  },

  listPurchaseOrders(status?: string): Promise<PurchaseOrderView[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<PurchaseOrderView[]>(`/purchase-orders${qs}`);
  },
  createPurchaseOrder(input: CreatePurchaseOrderInput): Promise<PurchaseOrderView> {
    return apiRequest<PurchaseOrderView>('/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  receivePurchaseOrder(id: string, input: ReceivePurchaseOrderInput): Promise<PurchaseOrderView> {
    return apiRequest<PurchaseOrderView>(`/purchase-orders/${id}/receive`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  cancelPurchaseOrder(id: string): Promise<PurchaseOrderView> {
    return apiRequest<PurchaseOrderView>(`/purchase-orders/${id}/cancel`, { method: 'POST' });
  },

  // --- CRM Comercial Aislado ---
  listCrmParticipants(params?: {
    page?: number;
    limit?: number;
    search?: string;
    segment?: string;
    marketingOnly?: boolean;
  }): Promise<PaginatedResult<CrmParticipantItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.segment) sp.set('segment', params.segment);
    if (params?.marketingOnly) sp.set('marketingOnly', 'true');
    const qs = sp.toString();
    return apiRequest<PaginatedResult<CrmParticipantItem>>(
      `/crm/participants${qs ? `?${qs}` : ''}`,
    );
  },
  getCrmSegments(): Promise<CrmSegmentsSummary> {
    return apiRequest<CrmSegmentsSummary>('/crm/segments');
  },
  listCrmNotes(userId: string): Promise<CrmNoteItem[]> {
    return apiRequest<CrmNoteItem[]>(`/crm/participants/${userId}/notes`);
  },
  createCrmNote(userId: string, input: CreateCrmNoteInput): Promise<CrmNoteItem> {
    return apiRequest<CrmNoteItem>(`/crm/participants/${userId}/notes`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteCrmNote(noteId: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/crm/notes/${noteId}`, { method: 'DELETE' });
  },

  // --- Panel Privado del Taita ---
  listTaitaCeremonies(): Promise<TaitaPanelCeremonyItem[]> {
    return apiRequest<TaitaPanelCeremonyItem[]>('/taita-panel/ceremonies');
  },
  listTaitaParticipants(ceremonyId: string): Promise<TaitaPanelParticipantItem[]> {
    return apiRequest<TaitaPanelParticipantItem[]>(
      `/taita-panel/ceremonies/${ceremonyId}/participants`,
    );
  },
  listTaitaObservations(reservationId: string): Promise<TaitaObservationView[]> {
    return apiRequest<TaitaObservationView[]>(
      `/taita-panel/reservations/${reservationId}/observations`,
      { cache: 'no-store' },
    );
  },
  createTaitaObservation(
    reservationId: string,
    input: CreateTaitaObservationInput,
  ): Promise<TaitaObservationView> {
    return apiRequest<TaitaObservationView>(
      `/taita-panel/reservations/${reservationId}/observations`,
      {
        method: 'POST',
        body: JSON.stringify(input),
        cache: 'no-store',
      },
    );
  },

  // --- Auditoría y Reportes ---
  listAuditLogs(params?: {
    page?: number;
    limit?: number;
    module?: string;
    outcome?: string;
    search?: string;
  }): Promise<PaginatedResult<AuditLogItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.module) sp.set('module', params.module);
    if (params?.outcome) sp.set('outcome', params.outcome);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    const qs = sp.toString();
    return apiRequest<PaginatedResult<AuditLogItem>>(`/audit${qs ? `?${qs}` : ''}`);
  },
  listSensitiveAccessLogs(): Promise<SensitiveAccessLogItem[]> {
    return apiRequest<SensitiveAccessLogItem[]>('/audit/sensitive-access', { cache: 'no-store' });
  },
  getReportsSummary(): Promise<ReportsSummary> {
    return apiRequest<ReportsSummary>('/reports/summary');
  },

  // --- Configuración General ---
  listPublicSettings(): Promise<Record<string, unknown>> {
    return apiRequest<Record<string, unknown>>('/settings/public', { skipAuth: true });
  },
  listSettings(): Promise<SettingItem[]> {
    return apiRequest<SettingItem[]>('/settings');
  },
  updateSettingsBatch(input: UpdateSettingBatchInput): Promise<SettingItem[]> {
    return apiRequest<SettingItem[]>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  getMailStatus(): Promise<EmailTransportStatus> {
    return apiRequest<EmailTransportStatus>('/settings/mail-status');
  },
  updateMailConfig(input: UpdateMailTransportConfigInput): Promise<EmailTransportStatus> {
    return apiRequest<EmailTransportStatus>('/settings/mail-config', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  resetMailConfig(): Promise<EmailTransportStatus> {
    return apiRequest<EmailTransportStatus>('/settings/mail-config', {
      method: 'DELETE',
    });
  },
  sendTestSmtpEmail(input: TestSmtpEmailInput): Promise<TestSmtpResponse> {
    return apiRequest<TestSmtpResponse>('/settings/mail-test', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // --- Contenido Público y Contacto ---
  listTestimonials(): Promise<TestimonialAdminItem[]> {
    return apiRequest<TestimonialAdminItem[]>('/content/testimonials');
  },
  createTestimonial(input: CreateTestimonialInput): Promise<TestimonialAdminItem> {
    return apiRequest<TestimonialAdminItem>('/content/testimonials', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateTestimonial(id: string, input: UpdateTestimonialInput): Promise<TestimonialAdminItem> {
    return apiRequest<TestimonialAdminItem>(`/content/testimonials/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteTestimonial(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/content/testimonials/${id}`, { method: 'DELETE' });
  },

  listFaqs(): Promise<FaqAdminItem[]> {
    return apiRequest<FaqAdminItem[]>('/content/faqs');
  },
  createFaq(input: CreateFaqInput): Promise<FaqAdminItem> {
    return apiRequest<FaqAdminItem>('/content/faqs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateFaq(id: string, input: UpdateFaqInput): Promise<FaqAdminItem> {
    return apiRequest<FaqAdminItem>(`/content/faqs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  deleteFaq(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/content/faqs/${id}`, { method: 'DELETE' });
  },

  listContactMessages(status?: string): Promise<ContactMessageItem[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<ContactMessageItem[]>(`/content/contact-messages${qs}`);
  },
  updateContactMessageStatus(
    id: string,
    input: UpdateContactMessageStatusInput,
  ): Promise<ContactMessageItem> {
    return apiRequest<ContactMessageItem>(`/content/contact-messages/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
  submitPublicContact(input: CreateContactMessageInput): Promise<ContactMessageItem> {
    return apiRequest<ContactMessageItem>('/public/contact', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },
};
