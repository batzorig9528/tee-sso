import 'server-only';
import { Op, UniqueConstraintError, type Transaction } from 'sequelize';
import { z } from 'zod';
import type { OperationDto, PortalServiceDto, ServiceDto, ServiceStatus } from '@/shared/contracts';
import { ClientType, IntegrationType, ServiceAccessMode } from '@/shared/contracts';
import { assertTransition, checkServiceDomain, checkServiceUrl, InvalidTransitionError, type UrlPolicy } from '@/shared/policy';
import { getDb, type IntegrationJob, type Service } from '@/server/db';
import { env } from '@/server/env';
import { conflict, DomainError, invalid, notFound } from '@/server/errors';
import { audit } from './audit';
import { enqueue } from './outbox';
import { assertGlobal, type Actor } from './permissions';

const urlPolicy = (): UrlPolicy => ({
  domainAllowlist: env.SERVICE_DOMAIN_ALLOWLIST,
  allowInsecureLocalhost: env.ALLOW_INSECURE_LOCALHOST_REDIRECTS,
});

const permissionCode = z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);

export const serviceInputSchema = z.object({
  code: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/, 'lowercase letters, digits and dashes'),
  permissionNamespace: z
    .string()
    .regex(/^[a-z][a-z0-9_]{1,31}$/, 'lowercase letters, digits and underscores')
    .refine((v) => v !== 'platform', 'reserved namespace'),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).nullish(),
  domain: z.string().trim().toLowerCase(),
  launchUrl: z.string().trim(),
  iconKey: z.string().regex(/^[a-z0-9-]{1,64}$/).nullish(),
  category: z.string().trim().max(64).nullish(),
  sortOrder: z.coerce.number().int().min(0).max(10_000).default(100),
  accessMode: z.enum(ServiceAccessMode).default('RESTRICTED'),
  integrationType: z.enum(IntegrationType).default('NONE'),
  client: z.object({
    clientId: z.string().regex(/^[a-z][a-z0-9-]{1,127}$/),
    type: z.enum(ClientType),
    redirectUris: z.array(z.string().trim()).min(1).max(10),
    postLogoutRedirectUris: z.array(z.string().trim()).max(10).default([]),
  }),
  /** Extra permissions in the service namespace; `<ns>.access` is always created. */
  permissions: z.array(z.object({ code: permissionCode, description: z.string().max(500).nullish() })).default([]),
});
export type ServiceInput = z.input<typeof serviceInputSchema>;

export const serviceUpdateSchema = serviceInputSchema
  .pick({ name: true, description: true, launchUrl: true, iconKey: true, category: true, sortOrder: true, accessMode: true })
  .partial()
  .extend({
    redirectUris: z.array(z.string().trim()).min(1).max(10).optional(),
    postLogoutRedirectUris: z.array(z.string().trim()).max(10).optional(),
  });
export type ServiceUpdate = z.input<typeof serviceUpdateSchema>;

const RESERVED_CLIENT_IDS = new Set(['tee-web', 'tee-provisioner', 'tee-platform-api', 'admin-cli', 'account', 'account-console', 'broker', 'realm-management', 'security-admin-console']);

function validateUrls(domain: string, launchUrl: string | undefined, redirects: string[], postLogout: string[]) {
  const policy = urlPolicy();
  const errors: string[] = [];
  if (launchUrl !== undefined) {
    const r = checkServiceUrl(launchUrl, domain, policy);
    if (!r.ok) errors.push(`launchUrl: ${r.reason}`);
  }
  for (const u of redirects) {
    const r = checkServiceUrl(u, domain, policy);
    if (!r.ok) errors.push(`redirectUri ${u}: ${r.reason}`);
  }
  for (const u of postLogout) {
    const r = checkServiceUrl(u, domain, policy);
    if (!r.ok) errors.push(`postLogoutRedirectUri ${u}: ${r.reason}`);
  }
  if (errors.length) throw invalid('Invalid service URLs', errors);
}

const serviceIncludes = () => {
  const { models } = getDb();
  return [
    { model: models.ServiceClient, as: 'clients', include: [{ model: models.ServiceRedirectUri, as: 'redirectUris' }] },
    { model: models.Permission, as: 'permissions' },
  ];
};

