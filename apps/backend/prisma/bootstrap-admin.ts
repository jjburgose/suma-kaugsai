import 'dotenv/config';
import { hash } from '@node-rs/argon2';
import { PrismaClient } from '@prisma/client';
import { ROLE_CODES } from '@suma-kaugsai/shared-types';
import { passwordPolicySchema } from '@suma-kaugsai/shared-validation';

const prisma = new PrismaClient();

/**
 * Procedimiento seguro para crear el Superadministrador inicial.
 * Lee credenciales únicamente desde variables de entorno (nunca hardcodeadas).
 */
async function bootstrapSuperAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const firstName = process.env.BOOTSTRAP_ADMIN_FIRST_NAME?.trim() || 'Administrador';
  const lastName = process.env.BOOTSTRAP_ADMIN_LAST_NAME?.trim() || 'Suma Kaugsai';

  if (!email || !password) {
    throw new Error(
      'Debes definir BOOTSTRAP_ADMIN_EMAIL y BOOTSTRAP_ADMIN_PASSWORD en el entorno antes de ejecutar este script.',
    );
  }

  const passwordCheck = passwordPolicySchema.safeParse(password);
  if (!passwordCheck.success) {
    throw new Error(
      `La contraseña del Superadministrador no cumple la política de seguridad: ${passwordCheck.error.issues
        .map((i) => i.message)
        .join(', ')}`,
    );
  }

  const superAdminRole = await prisma.role.findUnique({
    where: { code: ROLE_CODES.SUPER_ADMIN },
  });

  if (!superAdminRole) {
    throw new Error('El rol SUPER_ADMIN no existe. Ejecuta primero `pnpm db:seed`.');
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`El usuario ${email} ya existe. Verificando asignación de rol SUPER_ADMIN...`);
    await prisma.userRole.upsert({
      where: {
        userId_roleId: { userId: existing.id, roleId: superAdminRole.id },
      },
      update: {},
      create: {
        userId: existing.id,
        roleId: superAdminRole.id,
      },
    });
    console.log('Rol SUPER_ADMIN verificado correctamente.');
    return;
  }

  const passwordHash = await hash(password, {
    algorithm: 2, // Argon2id
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await prisma.user.create({
    data: {
      email,
      passwordHash,
      isActive: true,
      emailVerified: true,
      profile: {
        create: {
          firstName,
          lastName,
        },
      },
      userRoles: {
        create: {
          roleId: superAdminRole.id,
        },
      },
    },
  });

  console.log(`Superadministrador inicial creado exitosamente para ${email}.`);
}

bootstrapSuperAdmin()
  .catch((error) => {
    console.error('Error en bootstrap de Superadministrador:', error.message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
