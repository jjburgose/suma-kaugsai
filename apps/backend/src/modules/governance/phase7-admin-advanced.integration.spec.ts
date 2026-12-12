import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';

describe('Fase 7 — Proveedores/Compras (FOR UPDATE + CxP), CRM Aislado, Panel Taita Cifrado, Contenido, Auditoría y Reportes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';

  const superAdminEmail = `f7.super.${suffix}@sumakaugsai.test`;
  const taitaAEmail = `f7.taitaA.${suffix}@sumakaugsai.test`;
  const taitaBEmail = `f7.taitaB.${suffix}@sumakaugsai.test`;
  const participantEmail = `f7.part.${suffix}@sumakaugsai.test`;
  const allEmails = [superAdminEmail, taitaAEmail, taitaBEmail, participantEmail];

  let superAdminToken = '';
  let taitaAToken = '';
  let taitaBToken = '';
  let participantToken = '';

  let participantUserId = '';
  let taitaAId = '';
  let taitaBId = '';
  let ceremonyId = '';
  let reservationId = '';
  let supplierId = '';
  let productId = '';
  let purchaseOrderId = '';
  let testimonialId = '';
  let faqId = '';
  let contactMsgId = '';
  const testSettingKey = `test.f7.${suffix}`;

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

    app = moduleRef.createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api');
    app.use(cookieParser());
    await app.init();

    prisma = app.get(PrismaService);
    passwordService = app.get(PasswordService);

    const [superRole, taitaRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.TAITA } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.PARTICIPANT } }),
    ]);

    const passwordHash = await passwordService.hash(strongPassword);
    const createUser = (email: string, firstName: string, roleId: string) =>
      prisma.user.create({
        data: {
          email,
          passwordHash,
          isActive: true,
          emailVerified: true,
          profile: { create: { firstName, lastName: 'Fase7', marketingConsent: true } },
          userRoles: { create: { roleId } },
        },
      });

    await createUser(superAdminEmail, 'Super7', superRole.id);
    const uTaitaA = await createUser(taitaAEmail, 'TaitaA', taitaRole.id);
    const uTaitaB = await createUser(taitaBEmail, 'TaitaB', taitaRole.id);
    const uPart = await createUser(participantEmail, 'Participante7', partRole.id);
    participantUserId = uPart.id;

    superAdminToken = await loginAs(superAdminEmail);
    taitaAToken = await loginAs(taitaAEmail);
    taitaBToken = await loginAs(taitaBEmail);
    participantToken = await loginAs(participantEmail);

    // Crear perfiles de Taita A y Taita B
    const tA = await prisma.taita.create({
      data: {
        userId: uTaitaA.id,
        publicName: `Taita Alfa ${suffix}`,
        slug: `taita-alfa-${suffix}`,
        isPublic: true,
      },
    });
    const tB = await prisma.taita.create({
      data: {
        userId: uTaitaB.id,
        publicName: `Taita Beta ${suffix}`,
        slug: `taita-beta-${suffix}`,
        isPublic: true,
      },
    });
    taitaAId = tA.id;
    taitaBId = tB.id;

    // Crear ceremonia asignada SOLO a Taita A
    const startAt = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 10 * 60 * 60 * 1000);
    const cerRes = await request(app.getHttpServer())
      .post('/api/ceremonies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        title: `Ceremonia Panel Taita ${suffix}`,
        description: 'Descripción de ceremonia asignada exclusivamente a Taita A para prueba ABAC.',
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationHours: 10,
        location: 'Maloca Putumayo',
        maxCapacity: 8,
        price: 250000,
        bookingOpenAt: new Date(Date.now() - 3600000).toISOString(),
        bookingCloseAt: new Date(startAt.getTime() - 3600000).toISOString(),
        taitaIds: [taitaAId],
      })
      .expect(201);
    ceremonyId = cerRes.body.data.id as string;

    await request(app.getHttpServer())
      .patch(`/api/ceremonies/${ceremonyId}/publish`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'publicada' })
      .expect(200);

    const resCreated = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Authorization', `Bearer ${participantToken}`)
      .send({ ceremonyId })
      .expect(201);
    reservationId = resCreated.body.data.id as string;
  }, 30000);

  afterAll(async () => {
    if (!prisma) {
      if (app) await app.close();
      return;
    }

    if (purchaseOrderId) {
      await prisma.expense.deleteMany({ where: { purchaseOrderId } });
      await prisma.inventoryMovement.deleteMany({
        where: { referenceType: 'purchase_order', referenceId: purchaseOrderId },
      });
      await prisma.purchaseOrderItem.deleteMany({ where: { purchaseOrderId } });
      await prisma.purchaseOrder.deleteMany({ where: { id: purchaseOrderId } });
    }
    if (supplierId) {
      await prisma.supplier.deleteMany({ where: { id: supplierId } });
    }
    if (productId) {
      const invs = await prisma.inventory.findMany({ where: { productId }, select: { id: true } });
      const invIds = invs.map((i) => i.id);
      if (invIds.length > 0) {
        await prisma.inventoryMovement.deleteMany({ where: { inventoryId: { in: invIds } } });
        await prisma.inventory.deleteMany({ where: { id: { in: invIds } } });
      }
      await prisma.productImage.deleteMany({ where: { productId } });
      await prisma.product.deleteMany({ where: { id: productId } });
    }
    if (reservationId) {
      await prisma.taitaObservation.deleteMany({ where: { reservationId } });
      await prisma.reservationHistory.deleteMany({ where: { reservationId } });
      await prisma.reservation.deleteMany({ where: { id: reservationId } });
    }
    if (ceremonyId) {
      await prisma.ceremonyTaita.deleteMany({ where: { ceremonyId } });
      await prisma.ceremony.deleteMany({ where: { id: ceremonyId } });
    }
    if (taitaAId || taitaBId) {
      await prisma.taita.deleteMany({ where: { id: { in: [taitaAId, taitaBId].filter(Boolean) } } });
    }
    if (testimonialId) await prisma.testimonial.deleteMany({ where: { id: testimonialId } });
    if (faqId) await prisma.faq.deleteMany({ where: { id: faqId } });
    if (contactMsgId) await prisma.contactMessage.deleteMany({ where: { id: contactMsgId } });
    await prisma.setting.deleteMany({ where: { key: testSettingKey } });

    const users = await prisma.user.findMany({
      where: { email: { in: allEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);
    if (userIds.length > 0) {
      await prisma.crmNote.deleteMany({
        where: { OR: [{ userId: { in: userIds } }, { authorId: { in: userIds } }] },
      });
      await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.profile.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await app.close();
  }, 30000);

  it('Proveedores y Compras: recibir orden suma inventario (FOR UPDATE + Kardex) y genera Egreso CxP automático', async () => {
    const supRes = await request(app.getHttpServer())
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        taxId: `NIT-F7-${suffix}`,
        name: `Artesanos Putumayo ${suffix}`,
        contactName: 'Doña Rosa',
        email: `rosa.${suffix}@artesanos.test`,
        suppliedProducts: 'Mochilas y collares',
        rating: 5,
      })
      .expect(201);
    supplierId = supRes.body.data.id as string;

    const category = await prisma.category.findFirstOrThrow({ where: { deletedAt: null } });
    const prodRes = await request(app.getHttpServer())
      .post('/api/products')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        categoryId: category.id,
        name: `Producto Compra F7 ${suffix}`,
        sku: `SKU-F7-${suffix}`.toUpperCase(),
        description: 'Producto de prueba para verificar recepción de orden de compra.',
        price: 80000,
        initialStock: 2,
        stockMinimo: 2,
      })
      .expect(201);
    productId = prodRes.body.data.id as string;

    const poRes = await request(app.getHttpServer())
      .post('/api/purchase-orders')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        supplierId,
        currency: 'COP',
        items: [{ productId, orderedQty: 5, unitCost: 40000 }],
      })
      .expect(201);
    purchaseOrderId = poRes.body.data.id as string;
    expect(poRes.body.data.totalAmount).toBe(200000);

    // Recibir orden -> stock pasa de 2 a 7 + movimiento entrada_compra + Egreso CxP de 200,000
    const recRes = await request(app.getHttpServer())
      .post(`/api/purchase-orders/${purchaseOrderId}/receive`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ expenseStatus: 'pendiente', notes: 'Llegó completo a Maloca' })
      .expect(201);
    expect(recRes.body.data.status).toBe('recibida');

    const inv = await prisma.inventory.findFirstOrThrow({ where: { productId } });
    expect(inv.stockActual).toBe(7);

    const mov = await prisma.inventoryMovement.findFirst({
      where: { referenceType: 'purchase_order', referenceId: purchaseOrderId },
    });
    expect(mov).not.toBeNull();
    expect(mov!.type).toBe('entrada_compra');
    expect(mov!.previousStock).toBe(2);
    expect(mov!.newStock).toBe(7);

    const exp = await prisma.expense.findFirst({ where: { purchaseOrderId } });
    expect(exp).not.toBeNull();
    expect(Number(exp!.amount)).toBe(200000);
    expect(exp!.status).toBe('pendiente');

    // Reintentar recepción de orden ya recibida -> 409 INVALID_STATE_TRANSITION
    await request(app.getHttpServer())
      .post(`/api/purchase-orders/${purchaseOrderId}/receive`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ expenseStatus: 'pendiente' })
      .expect(409);
  });

  it('CRM Comercial: devuelve resumen comercial aislado sin ningún campo de datos médicos + notas comerciales', async () => {
    const noteRes = await request(app.getHttpServer())
      .post(`/api/crm/participants/${participantUserId}/notes`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ content: 'Interesado en ceremonias de luna llena y libros de la tienda' })
      .expect(201);
    expect(noteRes.body.data.content).toContain('luna llena');

    const listRes = await request(app.getHttpServer())
      .get(`/api/crm/participants?search=${encodeURIComponent(participantEmail)}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    const item = listRes.body.data.items[0] as Record<string, unknown>;
    expect(item).toBeDefined();
    expect(item.email).toBe(participantEmail);
    expect(item.notesCount).toBe(1);
    expect(item.healthScreening).toBeUndefined();
    expect(item.medicalHistory).toBeUndefined();
    expect(item.riskFlag).toBeUndefined();
  });

  it('Panel Privado del Taita: cifra observaciones AES-256-GCM y bloquea 403 a Taita no asignado', async () => {
    const secretObservation = 'Observación espiritual confidencial del Taita A — seguimiento sereno.';

    // Taita A ve su ceremonia y participantes
    const cersA = await request(app.getHttpServer())
      .get('/api/taita-panel/ceremonies')
      .set('Authorization', `Bearer ${taitaAToken}`)
      .expect(200);
    expect(cersA.body.data.some((c: { id: string }) => c.id === ceremonyId)).toBe(true);

    const partsA = await request(app.getHttpServer())
      .get(`/api/taita-panel/ceremonies/${ceremonyId}/participants`)
      .set('Authorization', `Bearer ${taitaAToken}`)
      .expect(200);
    expect(partsA.body.data.length).toBe(1);

    // Taita A crea observación cifrada
    const obsCreated = await request(app.getHttpServer())
      .post(`/api/taita-panel/reservations/${reservationId}/observations`)
      .set('Authorization', `Bearer ${taitaAToken}`)
      .send({ note: secretObservation })
      .expect(201);
    expect(obsCreated.body.data.note).toBe(secretObservation);

    // En BD el texto plano NUNCA debe aparecer
    const rawRow = await prisma.taitaObservation.findUniqueOrThrow({
      where: { id: obsCreated.body.data.id },
    });
    expect(rawRow.encryptedNote).not.toContain('seguimiento sereno');

    // Taita A lee observación descifrada con Cache-Control: no-store
    const obsListA = await request(app.getHttpServer())
      .get(`/api/taita-panel/reservations/${reservationId}/observations`)
      .set('Authorization', `Bearer ${taitaAToken}`)
      .expect(200);
    expect(obsListA.headers['cache-control']).toBe('no-store');
    expect(obsListA.body.data[0].note).toBe(secretObservation);

    // AISLAMIENTO: Taita B NO asignado recibe 403 al intentar ver participantes u observaciones
    await request(app.getHttpServer())
      .get(`/api/taita-panel/ceremonies/${ceremonyId}/participants`)
      .set('Authorization', `Bearer ${taitaBToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/taita-panel/reservations/${reservationId}/observations`)
      .set('Authorization', `Bearer ${taitaBToken}`)
      .expect(403);
  });

  it('Contenido Público, Contacto, Configuración, Auditoría Append-Only y Reportes Reales', async () => {
    // 1. Contacto público
    const msgRes = await request(app.getHttpServer())
      .post('/api/public/contact')
      .send({
        name: 'Visitante Prueba',
        email: `visitante.${suffix}@test.co`,
        subject: 'Consulta sobre preparación',
        message: 'Quisiera conocer los horarios de llegada a la maloca.',
      })
      .expect(201);
    contactMsgId = msgRes.body.data.id as string;

    // 2. Testimonio autorizado y FAQ
    const testRes = await request(app.getHttpServer())
      .post('/api/content/testimonials')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        authorName: `Camila ${suffix}`,
        location: 'Bogotá',
        content: 'Un espacio profundamente respetuoso, sereno y organizado.',
        authorized: true,
        isPublic: true,
      })
      .expect(201);
    testimonialId = testRes.body.data.id as string;

    const faqRes = await request(app.getHttpServer())
      .post('/api/content/faqs')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        category: 'Logística',
        question: `¿Cómo llegar a la Maloca ${suffix}?`,
        answer: 'Al confirmarse tu reserva te compartimos la ruta detallada.',
        isPublic: true,
      })
      .expect(201);
    faqId = faqRes.body.data.id as string;

    // 3. Configuración pública actualizada en lote
    await request(app.getHttpServer())
      .patch('/api/settings')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        settings: [
          {
            key: testSettingKey,
            value: 'Vivir Bonito Verificado',
            groupName: 'institutional',
            isPublic: true,
          },
        ],
      })
      .expect(200);

    const pubSettings = await request(app.getHttpServer())
      .get('/api/settings/public')
      .expect(200);
    expect(pubSettings.body.data[testSettingKey]).toBe('Vivir Bonito Verificado');

    // 4. Auditoría append-only registra eventos reales (incluyendo denegación del Taita B)
    const auditRes = await request(app.getHttpServer())
      .get('/api/audit?module=taita_panel&outcome=denied')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(auditRes.body.data.items.length).toBeGreaterThanOrEqual(1);

    // 5. Reportes reales agregados desde MariaDB
    const repRes = await request(app.getHttpServer())
      .get('/api/reports/summary')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    expect(repRes.body.data.ceremonies.total).toBeGreaterThanOrEqual(1);
    expect(repRes.body.data.crm.unreadContacts).toBeGreaterThanOrEqual(1);
  });
});
