import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { PermissionCode } from '@suma-kaugsai/shared-types';
import type { AuthenticatedUser, RequestWithAuth } from './auth.types';

export const IS_PUBLIC_KEY = 'isPublic';
export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';
export const REQUIRED_ANY_PERMISSION_KEY = 'requiredAnyPermission';
export const REQUIRED_VERIFIED_EMAIL_KEY = 'requiredVerifiedEmail';

export type VerifiedEmailScope = 'client_action' | 'partner_operation';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const RequirePermissions = (...permissions: PermissionCode[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequireAnyPermission = (...permissions: PermissionCode[]) =>
  SetMetadata(REQUIRED_ANY_PERMISSION_KEY, permissions);

export const RequireVerifiedEmail = (scope: VerifiedEmailScope = 'client_action') =>
  SetMetadata(REQUIRED_VERIFIED_EMAIL_KEY, scope);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithAuth>();
    return request.user as AuthenticatedUser;
  },
);
