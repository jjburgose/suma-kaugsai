import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  PERMISSIONS,
  PermissionCode,
  PermissionItem,
  ROLE_CODES,
  RoleDetail,
} from '@suma-kaugsai/shared-types';
import type {
  CreateRoleInput,
  UpdateRoleInput,
  UpdateRolePermissionsInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

const PROTECTED_SUPER_ADMIN_PERMISSIONS: PermissionCode[] = [
  PERMISSIONS.USERS_READ,
  PERMISSIONS.USERS_UPDATE,
  PERMISSIONS.ROLES_READ,
  PERMISSIONS.ROLES_MANAGE,
  PERMISSIONS.PERMISSIONS_READ,
];

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles(): Promise<RoleDetail[]> {
    const roles = await this.prisma.role.findMany({
      orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      include: {
        rolePermissions: {
          include: { permission: true },
          orderBy: { permission: { code: 'asc' } },
        },
        userRoles: {
          where: {
            user: { deletedAt: null },
          },
          select: { userId: true },
        },
      },
    });

    return roles.map((r) => this.mapRoleDetail(r));
  }

  async findRoleById(id: string): Promise<RoleDetail> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: { permission: true },
          orderBy: { permission: { code: 'asc' } },
        },
        userRoles: {
          where: {
            user: { deletedAt: null },
          },
          select: { userId: true },
        },
      },
    });

    if (!role) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Rol no encontrado.',
      });
    }

    return this.mapRoleDetail(role);
  }

  async listPermissions(): Promise<PermissionItem[]> {
    const permissions = await this.prisma.permission.findMany({
      orderBy: [{ module: 'asc' }, { code: 'asc' }],
    });

    return permissions.map((p) => ({
      id: p.id,
      code: p.code as PermissionCode,
      module: p.module,
      action: p.action,
      description: p.description,
    }));
  }

  async createRole(
    input: CreateRoleInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<RoleDetail> {
    const code = input.code.trim().toUpperCase();
    const existing = await this.prisma.role.findUnique({ where: { code } });
    if (existing) {
      throw new ConflictException({
        code: 'ROLE_CODE_EXISTS',
        message: `Ya existe un rol con el código ${code}.`,
      });
    }

    const uniquePermIds = Array.from(new Set(input.permissionIds));
    if (uniquePermIds.length > 0) {
      const count = await this.prisma.permission.count({
        where: { id: { in: uniquePermIds } },
      });
      if (count !== uniquePermIds.length) {
        throw new BadRequestException({
          code: 'INVALID_PERMISSIONS',
          message: 'Uno o más permisos seleccionados no existen.',
        });
      }
    }

    const created = await this.prisma.role.create({
      data: {
        code,
        name: input.name.trim(),
        description: input.description?.trim() || null,
        isSystem: false,
        rolePermissions: {
          create: uniquePermIds.map((permissionId) => ({ permissionId })),
        },
      },
      select: { id: true },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'roles',
      action: 'ROLE_CREATED',
      entityName: 'Role',
      entityId: created.id,
      outcome: 'success',
      after: { code, name: input.name, permissionsCount: uniquePermIds.length },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findRoleById(created.id);
  }

  async updateRole(
    id: string,
    input: UpdateRoleInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<RoleDetail> {
    const existing = await this.prisma.role.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Rol no encontrado.',
      });
    }

    await this.prisma.role.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined
          ? { description: input.description.trim() || null }
          : {}),
      },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'roles',
      action: 'ROLE_UPDATED',
      entityName: 'Role',
      entityId: id,
      outcome: 'success',
      before: { name: existing.name, description: existing.description },
      after: {
        name: input.name ?? existing.name,
        description: input.description ?? existing.description,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findRoleById(id);
  }

  async updateRolePermissions(
    id: string,
    input: UpdateRolePermissionsInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<RoleDetail> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true } } },
        },
      },
    });

    if (!role) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Rol no encontrado.',
      });
    }

    const uniquePermIds = Array.from(new Set(input.permissionIds));
    const permissions = await this.prisma.permission.findMany({
      where: { id: { in: uniquePermIds } },
      select: { id: true, code: true },
    });

    if (permissions.length !== uniquePermIds.length) {
      throw new BadRequestException({
        code: 'INVALID_PERMISSIONS',
        message: 'Uno o más permisos enviados no existen.',
      });
    }

    if (role.code === ROLE_CODES.SUPER_ADMIN) {
      const nextCodes = new Set(permissions.map((p) => p.code as PermissionCode));
      const missingProtected = PROTECTED_SUPER_ADMIN_PERMISSIONS.filter(
        (code) => !nextCodes.has(code),
      );
      if (missingProtected.length > 0) {
        throw new UnprocessableEntityException({
          code: 'PROTECTED_SYSTEM_PERMISSIONS',
          message: `El rol SUPER_ADMIN debe conservar los permisos esenciales de gobierno: ${missingProtected.join(', ')}.`,
        });
      }
    }

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      ...(uniquePermIds.length > 0
        ? [
            this.prisma.rolePermission.createMany({
              data: uniquePermIds.map((permissionId) => ({
                roleId: id,
                permissionId,
              })),
            }),
          ]
        : []),
    ]);

    await this.auditService.record({
      userId: actorUserId,
      module: 'roles',
      action: 'ROLE_PERMISSIONS_UPDATED',
      entityName: 'Role',
      entityId: id,
      outcome: 'success',
      before: {
        code: role.code,
        permissionsCount: role.rolePermissions.length,
      },
      after: {
        code: role.code,
        permissionsCount: uniquePermIds.length,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findRoleById(id);
  }

  async deleteRole(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        userRoles: {
          where: { user: { deletedAt: null } },
          select: { userId: true },
        },
      },
    });

    if (!role) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Rol no encontrado.',
      });
    }

    if (role.isSystem) {
      throw new ConflictException({
        code: 'SYSTEM_ROLE_PROTECTED',
        message: 'Los roles base del sistema no pueden ser eliminados.',
      });
    }

    if (role.userRoles.length > 0) {
      throw new ConflictException({
        code: 'ROLE_IN_USE',
        message: 'No se puede eliminar un rol asignado a usuarios activos.',
      });
    }

    await this.prisma.role.delete({ where: { id } });

    await this.auditService.record({
      userId: actorUserId,
      module: 'roles',
      action: 'ROLE_DELETED',
      entityName: 'Role',
      entityId: id,
      outcome: 'success',
      before: { code: role.code, name: role.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Rol eliminado correctamente.' };
  }

  private mapRoleDetail(role: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    isSystem: boolean;
    createdAt: Date;
    updatedAt: Date;
    userRoles: Array<{ userId: string }>;
    rolePermissions: Array<{
      permission: {
        id: string;
        code: string;
        module: string;
        action: string;
        description: string | null;
      };
    }>;
  }): RoleDetail {
    return {
      id: role.id,
      code: role.code,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      usersCount: role.userRoles.length,
      permissions: role.rolePermissions.map((rp) => ({
        id: rp.permission.id,
        code: rp.permission.code as PermissionCode,
        module: rp.permission.module,
        action: rp.permission.action,
        description: rp.permission.description,
      })),
      createdAt: role.createdAt.toISOString(),
      updatedAt: role.updatedAt.toISOString(),
    };
  }
}
