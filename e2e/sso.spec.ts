import { expect, test, type Browser, type Page } from '@playwright/test';

/**
 * Covers README acceptance criteria against real Keycloak + Postgres:
 * AC-02 register/activate, AC-03 no permission → hidden + API deny, AC-04 disable → deny,
 * AC-13 non-admin cannot reach admin.
 */

const ADMIN = { username: 'admin@tee.local', password: 'DevOnly-Admin-2026!' };
const STUDENT = { username: 'student@tee.local', password: 'DevOnly-Student-2026!' };
const SHOTS = process.env.E2E_SCREENSHOTS;
const suffix = Date.now().toString(36);
const SERVICE = {
  name: `Demo App ${suffix}`,
  code: `demo-${suffix}`,
  ns: `demo_${suffix}`,
  clientId: `demo-app-${suffix}`,
};

async function login(page: Page, who: { username: string; password: string }, returnTo = '/') {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator('#username').fill(who.username);
  await page.locator('#password').fill(who.password);
  if (SHOTS && who === ADMIN) await page.screenshot({ path: `${SHOTS}/01-keycloak-login.png`, fullPage: true });
  await page.locator('#kc-login').click();
  await page.waitForURL((u) => u.origin === 'http://localhost:3000' && !u.pathname.startsWith('/auth'));
}

async function newSession(browser: Browser, who: typeof ADMIN, returnTo = '/') {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, who, returnTo);
  return { context, page };
}

