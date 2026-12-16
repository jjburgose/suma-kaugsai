import type {
  CartView,
  CategoryItem,
  InventoryItem,
  InventoryMovementItem,
  MultiOrderCheckoutResponse,
  OrderDetail,
  OrderListItem,
  PaginatedResult,
  ProductItem,
  ProductPermissionRequestItem,
} from '@suma-kaugsai/shared-types';
import type {
  AddCartItemInput,
  AdjustInventoryInput,
  CancelOrderInput,
  CheckoutMultiStoreInput,
  CheckoutOrderInput,
  CreateCategoryInput,
  CreateProductInput,
  CreateProductPermissionRequestInput,
  ExtendProductSpecialPermissionsInput,
  ReviewProductPermissionRequestInput,
  RevokeProductSpecialPermissionsInput,
  TransferInventoryInput,
  UpdateCategoryInput,
  UpdateOrderStatusInput,
  UpdateProductInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const storeApi = {
  // --- Categorías ---
  listPublicCategories(): Promise<CategoryItem[]> {
    return apiRequest<CategoryItem[]>('/categories/public', { skipAuth: true });
  },

  listAdminCategories(): Promise<CategoryItem[]> {
    return apiRequest<CategoryItem[]>('/categories');
  },

  createCategory(input: CreateCategoryInput): Promise<CategoryItem> {
    return apiRequest<CategoryItem>('/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCategory(id: string, input: UpdateCategoryInput): Promise<CategoryItem> {
    return apiRequest<CategoryItem>(`/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteCategory(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/categories/${id}`, { method: 'DELETE' });
  },

  // --- Productos ---
  listPublicProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categorySlug?: string;
    featured?: boolean;
    storeId?: string;
    storeSlug?: string;
  }): Promise<PaginatedResult<ProductItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.categorySlug) sp.set('categorySlug', params.categorySlug);
    if (params?.featured) sp.set('featured', 'true');
    if (params?.storeId) sp.set('storeId', params.storeId);
    if (params?.storeSlug) sp.set('storeSlug', params.storeSlug);
    const qs = sp.toString();
    return apiRequest<PaginatedResult<ProductItem>>(`/products/public${qs ? `?${qs}` : ''}`, {
      skipAuth: true,
    });
  },

  getPublicProduct(slugOrId: string): Promise<ProductItem> {
    return apiRequest<ProductItem>(`/products/public/${encodeURIComponent(slugOrId)}`, {
      skipAuth: true,
    });
  },

  listAdminProducts(params?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    status?: string;
    storeId?: string;
  }): Promise<PaginatedResult<ProductItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.categoryId) sp.set('categoryId', params.categoryId);
    if (params?.status) sp.set('status', params.status);
    if (params?.storeId) sp.set('storeId', params.storeId);
    const qs = sp.toString();
    return apiRequest<PaginatedResult<ProductItem>>(`/products${qs ? `?${qs}` : ''}`);
  },

  createProduct(input: CreateProductInput): Promise<ProductItem> {
    return apiRequest<ProductItem>('/products', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateProduct(id: string, input: UpdateProductInput): Promise<ProductItem> {
    return apiRequest<ProductItem>(`/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteProduct(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/products/${id}`, { method: 'DELETE' });
  },

  // --- Permisos especiales por producto, solicitudes y vigencia ---
  listProductPermissionRequests(): Promise<ProductPermissionRequestItem[]> {
    return apiRequest<ProductPermissionRequestItem[]>('/products/permission-requests');
  },

  createProductPermissionRequest(
    productId: string,
    input: CreateProductPermissionRequestInput,
  ): Promise<ProductPermissionRequestItem> {
    return apiRequest<ProductPermissionRequestItem>(`/products/${productId}/permission-requests`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  reviewProductPermissionRequest(
    requestId: string,
    input: ReviewProductPermissionRequestInput,
  ): Promise<ProductPermissionRequestItem> {
    return apiRequest<ProductPermissionRequestItem>(
      `/products/permission-requests/${requestId}/review`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      },
    );
  },

  extendProductSpecialPermissions(
    productId: string,
    input: ExtendProductSpecialPermissionsInput,
  ): Promise<ProductItem> {
    return apiRequest<ProductItem>(`/products/${productId}/special-permissions/extend`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  revokeProductSpecialPermissions(
    productId: string,
    input: RevokeProductSpecialPermissionsInput,
  ): Promise<ProductItem> {
    return apiRequest<ProductItem>(`/products/${productId}/special-permissions/revoke`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // --- Inventario & Kardex ---
  listInventory(params?: {
    search?: string;
    lowStockOnly?: boolean;
    storeId?: string;
  }): Promise<InventoryItem[]> {
    const sp = new URLSearchParams();
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.lowStockOnly) sp.set('lowStockOnly', 'true');
    if (params?.storeId) sp.set('storeId', params.storeId);
    const qs = sp.toString();
    return apiRequest<InventoryItem[]>(`/inventory${qs ? `?${qs}` : ''}`);
  },

  listInventoryMovements(params?: {
    page?: number;
    limit?: number;
    inventoryId?: string;
    storeId?: string;
  }): Promise<PaginatedResult<InventoryMovementItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.inventoryId) sp.set('inventoryId', params.inventoryId);
    if (params?.storeId) sp.set('storeId', params.storeId);
    const qs = sp.toString();
    return apiRequest<PaginatedResult<InventoryMovementItem>>(
      `/inventory/movements${qs ? `?${qs}` : ''}`,
    );
  },

  adjustInventory(input: AdjustInventoryInput): Promise<InventoryItem> {
    return apiRequest<InventoryItem>('/inventory/adjust', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  transferInventory(input: TransferInventoryInput): Promise<InventoryItem> {
    return apiRequest<InventoryItem>('/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // --- Carrito ---
  getCart(): Promise<CartView> {
    return apiRequest<CartView>('/cart');
  },

  addCartItem(input: AddCartItemInput): Promise<CartView> {
    return apiRequest<CartView>('/cart/items', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateCartItem(itemId: string, quantity: number): Promise<CartView> {
    return apiRequest<CartView>(`/cart/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
  },

  removeCartItem(itemId: string): Promise<CartView> {
    return apiRequest<CartView>(`/cart/items/${itemId}`, { method: 'DELETE' });
  },

  clearCart(): Promise<CartView> {
    return apiRequest<CartView>('/cart', { method: 'DELETE' });
  },

  // --- Pedidos ---
  checkoutOrder(input: CheckoutOrderInput): Promise<OrderDetail> {
    return apiRequest<OrderDetail>('/orders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  checkoutMultiStore(input: CheckoutMultiStoreInput): Promise<MultiOrderCheckoutResponse> {
    return apiRequest<MultiOrderCheckoutResponse>('/orders/checkout-multi', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  listOrders(params?: {
    page?: number;
    limit?: number;
    status?: string;
    search?: string;
    storeId?: string;
    scope?: 'all' | 'store' | 'mine';
  }): Promise<PaginatedResult<OrderListItem>> {
    const sp = new URLSearchParams();
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    if (params?.status) sp.set('status', params.status);
    if (params?.search?.trim()) sp.set('search', params.search.trim());
    if (params?.storeId) sp.set('storeId', params.storeId);
    if (params?.scope) sp.set('scope', params.scope);
    const qs = sp.toString();
    return apiRequest<PaginatedResult<OrderListItem>>(`/orders${qs ? `?${qs}` : ''}`);
  },

  getOrder(id: string, scope?: 'mine'): Promise<OrderDetail> {
    const qs = scope === 'mine' ? '?scope=mine' : '';
    return apiRequest<OrderDetail>(`/orders/${id}${qs}`);
  },

  updateOrderStatus(id: string, input: UpdateOrderStatusInput): Promise<OrderDetail> {
    return apiRequest<OrderDetail>(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  cancelOrder(id: string, input: CancelOrderInput): Promise<OrderDetail> {
    return apiRequest<OrderDetail>(`/orders/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};
