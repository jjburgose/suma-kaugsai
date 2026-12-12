import type { AuthSessionResponse, AuthUser } from '@suma-kaugsai/shared-types';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  UpdateOwnProfileInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const authApi = {
  register(input: RegisterInput): Promise<AuthSessionResponse> {
    return apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },

  login(input: LoginInput): Promise<AuthSessionResponse> {
    return apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },

  logout(): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      skipRefreshRetry: true,
    });
  },

  me(): Promise<AuthUser> {
    return apiRequest<AuthUser>('/auth/me');
  },

  updateOwnProfile(input: UpdateOwnProfileInput): Promise<AuthUser> {
    return apiRequest<AuthUser>('/auth/me/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
  },

  forgotPassword(input: ForgotPasswordInput): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },

  resetPassword(input: ResetPasswordInput): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },
};