export function toServiceDto(s: Service): ServiceDto {
  return {
    id: s.id,
    code: s.code,
    permissionNamespace: s.permissionNamespace,
    name: s.name,
    description: s.description,
    domain: s.domain,
    launchUrl: s.launchUrl,
    iconKey: s.iconKey,
    category: s.category,
    sortOrder: s.sortOrder,
    protocol: s.protocol,
    accessMode: s.accessMode,
    status: s.status,
    integrationType: s.integrationType,
    clients: (s.clients ?? []).map((c) => ({
      id: c.id,
      clientId: c.clientId,
      providerClientId: c.providerClientId,
      type: c.type,
      status: c.status,
      hasSecret: Boolean(c.secretRef),
      redirectUris: (c.redirectUris ?? []).map((r) => ({ uri: r.uri, kind: r.kind })),
    })),
    permissions: (s.permissions ?? []).map((p) => p.code).sort(),
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export const toOperationDto = (j: IntegrationJob): OperationDto => ({
  id: j.id,
  type: j.type,
  state: j.state,
  serviceId: j.serviceId,
  attemptCount: j.attemptCount,
  lastError: j.lastError,
  createdAt: j.createdAt.toISOString(),
  updatedAt: j.updatedAt.toISOString(),
});

export async function listServices(actor: Actor, params: { status?: ServiceStatus; includeArchived?: boolean } = {}) {
  assertGlobal(actor, 'platform.services.read');
  const where = params.status
    ? { status: params.status }
    : params.includeArchived
      ? {}
      : { status: { [Op.ne]: 'ARCHIVED' } };
  const rows = await getDb().models.Service.findAll({ where, include: serviceIncludes(), order: [['sortOrder', 'ASC'], ['name', 'ASC']] });
  return rows.map(toServiceDto);
}

export async function getService(actor: Actor, id: string) {
  assertGlobal(actor, 'platform.services.read');
  const s = await getDb().models.Service.findByPk(id, { include: serviceIncludes() });
  if (!s) throw notFound('Service');
  return toServiceDto(s);
}

export async function listOperations(actor: Actor, serviceId: string, limit = 20): Promise<OperationDto[]> {
  assertGlobal(actor, 'platform.services.read');
  const jobs = await getDb().models.IntegrationJob.findAll({ where: { serviceId }, order: [['createdAt', 'DESC']], limit });
  return jobs.map(toOperationDto);
}

export async function getOperation(actor: Actor, id: string): Promise<OperationDto> {
  assertGlobal(actor, 'platform.services.read');
  const job = await getDb().models.IntegrationJob.findByPk(id);
  if (!job) throw notFound('Operation');
  return toOperationDto(job);
}

/** Register a DRAFT service with its first OIDC client and namespace permissions. */
export async function createService(actor: Actor, raw: unknown) {
  assertGlobal(actor, 'platform.services.create');
  const parsed = serviceInputSchema.safeParse(raw);
  if (!parsed.success) throw invalid('Invalid service', z.flattenError(parsed.error).fieldErrors);
  const input = parsed.data;

  const domainCheck = checkServiceDomain(input.domain, urlPolicy());
  if (!domainCheck.ok) throw invalid(`domain: ${domainCheck.reason}`);
  validateUrls(input.domain, input.launchUrl, input.client.redirectUris, input.client.postLogoutRedirectUris);
  if (RESERVED_CLIENT_IDS.has(input.client.clientId)) throw invalid('This clientId is reserved');
  const ns = input.permissionNamespace;
  for (const p of input.permissions) {
    if (!p.code.startsWith(`${ns}.`)) throw invalid(`Permission ${p.code} must be in namespace "${ns}."`);
  }

  const { sequelize, models } = getDb();
  try {
    const service = await sequelize.transaction(async (transaction) => {
      const service = await models.Service.create(
        {
          code: input.code,
          permissionNamespace: ns,
          name: input.name,
          description: input.description ?? null,
          domain: input.domain,
          launchUrl: input.launchUrl,
          iconKey: input.iconKey ?? null,
          category: input.category ?? null,
          sortOrder: input.sortOrder,
          accessMode: input.accessMode,
          integrationType: input.integrationType,
          createdBy: actor.userId,
        },
        { transaction },
      );
      const client = await models.ServiceClient.create(
        { serviceId: service.id, clientId: input.client.clientId, type: input.client.type, providerClientId: null, secretRef: null },
        { transaction },
      );
      await replaceRedirectUris(client.id, input.client.redirectUris, input.client.postLogoutRedirectUris, transaction);
      const perms = [{ code: `${ns}.access`, description: `${input.name} ашиглах` }, ...input.permissions];
      for (const p of perms) {
        const [perm] = await models.Permission.findOrCreate({
          where: { code: p.code },
          defaults: { code: p.code, description: p.description ?? null, serviceId: service.id },
          transaction,
        });
        if (perm.serviceId && perm.serviceId !== service.id) throw conflict(`Permission ${p.code} belongs to another service`);
      }
      await audit({ actorId: actor.userId, action: 'service.create', targetType: 'service', targetId: service.id, result: 'SUCCESS', metadata: { code: service.code }, requestId: actor.requestId }, transaction);
      return service;
    });
    return getService(actor, service.id);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw conflict('Service code, namespace or clientId already exists');
    throw err;
  }
}

async function replaceRedirectUris(serviceClientId: string, login: string[], postLogout: string[], transaction: Transaction) {
  const { models } = getDb();
  await models.ServiceRedirectUri.destroy({ where: { serviceClientId }, transaction });
  const rows = [
    ...[...new Set(login)].map((uri) => ({ serviceClientId, uri, kind: 'LOGIN' as const })),
    ...[...new Set(postLogout)].map((uri) => ({ serviceClientId, uri, kind: 'POST_LOGOUT' as const })),
  ];
  if (rows.length) await models.ServiceRedirectUri.bulkCreate(rows, { transaction });
}

/** Edit metadata/redirects. Redirect changes on an ACTIVE service are re-provisioned to Keycloak. */
export async function updateService(actor: Actor, id: string, raw: unknown) {
  assertGlobal(actor, 'platform.services.manage');
  const parsed = serviceUpdateSchema.safeParse(raw);
  if (!parsed.success) throw invalid('Invalid service update', z.flattenError(parsed.error).fieldErrors);
  const input = parsed.data;
  const { sequelize, models } = getDb();
  const service = await models.Service.findByPk(id, { include: serviceIncludes() });
  if (!service) throw notFound('Service');
  if (service.status === 'ARCHIVED' || service.status === 'PROVISIONING' || service.status === 'DISABLING') {
    throw conflict(`Service cannot be edited while ${service.status}`);
  }
  const client = service.clients?.[0];
  const currentLogin = client?.redirectUris?.filter((r) => r.kind === 'LOGIN').map((r) => r.uri) ?? [];
  const currentLogout = client?.redirectUris?.filter((r) => r.kind === 'POST_LOGOUT').map((r) => r.uri) ?? [];
  validateUrls(service.domain, input.launchUrl, input.redirectUris ?? [], input.postLogoutRedirectUris ?? []);

  const redirectsChanged = Boolean(client) && (input.redirectUris !== undefined || input.postLogoutRedirectUris !== undefined);
  await sequelize.transaction(async (transaction) => {
    await service.update(
      {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description ?? null } : {}),
        ...(input.launchUrl !== undefined ? { launchUrl: input.launchUrl } : {}),
        ...(input.iconKey !== undefined ? { iconKey: input.iconKey ?? null } : {}),
        ...(input.category !== undefined ? { category: input.category ?? null } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.accessMode !== undefined ? { accessMode: input.accessMode } : {}),
      },
      { transaction },
    );
    if (client && redirectsChanged) {
      await replaceRedirectUris(client.id, input.redirectUris ?? currentLogin, input.postLogoutRedirectUris ?? currentLogout, transaction);
      if (service.status === 'ACTIVE' && client.providerClientId) {
        // Push the new exact redirect list to Keycloak without changing lifecycle state.
        const job = await models.IntegrationJob.create(
          { type: 'SERVICE_PROVISION', serviceId: service.id, serviceClientId: null, lastError: null, idempotencyKey: null, requestedBy: actor.userId },
          { transaction },
        );
        await enqueue(transaction, 'service.provision.requested', { type: 'service', id: service.id }, { jobId: job.id, serviceId: service.id, keepState: true });
      }
    }
    await audit({ actorId: actor.userId, action: 'service.update', targetType: 'service', targetId: id, result: 'SUCCESS', metadata: { fields: Object.keys(input) }, requestId: actor.requestId }, transaction);
  });
  return getService(actor, id);
}

