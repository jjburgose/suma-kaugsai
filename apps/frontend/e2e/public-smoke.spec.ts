import { expect, test } from '@playwright/test';

const PUBLIC_ROUTES = [
  '/',
  '/ceremonias',
  '/cabanas',
  '/tienda',
  '/tiendas',
  '/taitas',
  '/eventos-culturales',
  '/limpias-espirituales',
  '/memorias',
  '/acerca-de',
  '/contacto',
] as const;

test.describe('Sitio público — Smoke E2E y cumplimiento de privacidad en cliente', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`carga correctamente ${route} sin errores no controlados`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(response, `Sin respuesta HTTP en ${route}`).not.toBeNull();
      expect(response!.status(), `HTTP inválido en ${route}`).toBeLessThan(400);

      await expect(page.locator('header').first()).toBeVisible();
      await expect(page.locator('footer').first()).toBeVisible();
      await expect(page.locator('body')).not.toBeEmpty();

      expect(pageErrors, `Errores JS en ${route}: ${pageErrors.join(' | ')}`).toEqual([]);
    });
  }

  test('no persiste tokens JWT ni datos sensibles de salud en localStorage ni sessionStorage (R-01)', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const forbiddenKeys = await page.evaluate(() => {
      const keys = [...Object.keys(window.localStorage), ...Object.keys(window.sessionStorage)];
      const pattern = /(access.?token|refresh.?token|jwt|tamizaje|health|medical|allerg|diagnos)/i;
      return keys.filter((k) => pattern.test(k));
    });

    expect(forbiddenKeys).toEqual([]);
  });

  test('healthcheck del API responde ok si está disponible', async ({ request }) => {
    const apiUrl = process.env.E2E_API_URL || `${process.env.E2E_BASE_URL || 'http://127.0.0.1:4000'}/api`;
    const healthEndpoint = apiUrl.endsWith('/api') ? `${apiUrl}/health` : `${apiUrl}/api/health`;

    const res = await request.get(healthEndpoint);
    expect(res.ok(), `Healthcheck falló en ${healthEndpoint}: HTTP ${res.status()}`).toBeTruthy();

    const json = (await res.json()) as { data?: { status?: string; database?: string } };
    expect(json?.data?.status).toBe('ok');
    expect(json?.data?.database).toBe('connected');
  });
});
