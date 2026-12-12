import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PurchaseOrderStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  createPurchaseOrderSchema,
  createSupplierSchema,
  receivePurchaseOrderSchema,
  updateSupplierSchema,
  type CreatePurchaseOrderInput,
  type CreateSupplierInput,
  type ReceivePurchaseOrderInput,
  type UpdateSupplierInput,
} from '@suma-kaugsai/shared-validation';
import { CurrentUser, RequirePermissions } from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SuppliersService } from './suppliers.service';

@ApiTags('Suppliers')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SUPPLIERS_READ)
  @ApiOperation({ summary: 'Lista proveedores activos y archivados no eliminados' })
  list(@Query('search') search?: string) {
    return this.suppliersService.listSuppliers(search);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @ApiOperation({ summary: 'Crea un nuevo proveedor' })
  create(
    @Body(new ZodValidationPipe(createSupplierSchema)) body: CreateSupplierInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.createSupplier(body, actor, this.extractMeta(req));
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @ApiOperation({ summary: 'Actualiza datos de un proveedor' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateSupplierSchema)) body: UpdateSupplierInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.updateSupplier(id, body, actor, this.extractMeta(req));
  }

  @Delete(':id')
  @RequirePermissions(PERMISSIONS.SUPPLIERS_MANAGE)
  @ApiOperation({ summary: 'Archiva (soft delete) un proveedor' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.deleteSupplier(id, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}

@ApiTags('Purchase Orders')
@ApiBearerAuth()
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(private readonly suppliersService: SuppliersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PURCHASES_READ)
  @ApiOperation({ summary: 'Lista órdenes de compra a proveedores' })
  list(@Query('status') status?: PurchaseOrderStatus) {
    return this.suppliersService.listPurchaseOrders(status);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PURCHASES_MANAGE)
  @ApiOperation({ summary: 'Crea una nueva orden de compra' })
  create(
    @Body(new ZodValidationPipe(createPurchaseOrderSchema)) body: CreatePurchaseOrderInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.createPurchaseOrder(body, actor, this.extractMeta(req));
  }

  @Post(':id/receive')
  @RequirePermissions(PERMISSIONS.PURCHASES_RECEIVE)
  @ApiOperation({
    summary:
      'Recibe mercancía de una orden de compra: suma stock (FOR UPDATE), registra Kardex y genera Egreso/CxP automático',
  })
  receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(receivePurchaseOrderSchema)) body: ReceivePurchaseOrderInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.receivePurchaseOrder(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/cancel')
  @RequirePermissions(PERMISSIONS.PURCHASES_MANAGE)
  @ApiOperation({ summary: 'Cancela una orden de compra aún no recibida' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.suppliersService.cancelPurchaseOrder(id, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
