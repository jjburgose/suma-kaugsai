import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import type { CartStoreGroup, CartView } from '@suma-kaugsai/shared-types';
import type {
  AddCartItemInput,
  UpdateCartItemInput,
} from '@suma-kaugsai/shared-validation';
import { readGlobalStoreVisibility } from '../../common/marketplace/global-store-visibility';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrCreateCartView(userId: string): Promise<CartView> {
    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
          include: {
            product: {
              include: {
                store: {
                  select: {
                    id: true,
                    name: true,
                    city: true,
                    isOfficial: true,
                    showBrandPublicly: true,
                    allowsNationalShipping: true,
                    allowsLocalPickup: true,
                    defaultShippingFee: true,
                  },
                },
                images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
                inventories: true,
              },
            },
            variant: {
              include: { inventory: true },
            },
          },
        },
      },
    });

    const globalVis = await readGlobalStoreVisibility(this.prisma);
    const items = cart.items.map((item) => {
      const baseInv = item.product.inventories.find((i) => i.variantId === null);
      const availableStock = item.variant
        ? item.variant.inventory?.stockActual ?? 0
        : baseInv?.stockActual ?? 0;

      const regularPrice = Number(item.product.price);
      const promoPrice = item.product.promoPrice !== null ? Number(item.product.promoPrice) : null;
      const basePrice = promoPrice !== null && promoPrice < regularPrice ? promoPrice : regularPrice;
      const unitPrice =
        item.variant?.priceOverride !== null && item.variant?.priceOverride !== undefined
          ? Number(item.variant.priceOverride)
          : basePrice;

      const lineTotal = unitPrice * item.quantity;

      const store = item.product.store;
      const storeDisplayName = store
        ? globalVis.showBrandPublicly || store.showBrandPublicly || store.isOfficial
          ? store.name
          : `Tienda Artesanal Verificada (${store.city})`
        : 'Tienda Oficial Suma Kaugsai';

      return {
        id: item.id,
        storeId: item.product.storeId,
        storeDisplayName,
        productId: item.productId,
        productSlug: item.product.slug,
        productName: item.product.name,
        variantId: item.variantId,
        variantName: item.variant?.name ?? null,
        sku: item.variant?.sku ?? item.product.sku,
        imageUrl: item.product.images[0]?.url ?? null,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
        availableStock,
      };
    });

    const groupsMap = new Map<string, CartStoreGroup>();
    cart.items.forEach((raw, idx) => {
      const mappedItem = items[idx];
      const store = raw.product.store;
      const storeKey = raw.product.storeId ?? 'official';
      const existingGroup = groupsMap.get(storeKey);
      if (existingGroup) {
        existingGroup.items.push(mappedItem);
        existingGroup.itemsCount += mappedItem.quantity;
        existingGroup.subtotal += mappedItem.lineTotal;
      } else {
        groupsMap.set(storeKey, {
          storeKey,
          storeId: raw.product.storeId,
          displayName: mappedItem.storeDisplayName ?? 'Tienda Oficial Suma Kaugsai',
          city: store?.city ?? null,
          allowsNationalShipping: store?.allowsNationalShipping ?? true,
          allowsLocalPickup: store?.allowsLocalPickup ?? true,
          defaultShippingFee: store ? Number(store.defaultShippingFee) : 18000,
          itemsCount: mappedItem.quantity,
          subtotal: mappedItem.lineTotal,
          items: [mappedItem],
        });
      }
    });

    const subtotal = items.reduce((acc, i) => acc + i.lineTotal, 0);
    const itemsCount = items.reduce((acc, i) => acc + i.quantity, 0);

    return {
      id: cart.id,
      items,
      storeGroups: Array.from(groupsMap.values()),
      itemsCount,
      subtotal,
      currency: 'COP',
    };
  }

  async addItem(userId: string, input: AddCartItemInput): Promise<CartView> {
    const product = await this.prisma.product.findFirst({
      where: {
        id: input.productId,
        deletedAt: null,
        isVisible: true,
        status: ProductStatus.activo,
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
        code: 'RESOURCE_NOT_FOUND',
        message: 'Producto no disponible para compra.',
      });
    }

    const variantId = input.variantId ?? null;
    let availableStock = 0;
    let unitPrice =
      product.promoPrice !== null && Number(product.promoPrice) < Number(product.price)
        ? Number(product.promoPrice)
        : Number(product.price);

    if (variantId) {
      const variant = product.variants.find((v) => v.id === variantId);
      if (!variant) {
        throw new BadRequestException({
          code: 'INVALID_VARIANT',
          message: 'La variante seleccionada no pertenece a este producto o no está activa.',
        });
      }
      availableStock = variant.inventory?.stockActual ?? 0;
      if (variant.priceOverride !== null) {
        unitPrice = Number(variant.priceOverride);
      }
    } else {
      if (product.variants.length > 0) {
        throw new BadRequestException({
          code: 'VARIANT_REQUIRED',
          message: 'Debes seleccionar una variante para este producto.',
        });
      }
      const baseInv = product.inventories.find((i) => i.variantId === null);
      availableStock = baseInv?.stockActual ?? 0;
    }

    const cart = await this.prisma.cart.upsert({
      where: { userId },
      update: {},
      create: { userId },
      select: { id: true },
    });

    const existingItem = await this.prisma.cartItem.findFirst({
      where: {
        cartId: cart.id,
        productId: product.id,
        variantId,
      },
    });

    const nextQuantity = (existingItem?.quantity ?? 0) + input.quantity;
    if (nextQuantity > availableStock) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Stock insuficiente. Disponible actualmente: ${availableStock} unidad(es).`,
      });
    }

    if (existingItem) {
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: nextQuantity, unitPrice },
      });
    } else {
      await this.prisma.cartItem.create({
        data: {
          cartId: cart.id,
          productId: product.id,
          variantId,
          quantity: input.quantity,
          unitPrice,
        },
      });
    }

    return this.getOrCreateCartView(userId);
  }

  async updateItem(
    userId: string,
    itemId: string,
    input: UpdateCartItemInput,
  ): Promise<CartView> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!cart) {
      throw new NotFoundException({ code: 'RESOURCE_NOT_FOUND', message: 'Carrito no encontrado.' });
    }

    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      include: {
        product: { include: { inventories: true } },
        variant: { include: { inventory: true } },
      },
    });

    if (!item) {
      throw new NotFoundException({
        code: 'RESOURCE_NOT_FOUND',
        message: 'Ítem del carrito no encontrado.',
      });
    }

    if (input.quantity === 0) {
      await this.prisma.cartItem.delete({ where: { id: item.id } });
      return this.getOrCreateCartView(userId);
    }

    const availableStock = item.variant
      ? item.variant.inventory?.stockActual ?? 0
      : item.product.inventories.find((i) => i.variantId === null)?.stockActual ?? 0;

    if (input.quantity > availableStock) {
      throw new ConflictException({
        code: 'INSUFFICIENT_STOCK',
        message: `Solo hay ${availableStock} unidad(es) disponibles en inventario.`,
      });
    }

    await this.prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity: input.quantity },
    });

    return this.getOrCreateCartView(userId);
  }

  async removeItem(userId: string, itemId: string): Promise<CartView> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (cart) {
      await this.prisma.cartItem.deleteMany({
        where: { id: itemId, cartId: cart.id },
      });
    }
    return this.getOrCreateCartView(userId);
  }

  async clearCart(userId: string): Promise<CartView> {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (cart) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    return this.getOrCreateCartView(userId);
  }
}
