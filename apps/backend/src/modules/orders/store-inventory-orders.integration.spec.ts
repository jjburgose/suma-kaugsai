import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';

describe('Fase 5 — Concurrencia de Inventario FOR UPDATE, Reversión en Cancelación y Pedidos (9 estados)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';

  const superAdminEmail = `f5.super.${suffix}@sumakaugsai.test`;
  const collabEmail = `f5.collab.${suffix}@sumakaugsai.test`;
  const buyerEmails = Array.from({ length: 5 }, (_, i) => `f5.buyer.${i}.${suffix}@sumakaugsai.test`);
  const allTestEmails = [superAdminEmail, collabEmail, ...buyerEmails];

  let superAdminToken = '';
  let collabToken = '';
  const buyerTokens: string[] = [];

  let productId = '';
  let inventoryId = '';
  let winningOrderId = '';
  let winningBuyerIndex = -1;
  const createdOrderIds: string[] = [];

  async function loginAs(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: strongPassword })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);
    passwordService = app.get(PasswordService);

    const [superRole, collabRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.COLLABORATOR } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.PARTICIPANT } }),
    ]);

    const passwordHash = await passwordService.hash(strongPassword);

    const createTestUser = async (email: string, firstName: string, roleId: string) =>
      prisma.user.create({
        data: {
          email,
          passwordHash,
          isActive: true,
          emailVerified: true,
          profile: { create: { firstName, lastName: 'Fase5' } },
          userRoles: { create: { roleId } },
        },
      });

    await createTestUser(superAdminEmail, 'Super', superRole.id);
    await createTestUser(collabEmail, 'Colab', collabRole.id);
    for (let i = 0; i < buyerEmails.length; i++) {
      await createTestUser(buyerEmails[i], `Buyer${i}`, partRole.id);
    }

    superAdminToken = await loginAs(superAdminEmail);
    collabToken = await loginAs(collabEmail);
    for (const email of buyerEmails) {
      buyerTokens.push(await loginAs(email));
    }

    // Crear producto con EXACTAMENTE 1 unidad en stock
    const category = await prisma.category.findFirstOrThrow({ where: { slug: 'artesanias' } });
    const createdProduct = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: category.id,
        name: `Mochila Artesanal Única ${suffix}`,
        sku: `ART-UNICA-${suffix.toUpperCase()}`,
        description: 'Pieza artesanal tejida a mano de prueba de concurrencia transaccional.',
        price: 120000,
        status: 'activo',
        isVisible: true,
        initialStock: 1,
        stockMinimo: 2,
      })
      .expect(201);

    productId = createdProduct.body.data.id;
    inventoryId = createdProduct.body.data.baseInventoryId;
  }, 45000);

  afterAll(async () => {
    if (prisma) {
      const testUsers = await prisma.user.findMany({
        where: { email: { in: allTestEmails } },
        select: { id: true },
      });
      const userIds = testUsers.map((u) => u.id);

      if (createdOrderIds.length > 0) {
        await prisma.orderItem.deleteMany({ where: { orderId: { in: createdOrderIds } } });
        await prisma.order.deleteMany({ where: { id: { in: createdOrderIds } } });
      }

      if (inventoryId) {
        await prisma.inventoryMovement.deleteMany({ where: { inventoryId } });
        await prisma.inventory.deleteMany({ where: { id: inventoryId } });
      }

      if (productId) {
        await prisma.cartItem.deleteMany({ where: { productId } });
        await prisma.product.deleteMany({ where: { id: productId } });
      }

      if (userIds.length > 0) {
        await prisma.cart.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.address.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }

    if (app) {
      await app.close();
    }
  }, 45000);

  it('PRUEBA CRÍTICA #7 — 5 checkouts simultáneos por la última unidad → exactamente 1 compra exitosa, stock = 0 (nunca negativo)', async () => {
    const responses = await Promise.all(
      buyerTokens.map((token) =>
        request(app.getHttpServer())
          .post('/api/orders')
          .set('Authorization', `Bearer ${token}`)
          .send({
            deliveryMethod: 'recogida_maloca',
            items: [{ productId, quantity: 1 }],
          }),
      ),
    );

    const succeeded = responses.filter((r) => r.status === 201);
    const failedStock = responses.filter(
      (r) => r.status === 409 && r.body.error?.code === 'INSUFFICIENT_STOCK',
    );

    expect(succeeded).toHaveLength(1);
    expect(failedStock).toHaveLength(4);

    winningOrderId = succeeded[0].body.data.id;
    winningBuyerIndex = responses.findIndex((r) => r.status === 201);
    createdOrderIds.push(winningOrderId);

    // Verificar en MariaDB: stock exactamente 0, producto marcado agotado, 1 solo movimiento salida_venta
    const inv = await prisma.inventory.findUniqueOrThrow({ where: { id: inventoryId } });
    expect(inv.stockActual).toBe(0);

    const prod = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    expect(prod.status).toBe('agotado');

    const saleMovements = await prisma.inventoryMovement.count({
      where: { inventoryId, type: 'salida_venta', referenceId: winningOrderId },
    });
    expect(saleMovements).toBe(1);

    // Intento de ajuste negativo -> 409 INSUFFICIENT_STOCK
    await request(app.getHttpServer())
      .post('/api/inventory/adjust')
      .set('Authorization', `Bearer ${collabToken}`)
      .send({
        inventoryId,
        type: 'salida_ajuste',
        quantity: 1,
        notes: 'Intento salida sin stock',
      })
      .expect(409);
  }, 30000);

  it('cancela el pedido, revierte el stock atómicamente (0 → 1) y bloquea doble cancelación/restock', async () => {
    const winnerToken = buyerTokens[winningBuyerIndex];
    const otherToken = buyerTokens[winningBuyerIndex === 0 ? 1 : 0];

    // Otro cliente NO puede consultar ni cancelar el pedido ajeno -> 403
    await request(app.getHttpServer())
      .get(`/api/orders/${winningOrderId}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/orders/${winningOrderId}/cancel`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ reason: 'Intento no autorizado' })
      .expect(403);

    // El propietario cancela el pedido pendiente_pago -> revierte stock a 1 y restaura producto activo
    const cancelRes = await request(app.getHttpServer())
      .post(`/api/orders/${winningOrderId}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ reason: 'Cambio de decisión de compra' })
      .expect(201);
    expect(cancelRes.body.data.status).toBe('cancelado');

    const inv = await prisma.inventory.findUniqueOrThrow({ where: { id: inventoryId } });
    expect(inv.stockActual).toBe(1);

    const prod = await prisma.product.findUniqueOrThrow({ where: { id: productId } });
    expect(prod.status).toBe('activo');

    // Doble cancelación -> 409 INVALID_STATE_TRANSITION (nunca duplica devolución de stock)
    await request(app.getHttpServer())
      .post(`/api/orders/${winningOrderId}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ reason: 'Segundo intento' })
      .expect(409);

    const invAfter = await prisma.inventory.findUniqueOrThrow({ where: { id: inventoryId } });
    expect(invAfter.stockActual).toBe(1);
  });

  it('ejecuta flujo completo Carrito persistente → Checkout envío nacional → Máquina de 9 estados por Colaborador', async () => {
    const buyerToken = buyerTokens[0];

    // Agregar al carrito persistente
    const cartRes = await request(app.getHttpServer())
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ productId, quantity: 1 })
      .expect(201);
    expect(cartRes.body.data.itemsCount).toBe(1);
    expect(cartRes.body.data.subtotal).toBe(120000);

    // Checkout desde el carrito con envío nacional (+18,000 COP)
    const orderRes = await request(app.getHttpServer())
      .post('/api/orders')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        deliveryMethod: 'envio_nacional',
        shippingAddress: {
          recipient: 'Laura Putumayo',
          phone: '+573001112233',
          department: 'Putumayo',
          city: 'Mocoa',
          addressLine: 'Carrera 10 # 12-34',
        },
      })
      .expect(201);

    const orderId = orderRes.body.data.id as string;
    createdOrderIds.push(orderId);
    expect(orderRes.body.data.subtotal).toBe(120000);
    expect(orderRes.body.data.shippingAmount).toBe(18000);
    expect(orderRes.body.data.total).toBe(138000);

    // Carrito vaciado automáticamente
    const emptyCart = await request(app.getHttpServer())
      .get('/api/cart')
      .set('Authorization', `Bearer ${buyerToken}`)
      .expect(200);
    expect(emptyCart.body.data.itemsCount).toBe(0);

    // Transición inválida pendiente_pago -> entregado -> 409
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${collabToken}`)
      .send({ status: 'entregado' })
      .expect(409);

    // Transiciones válidas por Colaborador: pendiente_pago -> pagado -> en_preparacion -> enviado -> entregado
    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${collabToken}`)
      .send({ status: 'pagado' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${collabToken}`)
      .send({ status: 'en_preparacion' })
      .expect(200);

    const shipped = await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${collabToken}`)
      .send({
        status: 'enviado',
        shippingCarrier: 'Servientrega',
        trackingNumber: 'GUIA-998877',
      })
      .expect(200);
    expect(shipped.body.data.trackingNumber).toBe('GUIA-998877');

    const delivered = await request(app.getHttpServer())
      .patch(`/api/orders/${orderId}/status`)
      .set('Authorization', `Bearer ${collabToken}`)
      .send({ status: 'entregado' })
      .expect(200);
    expect(delivered.body.data.status).toBe('entregado');
  });
});
