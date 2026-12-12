import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  FinancialEntryStatus,
  InventoryMovementType,
  Prisma,
  PurchaseOrderStatus,
  SupplierStatus,
} from '@prisma/client';
import type {
  PurchaseOrderView,
  SupplierItem,
} from '@suma-kaugsai/shared-types';
import type {
  CreatePurchaseOrderInput,
  CreateSupplierInput,
  ReceivePurchaseOrderInput,
  UpdateSupplierInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';

const PO_INCLUDE = {
  supplier: { select: { id: true, name: true } },
  items: {
    include: {
      product: { select: { id: true, name: true, sku: true } },
      variant: { select: { id: true, name: true, sku: true } },
    },
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.PurchaseOrderInclude;

type PurchaseOrderRow = Prisma.PurchaseOrderGetPayload<{ include: typeof PO_INCLUDE }>;

@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================================
  // PROVEEDORES
  // ============================================================================

  async listSuppliers(search?: string): Promise<SupplierItem[]> {
    const where: Prisma.SupplierWhereInput = { deletedAt: null };
    if (search?.trim()) {
      const term = search.trim();
      where.OR = [
        { name: { contains: term } },
        { taxId: { contains: term } },
        { contactName: { contains: term } },
        { suppliedProducts: { contains: term } },
      ];
    }

    const rows = await this.prisma.supplier.findMany({
      where,
      include: { _count: { select: { purchaseOrders: true } } },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
    });

    return rows.map((s) => ({
      id: s.id,
      taxId: s.taxId,
      name: s.name,
      contactName: s.contactName,
      email: s.email,
      phone: s.phone,
      address: s.address,
      suppliedProducts: s.suppliedProducts,
      rating: s.rating,
      status: s.status,
      notes: s.notes,
      purchaseOrdersCount: s._count.purchaseOrders,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    }));
  }

  async createSupplier(
    input: CreateSupplierInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SupplierItem> {
    const existing = await this.prisma.supplier.findUnique({
      where: { taxId: input.taxId.trim() },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'DUPLICATE_TAX_ID',
        message: `Ya existe un proveedor con identificación fiscal ${input.taxId}.`,
      });
    }

    const created = await this.prisma.supplier.create({
      data: {
        taxId: input.taxId.trim(),
        name: input.name.trim(),
        contactName: input.contactName?.trim() || null,
        email: input.email?.trim() || null,
        phone: input.phone?.trim() || null,
        address: input.address?.trim() || null,
        suppliedProducts: input.suppliedProducts?.trim() || null,
        rating: input.rating ?? null,
        status: input.status as SupplierStatus,
        notes: input.notes?.trim() || null,
      },
      include: { _count: { select: { purchaseOrders: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'suppliers',
      action: 'SUPPLIER_CREATED',
      entityName: 'Supplier',
      entityId: created.id,
      outcome: 'success',
      after: { taxId: created.taxId, name: created.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: created.id,
      taxId: created.taxId,
      name: created.name,
      contactName: created.contactName,
      email: created.email,
      phone: created.phone,
      address: created.address,
      suppliedProducts: created.suppliedProducts,
      rating: created.rating,
      status: created.status,
      notes: created.notes,
      purchaseOrdersCount: created._count.purchaseOrders,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async updateSupplier(
    id: string,
    input: UpdateSupplierInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<SupplierItem> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Proveedor no encontrado.',
      });
    }

    const updated = await this.prisma.supplier.update({
      where: { id },
      data: {
        ...(input.taxId !== undefined ? { taxId: input.taxId.trim() } : {}),
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.contactName !== undefined ? { contactName: input.contactName.trim() || null } : {}),
        ...(input.email !== undefined ? { email: input.email.trim() || null } : {}),
        ...(input.phone !== undefined ? { phone: input.phone.trim() || null } : {}),
        ...(input.address !== undefined ? { address: input.address.trim() || null } : {}),
        ...(input.suppliedProducts !== undefined
          ? { suppliedProducts: input.suppliedProducts.trim() || null }
          : {}),
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.status !== undefined ? { status: input.status as SupplierStatus } : {}),
        ...(input.notes !== undefined ? { notes: input.notes.trim() || null } : {}),
      },
      include: { _count: { select: { purchaseOrders: true } } },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'suppliers',
      action: 'SUPPLIER_UPDATED',
      entityName: 'Supplier',
      entityId: id,
      outcome: 'success',
      after: { name: updated.name, status: updated.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return {
      id: updated.id,
      taxId: updated.taxId,
      name: updated.name,
      contactName: updated.contactName,
      email: updated.email,
      phone: updated.phone,
      address: updated.address,
      suppliedProducts: updated.suppliedProducts,
      rating: updated.rating,
      status: updated.status,
      notes: updated.notes,
      purchaseOrdersCount: updated._count.purchaseOrders,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async deleteSupplier(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.supplier.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Proveedor no encontrado.',
      });
    }

    await this.prisma.supplier.update({
      where: { id },
      data: { deletedAt: new Date(), status: SupplierStatus.inactivo },
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'suppliers',
      action: 'SUPPLIER_DELETED',
      entityName: 'Supplier',
      entityId: id,
      outcome: 'success',
      before: { name: existing.name },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return { message: `Proveedor "${existing.name}" archivado correctamente.` };
  }

  // ============================================================================
  // ÓRDENES DE COMPRA + RECEPCIÓN ATÓMICA A INVENTARIO Y CxP
  // ============================================================================

  async listPurchaseOrders(status?: PurchaseOrderStatus): Promise<PurchaseOrderView[]> {
    const rows = await this.prisma.purchaseOrder.findMany({
      where: status ? { status } : undefined,
      include: PO_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: 60,
    });

    return rows.map((row) => this.mapPurchaseOrder(row));
  }

  async createPurchaseOrder(
    input: CreatePurchaseOrderInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PurchaseOrderView> {
    const supplier = await this.prisma.supplier.findFirst({
      where: { id: input.supplierId, deletedAt: null },
      select: { id: true, name: true },
    });
    if (!supplier) {
      throw new NotFoundException({
        code: 'SUPPLIER_NOT_FOUND',
        message: 'Proveedor no encontrado.',
      });
    }

    // Validar que los productos existen
    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, deletedAt: null },
      select: { id: true },
    });
    if (products.length !== productIds.length) {
      throw new BadRequestException({
        code: 'PRODUCT_NOT_FOUND',
        message: 'Uno o más productos indicados en la orden de compra no existen.',
      });
    }

    let totalAmount = 0;
    const itemCreates = input.items.map((item) => {
      const lineTotal = Number((item.orderedQty * item.unitCost).toFixed(2));
      totalAmount += lineTotal;
      return {
        productId: item.productId,
        variantId: item.variantId ?? null,
        orderedQty: item.orderedQty,
        receivedQty: 0,
        unitCost: new Prisma.Decimal(Number(item.unitCost.toFixed(2))),
        lineTotal: new Prisma.Decimal(lineTotal),
      };
    });

    const code = this.generatePoCode();
    const created = await this.prisma.purchaseOrder.create({
      data: {
        code,
        supplierId: input.supplierId,
        status: PurchaseOrderStatus.emitida,
        totalAmount: new Prisma.Decimal(Number(totalAmount.toFixed(2))),
        currency: input.currency,
        expectedAt: input.expectedAt ? new Date(input.expectedAt) : null,
        notes: input.notes?.trim() || null,
        items: { create: itemCreates },
      },
      include: PO_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'purchases',
      action: 'PURCHASE_ORDER_CREATED',
      entityName: 'PurchaseOrder',
      entityId: created.id,
      outcome: 'success',
      after: { code: created.code, supplierId: supplier.id, totalAmount },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPurchaseOrder(created);
  }

  async receivePurchaseOrder(
    id: string,
    input: ReceivePurchaseOrderInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PurchaseOrderView> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM ordenes_compra WHERE id = ${id} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Orden de compra no encontrada.',
        });
      }

      const order = await tx.purchaseOrder.findUniqueOrThrow({
        where: { id },
        include: PO_INCLUDE,
      });

      if (
        order.status === PurchaseOrderStatus.recibida ||
        order.status === PurchaseOrderStatus.cancelada
      ) {
        throw new ConflictException({
          code: 'INVALID_STATE_TRANSITION',
          message: `La orden ${order.code} ya está en estado "${order.status}" y no puede volver a recibirse.`,
        });
      }

      const qtyByItemId = new Map<string, number>();
      if (input.items && input.items.length > 0) {
        for (const it of input.items) {
          qtyByItemId.set(it.purchaseOrderItemId, it.receivedQty);
        }
      } else {
        for (const it of order.items) {
          qtyByItemId.set(it.id, Math.max(0, it.orderedQty - it.receivedQty));
        }
      }

      let receivedValueBatch = 0;
      let totalUnitsReceivedBatch = 0;

      for (const item of order.items) {
        const remaining = Math.max(0, item.orderedQty - item.receivedQty);
        const requested = qtyByItemId.get(item.id) ?? 0;
        const delta = Math.min(remaining, requested);
        if (delta <= 0) continue;

        // Encontrar o crear registro de inventario para el producto/variante
        let inventory = await tx.inventory.findFirst({
          where: {
            productId: item.productId,
            variantId: item.variantId ?? null,
          },
          select: { id: true, stockActual: true },
        });

        if (!inventory) {
          const skuKey = item.variant?.sku ?? item.product.sku;
          inventory = await tx.inventory.create({
            data: {
              productId: item.productId,
              variantId: item.variantId ?? null,
              skuKey,
              stockActual: 0,
              stockReserved: 0,
              stockMinimo: 5,
            },
            select: { id: true, stockActual: true },
          });
        }

        const lockedInv = await tx.$queryRaw<Array<{ id: string; stock_actual: number }>>`
          SELECT id, stock_actual FROM inventarios WHERE id = ${inventory.id} FOR UPDATE
        `;
        const prevStock = Number(lockedInv[0].stock_actual);
        const nextStock = prevStock + delta;

        await tx.inventory.update({
          where: { id: inventory.id },
          data: { stockActual: nextStock },
        });

        await tx.inventoryMovement.create({
          data: {
            inventoryId: inventory.id,
            type: InventoryMovementType.entrada_compra,
            quantity: delta,
            previousStock: prevStock,
            newStock: nextStock,
            referenceType: 'purchase_order',
            referenceId: order.id,
            notes: input.notes?.trim() || `Recepción orden de compra ${order.code}`,
            responsibleId: actor.id,
          },
        });

        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { receivedQty: item.receivedQty + delta },
        });

        receivedValueBatch += delta * Number(item.unitCost);
        totalUnitsReceivedBatch += delta;
      }

      if (totalUnitsReceivedBatch === 0) {
        throw new BadRequestException({
          code: 'NOTHING_TO_RECEIVE',
          message: 'No hay unidades pendientes por recibir con las cantidades indicadas.',
        });
      }

      const refreshedItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: order.id },
      });
      const allReceived = refreshedItems.every((i) => i.receivedQty >= i.orderedQty);

      const now = new Date();
      await tx.purchaseOrder.update({
        where: { id: order.id },
        data: {
          status: allReceived
            ? PurchaseOrderStatus.recibida
            : PurchaseOrderStatus.parcialmente_recibida,
          ...(allReceived ? { receivedAt: now } : {}),
        },
      });

      // Generar Egreso / Cuenta por Pagar (CxP) automáticamente en Finanzas
      if (receivedValueBatch > 0) {
        const expCat =
          (await tx.financialCategory.findUnique({ where: { code: 'EGR_PROVEEDORES' } })) ??
          (await tx.financialCategory.findFirst({ where: { type: 'egreso', isActive: true } }));

        if (expCat) {
          const expStatus = input.expenseStatus as FinancialEntryStatus;
          await tx.expense.create({
            data: {
              categoryId: expCat.id,
              purchaseOrderId: order.id,
              supplierId: order.supplierId,
              concept: `Compra ${order.code} — ${order.supplier.name}`,
              amount: new Prisma.Decimal(Number(receivedValueBatch.toFixed(2))),
              currency: order.currency,
              status: expStatus,
              paidAt: expStatus === FinancialEntryStatus.pagado ? now : null,
              recordedById: actor.id,
              notes: input.notes?.trim() || `Generado automáticamente al recibir ${order.code}`,
            },
          });
        }
      }

      return tx.purchaseOrder.findUniqueOrThrow({
        where: { id: order.id },
        include: PO_INCLUDE,
      });
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'purchases',
      action: 'PURCHASE_ORDER_RECEIVED',
      entityName: 'PurchaseOrder',
      entityId: id,
      outcome: 'success',
      after: {
        code: updated.code,
        status: updated.status,
        expenseStatus: input.expenseStatus,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPurchaseOrder(updated);
  }

  async cancelPurchaseOrder(
    id: string,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<PurchaseOrderView> {
    const existing = await this.prisma.purchaseOrder.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Orden de compra no encontrada.',
      });
    }
    if (
      existing.status === PurchaseOrderStatus.recibida ||
      existing.status === PurchaseOrderStatus.parcialmente_recibida
    ) {
      throw new ConflictException({
        code: 'INVALID_STATE_TRANSITION',
        message: 'No puedes cancelar una orden que ya tiene mercancía recibida.',
      });
    }

    const updated = await this.prisma.purchaseOrder.update({
      where: { id },
      data: { status: PurchaseOrderStatus.cancelada },
      include: PO_INCLUDE,
    });

    await this.auditService.record({
      userId: actor.id,
      module: 'purchases',
      action: 'PURCHASE_ORDER_CANCELLED',
      entityName: 'PurchaseOrder',
      entityId: id,
      outcome: 'success',
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.mapPurchaseOrder(updated);
  }

  private generatePoCode(): string {
    const d = new Date();
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rnd = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `OC-${ymd}-${rnd}`;
  }

  private mapPurchaseOrder(row: PurchaseOrderRow): PurchaseOrderView {
    return {
      id: row.id,
      code: row.code,
      supplierId: row.supplierId,
      supplierName: row.supplier.name,
      status: row.status,
      totalAmount: Number(row.totalAmount),
      currency: row.currency,
      expectedAt: row.expectedAt ? row.expectedAt.toISOString() : null,
      receivedAt: row.receivedAt ? row.receivedAt.toISOString() : null,
      notes: row.notes,
      items: row.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.product.name,
        productSku: it.variant?.sku ?? it.product.sku,
        variantId: it.variantId,
        variantName: it.variant?.name ?? null,
        orderedQty: it.orderedQty,
        receivedQty: it.receivedQty,
        unitCost: Number(it.unitCost),
        lineTotal: Number(it.lineTotal),
      })),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
