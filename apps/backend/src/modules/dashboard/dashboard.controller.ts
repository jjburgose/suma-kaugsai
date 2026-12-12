import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DashboardSummary, PERMISSIONS } from '@suma-kaugsai/shared-types';
import { RequirePermissions } from '../../common/auth/auth.decorators';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  @RequirePermissions(PERMISSIONS.DASHBOARD_ADMIN_READ)
  @ApiOperation({ summary: 'Indicadores base reales del panel administrativo desde MariaDB' })
  async getSummary(): Promise<DashboardSummary> {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      activeUsers,
      rolesCount,
      permissionsCount,
      ceremoniesCount,
      productsCount,
      ordersCount,
      auditEventsLast24h,
      rolesWithUsers,
      recentAuditRows,
    ] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, isActive: true } }),
      this.prisma.role.count(),
      this.prisma.permission.count(),
      this.prisma.ceremony.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.order.count(),
      this.prisma.auditLog.count({ where: { createdAt: { gte: since24h } } }),
      this.prisma.role.findMany({
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
        select: {
          code: true,
          name: true,
          userRoles: {
            where: { user: { deletedAt: null } },
            select: { userId: true },
          },
        },
      }),
      this.prisma.auditLog.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          module: true,
          action: true,
          entityName: true,
          entityId: true,
          outcome: true,
          createdAt: true,
          user: { select: { email: true } },
        },
      }),
    ]);

    return {
      metrics: {
        totalUsers,
        activeUsers,
        rolesCount,
        permissionsCount,
        ceremoniesCount,
        productsCount,
        ordersCount,
        auditEventsLast24h,
      },
      usersByRole: rolesWithUsers.map((r) => ({
        roleCode: r.code,
        roleName: r.name,
        count: r.userRoles.length,
      })),
      recentAudit: recentAuditRows.map((row) => ({
        id: row.id,
        module: row.module,
        action: row.action,
        entityName: row.entityName,
        entityId: row.entityId,
        outcome: row.outcome,
        actorEmail: row.user?.email ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }
}
