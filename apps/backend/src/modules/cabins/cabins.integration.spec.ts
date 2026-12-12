import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';

describe('Módulo de Cabañas — Entidades, ABAC CABIN_ADMIN, Privacidad Post-Pago, Pagos y Reseñas Verificadas', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';

  const superAdminEmail = `cab.super.${suffix}@sumakaugsai.test`;
  const cabinAdminAEmail = `cab.adminA.${suffix}@sumakaugsai.test`;
  const cabinAdminBEmail = `cab.adminB.${suffix}@sumakaugsai.test`;
  const guestEmail = `cab.guest.${suffix}@sumakaugsai.test`;
  const allEmails = [superAdminEmail, cabinAdminAEmail, cabinAdminBEmail, guestEmail];

  const secretAddress = `Vereda Secreta Km 7 Casa ${suffix}`;
  const secretPhone = `+57 311 999 ${suffix.slice(-4)}`;
  const secretEmail = `privado.${suffix}@refugio.test`;

  let superAdminToken = '';
  let adminAToken = '';
  let adminBToken = '';
  let guestToken = '';

  let adminAUserId = '';
  let adminBUserId = '';
  let hostAId = '';
  let hostBId = '';
  let cabinId = '';
  let cabinSlug = '';
  let extraServiceId = '';
  let bookingId = '';
  let paymentId = '';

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

    const [superRole, cabinAdminRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.CABIN_ADMIN } }),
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
          profile: { create: { firstName, lastName: 'CabinsTest' } },
          userRoles: { create: { roleId } },
        },
      });

    await createUser(superAdminEmail, 'SuperCab', superRole.id);
    const uA = await createUser(cabinAdminAEmail, 'HostAdminA', cabinAdminRole.id);
    const uB = await createUser(cabinAdminBEmail, 'HostAdminB', cabinAdminRole.id);
    await createUser(guestEmail, 'HuespedTest', partRole.id);

    adminAUserId = uA.id;
    adminBUserId = uB.id;

    superAdminToken = await loginAs(superAdminEmail);
    adminAToken = await loginAs(cabinAdminAEmail);
    adminBToken = await loginAs(cabinAdminBEmail);
    guestToken = await loginAs(guestEmail);
  }, 30000);

  afterAll(async () => {
    if (prisma) {
      if (paymentId) {
        await prisma.income.deleteMany({ where: { paymentId } });
        await prisma.paymentProof.deleteMany({ where: { paymentId } });
        await prisma.payment.deleteMany({ where: { id: paymentId } });
      }
      if (bookingId) {
        await prisma.cabinReview.deleteMany({ where: { bookingId } });
        await prisma.cabinBooking.deleteMany({ where: { id: bookingId } });
      }
      if (cabinId) {
        await prisma.cabinReview.deleteMany({ where: { cabinId } });
        await prisma.cabinService.deleteMany({ where: { cabinId } });
        await prisma.cabin.deleteMany({ where: { id: cabinId } });
      }
      const hostIds = [hostAId, hostBId].filter(Boolean);
      if (hostIds.length > 0) {
        await prisma.cabinHost.deleteMany({ where: { id: { in: hostIds } } });
      }
      const users = await prisma.user.findMany({
        where: { email: { in: allEmails } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.refreshToken.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.userRole.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.profile.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    }
    if (app) {
      await app.close();
    }
  });

  it('1. Admin crea entidades anfitrionas vinculadas a usuarios CABIN_ADMIN y catálogo filtrado por scope', async () => {
    const resHostA = await request(app.getHttpServer())
      .post('/api/cabins/hosts')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: adminAUserId,
        name: `EcoRefugio Sibundoy ${suffix}`,
        shortDesc: 'Cabañas ecológicas en el bosque de niebla con vista a la montaña.',
        city: `Sibundoy-${suffix}`,
        department: 'Putumayo',
        exactAddress: secretAddress,
        contactEmail: secretEmail,
        contactPhone: secretPhone,
        contactWhatsapp: secretPhone,
        isActive: true,
      })
      .expect(201);

    hostAId = resHostA.body.data.id;
    expect(resHostA.body.data.userId).toBe(adminAUserId);

    const resHostB = await request(app.getHttpServer())
      .post('/api/cabins/hosts')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: adminBUserId,
        name: `Refugio Mocoa ${suffix}`,
        shortDesc: 'Alojamiento rural cerca del río.',
        city: 'Mocoa',
        department: 'Putumayo',
        exactAddress: 'Km 4 vía Mocoa',
        contactEmail: `mocoa.${suffix}@refugio.test`,
        contactPhone: '+57 312 000 0000',
        isActive: true,
      })
      .expect(201);

    hostBId = resHostB.body.data.id;

    // CABIN_ADMIN puede consultar el catálogo clasificado para cabañas
    const catalogRes = await request(app.getHttpServer())
      .get('/api/ceremony-services/catalog?scope=cabana')
      .set('Authorization', `Bearer ${adminAToken}`)
      .expect(200);

    expect(Array.isArray(catalogRes.body.data)).toBe(true);
    expect(catalogRes.body.data.length).toBeGreaterThanOrEqual(5);
  });

  it('2. CABIN_ADMIN crea y gestiona su cabaña, recibe 403 al intentar eliminarla y 403 en cabañas ajenas (ABAC)', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/cabins')
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({
        name: `Cabaña Colibrí ${suffix}`,
        shortDesc: 'Refugio acogedor para descanso profundo.',
        description: 'Cabaña de madera rodeada de naturaleza nativa con chimenea y terraza.',
        city: `Sibundoy-${suffix}`,
        department: 'Putumayo',
        approxLocation: 'A 10 minutos del parque central',
        exactAddress: secretAddress,
        arrivalInstructions: 'Portón verde junto al puente',
        maxGuests: 4,
        bedrooms: 2,
        beds: 2,
        bathrooms: 1,
        pricePerNight: 200000,
        availabilityStatus: 'disponible',
        isPublic: true,
        services: [
          {
            name: 'Wi-Fi satelital',
            category: 'comodidades',
            price: 0,
            isIncluded: true,
            isActive: true,
          },
          {
            name: 'Jacuzzi privado',
            category: 'naturaleza',
            price: 80000,
            isIncluded: false,
            isActive: true,
          },
        ],
      })
      .expect(201);

    cabinId = createRes.body.data.id;
    cabinSlug = createRes.body.data.slug;
    const jacuzzi = createRes.body.data.services.find(
      (s: { isIncluded: boolean }) => !s.isIncluded,
    );
    extraServiceId = jacuzzi.id;

    // CABIN_ADMIN A puede cambiar disponibilidad (disponible -> ocupada -> disponible)
    await request(app.getHttpServer())
      .patch(`/api/cabins/${cabinId}/availability`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ availabilityStatus: 'ocupada' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/cabins/${cabinId}/availability`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .send({ availabilityStatus: 'disponible' })
      .expect(200);

    // CABIN_ADMIN A NO puede eliminar cabañas (403)
    await request(app.getHttpServer())
      .delete(`/api/cabins/${cabinId}`)
      .set('Authorization', `Bearer ${adminAToken}`)
      .expect(403);

    // CABIN_ADMIN B NO puede editar ni cambiar disponibilidad de la cabaña de Host A (403 ABAC)
    await request(app.getHttpServer())
      .patch(`/api/cabins/${cabinId}`)
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ pricePerNight: 999999 })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/cabins/${cabinId}/availability`)
      .set('Authorization', `Bearer ${adminBToken}`)
      .send({ availabilityStatus: 'inactiva' })
      .expect(403);
  });

  it('3. Búsqueda pública filtra por ciudad y entidad sin filtrar jamás dirección exacta ni contactos', async () => {
    const listRes = await request(app.getHttpServer())
      .get('/api/cabins/public')
      .query({
        city: `Sibundoy-${suffix}`,
        host: `EcoRefugio Sibundoy ${suffix}`,
      })
      .expect(200);

    expect(Array.isArray(listRes.body.data)).toBe(true);
    expect(listRes.body.data.length).toBe(1);
    const listPayload = JSON.stringify(listRes.body.data);
    expect(listPayload).not.toContain(secretAddress);
    expect(listPayload).not.toContain(secretPhone);
    expect(listPayload).not.toContain(secretEmail);
    expect(listPayload).not.toContain('exactAddress');
    expect(listPayload).not.toContain('contactPhone');

    const detailRes = await request(app.getHttpServer())
      .get(`/api/cabins/public/${cabinSlug}`)
      .expect(200);

    const detailPayload = JSON.stringify(detailRes.body.data);
    expect(detailPayload).not.toContain(secretAddress);
    expect(detailPayload).not.toContain(secretPhone);
    expect(detailPayload).not.toContain(secretEmail);
    expect(detailPayload).not.toContain('Portón verde');
    expect(detailRes.body.data.host.name).toBe(`EcoRefugio Sibundoy ${suffix}`);
  });

  it('4. Reserva mantiene privados los datos antes del pago, los desbloquea al verificar pago, crea Ingreso y habilita reseña verificada', async () => {
    const toYmd = (daysAhead: number) => {
      const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
      return d.toISOString().slice(0, 10);
    };
    const checkIn = toYmd(10);
    const checkOut = toYmd(12);

    const bookingRes = await request(app.getHttpServer())
      .post('/api/cabins/bookings')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        cabinId,
        checkIn,
        checkOut,
        guests: 2,
        selectedServiceIds: [extraServiceId],
      })
      .expect(201);

    bookingId = bookingRes.body.data.id;
    // 2 noches * 200.000 + 80.000 jacuzzi = 480.000
    expect(bookingRes.body.data.nights).toBe(2);
    expect(bookingRes.body.data.totalAmount).toBe(480000);
    expect(bookingRes.body.data.status).toBe('pendiente_pago');
    expect(bookingRes.body.data.privateAccessDetails).toBeNull();

    // Reseña bloqueada antes de confirmar pago (403)
    await request(app.getHttpServer())
      .post(`/api/cabins/${cabinId}/reviews`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ bookingId, rating: 5, comment: 'Intento prematuro' })
      .expect(403);

    // Crear pago de la reserva de cabaña
    const payRes = await request(app.getHttpServer())
      .post('/api/payments')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        cabinBookingId: bookingId,
        method: 'transferencia_bancaria',
        amount: 480000,
      })
      .expect(201);

    paymentId = payRes.body.data.id;
    expect(payRes.body.data.cabinBookingId).toBe(bookingId);

    // Admin aprueba el pago -> genera Ingreso ING_CABANAS y confirma reserva de cabaña
    await request(app.getHttpServer())
      .post(`/api/payments/${paymentId}/verify`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ approve: true, notes: 'Transferencia confirmada' })
      .expect(201);

    const income = await prisma.income.findUnique({ where: { paymentId } });
    expect(income).not.toBeNull();
    expect(income?.sourceType).toBe('alquiler_cabana');
    expect(Number(income?.amount)).toBe(480000);

    // Ahora el huésped consulta sus reservas y los datos privados ya están desbloqueados
    const myBookingsRes = await request(app.getHttpServer())
      .get('/api/cabins/bookings')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200);

    const confirmed = (myBookingsRes.body.data as Array<{
      id: string;
      status: string;
      privateAccessDetails: {
        exactAddress: string;
        hostContactPhone: string;
        hostContactEmail: string;
      } | null;
    }>).find((b) => b.id === bookingId);
    expect(confirmed).toBeDefined();
    expect(confirmed!.status).toBe('confirmada');
    expect(confirmed!.privateAccessDetails).not.toBeNull();
    expect(confirmed!.privateAccessDetails!.exactAddress).toBe(secretAddress);
    expect(confirmed!.privateAccessDetails!.hostContactPhone).toBe(secretPhone);
    expect(confirmed!.privateAccessDetails!.hostContactEmail).toBe(secretEmail);

    // Ahora sí puede publicar su reseña verificada (5 estrellas)
    await request(app.getHttpServer())
      .post(`/api/cabins/${cabinId}/reviews`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({
        bookingId,
        rating: 5,
        comment: 'Excelente lugar, muy tranquilo y limpio.',
      })
      .expect(201);

    // Verificar promedio actualizado en el detalle público
    const detailAfterReview = await request(app.getHttpServer())
      .get(`/api/cabins/public/${cabinSlug}`)
      .expect(200);

    expect(detailAfterReview.body.data.ratingAvg).toBe(5);
    expect(detailAfterReview.body.data.ratingCount).toBe(1);
    expect(detailAfterReview.body.data.reviews.length).toBe(1);
  });
});
