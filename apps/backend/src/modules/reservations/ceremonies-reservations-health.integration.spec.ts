import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('Fase 4 — Concurrencia FOR UPDATE, Máquina de Estados y Aislamiento ABAC de Tamizajes', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;
  let notificationsService: NotificationsService;

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';

  const superAdminEmail = `f4.super.${suffix}@sumakaugsai.test`;
  const taitaAEmail = `f4.taita.a.${suffix}@sumakaugsai.test`;
  const taitaBEmail = `f4.taita.b.${suffix}@sumakaugsai.test`;
  const collabEmail = `f4.collab.${suffix}@sumakaugsai.test`;
  const racerEmails = Array.from({ length: 10 }, (_, i) => `f4.part.${i}.${suffix}@sumakaugsai.test`);

  const allTestEmails = [
    superAdminEmail,
    taitaAEmail,
    taitaBEmail,
    collabEmail,
    ...racerEmails,
  ];

  let superAdminToken = '';
  let taitaAToken = '';
  let taitaBToken = '';
  let collabToken = '';
  const racerTokens: string[] = [];

  let taitaAId = '';
  let taitaBId = '';
  let ceremonyId = '';
  let winningReservationId = '';
  let winningRacerIndex = -1;
  let screeningId = '';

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
    notificationsService = app.get(NotificationsService);

    const [superRole, taitaRole, collabRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.TAITA } }),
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
          profile: { create: { firstName, lastName: 'Fase4' } },
          userRoles: { create: { roleId } },
        },
      });

    await createTestUser(superAdminEmail, 'Super', superRole.id);
    const taitaAUser = await createTestUser(taitaAEmail, 'TaitaA', taitaRole.id);
    const taitaBUser = await createTestUser(taitaBEmail, 'TaitaB', taitaRole.id);
    await createTestUser(collabEmail, 'Colab', collabRole.id);

    for (let i = 0; i < racerEmails.length; i++) {
      await createTestUser(racerEmails[i], `Part${i}`, partRole.id);
    }

    superAdminToken = await loginAs(superAdminEmail);
    taitaAToken = await loginAs(taitaAEmail);
    taitaBToken = await loginAs(taitaBEmail);
    collabToken = await loginAs(collabEmail);
    for (const email of racerEmails) {
      racerTokens.push(await loginAs(email));
    }

    // Crear Taitas (Taita A sin lineageConsent para verificar privacidad de linaje)
    const tA = await request(app.getHttpServer())
      .post('/api/taitas')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: taitaAUser.id,
        publicName: `Taita Prueba A ${suffix}`,
        lineage: 'Linaje Secreto Sin Consentimiento',
        lineageConsent: false,
        isPublic: true,
      })
      .expect(201);
    taitaAId = tA.body.data.id;

    const tB = await request(app.getHttpServer())
      .post('/api/taitas')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: taitaBUser.id,
        publicName: `Taita Prueba B ${suffix}`,
        lineage: 'Linaje Autorizado',
        lineageConsent: true,
        isPublic: true,
      })
      .expect(201);
    taitaBId = tB.body.data.id;

    // Crear ceremonia con capacidad EXACTA = 1, asignada SOLO a Taita A, dentro de ventana temporal
    const now = Date.now();
    const startAt = new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString();
    const endAt = new Date(now + 4 * 24 * 60 * 60 * 1000).toISOString();
    const bookingOpenAt = new Date(now - 60 * 60 * 1000).toISOString();
    const bookingCloseAt = new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString();

    const createdCeremony = await request(app.getHttpServer())
      .post('/api/ceremonies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        title: `Ceremonia Concurrencia ${suffix}`,
        description: 'Ceremonia de prueba automatizada de concurrencia y aislamiento ABAC.',
        startAt,
        endAt,
        durationHours: 12,
        location: 'Maloca Suma Kaugsai',
        maxCapacity: 1,
        price: 350000,
        currency: 'COP',
        bookingOpenAt,
        bookingCloseAt,
        taitaIds: [taitaAId],
        leadTaitaId: taitaAId,
      })
      .expect(201);
    ceremonyId = createdCeremony.body.data.id;

    await request(app.getHttpServer())
      .patch(`/api/ceremonies/${ceremonyId}/publish`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'publicada' })
      .expect(200);
  }, 45000);

  afterAll(async () => {
    if (prisma) {
      const testUsers = await prisma.user.findMany({
        where: { email: { in: allTestEmails } },
        select: { id: true },
      });
      const userIds = testUsers.map((u) => u.id);

      if (ceremonyId) {
        const resIds = (
          await prisma.reservation.findMany({
            where: { ceremonyId },
            select: { id: true },
          })
        ).map((r) => r.id);

        if (resIds.length > 0) {
          const hsIds = (
            await prisma.healthScreening.findMany({
              where: { reservationId: { in: resIds } },
              select: { id: true },
            })
          ).map((h) => h.id);

          if (hsIds.length > 0) {
            await prisma.sensitiveDataAccess.deleteMany({
              where: { healthScreeningId: { in: hsIds } },
            });
            await prisma.healthScreening.deleteMany({ where: { id: { in: hsIds } } });
          }

          await prisma.reservationHistory.deleteMany({
            where: { reservationId: { in: resIds } },
          });
          await prisma.reservation.deleteMany({ where: { id: { in: resIds } } });
        }

        await prisma.ceremonyTaita.deleteMany({ where: { ceremonyId } });
        await prisma.ceremony.deleteMany({ where: { id: ceremonyId } });
      }

      if (taitaAId || taitaBId) {
        await prisma.taita.deleteMany({
          where: { id: { in: [taitaAId, taitaBId].filter(Boolean) } },
        });
      }

      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.consent.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }

    if (app) {
      await app.close();
    }
  }, 45000);

  it('oculta linaje en /api/taitas/public cuando lineageConsent es false', async () => {
    const res = await request(app.getHttpServer()).get('/api/taitas/public').expect(200);
    const list = res.body.data as Array<{ id: string; lineage: string | null }>;
    const foundA = list.find((t) => t.id === taitaAId);
    const foundB = list.find((t) => t.id === taitaBId);

    expect(foundA?.lineage).toBeNull();
    expect(foundB?.lineage).toBe('Linaje Autorizado');
  });

  it('PRUEBA CRÍTICA #1 — 10 solicitudes simultáneas por el último cupo → exactamente 1 reserva activa y 9 rechazos 409', async () => {
    const responses = await Promise.all(
      racerTokens.map((token) =>
        request(app.getHttpServer())
          .post('/api/reservations')
          .set('Authorization', `Bearer ${token}`)
          .send({ ceremonyId, allowWaitlist: false }),
      ),
    );

    const created = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter(
      (r) => r.status === 409 && r.body.error?.code === 'CAPACITY_EXCEEDED',
    );

    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    winningReservationId = created[0].body.data.id;
    winningRacerIndex = responses.findIndex((r) => r.status === 201);
    expect(winningRacerIndex).toBeGreaterThanOrEqual(0);

    const dbActiveCount = await prisma.reservation.count({
      where: { ceremonyId, status: 'pendiente_revision' },
    });
    expect(dbActiveCount).toBe(1);
  }, 30000);

  it('PRUEBAS CRÍTICAS #2, #3 y #4 — Cifrado AES-256-GCM y aislamiento ABAC (Participante B, Taita B, Colaborador → 403 + auditoría)', async () => {
    const winnerToken = racerTokens[winningRacerIndex];
    const otherIndex = winningRacerIndex === 0 ? 1 : 0;
    const otherParticipantToken = racerTokens[otherIndex];

    const secretMarker = 'AntecedenteConfidencialUnico-9941';

    // 1. Propietario crea su tamizaje cifrado
    const createRes = await request(app.getHttpServer())
      .post('/api/health-screenings')
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({
        reservationId: winningReservationId,
        medicalHistory: secretMarker,
        allergies: 'Ninguna',
        medications: 'Ninguno',
        conditions: 'Ninguna',
        safetyFactors: 'Ninguno',
        emergencyContactName: 'Elena Ríos',
        emergencyContactPhone: '+573009998877',
        acceptedHealthConsent: true,
        acknowledgedNonMedicalNotice: true,
      })
      .expect(201);

    screeningId = createRes.body.data.id;

    // Verificar que en MariaDB el texto plano NO aparece en encrypted_payload
    const dbScreening = await prisma.healthScreening.findUniqueOrThrow({
      where: { id: screeningId },
    });
    expect(dbScreening.encryptedPayload).toBeTruthy();
    expect(dbScreening.encryptedPayload).not.toContain(secretMarker);

    // 2. Propietario puede leer su propio tamizaje y recibe Cache-Control: no-store
    const ownRead = await request(app.getHttpServer())
      .get(`/api/health-screenings/${winningReservationId}`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .expect(200);
    expect(ownRead.headers['cache-control']).toContain('no-store');
    expect(ownRead.body.data.payload.medicalHistory).toBe(secretMarker);

    // 3. PRUEBA #2: Participante B solicita tamizaje de A -> 403 Forbidden + evento en accesos_datos_sensibles
    const partBRead = await request(app.getHttpServer())
      .get(`/api/health-screenings/${winningReservationId}`)
      .set('Authorization', `Bearer ${otherParticipantToken}`)
      .expect(403);
    expect(partBRead.body.error.code).toBe('FORBIDDEN_POLICY');

    // 4. Taita A (asignado a la ceremonia) -> 200 OK descifrado
    const taitaARead = await request(app.getHttpServer())
      .get(`/api/health-screenings/${winningReservationId}`)
      .set('Authorization', `Bearer ${taitaAToken}`)
      .expect(200);
    expect(taitaARead.body.data.payload.medicalHistory).toBe(secretMarker);

    // 5. PRUEBA #3: Taita B (NO asignado) -> 403 Forbidden en tamizaje y ceremonia
    const taitaBRead = await request(app.getHttpServer())
      .get(`/api/health-screenings/${winningReservationId}`)
      .set('Authorization', `Bearer ${taitaBToken}`)
      .expect(403);
    expect(taitaBRead.body.error.code).toBe('FORBIDDEN_POLICY');

    await request(app.getHttpServer())
      .get(`/api/ceremonies/${ceremonyId}`)
      .set('Authorization', `Bearer ${taitaBToken}`)
      .expect(403);

    // 6. PRUEBA #4: Colaborador intenta acceder -> 403 Forbidden
    await request(app.getHttpServer())
      .get(`/api/health-screenings/${winningReservationId}`)
      .set('Authorization', `Bearer ${collabToken}`)
      .expect(403);

    // Verificar registros en accesos_datos_sensibles (concedidos y denegados)
    const deniedCount = await prisma.sensitiveDataAccess.count({
      where: { healthScreeningId: screeningId, granted: false },
    });
    expect(deniedCount).toBeGreaterThanOrEqual(2); // Participante B + Taita B
  });

  it('PRUEBA CRÍTICA #5 — Impide pasar una reserva a confirmada sin aprobación previa y pago verificado (409)', async () => {
    // Intento directo desde pendiente_revision -> confirmada
    const directRes = await request(app.getHttpServer())
      .patch(`/api/reservations/${winningReservationId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'confirmada', justification: 'Intento salto inválido' })
      .expect(409);
    expect(directRes.body.error.code).toBe('INVALID_STATE_TRANSITION');

    // Aprobación válida -> pasa a pendiente_pago
    const approveRes = await request(app.getHttpServer())
      .post(`/api/reservations/${winningReservationId}/approve`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ justification: 'Revisión de seguridad completada sin alertas.' })
      .expect(201);
    expect(approveRes.body.data.status).toBe('pendiente_pago');

    // Aún en pendiente_pago, intentar confirmar SIN pago verificado -> 409 INVALID_STATE_TRANSITION
    const withoutPayment = await request(app.getHttpServer())
      .patch(`/api/reservations/${winningReservationId}/status`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ status: 'confirmada', justification: 'Intento sin pago verificado' })
      .expect(409);
    expect(withoutPayment.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('promueve automáticamente la lista de espera al cancelar la reserva activa y soporta crypto-shredding', async () => {
    const otherIndex = winningRacerIndex === 0 ? 1 : 0;
    const waitlistToken = racerTokens[otherIndex];
    const winnerToken = racerTokens[winningRacerIndex];

    // 1. Otro participante entra a lista de espera
    const wlRes = await request(app.getHttpServer())
      .post('/api/reservations')
      .set('Authorization', `Bearer ${waitlistToken}`)
      .send({ ceremonyId, allowWaitlist: true })
      .expect(201);
    expect(wlRes.body.data.status).toBe('lista_espera');
    expect(wlRes.body.data.waitlistPosition).toBe(1);
    const waitlistResId = wlRes.body.data.id as string;

    // 2. Titular revoca consentimiento de tamizaje -> crypto-shredding
    const revokeRes = await request(app.getHttpServer())
      .post(`/api/health-screenings/${screeningId}/revoke-consent`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .expect(201);
    expect(revokeRes.body.data.purgedAt).toBeTruthy();

    const purgedDb = await prisma.healthScreening.findUniqueOrThrow({
      where: { id: screeningId },
      include: { consent: true },
    });
    expect(purgedDb.encryptedPayload).toBeNull();
    expect(purgedDb.encryptedDek).toBeNull();
    expect(purgedDb.consent.revokedAt).not.toBeNull();

    // 3. Cancelación de reserva activa promueve automáticamente al #1 de lista de espera
    await request(app.getHttpServer())
      .post(`/api/reservations/${winningReservationId}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ reason: 'No podré asistir en esta fecha' })
      .expect(201);

    const promotedDb = await prisma.reservation.findUniqueOrThrow({
      where: { id: waitlistResId },
    });
    expect(promotedDb.status).toBe('pendiente_revision');
    expect(promotedDb.waitlistPosition).toBeNull();
  });

  it('R-08 — Bloquea programáticamente cualquier intento de pasar variables médicas a notificaciones', () => {
    expect(() =>
      notificationsService.assertNoMedicalVariables({
        firstName: 'Ana',
        medicalHistory: 'Dato sensible prohibido',
      }),
    ).toThrow();
  });
});
