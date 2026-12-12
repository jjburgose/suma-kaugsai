import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/auth.decorators';
import { PrismaService } from '../../common/prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: 'Estado del servicio, conectividad con MariaDB y configuración pública base',
  })
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;

    const publicSettings = await this.prisma.setting.findMany({
      where: {
        key: {
          in: ['site.name', 'site.motto', 'general.currency', 'general.timezone'],
        },
        isPublic: true,
      },
      select: { key: true, value: true },
    });

    const settingsMap = Object.fromEntries(publicSettings.map((s) => [s.key, s.value]));

    return {
      status: 'ok',
      database: 'connected',
      platform: {
        name: settingsMap['site.name'] ?? 'Suma Kaugsai',
        motto: settingsMap['site.motto'] ?? 'Vivir Bonito',
        currency: settingsMap['general.currency'] ?? 'COP',
        timezone: settingsMap['general.timezone'] ?? 'America/Bogota',
      },
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
