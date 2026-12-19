import { expect, test } from '@playwright/test';

const CLIENT_EMAIL = process.env.E2E_CLIENT_EMAIL;
const CLIENT_PASSWORD = process.env.E2E_CLIENT_PASSWORD;
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;

test.describe('Autenticación, verificación híbrida de correo y seguridad RBAC', () => {
  test('protege /mi-cuenta y /admin/usuarios redirigiendo a /auth/login sin sesión', async ({
    page,
  }) => {
    await page.goto('/mi-cuenta');
    await expect(page).toHaveURL(/\/auth\/login/);

    await page.goto('/admin/usuarios');
    await expect(page).toHaveURL(/\/auth\/login/);
  });

  test('renderiza formularios de login, registro, recuperación y verificación de correo', async ({
    page,
  }) => {
    await page.goto('/auth/login');
    await expect(page.getByRole('heading', { name: /Iniciar sesión/i })).toBeVisible();
    await expect(page.getByLabel(/Correo electrónico/i)).toBeVisible();
    await expect(page.getByLabel(/Contraseña/i)).toBeVisible();

    await page.goto('/auth/register');
    await expect(page.getByRole('heading', { name: /Crear cuenta en Suma Kaugsai/i })).toBeVisible();

    await page.goto('/auth/forgot-password');
    await expect(page.getByRole('heading', { name: /Recuperar contraseña|Olvid/i })).toBeVisible();

    await page.goto('/auth/verify-email');
    await expect(page.getByRole('heading', { name: /Verifica tu correo/i })).toBeVisible();

    const otpInput = page.locator('#verify-otp');
    await expect(otpInput).toBeVisible();
    await otpInput.fill('12ab34cd56');
    await expect(otpInput).toHaveValue('123456');
  });

  test('rechaza enlace de verificación inválido en /auth/verify-email?token=...', async ({ page }) => {
    await page.goto('/auth/verify-email?token=token_invalido_de_prueba_1234567890');
    await expect(page.getByText(/inválido|expirado/i)).toBeVisible();
  });

  test('flujo Cliente: login, navegación en Mi Cuenta y bloqueo RBAC en /admin/usuarios', async ({
    page,
  }) => {
    test.skip(
      !CLIENT_EMAIL || !CLIENT_PASSWORD,
      'Define E2E_CLIENT_EMAIL y E2E_CLIENT_PASSWORD para ejecutar el flujo de Cliente.',
    );

    await page.goto('/auth/login');
    await page.getByLabel(/Correo electrónico/i).fill(CLIENT_EMAIL!);
    await page.getByLabel(/Contraseña/i).fill(CLIENT_PASSWORD!);
    await page.getByRole('button', { name: /Ingresar/i }).click();

    await expect(page).toHaveURL(/\/mi-cuenta|\/auth\/verify-email/);

    // El Access Token nunca debe quedar en localStorage
    const storedTokens = await page.evaluate(() =>
      Object.keys(window.localStorage).filter((k) => /token|jwt|auth/i.test(k)),
    );
    expect(storedTokens).toEqual([]);

    // Un Cliente estándar no puede administrar usuarios
    await page.goto('/admin/usuarios');
    await expect(
      page.getByText(/no tienes permisos|acceso restringido|iniciar sesión/i),
    ).toBeVisible();
  });

  test('flujo SuperAdmin: acceso al panel y pestaña Correo y Verificación en Configuración', async ({
    page,
  }) => {
    test.skip(
      !ADMIN_EMAIL || !ADMIN_PASSWORD,
      'Define E2E_ADMIN_EMAIL y E2E_ADMIN_PASSWORD para ejecutar el flujo de SuperAdmin.',
    );

    await page.goto('/auth/login');
    await page.getByLabel(/Correo electrónico/i).fill(ADMIN_EMAIL!);
    await page.getByLabel(/Contraseña/i).fill(ADMIN_PASSWORD!);
    await page.getByRole('button', { name: /Ingresar/i }).click();

    await expect(page).toHaveURL(/\/admin/);
    await page.goto('/admin/configuracion?tab=email');
    await expect(page.getByText(/Estado del Transporte de Correo \(SMTP\)/i)).toBeVisible();
    await expect(page.getByText(/Política de Verificación de Correo por Tipo de Usuario/i)).toBeVisible();
  });
});
