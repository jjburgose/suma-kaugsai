import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionCode } from '@suma-kaugsai/shared-types';
import { AuditService } from '../audit/audit.service';
import {
  IS_PUBLIC_KEY,
  REQUIRED_ANY_PERMISSION_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from './auth.decorators';
import type { RequestWithAuth } from './auth.types';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const requiredAll = this.reflector.getAllAndOverride<PermissionCode[] | undefined>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAny = this.reflector.getAllAndOverride<PermissionCode[] | undefined>(
      REQUIRED_ANY_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if ((!requiredAll || requiredAll.length === 0) && (!requiredAny || requiredAny.length === 0)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message: 'No tienes permisos suficientes para acceder a este recurso.',
      });
    }

    const hasAll =
      !requiredAll ||
      requiredAll.every((perm) => user.permissionSet.has(perm));
    const hasAny =
      !requiredAny ||
      requiredAny.length === 0 ||
      requiredAny.some((perm) => user.permissionSet.has(perm));

    if (!hasAll || !hasAny) {
      await this.auditService.record({
        userId: user.id,
        module: 'rbac',
        action: 'PERMISSION_DENIED',
        entityName: 'Endpoint',
        entityId: `${request.method} ${request.path}`.slice(0, 60),
        outcome: 'denied',
        after: {
          requiredAll: requiredAll ?? [],
          requiredAny: requiredAny ?? [],
          userRoles: user.roles.map((r) => r.code),
        },
        ipAddress: request.ip,
        userAgent: request.headers['user-agent'],
        requestId: request.id ? String(request.id) : undefined,
      });

      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message: 'No tienes permisos suficientes para realizar esta acción.',
      });
    }

    return true;
  }
}
