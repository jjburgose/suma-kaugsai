import type { AuthUser, PermissionCode } from '@suma-kaugsai/shared-types';
import type { Request } from 'express';

export interface JwtAccessPayload {
  sub: string;
  email: string;
  type: 'access';
}

export interface AuthenticatedUser extends AuthUser {
  permissionSet: Set<PermissionCode>;
}

export interface RequestWithAuth extends Request {
  user?: AuthenticatedUser;
}
