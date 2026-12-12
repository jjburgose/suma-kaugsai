import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InventoryMovementType, Prisma, ProductStatus } from '@prisma/client';
import type {
  InventoryItem,
  InventoryMovementItem,
  PaginatedResult,
} from '@suma-kaugsai/shared-types';
import type {
  AdjustInventoryInput,
  TransferInventoryInput,
} from '@suma-kaugsai/shared-validation';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

interface LockedInventoryRow {
  id: string;
  producto_id: string;
  variante_id: string | null;
  sku_key: string;
  stock_actual: number;
  stock_minimo: number;
  location_code: string;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listInventory(params: {
    search?: string;
    lowStockOnly?: boolean;
  }): Promise<InventoryItem[]> {
    const where: Prisma.InventoryWhereInput = {
      product: { deletedAt: null },
    };

    if (params.search) {
      const term = params.search.trim();
      where.OR = [
        { skuKey: { contains: term } },
        { locationCode: { contains: term } },
        { product: { name: { contains: term } } },
      ];
    }

    const rows = await this.prisma.inventory.findMany({
      where,
      orderBy: [{ stockActual: 'asc' }, { skuKey: 'asc' }],
      include: {
        product: { select: { name: true, status: true } },
        variant: { select: { name: true } },
      },
    });

    const mapped: InventoryItem[] = rows.map((inv) => ({
      id: inv.id,
      productId: inv.productId,
      productName: inv.product.name,
      productStatus: inv.product.status,
      variantId: inv.variantId,
      variantName: inv.variant?.name ?? null,
      skuKey: inv.skuKey,
      stockActual: inv.stockActual,
      stockReserved: inv.stockReserved,
      stockMinimo: inv.stockMinimo,
      isLowStock: inv.stockActual <= inv.stockMinimo,
      locationCode: inv.locationCode,
      updatedAt: inv.updatedAt.toISOString(),
    }));

    return params.lowStockOnly ? mapped.filter((item) => item.isLowStock) : mapped;
  }

