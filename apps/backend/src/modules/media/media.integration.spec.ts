import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import cookieParser from 'cookie-parser';
import * as fs from 'fs/promises';
import * as path from 'path';
import request from 'supertest';
import { AppModule } from '../../app.module';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';

// PNG válido mínimo (1x1 px) con magic bytes reales 89 50 4E 47 0D 0A 1A 0A
const VALID_PNG_BUFFER = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

describe('MediaModule — Carga segura de imágenes, magic bytes y RBAC', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let passwordService: PasswordService;

  const suffix = Date.now().toString(36);
  const strongPassword = 'VivirBonito2026!Secure';
  const adminEmail = `media.admin.${suffix}@sumakaugsai.test`;
  const partEmail = `media.part.${suffix}@sumakaugsai.test`;

  let adminToken = '';
  let partToken = '';
  const uploadedFilesToClean: string[] = [];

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

    const [superRole, partRole] = await Promise.all([
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.SUPER_ADMIN } }),
      prisma.role.findUniqueOrThrow({ where: { code: ROLE_CODES.PARTICIPANT } }),
    ]);

    const passwordHash = await passwordService.hash(strongPassword);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        isActive: true,
        emailVerified: true,
        profile: { create: { firstName: 'Media', lastName: 'Admin' } },
        userRoles: { create: { roleId: superRole.id } },
      },
    });
    await prisma.user.create({
      data: {
        email: partEmail,
        passwordHash,
        isActive: true,
        emailVerified: true,
        profile: { create: { firstName: 'Media', lastName: 'Part' } },
        userRoles: { create: { roleId: partRole.id } },
      },
    });

    const aRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: adminEmail, password: strongPassword })
      .expect(200);
    adminToken = aRes.body.data.accessToken;

    const pRes = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: partEmail, password: strongPassword })
      .expect(200);
    partToken = pRes.body.data.accessToken;
  }, 30000);

  afterAll(async () => {
    for (const filePath of uploadedFilesToClean) {
      await fs.unlink(filePath).catch(() => undefined);
    }
    if (prisma) {
      const users = await prisma.user.findMany({
        where: { email: { in: [adminEmail, partEmail] } },
        select: { id: true },
      });
      const ids = users.map((u) => u.id);
      if (ids.length > 0) {
        await prisma.auditLog.deleteMany({ where: { userId: { in: ids } } });
        await prisma.refreshToken.deleteMany({ where: { userId: { in: ids } } });
        await prisma.user.deleteMany({ where: { id: { in: ids } } });
      }
    }
    if (app) await app.close();
  }, 30000);

  it('sube un PNG válido para productos, lo sirve con nosniff/CORP y permite actualizar avatar propio', async () => {
    // 1. Admin sube imagen de producto
    const uploadRes = await request(app.getHttpServer())
      .post('/api/media/upload?category=products')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', VALID_PNG_BUFFER, { filename: 'mochila.png', contentType: 'image/png' })
      .expect(201);

    const { url, filename, mimeType } = uploadRes.body.data;
    expect(mimeType).toBe('image/png');
    expect(url).toBe(`/api/media/public/products/${filename}`);
    uploadedFilesToClean.push(path.resolve('./storage/public/products', filename));

    // Servir imagen pública con cabeceras seguras
    const serveRes = await request(app.getHttpServer()).get(url).expect(200);
    expect(serveRes.headers['content-type']).toContain('image/png');
    expect(serveRes.headers['x-content-type-options']).toBe('nosniff');
    expect(serveRes.headers['cross-origin-resource-policy']).toBe('cross-origin');

    // 2. Participante sube su propio avatar y actualiza /api/auth/me/profile
    const avatarRes = await request(app.getHttpServer())
      .post('/api/media/upload?category=avatars')
      .set('Authorization', `Bearer ${partToken}`)
      .attach('file', VALID_PNG_BUFFER, { filename: 'foto.png', contentType: 'image/png' })
      .expect(201);
    uploadedFilesToClean.push(
      path.resolve('./storage/public/avatars', avatarRes.body.data.filename),
    );

    const profileRes = await request(app.getHttpServer())
      .patch('/api/auth/me/profile')
      .set('Authorization', `Bearer ${partToken}`)
      .send({
        firstName: 'Media',
        lastName: 'Part',
        preferredChannel: 'email',
        avatarUrl: avatarRes.body.data.url,
      })
      .expect(200);
    expect(profileRes.body.data.profile.avatarUrl).toBe(avatarRes.body.data.url);
  });

  it('rechaza archivos maliciosos disfrazados de PNG (magic bytes inválidos) y bloquea 403 a PARTICIPANT en products', async () => {
    const fakeScript = Buffer.from('<script>alert("xss")</script><html></html>', 'utf8');

    const badRes = await request(app.getHttpServer())
      .post('/api/media/upload?category=products')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', fakeScript, { filename: 'evil.png', contentType: 'image/png' })
      .expect(400);
    expect(badRes.body.error.code).toBe('INVALID_IMAGE_FILE');

    // PARTICIPANT no puede subir a products -> 403
    await request(app.getHttpServer())
      .post('/api/media/upload?category=products')
      .set('Authorization', `Bearer ${partToken}`)
      .attach('file', VALID_PNG_BUFFER, { filename: 'hack.png', contentType: 'image/png' })
      .expect(403);

    // Path traversal bloqueado
    await request(app.getHttpServer())
      .get('/api/media/public/products/not-a-uuid.png')
      .expect(400);
  });
});
