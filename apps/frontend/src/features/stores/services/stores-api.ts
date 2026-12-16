import type {
  GlobalTariffConfig,
  MarketplaceAddonAdminItem,
  MarketplaceTariffsOverview,
  PublicStoreCard,
  PublicStoreDetail,
  StoreAdminItem,
  SyncStoresGlobalPermissionsResult,
} from '@suma-kaugsai/shared-types';
import type {
  CreateMarketplaceAddonInput,
  CreateStoreInput,
  RequestEntityAddonsInput,
  SyncStoresGlobalPermissionsInput,
  UpdateGlobalTariffsInput,
  UpdateMarketplaceAddonInput,
  UpdateStoreGovernanceInput,
  UpdateStoreInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const storesApi = {
  // --- Vitrinas Públicas Condicionadas por Servicio ---
  listPublicStores(params?: { search?: string; city?: string }): Promise<PublicStoreCard[]> {
    const sp = new URLSearchParams();
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.city?.trim()) sp.set('city', params.city.trim());
    const qs = sp.toString();
    return apiRequest<PublicStoreCard[]>(`/stores/public${qs ? `?${qs}` : ''}`, {
      skipAuth: true,
    });
  },

  getPublicStoreBySlug(slug: string): Promise<PublicStoreDetail> {
    return apiRequest<PublicStoreDetail>(`/stores/public/${encodeURIComponent(slug)}`, {
      skipAuth: true,
    });
  },

  // --- Panel Global de Tarifas y Servicios Adicionales ---
  getTariffsOverview(): Promise<MarketplaceTariffsOverview> {
    return apiRequest<MarketplaceTariffsOverview>('/marketplace/tariffs');
  },

  updateGlobalTariffs(input: UpdateGlobalTariffsInput): Promise<GlobalTariffConfig> {
    return apiRequest<GlobalTariffConfig>('/marketplace/tariffs', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  syncStoresGlobalPermissions(
    input: SyncStoresGlobalPermissionsInput,
  ): Promise<SyncStoresGlobalPermissionsResult> {
    return apiRequest<SyncStoresGlobalPermissionsResult>('/marketplace/tariffs/sync-stores', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  createAddon(input: CreateMarketplaceAddonInput): Promise<MarketplaceAddonAdminItem> {
    return apiRequest<MarketplaceAddonAdminItem>('/marketplace/addons', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateAddon(
    id: string,
    input: UpdateMarketplaceAddonInput,
  ): Promise<MarketplaceAddonAdminItem> {
    return apiRequest<MarketplaceAddonAdminItem>(`/marketplace/addons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  // --- Gestión Multi-Tienda / Locales ---
  listAdminStores(): Promise<StoreAdminItem[]> {
    return apiRequest<StoreAdminItem[]>('/stores/admin');
  },

  createStore(input: CreateStoreInput): Promise<StoreAdminItem> {
    return apiRequest<StoreAdminItem>('/stores/admin', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateStore(id: string, input: UpdateStoreInput): Promise<StoreAdminItem> {
    return apiRequest<StoreAdminItem>(`/stores/admin/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  requestStoreAddons(id: string, input: RequestEntityAddonsInput): Promise<StoreAdminItem> {
    return apiRequest<StoreAdminItem>(`/stores/admin/${id}/addons/request`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateStoreGovernance(
    id: string,
    input: UpdateStoreGovernanceInput,
  ): Promise<StoreAdminItem> {
    return apiRequest<StoreAdminItem>(`/stores/admin/${id}/governance`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },
};
