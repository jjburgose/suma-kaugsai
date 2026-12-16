import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createMarketplaceAddonSchema,
  createStoreSchema,
  requestEntityAddonsSchema,
  syncStoresGlobalPermissionsSchema,
  updateGlobalTariffsSchema,
  updateMarketplaceAddonSchema,
  updateStoreGovernanceSchema,
  updateStoreSchema,
  type CreateMarketplaceAddonInput,
  type CreateStoreInput,
  type RequestEntityAddonsInput,
  type SyncStoresGlobalPermissionsInput,
  type UpdateGlobalTariffsInput,
  type UpdateMarketplaceAddonInput,
  type UpdateStoreGovernanceInput,
  type UpdateStoreInput,
} from '@suma-kaugsai/shared-validation';
import {
  CurrentUser,
  Public,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { StoresService } from './stores.service';
import { TariffsService } from './tariffs.service';

@ApiTags('Marketplace Tariffs & Add-ons')
@Controller('marketplace')
export class MarketplaceTariffsController {
  constructor(private readonly tariffsService: TariffsService) {}

  @Get('tariffs')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.TARIFFS_MANAGE,
    PERMISSIONS.ADDONS_MANAGE,
    PERMISSIONS.SETTINGS_READ,
    PERMISSIONS.STORES_APPROVE,
    PERMISSIONS.STORES_MANAGE_ALL,
    PERMISSIONS.CABINS_HOSTS_MANAGE,
    PERMISSIONS.STORES_READ_OWN,
    PERMISSIONS.CABINS_READ_OWN,
  )
  @ApiOperation({
    summary:
      'Obtiene las tarifas globales del marketplace y el catálogo de servicios adicionales mensuales',
  })
  getOverview() {
    return this.tariffsService.getTariffsOverview();
  }

  @Put('tariffs')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TARIFFS_MANAGE)
  @ApiOperation({
    summary: 'Actualiza las tarifas globales por venta/reserva y reglas de aprobación',
  })
  updateGlobalTariffs(
    @Body(new ZodValidationPipe(updateGlobalTariffsSchema)) body: UpdateGlobalTariffsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.tariffsService.updateGlobalTariffs(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Post('tariffs/sync-stores')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.TARIFFS_MANAGE)
  @ApiOperation({
    summary:
      'Sincroniza los permisos globales iniciales con tiendas existentes sin interferir en tiendas oficiales o con planes activos',
  })
  syncStoresGlobalPermissions(
    @Body(new ZodValidationPipe(syncStoresGlobalPermissionsSchema))
    body: SyncStoresGlobalPermissionsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.tariffsService.syncExistingStoresWithGlobalDefaults(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Post('addons')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ADDONS_MANAGE)
  @ApiOperation({ summary: 'Crea un nuevo servicio adicional con cobro mensual' })
  createAddon(
    @Body(new ZodValidationPipe(createMarketplaceAddonSchema)) body: CreateMarketplaceAddonInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.tariffsService.createAddon(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch('addons/:id')
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.ADDONS_MANAGE)
  @ApiOperation({ summary: 'Actualiza un servicio adicional mensual' })
  updateAddon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateMarketplaceAddonSchema)) body: UpdateMarketplaceAddonInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.tariffsService.updateAddon(id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}

@ApiTags('Stores')
@Controller('stores')
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Public()
  @Get('public')
  @ApiOperation({
    summary:
      'Directorio público de tiendas artesanales aprobadas con servicio de marca/vitrina habilitado',
  })
  listPublic(@Query('search') search?: string, @Query('city') city?: string) {
    return this.storesService.listPublicStores({ search, city });
  }

  @Public()
  @Get('public/:slug')
  @ApiOperation({
    summary:
      'Vitrina pública condicionada de una tienda artesanal con sus productos y contactos autorizados',
  })
  getPublicBySlug(@Param('slug') slug: string) {
    return this.storesService.getPublicStoreBySlug(slug);
  }

  @Get('admin')
  @ApiBearerAuth()
  @RequireAnyPermission(
    PERMISSIONS.STORES_MANAGE_ALL,
    PERMISSIONS.STORES_APPROVE,
    PERMISSIONS.STORES_READ_OWN,
  )
  @ApiOperation({
    summary: 'Lista tiendas/locales (todas para Admin; propias para STORE_ADMIN)',
  })
  listAdmin(@CurrentUser() actor: AuthenticatedUser) {
    return this.storesService.listAdminStores(actor);
  }

  @Post('admin')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_MANAGE_ALL, PERMISSIONS.STORES_CREATE)
  @ApiOperation({
    summary: 'Crea una nueva tienda o local cultural (soporta múltiples tiendas por vendedor)',
  })
  createStore(
    @Body(new ZodValidationPipe(createStoreSchema)) body: CreateStoreInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.storesService.createStore(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch('admin/:id')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_MANAGE_ALL, PERMISSIONS.STORES_UPDATE_OWN)
  @ApiOperation({
    summary: 'Actualiza branding, contacto y operación de una tienda propia (o cualquiera si es Admin)',
  })
  updateStore(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateStoreSchema)) body: UpdateStoreInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.storesService.updateStore(id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Post('admin/:id/addons/request')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_MANAGE_ALL, PERMISSIONS.STORES_UPDATE_OWN)
  @ApiOperation({
    summary: 'Solicita servicios adicionales mensuales para una tienda',
  })
  requestAddons(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(requestEntityAddonsSchema)) body: RequestEntityAddonsInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.storesService.requestAddons(id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Patch('admin/:id/governance')
  @ApiBearerAuth()
  @RequireAnyPermission(PERMISSIONS.STORES_APPROVE, PERMISSIONS.STORES_MANAGE_ALL)
  @ApiOperation({
    summary:
      'Aprobación cultural, tarifas independientes, servicios mensuales, visibilidad y matriz de capacidades de una tienda',
  })
  updateGovernance(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateStoreGovernanceSchema)) body: UpdateStoreGovernanceInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.storesService.updateGovernance(id, body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
