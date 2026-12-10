import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * External API contract with real tokens:
 * - a registered service gets a client-credentials token and calls /internal/access/check
 * - token audience/type checks (AC-12)
 * Reads Keycloak bootstrap admin creds from .env only to fetch the new client's secret (dev).
 */

const env = Object.fromEntries(
  fs
    .readFileSync(path.join(__dirname, '..', '.env'), 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
);
const KC = 'http://localhost:8080';
const STUDENT_SUB = '6f1c9a52-6b7e-4f0e-9a0b-0d5e8a1b2c03';
const suffix = Date.now().toString(36);
const SVC = { name: `API Svc ${suffix}`, code: `api-${suffix}`, ns: `api_${suffix}`, clientId: `api-svc-${suffix}` };

async function loginAdmin(page: Page, returnTo: string) {
  await page.goto(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.locator('#username').fill('admin@tee.local');
  await page.locator('#password').fill('DevOnly-Admin-2026!');
  await page.locator('#kc-login').click();
  await page.waitForURL((u) => u.origin === 'http://localhost:3000' && !u.pathname.startsWith('/auth'));
}

async function kcAdminToken(request: APIRequestContext) {
  const res = await request.post(`${KC}/realms/master/protocol/openid-connect/token`, {
    form: { grant_type: 'password', client_id: 'admin-cli', username: env.KEYCLOAK_BOOTSTRAP_ADMIN_USERNAME, password: env.KEYCLOAK_BOOTSTRAP_ADMIN_PASSWORD },
  });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).access_token as string;
}

async function clientToken(request: APIRequestContext, clientId: string, secret: string) {
  const res = await request.post(`${KC}/realms/tee/protocol/openid-connect/token`, {
    form: { grant_type: 'client_credentials', client_id: clientId, client_secret: secret },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return (await res.json()).access_token as string;
}

test.describe.serial('Platform API with real tokens', () => {
  let orgId = '';
  let serviceToken = '';

  test('register + provision + activate an ALL_MEMBERS service via the admin UI', async ({ page }) => {
    await loginAdmin(page, '/admin/services');
    await page.getByRole('button', { name: 'Сервис нэмэх' }).click();
    const dlg = page.getByRole('dialog', { name: 'Сервис бүртгэх' });
    await dlg.getByLabel('Нэр', { exact: true }).fill(SVC.name);
    await dlg.getByLabel('Код', { exact: true }).fill(SVC.code);
    await dlg.getByLabel('Permission namespace').fill(SVC.ns);
    await dlg.getByLabel('Домэйн').fill('localhost');
    await dlg.getByLabel('Launch URL').fill('http://localhost:4200/');
    await dlg.getByLabel('Хандалтын горим').selectOption('ALL_MEMBERS');
    await dlg.getByLabel('Client ID').fill(SVC.clientId);
    await dlg.getByLabel('Login callback URL (мөр бүрт нэг)').fill('http://localhost:4200/callback');
    await dlg.getByRole('button', { name: 'DRAFT-аар бүртгэх' }).click();
    await page.waitForURL(/\/admin\/services\/[0-9a-f-]{36}$/);
    await page.getByRole('button', { name: /Provision/ }).click();
    await expect(page.getByText('PROVISIONED')).toBeVisible({ timeout: 30_000 });
    page.once('dialog', (d) => d.accept());
    await page.getByRole('button', { name: 'Activate' }).click();
    await expect(page.locator('main').getByText('ACTIVE', { exact: true }).first()).toBeVisible();

    const me = await page.request.get('/api/v1/me');
    orgId = (await me.json()).organizations[0].id;
    expect(orgId).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('service obtains a client-credentials token (secret read from Keycloak by an operator)', async ({ request }) => {
    const admin = await kcAdminToken(request);
    const auth = { authorization: `Bearer ${admin}` };
    const clients = await (await request.get(`${KC}/admin/realms/tee/clients?clientId=${SVC.clientId}`, { headers: auth })).json();
    expect(clients).toHaveLength(1);
    expect(clients[0].redirectUris).toEqual(['http://localhost:4200/callback']);
    expect(clients[0].directAccessGrantsEnabled).toBe(false);
    const secret = (await (await request.get(`${KC}/admin/realms/tee/clients/${clients[0].id}/client-secret`, { headers: auth })).json()).value;
    serviceToken = await clientToken(request, SVC.clientId, secret);
  });

  test('POST /internal/access/check decisions', async ({ request }) => {
    const check = (data: object) =>
      request.post('/api/v1/internal/access/check', { headers: { authorization: `Bearer ${serviceToken}` }, data });

    expect(await (await check({ subject: STUDENT_SUB, organizationId: orgId })).json()).toEqual({ allowed: true, reason: 'ALLOWED' });
    expect(await (await check({ subject: STUDENT_SUB, organizationId: orgId, permission: `${SVC.ns}.manage` })).json()).toEqual({
      allowed: false,
      reason: 'MISSING_PERMISSION',
    });
    expect(await (await check({ subject: STUDENT_SUB, organizationId: orgId, permission: 'platform.users.manage' })).json()).toEqual({
      allowed: false,
      reason: 'PERMISSION_OUT_OF_NAMESPACE',
    });
    expect(await (await check({ subject: 'no-such-user', organizationId: orgId })).json()).toEqual({ allowed: false, reason: 'USER_NOT_FOUND' });
    expect((await check({ subject: STUDENT_SUB, organizationId: 'not-a-uuid' })).status()).toBe(422);
  });

  test('token validation rejects wrong audience, garbage and service tokens on user endpoints', async ({ request }) => {
    // Provisioner token has no tee-platform-api audience → 401
    const prov = await clientToken(request, 'tee-provisioner', env.KEYCLOAK_ADMIN_CLIENT_SECRET);
    const r1 = await request.post('/api/v1/internal/access/check', { headers: { authorization: `Bearer ${prov}` }, data: {} });
    expect(r1.status()).toBe(401);
    const r2 = await request.get('/api/v1/me', { headers: { authorization: 'Bearer x.y.z' } });
    expect(r2.status()).toBe(401);
    // A service token cannot call user endpoints
    const r3 = await request.get('/api/v1/me', { headers: { authorization: `Bearer ${serviceToken}` } });
    expect(r3.status()).toBe(403);
    // No token at all on the internal endpoint
    const r4 = await request.post('/api/v1/internal/access/check', { data: {} });
    expect(r4.status()).toBe(401);
  });
});