test.describe.serial('SSO web end-to-end', () => {
  let serviceUrl = '';

  test('landing page shows TEE branding and login', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Нэг бүртгэлээр/ })).toBeVisible();
    await expect(page.getByAltText('The Essential Engineering Education').first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/00-landing.png`, fullPage: true });
  });

  test('admin registers, provisions and activates a service', async ({ browser }) => {
    const { context, page } = await newSession(browser, ADMIN, '/admin');
    await expect(page.getByRole('heading', { name: 'Хянах самбар' })).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/02-admin-dashboard.png`, fullPage: true });

    await page.goto('/admin/services');
    await page.getByRole('button', { name: 'Сервис нэмэх' }).click();
    const dlg = page.getByRole('dialog', { name: 'Сервис бүртгэх' });
    await dlg.getByLabel('Нэр', { exact: true }).fill(SERVICE.name);
    await dlg.getByLabel('Код', { exact: true }).fill(SERVICE.code);
    await dlg.getByLabel('Permission namespace').fill(SERVICE.ns);
    await dlg.getByLabel('Ангилал').fill('demo');
    await dlg.getByLabel('Домэйн').fill('localhost');
    await dlg.getByLabel('Launch URL').fill('http://localhost:4100/');
    await dlg.getByLabel('Client ID').fill(SERVICE.clientId);
    await dlg.getByLabel('Login callback URL (мөр бүрт нэг)').fill('http://localhost:4100/auth/callback');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/03-service-new.png` });
    await dlg.getByRole('button', { name: 'DRAFT-аар бүртгэх' }).click();

    await page.waitForURL(/\/admin\/services\/[0-9a-f-]{36}$/);
    serviceUrl = page.url();
    await expect(page.getByText('DRAFT', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: /Provision/ }).click();
    // Worker provisions the Keycloak client; page auto-refreshes until done.
    await expect(page.getByText('SUCCEEDED').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('PROVISIONED')).toBeVisible();

    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Activate' }).click();
    await expect(page.locator('main').getByText('ACTIVE', { exact: true }).first()).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/04-service-active.png`, fullPage: true });
    await context.close();
  });

  test('student without the permission does not see the service and cannot open admin', async ({ browser }) => {
    const { context, page } = await newSession(browser, STUDENT);
    await expect(page.getByRole('heading', { name: 'Миний сервисүүд' })).toBeVisible();
    await expect(page.getByText(SERVICE.name)).toHaveCount(0);

    const res = await page.request.get('/api/v1/me/services');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.map((s: { code: string }) => s.code)).not.toContain(SERVICE.code);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: /403/ })).toBeVisible();
    const api = await page.request.get('/api/v1/admin/users');
    expect(api.status()).toBe(403);
    await context.close();
  });

  test('granting <ns>.access to the student role shows the service', async ({ browser }) => {
    const admin = await newSession(browser, ADMIN, '/admin/roles');
    const card = admin.page.locator('details', { has: admin.page.getByText('student', { exact: true }) });
    if (!(await card.getAttribute('open'))) await card.locator('summary').click();
    await card.locator(`input[value="${SERVICE.ns}.access"]`).check();
    await card.getByRole('button', { name: 'Хадгалах' }).click();
    await expect(card.getByText('Хадгаллаа.')).toBeVisible();
    await admin.context.close();

    const { context, page } = await newSession(browser, STUDENT);
    await expect(page.getByText(SERVICE.name)).toBeVisible();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/05-portal-student.png`, fullPage: true });
    const link = page.getByRole('link', { name: new RegExp(SERVICE.name) });
    await expect(link).toHaveAttribute('href', 'http://localhost:4100/');
    await context.close();
  });

  test('disabling the service removes it immediately (default deny)', async ({ browser }) => {
    const admin = await newSession(browser, ADMIN, new URL(serviceUrl).pathname);
    admin.page.once('dialog', (d) => d.accept());
    await admin.page.getByRole('button', { name: 'Disable' }).click();
    await expect(admin.page.locator('main').getByText('DISABLED', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await admin.context.close();

    const { context, page } = await newSession(browser, STUDENT);
    await expect(page.getByRole('heading', { name: 'Миний сервисүүд' })).toBeVisible();
    await expect(page.getByText(SERVICE.name)).toHaveCount(0);
    await context.close();
  });

  test('admin registers a user directly; first login forces a password change', async ({ browser }) => {
    const email = `new-${suffix}@tee.local`;
    const admin = await newSession(browser, ADMIN, '/admin/users');
    await admin.page.getByRole('button', { name: 'Хэрэглэгч бүртгэх' }).click();
    const dlg = admin.page.getByRole('dialog', { name: 'Хэрэглэгч бүртгэх' });
    await dlg.getByLabel('Овог нэр').fill('Шинэ Хэрэглэгч');
    await dlg.getByLabel('Имэйл').fill(email);
    await dlg.getByLabel('Түр нууц үг').fill('Temp-Password-2026!');
    await dlg.getByLabel('Нууц үг давтах').fill('Temp-Password-2026!');
    if (SHOTS) await admin.page.screenshot({ path: `${SHOTS}/07-user-create-modal.png` });
    await dlg.getByRole('button', { name: 'Бүртгэх' }).click();
    await admin.page.waitForURL(/\/admin\/users\/[0-9a-f-]{36}$/);
    await expect(admin.page.getByRole('heading', { name: /Шинэ Хэрэглэгч/ })).toBeVisible();
    await expect(admin.page.getByText('ACTIVE', { exact: true }).first()).toBeVisible();
    if (SHOTS) await admin.page.screenshot({ path: `${SHOTS}/08-user-detail.png`, fullPage: true });
    await admin.context.close();

    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/auth/login?returnTo=%2F');
    await page.locator('#username').fill(email);
    await page.locator('#password').fill('Temp-Password-2026!');
    await page.locator('#kc-login').click();
    await page.locator('#password-new').fill('Changed-Password-2026!');
    await page.locator('#password-confirm').fill('Changed-Password-2026!');
    await page.locator('[type=submit]').first().click();
    await page.waitForURL((u) => u.origin === 'http://localhost:3000' && !u.pathname.startsWith('/auth'));
    await expect(page.getByRole('heading', { name: 'Миний сервисүүд' })).toBeVisible();
    await context.close();
  });

  test('audit log records the lifecycle', async ({ browser }) => {
    const { context, page } = await newSession(browser, ADMIN, '/admin/audit?action=service.');
    for (const action of ['service.create', 'service.provision', 'service.activate', 'service.disable']) {
      await expect(page.getByRole('cell', { name: action, exact: true }).first()).toBeVisible();
    }
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/06-audit.png`, fullPage: true });
    await context.close();
  });
});