async function transition(
  actor: Actor,
  id: string,
  to: ServiceStatus,
  opts: { action: string; job?: 'SERVICE_PROVISION' | 'SERVICE_DISABLE'; event?: 'service.provision.requested' | 'service.disable.requested'; publicEvent?: 'service.activated.v1' | 'service.disabled.v1'; idempotencyKey?: string | null; guard?: (s: Service) => void },
) {
  const { sequelize, models } = getDb();
  if (opts.idempotencyKey) {
    const prior = await models.IntegrationJob.findOne({ where: { idempotencyKey: opts.idempotencyKey } });
    if (prior) return { service: await getService(actor, id), operation: toOperationDto(prior) };
  }
  let operation: OperationDto | null = null;
  try {
    await sequelize.transaction(async (transaction) => {
      // Lock only the service row (FOR UPDATE OF "Service"); outer-joined children cannot be locked.
      const service = await models.Service.findByPk(id, {
        include: serviceIncludes(),
        transaction,
        lock: { level: transaction.LOCK.UPDATE, of: models.Service },
      });
      if (!service) throw notFound('Service');
      assertTransition(service.status, to);
      opts.guard?.(service);
      const from = service.status;
      await service.update({ status: to }, { transaction });
      if (opts.job && opts.event) {
        const job = await models.IntegrationJob.create(
          { type: opts.job, serviceId: id, serviceClientId: null, lastError: null, idempotencyKey: opts.idempotencyKey ?? null, requestedBy: actor.userId },
          { transaction },
        );
        await enqueue(transaction, opts.event, { type: 'service', id }, { jobId: job.id, serviceId: id });
        operation = toOperationDto(job);
      }
      if (opts.publicEvent) await enqueue(transaction, opts.publicEvent, { type: 'service', id }, { serviceCode: service.code });
      await audit({ actorId: actor.userId, action: opts.action, targetType: 'service', targetId: id, result: 'SUCCESS', metadata: { from, to }, requestId: actor.requestId }, transaction);
    });
  } catch (err) {
    if (err instanceof InvalidTransitionError) throw new DomainError(409, 'INVALID_TRANSITION', err.message);
    throw err;
  }
  return { service: await getService(actor, id), operation };
}

