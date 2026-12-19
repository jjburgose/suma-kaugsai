import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DeliveryMethod,
  InventoryMovementType,
  OrderStatus,
  Prisma,
  ProductStatus,
} from '@prisma/client';
import {
  PERMISSIONS,
  VALID_ORDER_TRANSITIONS,
  type MultiOrderCheckoutResponse,
  type OrderDetail,
  type OrderListItem,
  type OrderStatus as SharedOrderStatus,
  type PaginatedResult,
} from '@suma-kaugsai/shared-types';
import type {
  CancelOrderInput,
  CheckoutMultiStoreInput,
  CheckoutOrderInput,
  UpdateOrderStatusInput,
} from '@suma-kaugsai/shared-validation';
import * as crypto from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthenticatedUser } from '../../common/auth/auth.types';
import { readGlobalStoreVisibility } from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { RequestMeta } from '../auth/auth.service';
import { InventoryService } from '../inventory/inventory.service';
import { NotificationsService } from '../notifications/notifications.service';

interface LockedInventoryRow {
  id: string;
  producto_id: string;
  variante_id: string | null;
  sku_key: string;
  stock_actual: number;
}

interface LockedOrderRow {
  id: string;
  status: OrderStatus;
  usuario_id: string;
}

const DEFAULT_NATIONAL_SHIPPING_COP = 18000;

