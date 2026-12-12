import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from './password.service';

function extractCookie(setCookieHeader: string[] | string | undefined, name: string): string | null {
  if (!setCookieHeader) return null;
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader];
  const match = list.find((c) => c.startsWith(`${name}=`));
  return match ? match.split(';')[0] : null;
}

describe('Fase 3 — Auth, Refresh Rotation y RBAC 403 (Integración real con MariaDB)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  const suffix = Date.now().toString(36);
  const participantEmail = `test.part.${suffix}@sumakaugsai.test`;
  const adminEmail = `test.admin.${suffix}@sumakaugsai.test`;
  const superAdminEmail = `test.super.${suffix}@sumakaugsai.test`;
  const managedUserEmail = `test.managed.${suffix}@sumakaugsai.test`;
  const customRoleCode = `TEST_ROLE_${suffix.toUpperCase()}`;
  const strongPassword = 'VivirBonito2026!Secure';

  const createdUserEmails = [
    participantEmail,
    adminEmail,
    superAdminEmail,
    managedUserEmail,
  ];

  let participantToken = '';
  let participantCookie = '';
  let adminToken = '';
  let superAdminToken = '';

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

    // Crear usuarios de prueba ADMIN y SUPER_ADMIN directamente en BD
    const [adminRole, superAdminRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
    ]);

    const passwordHash = await passwordService.hash(strongPassword);

    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        isActive: true,
        emailVerified: true,
        profile: { create: { firstName: 'Admin', lastName: 'Prueba' } },
        userRoles: { create: { roleId: adminRole.id } },
      },
    });

    await prisma.user.create({
      data: {
        email: superAdminEmail,
        passwordHash,
        isActive: true,
        emailVerified: true,
        profile: { create: { firstName: 'Super', lastName: 'Prueba' } },
        userRoles: { create: { roleId: superAdminRole.id } },
      },
    });
  }, 30000);

  afterAll(async () => {
    if (prisma) {
      const testUsers = await prisma.user.findMany({
        where: { email: { in: createdUserEmails } },
        select: { id: true },
      });
      const testUserIds = testUsers.map((u) => u.id);

      if (testUserIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.notification.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.consent.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.refreshToken.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.passwordResetToken.deleteMany({ where: { userId: { in: testUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: testUserIds } } });
      }

      await prisma.role.deleteMany({ where: { code: customRoleCode } });
    }
    if (app) {
      await app.close();
    }
  }, 30000);

  it('registra un participante con Argon2id, consentimiento Ley 1581 y cookie HttpOnly', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: participantEmail,
        password: strongPassword,
        firstName: 'Camila',
        lastName: 'Andina',
        phone: '+573001112233',
        acceptedTerms: true,
        marketingConsent: false,
      })
      .expect(201);

    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.email).toBe(participantEmail);
    expect(res.body.data.user.roles.map((r: { code: string }) => r.code)).toContain(
      ROLE_CODES.PARTICIPANT,
    );

    const cookie = extractCookie(res.headers['set-cookie'], 'sk_refresh_token');
    expect(cookie).toBeTruthy();

    participantToken = res.body.data.accessToken;
    participantCookie = cookie!;

    // Verificar hash Argon2id y consentimiento en MariaDB
    const dbUser = await prisma.user.findUniqueOrThrow({
      where: { email: participantEmail },
      include: { consents: true },
    });
    expect(dbUser.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(dbUser.consents.some((c) => c.type === 'terminos_y_privacidad' && c.accepted)).toBe(
      true,
    );

    // Registro duplicado -> 409
    const dupRes = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: participantEmail,
        password: strongPassword,
        firstName: 'Camila',
        lastName: 'Andina',
        acceptedTerms: true,
      })
      .expect(409);

    expect(dupRes.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });

  it('rechaza acceso sin JWT con 401 y permite /api/auth/me con token válido', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/users').expect(401);

    const meRes = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${participantToken}`)
      .expect(200);

    expect(meRes.body.data.email).toBe(participantEmail);
    expect(meRes.body.data.passwordHash).toBeUndefined();
  });

  it('bloquea con 403 Forbidden al PARTICIPANT en rutas administrativas y registra auditoría', async () => {
    const usersRes = await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${participantToken}`)
      .expect(403);
    expect(usersRes.body.error.code).toBe('FORBIDDEN_PERMISSION');

    await request(app.getHttpServer())
      .get('/api/roles')
      .set('Authorization', `Bearer ${participantToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${participantToken}`)
      .expect(403);

    const participantDb = await prisma.user.findUniqueOrThrow({
      where: { email: participantEmail },
      select: { id: true },
    });

    const deniedLogs = await prisma.auditLog.count({
      where: {
        userId: participantDb.id,
        module: 'rbac',
        action: 'PERMISSION_DENIED',
        outcome: 'denied',
      },
    });
    expect(deniedLogs).toBeGreaterThanOrEqual(3);
  });

  it('rota Refresh Token y revoca toda la familia al detectar reutilización de token revocado', async () => {
    const firstCookie = participantCookie;

    // 1. Primera rotación exitosa
    const refresh1 = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', firstCookie)
      .expect(200);

    const secondCookie = extractCookie(refresh1.headers['set-cookie'], 'sk_refresh_token');
    expect(secondCookie).toBeTruthy();
    expect(secondCookie).not.toBe(firstCookie);

    // 2. Reutilización del primer token ya revocado -> 401 TOKEN_REUSE_DETECTED
    const reuseRes = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', firstCookie)
      .expect(401);
    expect(reuseRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // 3. El segundo token de la misma familia ahora también debe estar revocado
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', secondCookie!)
      .expect(401);
  });

  it('verifica alcance granular de ADMIN (permite users:read, bloquea 403 en users:create y roles:manage)', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: adminEmail, password: strongPassword })
      .expect(200);

    adminToken = loginRes.body.data.accessToken;

    // ADMIN tiene users:read y dashboard:admin_read
    await request(app.getHttpServer())
      .get('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/dashboard/summary')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // ADMIN NO tiene users:create ni roles:manage -> 403 Forbidden
    const createUserForbidden = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: managedUserEmail,
        password: strongPassword,
        firstName: 'Bloqueado',
        lastName: 'Admin',
        roleIds: [],
      })
      .expect(403);
    expect(createUserForbidden.body.error.code).toBe('FORBIDDEN_PERMISSION');

    await request(app.getHttpServer())
      .post('/api/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: customRoleCode,
        name: 'Rol Prohibido',
        permissionIds: [],
      })
      .expect(403);
  });

  it('permite a SUPER_ADMIN el CRUD completo de usuarios y roles personalizados + logout real', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: superAdminEmail, password: strongPassword })
      .expect(200);

    superAdminToken = loginRes.body.data.accessToken;
    const superCookie = extractCookie(loginRes.headers['set-cookie'], 'sk_refresh_token')!;

    // Listar roles y permisos
    const rolesRes = await request(app.getHttpServer())
      .get('/api/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const participantRole = rolesRes.body.data.find(
      (r: { code: string }) => r.code === ROLE_CODES.PARTICIPANT,
    );
    expect(participantRole).toBeDefined();

    // Proteger rol de sistema contra borrado
    await request(app.getHttpServer())
      .delete(`/api/roles/${participantRole.id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(409);

    // Crear rol personalizado, actualizar permisos y eliminar
    const permsRes = await request(app.getHttpServer())
      .get('/api/permissions')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);
    const firstPermId = permsRes.body.data[0].id as string;

    const createdRole = await request(app.getHttpServer())
      .post('/api/roles')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        code: customRoleCode,
        name: 'Rol Integración Fase 3',
        description: 'Rol temporal de prueba automatizada',
        permissionIds: [firstPermId],
      })
      .expect(201);

    const roleId = createdRole.body.data.id as string;

    await request(app.getHttpServer())
      .patch(`/api/roles/${roleId}/permissions`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ permissionIds: [] })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/roles/${roleId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    // Crear usuario administrativo, actualizar y eliminar lógicamente
    const createdUser = await request(app.getHttpServer())
      .post('/api/users')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        email: managedUserEmail,
        password: strongPassword,
        firstName: 'Mateo',
        lastName: 'Selva',
        isActive: true,
        roleIds: [participantRole.id],
      })
      .expect(201);

    const managedUserId = createdUser.body.data.id as string;

    const updatedUser = await request(app.getHttpServer())
      .patch(`/api/users/${managedUserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ firstName: 'Mateo Editado', isActive: false })
      .expect(200);
    expect(updatedUser.body.data.isActive).toBe(false);

    await request(app.getHttpServer())
      .delete(`/api/users/${managedUserId}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .expect(200);

    // Logout revoca el refresh token
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .set('Cookie', superCookie)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', superCookie)
      .expect(401);
  });

  it('bloquea temporalmente una cuenta tras 5 intentos fallidos de login (423 ACCOUNT_LOCKED)', async () => {
    for (let i = 0; i < 4; i++) {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: participantEmail, password: 'WrongPassword123!' })
        .expect(401);
    }

    const fifthRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: participantEmail, password: 'WrongPassword123!' })
      .expect(423);
    expect(fifthRes.body.error.code).toBe('ACCOUNT_LOCKED');

    // Incluso con la contraseña correcta sigue bloqueada temporalmente
    const lockedRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: participantEmail, password: strongPassword })
      .expect(423);
    expect(lockedRes.body.error.code).toBe('ACCOUNT_LOCKED');
  });
});
