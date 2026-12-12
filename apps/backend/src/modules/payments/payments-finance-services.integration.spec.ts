import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';

describe('Fase 6 + Servicios Ceremoniales — Pagos, Webhooks HMAC (#8), Conciliación (#6), Comprobantes Privados y Finanzas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let webhookSecret = '';
  let proofsStorageDir = '';

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';

  const superAdminEmail = `f6.super.${suffix}@sumakaugsai.test`;
  const adminEmail = `f6.admin.${suffix}@sumakaugsai.test`;
  const part1Email = `f6.part1.${suffix}@sumakaugsai.test`;
  const part2Email = `f6.part2.${suffix}@sumakaugsai.test`;
  const allTestEmails = [superAdminEmail, adminEmail, part1Email, part2Email];

  let superAdminToken = '';
  let adminToken = '';
  let part1Token = '';
  let part2Token = '';

  let ceremonyId = '';
  let cabinServiceId = '';
  let res1Id = '';
  let res2Id = '';
  let payment1Id = '';
  let payment1Ref = '';
  let payment2Id = '';
  let proof2Id = '';
  let expenseId = '';
  const uploadedStorageKeys: string[] = [];

  async function loginAs(email: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: strongPassword })
      .expect(200);
    return res.body.data.accessToken as string;
  }

  function signWebhookBody(rawJson: string): string {
    return crypto.createHmac('sha256', webhookSecret).update(rawJson).digest('hex');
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
    const config = app.get(ConfigService);
    webhookSecret = config.get<string>(
      'WEBHOOK_HMAC_SECRET',
      'dev-webhook-hmac-secret-change-in-production-32chars',
    );
    const privatePath = config.get<string>('PRIVATE_STORAGE_PATH', './storage/private');
    proofsStorageDir = path.resolve(privatePath, 'proofs');

    const [superRole, adminRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.ADMIN } }),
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
          profile: { create: { firstName, lastName: 'Fase6' } },
          userRoles: { create: { roleId } },
        },
      });

    await createUser(superAdminEmail, 'Super', superRole.id);
    await createUser(adminEmail, 'Admin', adminRole.id);
    await createUser(part1Email, 'PartUno', partRole.id);
    await createUser(part2Email, 'PartDos', partRole.id);

    superAdminToken = await loginAs(superAdminEmail);
    adminToken = await loginAs(adminEmail);
    part1Token = await loginAs(part1Email);
    part2Token = await loginAs(part2Email);

    // Crear ceremonia publicada con servicio incluido ($0) y servicio opcional con cupo máximo = 1
    const startAt = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 12 * 60 * 60 * 1000);
    const bookingOpenAt = new Date(Date.now() - 60 * 60 * 1000);
    const bookingCloseAt = new Date(startAt.getTime() - 60 * 60 * 1000);

    const cerRes = await request(app.getHttpServer())
      .post('/api/ceremonies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Ceremonia Fase 6 Servicios ${suffix}`,
        summary: 'Encuentro con servicios configurables y anticipo parcial',
        description: 'Descripción completa de prueba para validar servicios, pagos y balance.',
        startAt: startAt.toISOString(),
        endAt: endAt.toISOString(),
        durationHours: 12,
        location: 'Maloca Suma Kaugsai',
        maxCapacity: 10,
        price: 300000,
        currency: 'COP',
        bookingOpenAt: bookingOpenAt.toISOString(),
        bookingCloseAt: bookingCloseAt.toISOString(),
        allowPartialPayment: true,
        minDepositPercent: 50,
        services: [
          {
            name: 'Hamaca en Maloca',
            category: 'hospedaje',
            price: 0,
            isIncluded: true,
            isRequired: false,
            maxCapacity: null,
            sortOrder: 0,
            isActive: true,
          },
          {
            name: 'Cabaña privada',
            category: 'hospedaje',
            price: 120000,
            isIncluded: false,
            isRequired: false,
            maxCapacity: 1,
            sortOrder: 1,
            isActive: true,
          },
        ],
      })
      .expect(201);

    ceremonyId = cerRes.body.data.id as string;
    const services = cerRes.body.data.services as Array<{ id: string; name: string }>;
    cabinServiceId = services.find((s) => s.name === 'Cabaña privada')!.id;

    await request(app.getHttpServer())
      .patch(`/api/ceremonies/${ceremonyId}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'publicada' })
      .expect(200);
  }, 30000);

  afterAll(async () => {
    for (const key of uploadedStorageKeys) {
      await fs.unlink(path.join(proofsStorageDir, key)).catch(() => undefined);
    }

    if (!prisma) {
      if (app) await app.close();
      return;
    }

    const users = await prisma.user.findMany({
      where: { email: { in: allTestEmails } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    if (expenseId) {
      await prisma.expense.deleteMany({ where: { id: expenseId } });
    }
    if (ceremonyId) {
      await prisma.income.deleteMany({ where: { ceremonyId } });
    }
    if (userIds.length > 0) {
      const payments = await prisma.payment.findMany({
        where: { userId: { in: userIds } },
        select: { id: true },
      });
      const paymentIds = payments.map((p) => p.id);
      if (paymentIds.length > 0) {
        await prisma.income.deleteMany({ where: { paymentId: { in: paymentIds } } });
        await prisma.gatewayTransaction.deleteMany({ where: { paymentId: { in: paymentIds } } });
        await prisma.paymentProof.deleteMany({ where: { paymentId: { in: paymentIds } } });
        await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
      }

      const reservations = await prisma.reservation.findMany({
        where: { userId: { in: userIds } },
        select: { id: true },
      });
      const resIds = reservations.map((r) => r.id);
      if (resIds.length > 0) {
        await prisma.reservationService.deleteMany({ where: { reservationId: { in: resIds } } });
        await prisma.reservationHistory.deleteMany({ where: { reservationId: { in: resIds } } });
        await prisma.reservation.deleteMany({ where: { id: { in: resIds } } });
      }

      await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
      await prisma.profile.deleteMany({ where: { userId: { in: userIds } } });
    }

    if (ceremonyId) {
      await prisma.ceremonyService.deleteMany({ where: { ceremonyId } });
      await prisma.ceremony.deleteMany({ where: { id: ceremonyId } });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    await app.close();
  }, 30000);

  it('Servicios ceremoniales: suma precio al total y bloquea con 409 cuando se agota el cupo del servicio', async () => {
    // Participante 1 reserva con Cabaña privada (cupo 1/1)
    const r1 = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Authorization', `Bearer ${part1Token}`)
      .send({
        ceremonyId,
        selectedServices: [{ ceremonyServiceId: cabinServiceId, quantity: 1 }],
      })
      .expect(201);

    res1Id = r1.body.data.id as string;
    expect(r1.body.data.baseAmount).toBe(300000);
    expect(r1.body.data.servicesAmount).toBe(120000);
    expect(r1.body.data.amount).toBe(420000);

    // Participante 2 intenta reservar la misma Cabaña privada -> 409 SERVICE_CAPACITY_EXCEEDED
    const conflictRes = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Authorization', `Bearer ${part2Token}`)
      .send({
        ceremonyId,
        selectedServices: [{ ceremonyServiceId: cabinServiceId, quantity: 1 }],
      })
      .expect(409);

    expect(conflictRes.body.error.code).toBe('SERVICE_CAPACITY_EXCEEDED');

    // Participante 2 reserva solo con el aporte base (sin cabaña privada)
    const r2 = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Authorization', `Bearer ${part2Token}`)
      .send({ ceremonyId })
      .expect(201);

    res2Id = r2.body.data.id as string;
    expect(r2.body.data.amount).toBe(300000);

    // Aprobar ambas reservas -> pasan a pendiente_pago
    for (const rId of [res1Id, res2Id]) {
      await request(app.getHttpServer())
        .post(`/api/reservations/${rId}/start-review`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/reservations/${rId}/approve`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ justification: 'Aprobación operativa Fase 6 para pruebas de pago' })
        .expect(201);
    }
  });

  it('Prueba crítica #8: Anticipo mínimo, Webhook HMAC inválido (401), válido (200) y duplicado idempotente (sin duplicar ingresos)', async () => {
    // 1. Anticipo por debajo del 50% (210,000) debe fallar con 400 BELOW_MIN_DEPOSIT
    const lowRes = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${part1Token}`)
      .send({
        reservationId: res1Id,
        method: 'sandbox_mock',
        amount: 100000,
      })
      .expect(400);
    expect(lowRes.body.error.code).toBe('BELOW_MIN_DEPOSIT');

    // 2. Crear pago por el anticipo exacto del 50% (210,000)
    const payRes = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${part1Token}`)
      .send({
        reservationId: res1Id,
        method: 'sandbox_mock',
        amount: 210000,
      })
      .expect(201);

    payment1Id = payRes.body.data.id as string;
    payment1Ref = payRes.body.data.referenceCode as string;

    const webhookPayload = JSON.stringify({
      eventId: `evt_f6_${suffix}_001`,
      transactionId: `tx_f6_${suffix}_001`,
      referenceCode: payment1Ref,
      status: 'APPROVED',
    });

    // 3. Firma inválida -> 401 INVALID_WEBHOOK_SIGNATURE
    const badSig = await request(app.getHttpServer())
      .post('/api/webhooks/sandbox_mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', '0'.repeat(64))
      .send(webhookPayload)
      .expect(401);
    expect(badSig.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    // 4. Firma HMAC-SHA256 válida -> 200 OK, confirma pago + reserva y crea 1 Ingreso
    const validSignature = signWebhookBody(webhookPayload);
    const okHook = await request(app.getHttpServer())
      .post('/api/webhooks/sandbox_mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', validSignature)
      .send(webhookPayload)
      .expect(200);

    expect(okHook.body.data.processed).toBe(true);
    expect(okHook.body.data.idempotent).toBe(false);

    const r1After = await prisma.reservation.findUniqueOrThrow({ where: { id: res1Id } });
    expect(r1After.status).toBe('confirmada');

    // 5. Reenvío del mismo evento webhook -> idempotente, sigue existiendo SOLO 1 Ingreso
    const dupHook = await request(app.getHttpServer())
      .post('/api/webhooks/sandbox_mock')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', validSignature)
      .send(webhookPayload)
      .expect(200);

    expect(dupHook.body.data.idempotent).toBe(true);
    expect(dupHook.body.data.processed).toBe(false);

    const incomesCount = await prisma.income.count({ where: { paymentId: payment1Id } });
    expect(incomesCount).toBe(1);
  });

  it('Prueba crítica #6 + Comprobante Privado: magic bytes, descarga privada, verificación, conciliación y bloqueo 403 a ADMIN', async () => {
    // Participante 2 crea pago manual por 300,000
    const payRes = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${part2Token}`)
      .send({
        reservationId: res2Id,
        method: 'transferencia_bancaria',
        amount: 300000,
      })
      .expect(201);

    payment2Id = payRes.body.data.id as string;

    // Subir archivo falso HTML disfrazado de PDF -> 400 INVALID_PROOF_FILE
    const fakePdf = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const badUpload = await request(app.getHttpServer())
      .post(`/api/payments/${payment2Id}/proof`)
      .set('Authorization', `Bearer ${part2Token}`)
      .attach('file', fakePdf, { filename: 'falso.pdf', contentType: 'application/pdf' })
      .expect(400);
    expect(badUpload.body.error.code).toBe('INVALID_PROOF_FILE');

    // Subir PDF válido con magic bytes %PDF-1.4
    const realPdf = Buffer.from('%PDF-1.4\n%Comprobante real Suma Kaugsai\n%%EOF\n', 'utf8');
    const okUpload = await request(app.getHttpServer())
      .post(`/api/payments/${payment2Id}/proof`)
      .set('Authorization', `Bearer ${part2Token}`)
      .attach('file', realPdf, { filename: 'comprobante-pago.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(okUpload.body.data.status).toBe('en_verificacion');
    proof2Id = okUpload.body.data.proofs[0].id as string;

    const proofRow = await prisma.paymentProof.findUniqueOrThrow({ where: { id: proof2Id } });
    uploadedStorageKeys.push(proofRow.storageKey);

    // Participante 1 NO puede descargar el comprobante privado de Participante 2 -> 403
    await request(app.getHttpServer())
      .get(`/api/payments/${payment2Id}/proof/${proof2Id}`)
      .set('Authorization', `Bearer ${part1Token}`)
      .expect(403);

    // Admin SÍ puede descargarlo con cabeceras de seguridad (attachment, no-store, nosniff)
    const downloadRes = await request(app.getHttpServer())
      .get(`/api/payments/${payment2Id}/proof/${proof2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(downloadRes.headers['content-disposition']).toContain('attachment');
    expect(downloadRes.headers['cache-control']).toBe('no-store');
    expect(downloadRes.headers['x-content-type-options']).toBe('nosniff');

    // Admin verifica y aprueba el pago -> confirma reserva 2 y crea ingreso de 300,000
    await request(app.getHttpServer())
      .post(`/api/payments/${payment2Id}/verify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approve: true, notes: 'Extracto verificado' })
      .expect(201);

    const r2After = await prisma.reservation.findUniqueOrThrow({ where: { id: res2Id } });
    expect(r2After.status).toBe('confirmada');

    // Admin concilia el pago
    const recRes = await request(app.getHttpServer())
      .post(`/api/payments/${payment2Id}/reconcile`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    expect(recRes.body.data.reconciled).toBe(true);

    // PRUEBA #6: ADMIN (sin payments:modify_reconciled) intenta modificar pago conciliado -> 403 FORBIDDEN_POLICY
    const adminMod = await request(app.getHttpServer())
      .patch(`/api/payments/${payment2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Intento alterar pago conciliado' })
      .expect(403);
    expect(adminMod.body.error.code).toBe('FORBIDDEN_POLICY');

    // SUPER_ADMIN sin justificación suficiente -> 422 JUSTIFICATION_REQUIRED
    const superNoJust = await request(app.getHttpServer())
      .patch(`/api/payments/${payment2Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ notes: 'Sin justificacion' })
      .expect(422);
    expect(superNoJust.body.error.code).toBe('JUSTIFICATION_REQUIRED');

    // SUPER_ADMIN con justificación auditada -> 200 OK
    await request(app.getHttpServer())
      .patch(`/api/payments/${payment2Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        notes: 'Corrección contable aprobada',
        justification: 'Ajuste de nota autorizado por cierre contable mensual',
      })
      .expect(200);
  });

  it('Finanzas: calcula Balance exacto por Ceremonia (Ingresos - Egresos) y exporta CSV seguro contra fórmulas', async () => {
    const expCat = await prisma.financialCategory.findUniqueOrThrow({
      where: { code: 'EGR_OPERATIVO' },
    });

    // Crear egreso ligado a la ceremonia con intento de inyección de fórmula CSV (=CMD)
    const expRes = await request(app.getHttpServer())
      .post('/api/finance/expenses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        categoryId: expCat.id,
        ceremonyId,
        concept: '=CMD|mercado dieta ceremonia',
        amount: 150000,
        currency: 'COP',
        paymentMethod: 'efectivo',
        status: 'pagado',
      })
      .expect(201);

    expenseId = expRes.body.data.id as string;

    // Verificar balance exacto de esta ceremonia: 210,000 + 300,000 = 510,000 ingresos - 150,000 egresos = 360,000 neto
    const cfRes = await request(app.getHttpServer())
      .get('/api/finance/cashflow')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const balances = cfRes.body.data.ceremonyBalances as Array<{
      ceremonyId: string;
      totalIncomes: number;
      totalExpenses: number;
      netBalance: number;
      reservationsCount: number;
    }>;

    const myBalance = balances.find((b) => b.ceremonyId === ceremonyId);
    expect(myBalance).toBeDefined();
    expect(myBalance!.totalIncomes).toBe(510000);
    expect(myBalance!.totalExpenses).toBe(150000);
    expect(myBalance!.netBalance).toBe(360000);
    expect(myBalance!.reservationsCount).toBe(2);

    // Exportar CSV con UTF-8 BOM y fórmula neutralizada con apóstrofo inicial
    const csvRes = await request(app.getHttpServer())
      .get('/api/finance/export/csv')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.headers['content-disposition']).toContain('attachment');
    expect(csvRes.text.startsWith('\uFEFF')).toBe(true);
    expect(csvRes.text).toContain(`"'=CMD|mercado dieta ceremonia"`);
  });
});