function canManageOrdersCapability(raw: Prisma.JsonValue | null): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return true;
  const obj = raw as Record<string, unknown>;
  return typeof obj.canManageOrders === 'boolean' ? obj.canManageOrders : true;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async checkout(
    input: CheckoutOrderInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<OrderDetail> {
    const taxSetting = await this.prisma.setting.findUnique({
      where: { key: 'finance.default_tax_rate' },
      select: { value: true },
    });
    const taxRate = typeof taxSetting?.value === 'number' ? taxSetting.value : 0;

    const created = await this.prisma.$transaction(
      async (tx) => {
        // 1. Determinar ítems del checkout (explícitos o desde el carrito persistente)
        let requestedItems: Array<{
          productId: string;
          variantId: string | null;
          quantity: number;
        }> = [];
        let clearCartId: string | null = null;

        if (input.items && input.items.length > 0) {
          requestedItems = input.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId ?? null,
            quantity: i.quantity,
          }));
        } else {
          const cart = await tx.cart.findUnique({
            where: { userId: actor.id },
            include: { items: true },
          });
          if (!cart || cart.items.length === 0) {
            throw new BadRequestException({
              code: 'EMPTY_CART',
              message: 'Tu carrito está vacío. Agrega productos antes de finalizar el pedido.',
            });
          }
          clearCartId = cart.id;
          requestedItems = cart.items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          }));
        }

        // Consolidar cantidades por (productId, variantId)
        const mergedMap = new Map<
          string,
          { productId: string; variantId: string | null; quantity: number }
        >();
        for (const item of requestedItems) {
          const key = `${item.productId}::${item.variantId ?? 'base'}`;
          const existing = mergedMap.get(key);
          if (existing) {
            existing.quantity += item.quantity;
          } else {
            mergedMap.set(key, { ...item });
          }
        }
        const consolidatedItems = Array.from(mergedMap.values());

        // 2. Validar dirección de envío si es envío nacional
        let addressId: string | null = input.addressId ?? null;
        if (input.deliveryMethod === 'envio_nacional') {
          if (addressId) {
            const addr = await tx.address.findFirst({
              where: { id: addressId, userId: actor.id, deletedAt: null },
              select: { id: true },
            });
            if (!addr) {
              throw new BadRequestException({
                code: 'INVALID_ADDRESS',
                message: 'La dirección de envío seleccionada no es válida.',
              });
            }
          } else if (input.shippingAddress) {
            const createdAddr = await tx.address.create({
              data: {
                userId: actor.id,
                label: 'Envío pedido',
                recipient: input.shippingAddress.recipient,
                phone: input.shippingAddress.phone,
                department: input.shippingAddress.department,
                city: input.shippingAddress.city,
                addressLine: input.shippingAddress.addressLine,
                reference: input.shippingAddress.reference || null,
              },
              select: { id: true },
            });
            addressId = createdAddr.id;
          } else {
            throw new BadRequestException({
              code: 'SHIPPING_ADDRESS_REQUIRED',
              message: 'Debes indicar una dirección de envío para envío nacional.',
            });
          }
        }

        // 3. Resolver productos, precios y filas de inventario
        const resolvedLines: Array<{
          storeId: string | null;
          productId: string;
          variantId: string | null;
          inventoryId: string;
          productNameSnapshot: string;
          skuSnapshot: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
          commissionPercentSnapshot: number | null;
        }> = [];

        for (const item of consolidatedItems) {
          const product = await tx.product.findFirst({
            where: {
              id: item.productId,
              deletedAt: null,
              status: { in: [ProductStatus.activo, ProductStatus.agotado] },
            },
            include: {
              variants: {
                where: { deletedAt: null, isActive: true },
                include: { inventory: true },
              },
              inventories: true,
            },
          });

          if (!product) {
            throw new NotFoundException({
              code: 'PRODUCT_NOT_AVAILABLE',
              message: 'Uno de los productos del pedido ya no está disponible.',
            });
          }

          let inventoryId: string | undefined;
          let skuSnapshot = product.sku;
          let nameSnapshot = product.name;
          const regular = Number(product.price);
          const promo = product.promoPrice !== null ? Number(product.promoPrice) : null;
          let unitPrice = promo !== null && promo < regular ? promo : regular;

          if (item.variantId) {
            const variant = product.variants.find((v) => v.id === item.variantId);
            if (!variant || !variant.inventory) {
              throw new BadRequestException({
                code: 'INVALID_VARIANT',
                message: `Variante no disponible para ${product.name}.`,
              });
            }
            inventoryId = variant.inventory.id;
            skuSnapshot = variant.sku;
            nameSnapshot = `${product.name} — ${variant.name}`;
            if (variant.priceOverride !== null) {
              unitPrice = Number(variant.priceOverride);
            }
          } else {
            const baseInv = product.inventories.find((i) => i.variantId === null);
            if (!baseInv) {
              throw new BadRequestException({
                code: 'INVENTORY_MISSING',
                message: `No existe inventario configurado para ${product.name}.`,
              });
            }
            inventoryId = baseInv.id;
          }

          const nowSnap = new Date();
          const hasActiveSpecialCommission = Boolean(
            product.specialPermissionsActive &&
              product.specialCommissionPercent !== null &&
              (!product.specialPermissionsExpiresAt || product.specialPermissionsExpiresAt > nowSnap),
          );

          resolvedLines.push({
            storeId: product.storeId ?? null,
            productId: product.id,
            variantId: item.variantId,
            inventoryId,
            productNameSnapshot: nameSnapshot,
            skuSnapshot,
            quantity: item.quantity,
            unitPrice,
            lineTotal: unitPrice * item.quantity,
            commissionPercentSnapshot: hasActiveSpecialCommission
              ? Number(product.specialCommissionPercent)
              : null,
          });
        }

        // 4. Ordenar inventoryId ascendente para prevenir deadlocks y bloquear con FOR UPDATE
        resolvedLines.sort((a, b) => a.inventoryId.localeCompare(b.inventoryId));
        const lockedByInventoryId = new Map<string, LockedInventoryRow>();

        for (const line of resolvedLines) {
          const rows = await tx.$queryRaw<LockedInventoryRow[]>`
            SELECT id, producto_id, variante_id, sku_key, stock_actual
            FROM inventarios
            WHERE id = ${line.inventoryId}
            FOR UPDATE
          `;
          const locked = rows[0];
          if (!locked) {
            throw new ConflictException({
              code: 'INSUFFICIENT_STOCK',
              message: `Inventario no encontrado para SKU ${line.skuSnapshot}.`,
            });
          }
          const currentStock = Number(locked.stock_actual);
          if (currentStock < line.quantity) {
            throw new ConflictException({
              code: 'INSUFFICIENT_STOCK',
              message: `Stock insuficiente para ${line.productNameSnapshot} (${line.skuSnapshot}). Disponible: ${currentStock}, solicitado: ${line.quantity}.`,
            });
          }
          lockedByInventoryId.set(line.inventoryId, locked);
        }

        // 5. Calcular totales y crear Pedido + Detalles
        const subtotal = resolvedLines.reduce((acc, l) => acc + l.lineTotal, 0);
        const shippingAmount =
          input.deliveryMethod === 'envio_nacional' ? DEFAULT_NATIONAL_SHIPPING_COP : 0;
        const taxAmount = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
        const total = subtotal + shippingAmount + taxAmount;
        const code = this.generateOrderCode(new Date());

        const distinctStoreIds = Array.from(
          new Set(resolvedLines.map((l) => l.storeId).filter((s): s is string => Boolean(s))),
        );
        const primaryStoreId = distinctStoreIds[0] ?? null;

        const order = await tx.order.create({
          data: {
            code,
            storeId: primaryStoreId,
            userId: actor.id,
            addressId,
            deliveryMethod: input.deliveryMethod as DeliveryMethod,
            status: OrderStatus.pendiente_pago,
            subtotal,
            discountAmount: 0,
            shippingAmount,
            taxAmount,
            total,
            currency: 'COP',
            customerNotes: input.customerNotes || null,
            items: {
              create: resolvedLines.map((l) => ({
                productId: l.productId,
                variantId: l.variantId,
                productNameSnapshot: l.productNameSnapshot,
                skuSnapshot: l.skuSnapshot,
                quantity: l.quantity,
                unitPrice: l.unitPrice,
                lineTotal: l.lineTotal,
                commissionPercentSnapshot: l.commissionPercentSnapshot,
              })),
            },
          },
          select: { id: true, code: true, total: true },
        });

        // 6. Descontar stock atómicamente y registrar Kardex (salida_venta)
        const touchedProductIds = new Set<string>();
        for (const line of resolvedLines) {
          const locked = lockedByInventoryId.get(line.inventoryId)!;
          const previousStock = Number(locked.stock_actual);
          const newStock = previousStock - line.quantity;

          await tx.inventory.update({
            where: { id: line.inventoryId },
            data: { stockActual: newStock },
          });

          await tx.inventoryMovement.create({
            data: {
              inventoryId: line.inventoryId,
              type: InventoryMovementType.salida_venta,
              quantity: line.quantity,
              previousStock,
              newStock,
              referenceType: 'ORDER',
              referenceId: order.id,
              notes: `Descuento atómico por pedido ${order.code}`,
              responsibleId: actor.id,
            },
          });

          touchedProductIds.add(line.productId);
        }

        for (const productId of touchedProductIds) {
          await this.inventoryService.syncProductAvailability(tx, productId);
        }

        if (clearCartId) {
          await tx.cartItem.deleteMany({ where: { cartId: clearCartId } });
        }

        return order;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10000,
        timeout: 15000,
      },
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'orders',
      action: 'ORDER_CREATED',
      entityName: 'Order',
      entityId: created.id,
      outcome: 'success',
      after: {
        code: created.code,
        total: Number(created.total),
        deliveryMethod: input.deliveryMethod,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    const formattedTotal = new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0,
    }).format(Number(created.total));

    await this.notificationsService.sendFromTemplate({
      userId: actor.id,
      recipientEmail: actor.email,
      templateCode: 'ORDER_CREATED_EMAIL',
      eventType: 'ORDER_CREATED',
      variables: {
        firstName: actor.profile?.firstName ?? 'Participante',
        orderCode: created.code,
        totalFormatted: formattedTotal,
      },
    });

    return this.findByIdForActor(created.id, actor);
  }

  /**
   * Checkout Multi-Tienda: agrupa el carrito por tienda y genera atómicamente
   * 1 pedido independiente por cada tienda bajo un checkoutGroupCode compartido.
   */
  async checkoutMultiStore(
    input: CheckoutMultiStoreInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<MultiOrderCheckoutResponse> {
    const taxSetting = await this.prisma.setting.findUnique({
      where: { key: 'finance.default_tax_rate' },
      select: { value: true },
    });
    const taxRate = typeof taxSetting?.value === 'number' ? taxSetting.value : 0;

    const deliveryByStoreKey = new Map(
      (input.storeDeliveries ?? []).map((d) => [d.storeKey, d.deliveryMethod]),
    );

    const checkoutGroupCode = `CHK-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const createdOrders = await this.prisma.$transaction(
      async (tx) => {
        const cart = await tx.cart.findUnique({
          where: { userId: actor.id },
          include: { items: true },
        });
        if (!cart || cart.items.length === 0) {
          throw new BadRequestException({
            code: 'EMPTY_CART',
            message: 'Tu carrito está vacío. Agrega productos antes de finalizar la compra.',
          });
        }

        const resolvedLines: Array<{
          storeKey: string;
          storeId: string | null;
          storeShippingFee: number;
          productId: string;
          variantId: string | null;
          inventoryId: string;
          productNameSnapshot: string;
          skuSnapshot: string;
          quantity: number;
          unitPrice: number;
          lineTotal: number;
          commissionPercentSnapshot: number | null;
        }> = [];

        for (const item of cart.items) {
          const product = await tx.product.findFirst({
            where: {
              id: item.productId,
              deletedAt: null,
              status: { in: [ProductStatus.activo, ProductStatus.agotado] },
            },
            include: {
              store: { select: { id: true, defaultShippingFee: true } },
              variants: {
                where: { deletedAt: null, isActive: true },
                include: { inventory: true },
              },
              inventories: true,
            },
          });

          if (!product) {
            throw new NotFoundException({
              code: 'PRODUCT_NOT_AVAILABLE',
              message: 'Uno de los productos de tu carrito ya no está disponible.',
            });
          }

          let inventoryId: string | undefined;
          let skuSnapshot = product.sku;
          let nameSnapshot = product.name;
          const regular = Number(product.price);
          const promo = product.promoPrice !== null ? Number(product.promoPrice) : null;
          let unitPrice = promo !== null && promo < regular ? promo : regular;

          if (item.variantId) {
            const variant = product.variants.find((v) => v.id === item.variantId);
            if (!variant || !variant.inventory) {
              throw new BadRequestException({
                code: 'INVALID_VARIANT',
                message: `Variante no disponible para ${product.name}.`,
              });
            }
            inventoryId = variant.inventory.id;
            skuSnapshot = variant.sku;
            nameSnapshot = `${product.name} — ${variant.name}`;
            if (variant.priceOverride !== null) {
              unitPrice = Number(variant.priceOverride);
            }
          } else {
            const baseInv = product.inventories.find((i) => i.variantId === null);
            if (!baseInv) {
              throw new BadRequestException({
                code: 'INVENTORY_MISSING',
                message: `No existe inventario configurado para ${product.name}.`,
              });
            }
            inventoryId = baseInv.id;
          }

          const nowSnap = new Date();
          const hasActiveSpecialCommission = Boolean(
            product.specialPermissionsActive &&
              product.specialCommissionPercent !== null &&
              (!product.specialPermissionsExpiresAt || product.specialPermissionsExpiresAt > nowSnap),
          );

          resolvedLines.push({
            storeKey: product.storeId ?? 'official',
            storeId: product.storeId ?? null,
            storeShippingFee: product.store
              ? Number(product.store.defaultShippingFee)
              : DEFAULT_NATIONAL_SHIPPING_COP,
            productId: product.id,
            variantId: item.variantId,
            inventoryId,
            productNameSnapshot: nameSnapshot,
            skuSnapshot,
            quantity: item.quantity,
            unitPrice,
            lineTotal: unitPrice * item.quantity,
            commissionPercentSnapshot: hasActiveSpecialCommission
              ? Number(product.specialCommissionPercent)
              : null,
          });
        }

        const linesByStore = new Map<string, typeof resolvedLines>();
        for (const line of resolvedLines) {
          const arr = linesByStore.get(line.storeKey) ?? [];
          arr.push(line);
          linesByStore.set(line.storeKey, arr);
        }

        const needsAddress = Array.from(linesByStore.keys()).some((storeKey) => {
          const method = deliveryByStoreKey.get(storeKey) ?? input.defaultDeliveryMethod;
          return method === 'envio_nacional';
        });

        let addressId: string | null = input.addressId ?? null;
        if (needsAddress) {
          if (addressId) {
            const addr = await tx.address.findFirst({
              where: { id: addressId, userId: actor.id, deletedAt: null },
              select: { id: true },
            });
            if (!addr) {
              throw new BadRequestException({
                code: 'INVALID_ADDRESS',
                message: 'La dirección de envío seleccionada no es válida.',
              });
            }
          } else if (input.shippingAddress) {
            const createdAddr = await tx.address.create({
              data: {
                userId: actor.id,
                label: 'Envío pedido multi-tienda',
                recipient: input.shippingAddress.recipient,
                phone: input.shippingAddress.phone,
                department: input.shippingAddress.department,
                city: input.shippingAddress.city,
                addressLine: input.shippingAddress.addressLine,
                reference: input.shippingAddress.reference || null,
              },
              select: { id: true },
            });
            addressId = createdAddr.id;
          } else {
            throw new BadRequestException({
              code: 'SHIPPING_ADDRESS_REQUIRED',
              message: 'Debes indicar una dirección de envío para los pedidos con envío nacional.',
            });
          }
        }

        const allLinesSorted = [...resolvedLines].sort((a, b) =>
          a.inventoryId.localeCompare(b.inventoryId),
        );
        const lockedByInventoryId = new Map<string, LockedInventoryRow>();
        for (const line of allLinesSorted) {
          const rows = await tx.$queryRaw<LockedInventoryRow[]>`
            SELECT id, producto_id, variante_id, sku_key, stock_actual
            FROM inventarios
            WHERE id = ${line.inventoryId}
            FOR UPDATE
          `;
          const locked = rows[0];
          if (!locked) {
            throw new ConflictException({
              code: 'INSUFFICIENT_STOCK',
              message: `Inventario no encontrado para SKU ${line.skuSnapshot}.`,
            });
          }
          if (Number(locked.stock_actual) < line.quantity) {
            throw new ConflictException({
              code: 'INSUFFICIENT_STOCK',
              message: `Stock insuficiente para ${line.productNameSnapshot} (${line.skuSnapshot}). Disponible: ${locked.stock_actual}.`,
            });
          }
          lockedByInventoryId.set(line.inventoryId, locked);
        }

        const createdIds: Array<{ id: string; code: string; total: number }> = [];
        const touchedProductIds = new Set<string>();

        for (const [storeKey, groupLines] of linesByStore.entries()) {
          const deliveryMethod = deliveryByStoreKey.get(storeKey) ?? input.defaultDeliveryMethod;
          const subtotal = groupLines.reduce((acc, l) => acc + l.lineTotal, 0);
          const shippingAmount =
            deliveryMethod === 'envio_nacional' ? groupLines[0].storeShippingFee : 0;
          const taxAmount = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
          const total = subtotal + shippingAmount + taxAmount;
          const code = this.generateOrderCode(new Date());

          const order = await tx.order.create({
            data: {
              code,
              checkoutGroupCode,
              storeId: groupLines[0].storeId,
              userId: actor.id,
              addressId: deliveryMethod === 'envio_nacional' ? addressId : null,
              deliveryMethod: deliveryMethod as DeliveryMethod,
              status: OrderStatus.pendiente_pago,
              subtotal,
              discountAmount: 0,
              shippingAmount,
              taxAmount,
              total,
              currency: 'COP',
              customerNotes: input.customerNotes || null,
              items: {
                create: groupLines.map((l) => ({
                  productId: l.productId,
                  variantId: l.variantId,
                  productNameSnapshot: l.productNameSnapshot,
                  skuSnapshot: l.skuSnapshot,
                  quantity: l.quantity,
                  unitPrice: l.unitPrice,
                  lineTotal: l.lineTotal,
                  commissionPercentSnapshot: l.commissionPercentSnapshot,
                })),
              },
            },
            select: { id: true, code: true, total: true },
          });

          for (const line of groupLines) {
            const locked = lockedByInventoryId.get(line.inventoryId)!;
            const previousStock = Number(locked.stock_actual);
            const newStock = previousStock - line.quantity;
            locked.stock_actual = newStock;

            await tx.inventory.update({
              where: { id: line.inventoryId },
              data: { stockActual: newStock },
            });

            await tx.inventoryMovement.create({
              data: {
                inventoryId: line.inventoryId,
                type: InventoryMovementType.salida_venta,
                quantity: line.quantity,
                previousStock,
                newStock,
                referenceType: 'ORDER',
                referenceId: order.id,
                notes: `Descuento atómico por pedido multi-tienda ${order.code} (${checkoutGroupCode})`,
                responsibleId: actor.id,
              },
            });

            touchedProductIds.add(line.productId);
          }

          createdIds.push({ id: order.id, code: order.code, total: Number(order.total) });
        }

        for (const productId of touchedProductIds) {
          await this.inventoryService.syncProductAvailability(tx, productId);
        }

        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

        return createdIds;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 10000,
        timeout: 20000,
      },
    );

    const details: OrderDetail[] = [];
    for (const c of createdOrders) {
      await this.auditService.record({
        userId: actor.id,
        module: 'orders',
        action: 'ORDER_CREATED',
        entityName: 'Order',
        entityId: c.id,
        outcome: 'success',
        after: { code: c.code, checkoutGroupCode, total: c.total },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        requestId: meta.requestId,
      });
      details.push(await this.findByIdForActor(c.id, actor));
    }

    const grandTotal = details.reduce((acc, o) => acc + o.total, 0);

    return {
      checkoutGroupCode,
      orders: details,
      grandTotal,
      currency: 'COP',
    };
  }

  async listForActor(
    actor: AuthenticatedUser,
    query: {
      page: number;
      limit: number;
      status?: OrderStatus;
      storeId?: string;
      scope?: 'all' | 'store' | 'mine';
      search?: string;
    },
  ): Promise<PaginatedResult<OrderListItem>> {
    const canReadAll = actor.permissionSet.has(PERMISSIONS.ORDERS_READ);
    const canReadOwnStore = actor.permissionSet.has(PERMISSIONS.ORDERS_READ_OWN_STORE);

    const where: Prisma.OrderWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
    };

    if (query.scope === 'mine') {
      where.userId = actor.id;
    } else if (canReadAll) {
      if (query.storeId) where.storeId = query.storeId;
    } else if (canReadOwnStore) {
      where.store = { userId: actor.id, deletedAt: null };
      if (query.storeId) where.storeId = query.storeId;
    } else {
      where.userId = actor.id;
    }

    if (query.search) {
      const term = query.search.trim();
      where.OR = [
        { code: { contains: term } },
        { checkoutGroupCode: { contains: term } },
        { user: { email: { contains: term } } },
        { user: { profile: { firstName: { contains: term } } } },
        { user: { profile: { lastName: { contains: term } } } },
      ];
    }

    const skip = (query.page - 1) * query.limit;

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          store: {
            select: {
              id: true,
              userId: true,
              name: true,
              showBrandPublicly: true,
              isOfficial: true,
            },
          },
          user: {
            select: {
              email: true,
              profile: { select: { firstName: true, lastName: true } },
            },
          },
          _count: { select: { items: true } },
        },
      }),
    ]);

    const isPersonalScope = query.scope === 'mine';
    const globalVis = await readGlobalStoreVisibility(this.prisma);

    return {
      items: rows.map((o) => {
        const isOwnStore = canReadOwnStore && o.store?.userId === actor.id;
        const canSeeRealStoreName =
          (!isPersonalScope && canReadAll) ||
          isOwnStore ||
          globalVis.showBrandPublicly ||
          Boolean(o.store?.showBrandPublicly) ||
          Boolean(o.store?.isOfficial);

        return {
          id: o.id,
          code: o.code,
          checkoutGroupCode: o.checkoutGroupCode,
          storeId: o.storeId,
          storeName: canSeeRealStoreName
            ? (o.store?.name ?? null)
            : 'Tienda Artesanal Suma Kaugsai',
          userId: o.userId,
          customerName: o.user.profile
            ? `${o.user.profile.firstName} ${o.user.profile.lastName}`
            : o.user.email,
          customerEmail: o.user.email,
          deliveryMethod: o.deliveryMethod,
          status: o.status,
          subtotal: Number(o.subtotal),
          discountAmount: Number(o.discountAmount),
          shippingAmount: Number(o.shippingAmount),
          taxAmount: Number(o.taxAmount),
          total: Number(o.total),
          currency: o.currency,
          itemsCount: o._count.items,
          shippingCarrier: o.shippingCarrier,
          trackingNumber: o.trackingNumber,
          createdAt: o.createdAt.toISOString(),
        };
      }),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findByIdForActor(
    id: string,
    actor: AuthenticatedUser,
    scope?: 'mine',
  ): Promise<OrderDetail> {
    const order = await this.prisma.order.findFirst({
      where: { id, deletedAt: null },
      include: {
        store: {
          select: {
            id: true,
            userId: true,
            name: true,
            showBrandPublicly: true,
            isOfficial: true,
          },
        },
        user: {
          select: {
            email: true,
            profile: { select: { firstName: true, lastName: true } },
          },
        },
        address: true,
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Pedido no encontrado.',
      });
    }

    const canReadAll = actor.permissionSet.has(PERMISSIONS.ORDERS_READ);
    const isOwnStoreOrder =
      actor.permissionSet.has(PERMISSIONS.ORDERS_READ_OWN_STORE) &&
      order.store?.userId === actor.id;

    if (!canReadAll && !isOwnStoreOrder && order.userId !== actor.id) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_POLICY',
        message: 'No tienes autorización para consultar este pedido.',
      });
    }

    const isPersonalScope = scope === 'mine';
    const globalVis = await readGlobalStoreVisibility(this.prisma);
    const canSeeRealStoreName =
      (!isPersonalScope && canReadAll) ||
      isOwnStoreOrder ||
      globalVis.showBrandPublicly ||
      Boolean(order.store?.showBrandPublicly) ||
      Boolean(order.store?.isOfficial);

    return {
      id: order.id,
      code: order.code,
      checkoutGroupCode: order.checkoutGroupCode,
      storeId: order.storeId,
      storeName: canSeeRealStoreName
        ? (order.store?.name ?? null)
        : 'Tienda Artesanal Suma Kaugsai',
      userId: order.userId,
      customerName: order.user.profile
        ? `${order.user.profile.firstName} ${order.user.profile.lastName}`
        : order.user.email,
      customerEmail: order.user.email,
      deliveryMethod: order.deliveryMethod,
      status: order.status,
      subtotal: Number(order.subtotal),
      discountAmount: Number(order.discountAmount),
      shippingAmount: Number(order.shippingAmount),
      taxAmount: Number(order.taxAmount),
      total: Number(order.total),
      currency: order.currency,
      itemsCount: order.items.reduce((acc, i) => acc + i.quantity, 0),
      shippingCarrier: order.shippingCarrier,
      trackingNumber: order.trackingNumber,
      customerNotes: order.customerNotes,
      internalNotes: canReadAll || isOwnStoreOrder ? order.internalNotes : null,
      paidAt: order.paidAt ? order.paidAt.toISOString() : null,
      shippedAt: order.shippedAt ? order.shippedAt.toISOString() : null,
      deliveredAt: order.deliveredAt ? order.deliveredAt.toISOString() : null,
      cancelledAt: order.cancelledAt ? order.cancelledAt.toISOString() : null,
      createdAt: order.createdAt.toISOString(),
      shippingAddress: order.address
        ? {
            recipient: order.address.recipient,
            phone: order.address.phone,
            country: order.address.country,
            department: order.address.department,
            city: order.address.city,
            addressLine: order.address.addressLine,
            reference: order.address.reference,
          }
        : null,
      items: order.items.map((i) => ({
        id: i.id,
        productId: i.productId,
        variantId: i.variantId,
        productNameSnapshot: i.productNameSnapshot,
        skuSnapshot: i.skuSnapshot,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
        lineTotal: Number(i.lineTotal),
      })),
    };
  }

  async updateStatus(
    id: string,
    input: UpdateOrderStatusInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<OrderDetail> {
    const canUpdateAny = actor.permissionSet.has(PERMISSIONS.ORDERS_UPDATE_STATUS);
    const nextStatus = input.status as SharedOrderStatus;
    const now = new Date();

    if (!canUpdateAny) {
      if (nextStatus === 'pagado') {
        throw new ForbiddenException({
          code: 'PAYMENTS_CENTRALIZED_IN_PLATFORM',
          message:
            'Los pagos siempre son verificados exclusivamente por Suma Kaugsai para aplicar las tarifas correspondientes.',
        });
      }
      const orderCheck = await this.prisma.order.findFirst({
        where: { id, deletedAt: null },
        include: { store: { select: { userId: true, capabilities: true } } },
      });
      if (!orderCheck) {
        throw new NotFoundException({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Pedido no encontrado.',
        });
      }
      if (!orderCheck.store || orderCheck.store.userId !== actor.id) {
        throw new ForbiddenException({
          code: 'STORE_OWNERSHIP_REQUIRED',
          message: 'Solo puedes actualizar pedidos de tus propias tiendas.',
        });
      }
      if (!canManageOrdersCapability(orderCheck.store.capabilities)) {
        throw new ForbiddenException({
          code: 'CAPABILITY_DISABLED',
          message:
            'El administrador de Suma Kaugsai deshabilitó la gestión de pedidos para esta tienda.',
        });
      }
    }

    const prevStatus = await this.prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<LockedOrderRow[]>`
          SELECT id, status, usuario_id
          FROM pedidos
          WHERE id = ${id} AND deleted_at IS NULL
          FOR UPDATE
        `;
        const lockedOrder = lockedRows[0];
        if (!lockedOrder) {
          throw new NotFoundException({
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pedido no encontrado.',
          });
        }

        const current = lockedOrder.status as SharedOrderStatus;
        const allowedNext = VALID_ORDER_TRANSITIONS[current] ?? [];
        if (!allowedNext.includes(nextStatus)) {
          throw new ConflictException({
            code: 'INVALID_STATE_TRANSITION',
            message: `Transición de pedido inválida de "${current}" a "${nextStatus}".`,
          });
        }

        await tx.order.update({
          where: { id },
          data: {
            status: nextStatus as OrderStatus,
            ...(input.shippingCarrier !== undefined
              ? { shippingCarrier: input.shippingCarrier || null }
              : {}),
            ...(input.trackingNumber !== undefined
              ? { trackingNumber: input.trackingNumber || null }
              : {}),
            ...(input.internalNotes !== undefined
              ? { internalNotes: input.internalNotes || null }
              : {}),
            ...(nextStatus === 'pagado' ? { paidAt: now } : {}),
            ...(nextStatus === 'enviado' ? { shippedAt: now } : {}),
            ...(nextStatus === 'entregado' ? { deliveredAt: now } : {}),
            ...(nextStatus === 'cancelado' ? { cancelledAt: now } : {}),
          },
        });

        if (nextStatus === 'cancelado' || nextStatus === 'devuelto') {
          await this.revertStockIdempotently(
            tx,
            id,
            actor.id,
            `Reversión automática de inventario por estado ${nextStatus}`,
          );
        }

        return current;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'orders',
      action: 'ORDER_STATUS_UPDATED',
      entityName: 'Order',
      entityId: id,
      outcome: 'success',
      before: { status: prevStatus },
      after: { status: nextStatus },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  async cancelOrder(
    id: string,
    input: CancelOrderInput,
    actor: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<OrderDetail> {
    const canCancelAny = actor.permissionSet.has(PERMISSIONS.ORDERS_CANCEL);
    const now = new Date();

    const prevStatus = await this.prisma.$transaction(
      async (tx) => {
        const lockedRows = await tx.$queryRaw<LockedOrderRow[]>`
          SELECT id, status, usuario_id
          FROM pedidos
          WHERE id = ${id} AND deleted_at IS NULL
          FOR UPDATE
        `;
        const lockedOrder = lockedRows[0];
        if (!lockedOrder) {
          throw new NotFoundException({
            code: 'RESOURCE_NOT_FOUND',
            message: 'Pedido no encontrado.',
          });
        }

        const isOwner = lockedOrder.usuario_id === actor.id;
        if (!canCancelAny && !isOwner) {
          throw new ForbiddenException({
            code: 'FORBIDDEN_POLICY',
            message: 'No tienes autorización para cancelar este pedido.',
          });
        }

        const current = lockedOrder.status as SharedOrderStatus;
        if (!canCancelAny && current !== 'pendiente' && current !== 'pendiente_pago') {
          throw new ConflictException({
            code: 'INVALID_STATE_TRANSITION',
            message:
              'Solo puedes cancelar directamente pedidos en estado pendiente o pendiente de pago.',
          });
        }

        const allowedNext = VALID_ORDER_TRANSITIONS[current] ?? [];
        if (!allowedNext.includes('cancelado')) {
          throw new ConflictException({
            code: 'INVALID_STATE_TRANSITION',
            message: `No se puede cancelar un pedido en estado "${current}".`,
          });
        }

        await tx.order.update({
          where: { id },
          data: {
            status: OrderStatus.cancelado,
            cancelledAt: now,
            internalNotes: input.reason,
          },
        });

        await this.revertStockIdempotently(tx, id, actor.id, `Cancelación: ${input.reason}`);

        return current;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );

    await this.auditService.record({
      userId: actor.id,
      module: 'orders',
      action: 'ORDER_CANCELLED',
      entityName: 'Order',
      entityId: id,
      outcome: 'success',
      before: { status: prevStatus },
      after: { status: OrderStatus.cancelado, reason: input.reason },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      requestId: meta.requestId,
    });

    return this.findByIdForActor(id, actor);
  }

  private async revertStockIdempotently(
    tx: Prisma.TransactionClient,
    orderId: string,
    actorUserId: string,
    notes: string,
  ): Promise<void> {
    // Idempotencia: evitar devolución doble de stock para el mismo pedido
    const alreadyReverted = await tx.inventoryMovement.count({
      where: {
        referenceType: 'ORDER_REVERSAL',
        referenceId: orderId,
        type: InventoryMovementType.entrada_devolucion,
      },
    });
    if (alreadyReverted > 0) return;

    const orderItems = await tx.orderItem.findMany({
      where: { orderId },
      select: { productId: true, variantId: true, quantity: true, skuSnapshot: true },
    });

    // Resolver inventarios correspondientes y ordenar por ID para prevenir deadlocks
    const targets: Array<{ inventoryId: string; productId: string; quantity: number }> = [];
    for (const item of orderItems) {
      const inv = await tx.inventory.findFirst({
        where: item.variantId
          ? { variantId: item.variantId }
          : { productId: item.productId, variantId: null },
        select: { id: true, productId: true },
      });
      if (inv) {
        targets.push({ inventoryId: inv.id, productId: inv.productId, quantity: item.quantity });
      }
    }

    targets.sort((a, b) => a.inventoryId.localeCompare(b.inventoryId));
    const touchedProducts = new Set<string>();

    for (const t of targets) {
      const rows = await tx.$queryRaw<LockedInventoryRow[]>`
        SELECT id, producto_id, variante_id, sku_key, stock_actual
        FROM inventarios
        WHERE id = ${t.inventoryId}
        FOR UPDATE
      `;
      const locked = rows[0];
      if (!locked) continue;

      const previousStock = Number(locked.stock_actual);
      const newStock = previousStock + t.quantity;

      await tx.inventory.update({
        where: { id: t.inventoryId },
        data: { stockActual: newStock },
      });

      await tx.inventoryMovement.create({
        data: {
          inventoryId: t.inventoryId,
          type: InventoryMovementType.entrada_devolucion,
          quantity: t.quantity,
          previousStock,
          newStock,
          referenceType: 'ORDER_REVERSAL',
          referenceId: orderId,
          notes,
          responsibleId: actorUserId,
        },
      });

      touchedProducts.add(t.productId);
    }

    for (const productId of touchedProducts) {
      await this.inventoryService.syncProductAvailability(tx, productId);
    }
  }

  private generateOrderCode(now: Date): string {
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `PED-${yyyy}${mm}${dd}-${rand}`;
  }
}
