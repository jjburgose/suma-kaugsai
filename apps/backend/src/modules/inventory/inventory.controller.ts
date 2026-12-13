import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  adjustInventorySchema,
  paginationQuerySchema,
  transferInventorySchema,
  type AdjustInventoryInput,
  type TransferInventoryInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { InventoryService } from './inventory.service';

const listMovementsQuerySchema = paginationQuerySchema.extend({
  inventoryId: z.string().uuid().optional(),
  storeId: z.string().uuid().optional(),
});

type ListMovementsQueryInput = z.infer<typeof listMovementsQuerySchema>;

@ApiTags('Inventory & Kardex')
@ApiBearerAuth()
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get()
  @RequireAnyPermission(PERMISSIONS.INVENTORY_READ, PERMISSIONS.INVENTORY_READ_OWN)
  @ApiOperation({
    summary: 'Consulta stock actual, alertas de mínimo y ubicación por SKU (acotado por tienda para STORE_ADMIN)',
  })
  listInventory(
    @CurrentUser() actor: AuthenticatedUser,
    @Query('search') search?: string,
    @Query('lowStockOnly') lowStockOnly?: string,
    @Query('storeId') storeId?: string,
  ) {
    return this.inventoryService.listInventory(
      {
        search,
        lowStockOnly: lowStockOnly === 'true',
        storeId,
      },
      actor,
    );
  }

  @Get('movements')
  @RequireAnyPermission(
    PERMISSIONS.INVENTORY_MOVEMENTS_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_READ_OWN,
  )
  @ApiOperation({ summary: 'Kardex paginado de movimientos de inventario' })
  listMovements(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listMovementsQuerySchema)) query: ListMovementsQueryInput,
  ) {
    return this.inventoryService.listMovements(query, actor);
  }

  @Post('adjust')
  @RequireAnyPermission(PERMISSIONS.INVENTORY_ADJUST, PERMISSIONS.INVENTORY_ADJUST_OWN)
  @ApiOperation({ summary: 'Ajuste transaccional de stock con bloqueo FOR UPDATE y Kardex' })
  adjust(
    @Body(new ZodValidationPipe(adjustInventorySchema)) body: AdjustInventoryInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.inventoryService.adjustStock(body, actor, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }

  @Post('transfer')
  @RequirePermissions(PERMISSIONS.INVENTORY_TRANSFER)
  @ApiOperation({ summary: 'Transfiere un inventario a otra ubicación con registro en Kardex' })
  transfer(
    @Body(new ZodValidationPipe(transferInventorySchema)) body: TransferInventoryInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.inventoryService.transferLocation(body, actor.id, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    });
  }
}