/** DRAFT/ERROR/DISABLED → PROVISIONING; the worker creates/updates the Keycloak client(s). */
export function provisionService(actor: Actor, id: string, idempotencyKey?: string | null) {
  assertGlobal(actor, 'platform.services.manage');
  return transition(actor, id, 'PROVISIONING', { action: 'service.provision', job: 'SERVICE_PROVISION', event: 'service.provision.requested', idempotencyKey });
}

/** PROVISIONING → ACTIVE once every client is provisioned (verified) in the IdP. */
export function activateService(actor: Actor, id: string) {
  assertGlobal(actor, 'platform.services.manage');
  return transition(actor, id, 'ACTIVE', {
    action: 'service.activate',
    publicEvent: 'service.activated.v1',
    guard: (s) => {
      const clients = s.clients ?? [];
      if (!clients.length || clients.some((c) => c.status !== 'PROVISIONED' || !c.providerClientId)) {
        throw new DomainError(409, 'NOT_PROVISIONED', 'All clients must be provisioned before activation');
      }
    },
  });
}

/** ACTIVE → DISABLING: platform access is denied immediately; the worker disables the IdP client. */
export function disableService(actor: Actor, id: string, idempotencyKey?: string | null) {
  assertGlobal(actor, 'platform.services.manage');
  return transition(actor, id, 'DISABLING', { action: 'service.disable', job: 'SERVICE_DISABLE', event: 'service.disable.requested', publicEvent: 'service.disabled.v1', idempotencyKey });
}

/** DISABLED → ARCHIVED: hidden everywhere; data and audit history retained. */
export function archiveService(actor: Actor, id: string) {
  assertGlobal(actor, 'platform.services.manage');
  return transition(actor, id, 'ARCHIVED', { action: 'service.archive' });
}

export async function rotateClientSecret(actor: Actor, serviceClientId: string) {
  assertGlobal(actor, 'platform.services.rotate_secret');
  const { sequelize, models } = getDb();
  const client = await models.ServiceClient.findByPk(serviceClientId, { include: [{ model: models.Service, as: 'service' }] });
  if (!client) throw notFound('Service client');
  if (client.type !== 'CONFIDENTIAL') throw invalid('Public clients have no secret');
  if (!client.providerClientId) throw conflict('Client is not provisioned');
  const job = await sequelize.transaction(async (transaction) => {
    const job = await models.IntegrationJob.create(
      { type: 'CLIENT_ROTATE_SECRET', serviceId: client.serviceId, serviceClientId: client.id, lastError: null, idempotencyKey: null, requestedBy: actor.userId },
      { transaction },
    );
    await enqueue(transaction, 'client.rotate_secret.requested', { type: 'service_client', id: client.id }, { jobId: job.id, serviceClientId: client.id });
    await audit({ actorId: actor.userId, action: 'service_client.rotate_secret', targetType: 'service_client', targetId: client.id, result: 'SUCCESS', requestId: actor.requestId }, transaction);
    return job;
  });
  return toOperationDto(job);
}

/** Services the user may launch in an organization: ACTIVE + authorized only (README §11). */
export async function servicesForUser(userId: string, organizationId: string, orgPermissions: ReadonlySet<string>): Promise<PortalServiceDto[]> {
  const { models } = getDb();
  const services = await models.Service.findAll({
    where: { status: 'ACTIVE' },
    include: [{ model: models.ServiceOrganization, as: 'allowedOrganizations', required: false }],
    order: [['sortOrder', 'ASC'], ['name', 'ASC']],
  });
  return services
    .filter((s) => {
      const allow = s.allowedOrganizations ?? [];
      if (allow.length && !allow.some((a) => a.organizationId === organizationId && a.status === 'ACTIVE')) return false;
      return s.accessMode === 'ALL_MEMBERS' || orgPermissions.has(`${s.permissionNamespace}.access`);
    })
    .map((s) => ({
      code: s.code,
      name: s.name,
      description: s.description,
      launchUrl: s.launchUrl,
      iconKey: s.iconKey,
      category: s.category,
      sortOrder: s.sortOrder,
    }));
}
