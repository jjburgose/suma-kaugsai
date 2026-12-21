import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { NotificationChannel, NotificationStatus, Prisma } from '@prisma/client';
import {
  PaginatedResult,
  ROLE_CODES,
  SendEmailVerificationResponse,
  UserDetail,
  UserListItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreateUserAdminInput,
  UpdateUserAdminInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import { MailService } from '../../common/mail/mail.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';

const INVITATION_LINK_TTL_HOURS = 48;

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
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
    @Optional() private readonly mailService?: MailService,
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
        sendInvitationEmail: Boolean(input.sendInvitationEmail),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    if (input.sendInvitationEmail) {
      try {
        await this.sendInvitationEmail(created.id, actorUserId, meta);
      } catch (err) {
        this.logger.warn(
          `Usuario ${email} creado, pero falló envío de correo de invitación: ${(err as Error).message}`,
        );
      }
    }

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
      if (input.isActive !== undefined || input.emailVerified !== undefined) {
        await tx.user.update({
          where: { id },
          data: {
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
            ...(input.emailVerified !== undefined ? { emailVerified: input.emailVerified } : {}),
          },
        });

        if (input.isActive === false) {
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
        emailVerified: existing.emailVerified,
        roles: existing.userRoles.map((ur) => ur.role.code),
      },
      after: {
        isActive: willBeActive,
        emailVerified:
          input.emailVerified !== undefined ? input.emailVerified : existing.emailVerified,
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

  async sendInvitationEmail(
    id: string,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<SendEmailVerificationResponse> {
    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        isActive: true,
        profile: { select: { firstName: true } },
        userRoles: { select: { role: { select: { name: true } } } },
      },
    });

    if (!target || !target.isActive) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Usuario activo no encontrado.',
      });
    }

    const now = new Date();
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(now.getTime() + INVITATION_LINK_TTL_HOURS * 60 * 60 * 1000);
    const appPublicUrl =
      (await this.mailService?.resolvePublicAppUrl?.()) ??
      this.mailService?.getPublicAppUrl?.() ??
      'http://localhost:3000';
    const setupUrl = `${appPublicUrl}/auth/reset-password?token=${rawToken}`;
    const firstName = target.profile?.firstName ?? 'Hola';
    const roleNames = target.userRoles.map((ur) => ur.role.name).join(', ') || 'Equipo Suma Kaugsai';
    const subject = 'Invitación de acceso a Suma Kaugsai — Vivir Bonito';

    let delivered = true;
    let provider: 'mock' | 'smtp' =
      (await this.mailService?.resolveProvider?.()) ??
      this.mailService?.getProvider?.() ??
      'mock';
    let deliveryError: string | null = null;

    if (this.mailService) {
      const res = await this.mailService.sendMail({
        to: target.email,
        subject,
        text: [
          `Hola ${firstName},`,
          '',
          `Has sido invitado a Suma Kaugsai — Vivir Bonito con rol(es): ${roleNames}.`,
          `Usa este enlace seguro (válido por ${INVITATION_LINK_TTL_HOURS} horas) para definir tu contraseña personal e iniciar sesión:`,
          setupUrl,
        ].join('\n'),
        html: this.mailService.renderBrandedHtml({
          eyebrow: 'Invitación Oficial de Equipo',
          title: 'Bienvenido a Suma Kaugsai',
          greeting: `Hola ${firstName},`,
          paragraphs: [
            `Se ha habilitado tu acceso en la plataforma Suma Kaugsai — Vivir Bonito con el perfil: ${roleNames}.`,
            `Por seguridad, define tu contraseña personal haciendo clic en el botón inferior (enlace válido por ${INVITATION_LINK_TTL_HOURS} horas).`,
          ],
          ctaLabel: 'Definir mi contraseña e ingresar',
          ctaUrl: setupUrl,
          footnote:
            'Si ya conoces tus credenciales, también puedes iniciar sesión directamente en la plataforma.',
        }),
        tag: 'STAFF_INVITATION_EMAIL',
      });
      delivered = res.delivered;
      provider = res.provider;
      deliveryError = res.error ?? null;
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: target.id, usedAt: null },
        data: { usedAt: now },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: target.id,
          tokenHash,
          expiresAt,
        },
      });

      await tx.notification.create({
        data: {
          userId: target.id,
          channel: NotificationChannel.email,
          eventType: 'STAFF_INVITATION_EMAIL',
          status: delivered ? NotificationStatus.enviada : NotificationStatus.fallida,
          recipientAddress: target.email,
          subject,
          bodyRendered: `Invitación de acceso enviada (vigencia ${INVITATION_LINK_TTL_HOURS} horas).`,
          errorMessage: deliveryError?.slice(0, 480) ?? null,
          sentAt: delivered ? now : null,
        },
      });
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'users',
      action: 'USER_INVITATION_SENT',
      entityName: 'User',
      entityId: target.id,
      outcome: delivered ? 'success' : 'failure',
      after: { targetEmail: target.email, provider, delivered },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      message: delivered
        ? `Invitación enviada a ${target.email} (enlace válido por ${INVITATION_LINK_TTL_HOURS} horas).`
        : `Se generó el enlace de invitación, pero el servidor SMTP reportó un error: ${deliveryError ?? 'desconocido'}.`,
      delivered,
      provider,
      expiresAt: expiresAt.toISOString(),
    };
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
