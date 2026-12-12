import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  PaginatedResult,
  ROLE_CODES,
  UserDetail,
  UserListItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateUserAdminInput,
  UpdateUserAdminInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';

export interface ListUsersQuery {
  page: number;
  limit: number;
  search?: string;
  roleCode?: string;
  isActive?: boolean;
  sortBy?: string;
  sortOrder: 'asc' | 'desc';
}

const ALLOWED_SORT_FIELDS = new Set(['createdAt', 'email', 'lastLoginAt']);

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
  ) {}

  async list(query: ListUsersQuery): Promise<PaginatedResult<UserListItem>> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
    };

    if (query.isActive !== undefined) {
      where.isActive = query.isActive;
    }

    if (query.roleCode) {
      where.userRoles = {
        some: {
          role: { code: query.roleCode },
        },
      };
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { email: { contains: term } },
        { profile: { firstName: { contains: term } } },
        { profile: { lastName: { contains: term } } },
        { profile: { documentNumber: { contains: term } } },
      ];
    }

    const sortField =
      query.sortBy && ALLOWED_SORT_FIELDS.has(query.sortBy) ? query.sortBy : 'createdAt';
    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { [sortField]: query.sortOrder },
        select: {
          id: true,
          email: true,
          isActive: true,
          emailVerified: true,
          lastLoginAt: true,
          createdAt: true,
          profile: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              documentType: true,
              documentNumber: true,
              avatarUrl: true,
            },
          },
          userRoles: {
            select: {
              role: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  isSystem: true,
                },
              },
            },
          },
        },
      }),
    ]);

    const items: UserListItem[] = rows.map((u) => ({
      id: u.id,
      email: u.email,
      isActive: u.isActive,
      emailVerified: u.emailVerified,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
      profile: u.profile,
      roles: u.userRoles.map((ur) => ur.role),
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findById(id: string): Promise<UserDetail> {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        isActive: true,
        emailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        profile: true,
        userRoles: {
          select: {
            role: {
              select: { id: true, code: true, name: true, isSystem: true },
            },
          },
        },
        _count: {
          select: {
            reservations: true,
            orders: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Usuario no encontrado.',
      });
    }

    return {
      id: user.id,
      email: user.email,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      profile: user.profile
        ? {
            firstName: user.profile.firstName,
            lastName: user.profile.lastName,
            documentType: user.profile.documentType,
            documentNumber: user.profile.documentNumber,
            phone: user.profile.phone,
            birthDate: user.profile.birthDate ? user.profile.birthDate.toISOString() : null,
            preferredChannel: user.profile.preferredChannel,
            marketingConsent: user.profile.marketingConsent,
            avatarUrl: user.profile.avatarUrl,
          }
        : null,
      roles: user.userRoles.map((ur) => ur.role),
      stats: {
        reservationsCount: user._count.reservations,
        ordersCount: user._count.orders,
      },
    };
  }

  async create(
    input: CreateUserAdminInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<UserDetail> {
    const email = input.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Ya existe un usuario con ese correo electrónico.',
      });
    }

    const uniqueRoleIds = Array.from(new Set(input.roleIds));
    const roles = await this.prisma.role.findMany({
      where: { id: { in: uniqueRoleIds } },
      select: { id: true, code: true },
    });

    if (roles.length !== uniqueRoleIds.length) {
      throw new BadRequestException({
        code: 'INVALID_ROLES',
        message: 'Uno o más roles seleccionados no existen.',
      });
    }

    const passwordHash = await this.passwordService.hash(input.password);

    const created = await this.prisma.user.create({
      data: {
        email,
        passwordHash,
        isActive: input.isActive,
        emailVerified: true,
        profile: {
          create: {
            firstName: input.firstName,
            lastName: input.lastName,
            phone: input.phone || null,
            documentType: input.documentType || null,
            documentNumber: input.documentNumber || null,
            avatarUrl: input.avatarUrl || null,
          },
        },
        userRoles: {
          create: uniqueRoleIds.map((roleId) => ({ roleId })),
        },
      },
      select: { id: true },
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'users',
      action: 'USER_CREATED',
      entityName: 'User',
      entityId: created.id,
      outcome: 'success',
      after: {
        email,
        isActive: input.isActive,
        roles: roles.map((r) => r.code),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findById(created.id);
  }

  async update(
    id: string,
    input: UpdateUserAdminInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<UserDetail> {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        profile: true,
        userRoles: {
          include: {
            role: { select: { id: true, code: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Usuario no encontrado.',
      });
    }

    const hadSuperAdmin = existing.userRoles.some(
      (ur) => ur.role.code === ROLE_CODES.SUPER_ADMIN,
    );

    let nextRoles: Array<{ id: string; code: string }> | undefined;
    if (input.roleIds) {
      const uniqueRoleIds = Array.from(new Set(input.roleIds));
      nextRoles = await this.prisma.role.findMany({
        where: { id: { in: uniqueRoleIds } },
        select: { id: true, code: true },
      });

      if (nextRoles.length !== uniqueRoleIds.length) {
        throw new BadRequestException({
          code: 'INVALID_ROLES',
          message: 'Uno o más roles seleccionados no existen.',
        });
      }
    }

    const willHaveSuperAdmin = nextRoles
      ? nextRoles.some((r) => r.code === ROLE_CODES.SUPER_ADMIN)
      : hadSuperAdmin;
    const willBeActive = input.isActive !== undefined ? input.isActive : existing.isActive;

    if (hadSuperAdmin && (!willHaveSuperAdmin || !willBeActive)) {
      await this.assertAnotherActiveSuperAdminExists(existing.id);
    }

    await this.prisma.$transaction(async (tx) => {
      if (input.isActive !== undefined) {
        await tx.user.update({
          where: { id },
          data: { isActive: input.isActive },
        });

        if (!input.isActive) {
          await tx.refreshToken.updateMany({
            where: { userId: id, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      if (
        input.firstName !== undefined ||
        input.lastName !== undefined ||
        input.phone !== undefined ||
        input.documentType !== undefined ||
        input.documentNumber !== undefined ||
        input.avatarUrl !== undefined
      ) {
        await tx.profile.upsert({
          where: { userId: id },
          update: {
            ...(input.firstName !== undefined ? { firstName: input.firstName } : {}),
            ...(input.lastName !== undefined ? { lastName: input.lastName } : {}),
            ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
            ...(input.documentType !== undefined
              ? { documentType: input.documentType || null }
              : {}),
            ...(input.documentNumber !== undefined
              ? { documentNumber: input.documentNumber || null }
              : {}),
            ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
          },
          create: {
            userId: id,
            firstName: input.firstName ?? existing.profile?.firstName ?? 'Usuario',
            lastName: input.lastName ?? existing.profile?.lastName ?? 'Suma Kaugsai',
            phone: input.phone || null,
            documentType: input.documentType || null,
            documentNumber: input.documentNumber || null,
            avatarUrl: input.avatarUrl || null,
          },
        });
      }

      if (nextRoles) {
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.createMany({
          data: nextRoles.map((r) => ({ userId: id, roleId: r.id })),
        });
      }
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'users',
      action: 'USER_UPDATED',
      entityName: 'User',
      entityId: id,
      outcome: 'success',
      before: {
        isActive: existing.isActive,
        roles: existing.userRoles.map((ur) => ur.role.code),
      },
      after: {
        isActive: willBeActive,
        roles: nextRoles
          ? nextRoles.map((r) => r.code)
          : existing.userRoles.map((ur) => ur.role.code),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findById(id);
  }

  async softDelete(id: string, actorUserId: string, meta: RequestMeta): Promise<{ message: string }> {
    if (id === actorUserId) {
      throw new ConflictException({
        code: 'CANNOT_DELETE_SELF',
        message: 'No puedes eliminar tu propia cuenta mientras estás autenticado.',
      });
    }

    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: {
        userRoles: {
          include: { role: { select: { code: true } } },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Usuario no encontrado.',
      });
    }

    const isSuperAdmin = existing.userRoles.some(
      (ur) => ur.role.code === ROLE_CODES.SUPER_ADMIN,
    );
    if (isSuperAdmin) {
      await this.assertAnotherActiveSuperAdminExists(existing.id);
    }

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: {
          isActive: false,
          deletedAt: now,
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: now },
      }),
    ]);

    await this.auditService.record({
      userId: actorUserId,
      module: 'users',
      action: 'USER_DELETED',
      entityName: 'User',
      entityId: id,
      outcome: 'success',
      before: { email: existing.email, isActive: existing.isActive },
      after: { deletedAt: now.toISOString(), isActive: false },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: 'Usuario desactivado y eliminado lógicamente.' };
  }

  private async assertAnotherActiveSuperAdminExists(excludeUserId: string): Promise<void> {
    const others = await this.prisma.user.count({
      where: {
        id: { not: excludeUserId },
        isActive: true,
        deletedAt: null,
        userRoles: {
          some: {
            role: { code: ROLE_CODES.SUPER_ADMIN },
          },
        },
      },
    });

    if (others === 0) {
      throw new ConflictException({
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        message: 'Debe existir al menos un Superadministrador activo en el sistema.',
      });
    }
  }
}
