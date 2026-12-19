import type {
  DashboardSummary,
  PaginatedResult,
  PermissionItem,
  RoleDetail,
  SendEmailVerificationResponse,
  UserDetail,
  UserListItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateRoleInput,
  CreateUserAdminInput,
  UpdateRoleInput,
  UpdateUserAdminInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export interface ListUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  roleCode?: string;
  isActive?: 'true' | 'false' | '';
}

export const adminApi = {
  getDashboardSummary(): Promise<DashboardSummary> {
    return apiRequest<DashboardSummary>('/dashboard/summary');
  },

  listUsers(params: ListUsersParams): Promise<PaginatedResult<UserListItem>> {
    const sp = new URLSearchParams();
    if (params.page) sp.set('page', String(params.page));
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.search?.trim()) sp.set('search', params.search.trim());
    if (params.roleCode) sp.set('roleCode', params.roleCode);
    if (params.isActive === 'true' || params.isActive === 'false') {
      sp.set('isActive', params.isActive);
    }
    const qs = sp.toString();
    return apiRequest<PaginatedResult<UserListItem>>(`/users${qs ? `?${qs}` : ''}`);
  },

  createUser(input: CreateUserAdminInput): Promise<UserDetail> {
    return apiRequest<UserDetail>('/users', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateUser(id: string, input: UpdateUserAdminInput): Promise<UserDetail> {
    return apiRequest<UserDetail>(`/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  deleteUser(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/users/${id}`, {
      method: 'DELETE',
    });
  },

  sendUserInvitation(id: string): Promise<SendEmailVerificationResponse> {
    return apiRequest<SendEmailVerificationResponse>(`/users/${id}/send-invitation`, {
      method: 'POST',
    });
  },

  listRoles(): Promise<RoleDetail[]> {
    return apiRequest<RoleDetail[]>('/roles');
  },

  createRole(input: CreateRoleInput): Promise<RoleDetail> {
    return apiRequest<RoleDetail>('/roles', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateRole(id: string, input: UpdateRoleInput): Promise<RoleDetail> {
    return apiRequest<RoleDetail>(`/roles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  updateRolePermissions(id: string, permissionIds: string[]): Promise<RoleDetail> {
    return apiRequest<RoleDetail>(`/roles/${id}/permissions`, {
      method: 'PATCH',
      body: JSON.stringify({ permissionIds }),
    });
  },

  deleteRole(id: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(`/roles/${id}`, {
      method: 'DELETE',
    });
  },

  listPermissions(): Promise<PermissionItem[]> {
    return apiRequest<PermissionItem[]>('/permissions');
  },
};
