import type {
  AdminReviewModerationItem,
  AdminReviewModerationListResponse,
  CreateProductReviewResponse,
  EligibleProductReviewItem,
  GlobalReviewModerationConfig,
  HomepageVisibilityConfig,
  ProductReviewItem,
  PublicHomeShowcaseResponse,
  ReviewModerationStatus,
} from '@suma-kaugsai/shared-types';
import type {
  CreateProductReviewInput,
  ModerateReviewInput,
  UpdateGlobalReviewModerationInput,
  UpdateHomepageConfigInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export interface ListAdminReviewsParams {
  page?: number;
  limit?: number;
  entityType?: 'all' | 'product' | 'cabin';
  status?: 'all' | ReviewModerationStatus;
  search?: string;
}

export const reviewsApi = {
  getPublicHomeShowcase: () =>
    apiRequest<PublicHomeShowcaseResponse>('/public/home-showcase', { skipAuth: true }),

  getHomepageConfig: () => apiRequest<HomepageVisibilityConfig>('/settings/homepage-config'),

  updateHomepageConfig: (payload: UpdateHomepageConfigInput) =>
    apiRequest<HomepageVisibilityConfig>('/settings/homepage-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getGlobalReviewModerationConfig: () =>
    apiRequest<GlobalReviewModerationConfig>('/settings/review-moderation-config'),

  updateGlobalReviewModerationConfig: (payload: UpdateGlobalReviewModerationInput) =>
    apiRequest<GlobalReviewModerationConfig>('/settings/review-moderation-config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  listPublicProductReviews: (productId: string) =>
    apiRequest<ProductReviewItem[]>(`/reviews/products/${productId}/public`, {
      skipAuth: true,
    }),

  listMyEligibleProducts: () =>
    apiRequest<EligibleProductReviewItem[]>('/reviews/my-eligible-products'),

  createProductReview: (productId: string, payload: CreateProductReviewInput) =>
    apiRequest<CreateProductReviewResponse>(`/reviews/products/${productId}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listAdminReviews: (params: ListAdminReviewsParams = {}) => {
    const qs = new URLSearchParams();
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.entityType) qs.set('entityType', params.entityType);
    if (params.status) qs.set('status', params.status);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<AdminReviewModerationListResponse>(`/reviews/admin${suffix}`);
  },

  moderateReview: (entityType: 'product' | 'cabin', id: string, payload: ModerateReviewInput) =>
    apiRequest<AdminReviewModerationItem>(`/reviews/admin/${entityType}/${id}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
