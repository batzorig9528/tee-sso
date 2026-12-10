import 'server-only';
import type { AccessCheckResponse, EffectivePermissionsDto, MeDto, PortalServiceDto } from '@/shared/contracts';
import { decideAccess } from '@/shared/policy';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { forbidden, notFound } from '@/server/errors';
import { audit } from './audit';
import { getGlobalPermissions, getOrgPermissions } from './permissions';
import { servicesForUser } from './registry';

export async function getMe(userId: string): Promise<MeDto> {
  const { models } = getDb();
  const user = await models.User.findByPk(userId, {
    include: [
      {
        model: models.OrganizationMembership,
        as: 'memberships',
        where: { status: 'ACTIVE' },
        required: false,
        include: [{ model: models.Organization, as: 'organization', where: { status: 'ACTIVE' } }],
      },
    ],
  });
  if (!user) throw notFound('User');
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    status: user.status,
    organizations: (user.memberships ?? [])
      .filter((m) => m.organization)
      .map((m) => ({ id: m.organization!.id, code: m.organization!.code, name: m.organization!.name }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Resolve the organization context: the requested one if the user is an active member, else their first. */
export async function resolveOrganization(me: MeDto, requested?: string | null) {
  if (requested) {
    const org = me.organizations.find((o) => o.id === requested || o.code === requested);
    // 404 rather than 403: do not reveal whether the organization exists.
    if (!org) throw notFound('Organization');
    return org;
  }
  return me.organizations[0] ?? null;
}

export async function getMyServices(userId: string, requestedOrg?: string | null): Promise<{ organizationId: string | null; data: PortalServiceDto[] }> {
  const me = await getMe(userId);
  if (me.status !== 'ACTIVE') return { organizationId: null, data: [] };
  const org = await resolveOrganization(me, requestedOrg);
  if (!org) return { organizationId: null, data: [] };
  const perms = await getOrgPermissions(userId, org.id);
  return { organizationId: org.id, data: await servicesForUser(userId, org.id, perms) };
}

export async function getMyPermissions(userId: string, requestedOrg?: string | null): Promise<EffectivePermissionsDto> {
  const me = await getMe(userId);
  if (!requestedOrg) {
    return { organizationId: null, permissions: [...(await getGlobalPermissions(userId))].sort() };
  }
  const org = await resolveOrganization(me, requestedOrg);
  if (!org) throw notFound('Organization');
  return { organizationId: org.id, permissions: [...(await getOrgPermissions(userId, org.id))].sort() };
}

/**
 * POST /internal/access/check. The *caller* is identified by its own client-credentials
 * token (azp = a registered client); it may only ask about its own service. The end user is
 * identified by subject under our issuer. Everything else is derived from the DB.
 */
export async function checkServiceAccess(params: {
  callerClientId: string;
  subject: string;
  organizationId: string;
  permission?: string;
  requestId?: string;
}): Promise<AccessCheckResponse> {
  const { models } = getDb();
  const client = await models.ServiceClient.findOne({
    where: { clientId: params.callerClientId },
    include: [{ model: models.Service, as: 'service' }],
  });
  if (!client?.service) throw forbidden('Caller is not a registered service client');
  const service = client.service;

  const identity = await models.UserIdentity.findOne({
    where: { issuer: env.TEE_ISSUER, subject: params.subject },
    include: [{ model: models.User, as: 'user' }],
  });
  const user = identity?.user ?? null;
  const [organization, membership, allowRows] = await Promise.all([
    models.Organization.findByPk(params.organizationId),
    user ? models.OrganizationMembership.findOne({ where: { organizationId: params.organizationId, userId: user.id } }) : null,
    models.ServiceOrganization.findAll({ where: { serviceId: service.id } }),
  ]);
  const organizationAllowed = allowRows.length
    ? allowRows.some((r) => r.organizationId === params.organizationId && r.status === 'ACTIVE')
    : null;
  const permissions = user ? await getOrgPermissions(user.id, params.organizationId) : new Set<string>();

  const decision = decideAccess({
    user,
    service,
    organization,
    membership,
    organizationAllowed,
    permissions,
    permission: params.permission,
  });

  if (!decision.allowed) {
    await audit({
      actorId: user?.id ?? null,
      action: 'access.check',
      targetType: 'service',
      targetId: service.id,
      organizationId: organization ? params.organizationId : null,
      result: 'DENIED',
      requestId: params.requestId,
      metadata: { reason: decision.reason, caller: params.callerClientId, permission: params.permission ?? null },
    });
  }
  return decision;
}
