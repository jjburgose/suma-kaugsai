import type {
  GlobalTariffConfig,
  MarketplaceAddonAdminItem,
  MarketplaceTariffsOverview,
  StoreAdminItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateMarketplaceAddonInput,
  CreateStoreInput,
  RequestEntityAddonsInput,
  UpdateGlobalTariffsInput,
  UpdateMarketplaceAddonInput,
  UpdateStoreGovernanceInput,
  UpdateStoreInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const storesApi = {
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
