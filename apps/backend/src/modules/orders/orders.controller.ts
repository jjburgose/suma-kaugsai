import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OrderStatus } from '@prisma/client';
import { PERMISSIONS } from '@suma-kaugsai/shared-types';
import {
  cancelOrderSchema,
  checkoutOrderSchema,
  paginationQuerySchema,
  updateOrderStatusSchema,
  type CancelOrderInput,
  type CheckoutOrderInput,
  type UpdateOrderStatusInput,
} from '@suma-kaugsai/shared-validation';
import { z } from 'zod';
import {
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../../common/auth/auth.decorators';
import type { AuthenticatedUser, RequestWithAuth } from '../../common/auth/auth.types';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { OrdersService } from './orders.service';

const listOrdersQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(OrderStatus).optional(),
});

type ListOrdersQueryInput = z.infer<typeof listOrdersQuerySchema>;

@ApiTags('Orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  @RequireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.ORDERS_READ_OWN)
  @ApiOperation({ summary: 'Lista pedidos (todos para Admin/Colaborador, propios para Participante)' })
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(listOrdersQuerySchema)) query: ListOrdersQueryInput,
  ) {
    return this.ordersService.listForActor(actor, query);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ORDERS_CREATE_OWN)
  @ApiOperation({ summary: 'Checkout transaccional con descuento atómico de inventario (FOR UPDATE)' })
  checkout(
    @Body(new ZodValidationPipe(checkoutOrderSchema)) body: CheckoutOrderInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ordersService.checkout(body, actor, this.extractMeta(req));
  }

  @Get(':id')
  @RequireAnyPermission(PERMISSIONS.ORDERS_READ, PERMISSIONS.ORDERS_READ_OWN)
  @ApiOperation({ summary: 'Detalle de un pedido' })
  findById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.ordersService.findByIdForActor(id, actor);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE_STATUS)
  @ApiOperation({ summary: 'Actualiza el estado del pedido según máquina de 9 estados' })
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema)) body: UpdateOrderStatusInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ordersService.updateStatus(id, body, actor, this.extractMeta(req));
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancela un pedido y revierte el inventario de forma idempotente' })
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(cancelOrderSchema)) body: CancelOrderInput,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() req: RequestWithAuth,
  ) {
    return this.ordersService.cancelOrder(id, body, actor, this.extractMeta(req));
  }

  private extractMeta(req: RequestWithAuth) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      requestId: req.id ? String(req.id) : undefined,
    };
  }
}