  async listMovements(params: {
    page: number;
    limit: number;
    inventoryId?: string;
  }): Promise<PaginatedResult<InventoryMovementItem>> {
    const where: Prisma.InventoryMovementWhereInput = {
      ...(params.inventoryId ? { inventoryId: params.inventoryId } : {}),
    };
    const skip = (params.page - 1) * params.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.inventoryMovement.count({ where }),
      this.prisma.inventoryMovement.findMany({
        where,
        skip,
        take: params.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          inventory: {
            select: {
              skuKey: true,
              product: { select: { name: true } },
              variant: { select: { name: true } },
            },
          },
          responsible: { select: { email: true } },
        },
      }),
    ]);

    return {
      items: rows.map((m) => ({
        id: m.id,
        inventoryId: m.inventoryId,
        skuKey: m.inventory.skuKey,
        productName: m.inventory.product.name,
        variantName: m.inventory.variant?.name ?? null,
        type: m.type,
        quantity: m.quantity,
        previousStock: m.previousStock,
        newStock: m.newStock,
        referenceType: m.referenceType,
        referenceId: m.referenceId,
        notes: m.notes,
        responsibleEmail: m.responsible.email,
        createdAt: m.createdAt.toISOString(),
      })),
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / params.limit)),
      },
    };
  }

  async adjustStock(
    input: AdjustInventoryInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<InventoryItem> {
    const isOutbound = input.type === 'salida_ajuste';

    const result = await this.prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<LockedInventoryRow[]>`
          SELECT id, producto_id, variante_id, sku_key, stock_actual, stock_minimo, location_code
          FROM inventarios
          WHERE id = ${input.inventoryId}
          FOR UPDATE
        `;

        const inv = locked[0];
        if (!inv) {
          throw new NotFoundException({
            code: 'RESOURCE_NOT_FOUND',
            message: 'Registro de inventario no encontrado.',
          });
        }

        const previousStock = Number(inv.stock_actual);
        const delta = isOutbound ? -input.quantity : input.quantity;
        const newStock = previousStock + delta;

        if (newStock < 0) {
          throw new ConflictException({
            code: 'INSUFFICIENT_STOCK',
            message: `Stock insuficiente para ${inv.sku_key}. Disponible: ${previousStock}, salida solicitada: ${input.quantity}.`,
          });
        }

        const updated = await tx.inventory.update({
          where: { id: inv.id },
          data: {
            stockActual: newStock,
            ...(input.stockMinimo !== undefined ? { stockMinimo: input.stockMinimo } : {}),
          },
          include: {
            product: { select: { name: true, status: true } },
            variant: { select: { name: true } },
          },
        });

        await tx.inventoryMovement.create({
          data: {
            inventoryId: inv.id,
            type: input.type as InventoryMovementType,
            quantity: input.quantity,
            previousStock,
            newStock,
            referenceType: 'MANUAL_ADJUSTMENT',
            notes: input.notes,
            responsibleId: actorUserId,
          },
        });

        await this.syncProductAvailability(tx, inv.producto_id);

        return { updated, previousStock, newStock };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    await this.auditService.record({
      userId: actorUserId,
      module: 'inventory',
      action: 'INVENTORY_ADJUSTED',
      entityName: 'Inventory',
      entityId: input.inventoryId,
      outcome: 'success',
      before: { stockActual: result.previousStock },
      after: {
        stockActual: result.newStock,
        type: input.type,
        quantity: input.quantity,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const u = result.updated;
    return {
      id: u.id,
      productId: u.productId,
      productName: u.product.name,
      productStatus: u.product.status,
      variantId: u.variantId,
      variantName: u.variant?.name ?? null,
      skuKey: u.skuKey,
      stockActual: u.stockActual,
      stockReserved: u.stockReserved,
      stockMinimo: u.stockMinimo,
      isLowStock: u.stockActual <= u.stockMinimo,
      locationCode: u.locationCode,
      updatedAt: u.updatedAt.toISOString(),
    };
  }

  async transferLocation(
    input: TransferInventoryInput,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<InventoryItem> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<LockedInventoryRow[]>`
        SELECT id, producto_id, variante_id, sku_key, stock_actual, stock_minimo, location_code
        FROM inventarios
        WHERE id = ${input.inventoryId}
        FOR UPDATE
      `;
      const inv = locked[0];
      if (!inv) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Registro de inventario no encontrado.',
        });
      }

      const prevLocation = inv.location_code;
      const next = await tx.inventory.update({
        where: { id: inv.id },
        data: { locationCode: input.targetLocationCode },
        include: {
          product: { select: { name: true, status: true } },
          variant: { select: { name: true } },
        },
      });

      const currentStock = Number(inv.stock_actual);
      await tx.inventoryMovement.createMany({
        data: [
          {
            inventoryId: inv.id,
            type: InventoryMovementType.transferencia_salida,
            quantity: currentStock,
            previousStock: currentStock,
            newStock: currentStock,
            referenceType: 'LOCATION_TRANSFER',
            notes: `Salida desde ${prevLocation} hacia ${input.targetLocationCode}: ${input.notes}`,
            responsibleId: actorUserId,
          },
          {
            inventoryId: inv.id,
            type: InventoryMovementType.transferencia_entrada,
            quantity: currentStock,
            previousStock: currentStock,
            newStock: currentStock,
            referenceType: 'LOCATION_TRANSFER',
            notes: `Ingreso en ${input.targetLocationCode} desde ${prevLocation}: ${input.notes}`,
            responsibleId: actorUserId,
          },
        ],
      });

      return { next, prevLocation };
    });

    await this.auditService.record({
      userId: actorUserId,
      module: 'inventory',
      action: 'INVENTORY_TRANSFERRED',
      entityName: 'Inventory',
      entityId: input.inventoryId,
      outcome: 'success',
      before: { locationCode: updated.prevLocation },
      after: { locationCode: input.targetLocationCode },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const u = updated.next;
    return {
      id: u.id,
      productId: u.productId,
      productName: u.product.name,
      productStatus: u.product.status,
      variantId: u.variantId,
      variantName: u.variant?.name ?? null,
      skuKey: u.skuKey,
      stockActual: u.stockActual,
      stockReserved: u.stockReserved,
      stockMinimo: u.stockMinimo,
      isLowStock: u.stockActual <= u.stockMinimo,
      locationCode: u.locationCode,
      updatedAt: u.updatedAt.toISOString(),
    };
  }

  async syncProductAvailability(tx: Prisma.TransactionClient, productId: string): Promise<void> {
    const [product, agg] = await Promise.all([
      tx.product.findUnique({ where: { id: productId }, select: { status: true } }),
      tx.inventory.aggregate({
        where: { productId },
        _sum: { stockActual: true },
      }),
    ]);

    if (!product) return;
    const totalStock = agg._sum.stockActual ?? 0;

    if (totalStock <= 0 && product.status === ProductStatus.activo) {
      await tx.product.update({
        where: { id: productId },
        data: { status: ProductStatus.agotado },
      });
    } else if (totalStock > 0 && product.status === ProductStatus.agotado) {
      await tx.product.update({
        where: { id: productId },
        data: { status: ProductStatus.activo },
      });
    }
  }
}
