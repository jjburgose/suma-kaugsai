import type {
  ActivatePartnerRoleResponse,
  AuthSessionResponse,
  AuthUser,
  EmailVerificationStatusResponse,
  PublicRegistrationCommercialInfo,
  SendEmailVerificationResponse,
  VerifyEmailResponse,
} from '@suma-kaugsai/shared-types';
import type {
  ActivatePartnerRoleInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResendEmailVerificationInput,
  ResetPasswordInput,
  UpdateOwnProfileInput,
  VerifyEmailInput,
} from '@suma-kaugsai/shared-validation';
import { apiRequest } from '@/services/api-client';

export const authApi = {
  getRegistrationCommercialInfo(): Promise<PublicRegistrationCommercialInfo> {
    return apiRequest<PublicRegistrationCommercialInfo>('/public/registration-commercial-info', {
      skipAuth: true,
    });
  },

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

  activatePartnerRole(input: ActivatePartnerRoleInput): Promise<ActivatePartnerRoleResponse> {
    return apiRequest<ActivatePartnerRoleResponse>('/auth/me/activate-partner', {
      method: 'POST',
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

  getVerificationStatus(): Promise<EmailVerificationStatusResponse> {
    return apiRequest<EmailVerificationStatusResponse>('/auth/verification-status');
  },

  resendVerification(): Promise<SendEmailVerificationResponse> {
    return apiRequest<SendEmailVerificationResponse>('/auth/resend-verification', {
      method: 'POST',
    });
  },

  requestVerification(input: ResendEmailVerificationInput): Promise<SendEmailVerificationResponse> {
    return apiRequest<SendEmailVerificationResponse>('/auth/request-verification', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: true,
    });
  },

  verifyEmail(input: VerifyEmailInput, authenticated = false): Promise<VerifyEmailResponse> {
    return apiRequest<VerifyEmailResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuth: !authenticated,
    });
  },
};
