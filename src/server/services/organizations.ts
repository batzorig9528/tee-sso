import 'server-only';
import { QueryTypes, UniqueConstraintError } from 'sequelize';
import type { MemberDto, OrganizationDto } from '@/shared/contracts';
import { getDb, type Organization } from '@/server/db';
import { conflict, invalid, notFound } from '@/server/errors';
import { audit } from './audit';
import { enqueue } from './outbox';
import { assertGlobal, assertInOrg, type Actor } from './permissions';

const toDto = (o: Organization, memberCount?: number): OrganizationDto => ({
  id: o.id,
  code: o.code,
  name: o.name,
  parentId: o.parentId,
  status: o.status,
  memberCount,
});

export async function listOrganizations(actor: Actor): Promise<OrganizationDto[]> {
  const { sequelize, models } = getDb();
  const canSeeAll = actor.global.has('platform.users.read') || actor.global.has('platform.organizations.manage');
  const counts = await sequelize.query<{ organization_id: string; n: string }>(
    `SELECT organization_id, count(*) AS n FROM organization_memberships WHERE status = 'ACTIVE' GROUP BY organization_id`,
    { type: QueryTypes.SELECT },
  );
  const countBy = new Map(counts.map((c) => [c.organization_id, Number(c.n)]));
  const orgs = canSeeAll
    ? await models.Organization.findAll({ order: [['name', 'ASC']] })
    : await models.Organization.findAll({
        include: [{ model: models.OrganizationMembership, as: 'memberships', where: { userId: actor.userId, status: 'ACTIVE' }, attributes: [] }],
        order: [['name', 'ASC']],
      });
  return orgs.map((o) => toDto(o, countBy.get(o.id) ?? 0));
}

export async function getOrganization(actor: Actor, id: string) {
  const org = await getDb().models.Organization.findByPk(id);
  if (!org) throw notFound('Organization');
  if (!actor.global.has('platform.users.read')) await assertInOrg(actor, 'platform.users.read', id);
  return toDto(org);
}

export async function createOrganization(actor: Actor, input: { code: string; name: string; parentId?: string | null }) {
  assertGlobal(actor, 'platform.organizations.manage');
  const { models } = getDb();
  if (input.parentId && !(await models.Organization.findByPk(input.parentId))) throw invalid('Parent organization not found');
  try {
    const org = await models.Organization.create({
      code: input.code.trim().toLowerCase(),
      name: input.name.trim(),
      parentId: input.parentId || null,
    });
    await audit({ actorId: actor.userId, action: 'organization.create', targetType: 'organization', targetId: org.id, organizationId: org.id, result: 'SUCCESS', requestId: actor.requestId });
    return toDto(org);
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw conflict('Organization code already exists');
    throw err;
  }
}

export async function listMembers(actor: Actor, organizationId: string): Promise<MemberDto[]> {
  if (!actor.global.has('platform.users.read')) await assertInOrg(actor, 'platform.users.read', organizationId);
  const { models } = getDb();
  const rows = await models.OrganizationMembership.findAll({
    where: { organizationId },
    include: [{ model: models.User, as: 'user' }],
    order: [['createdAt', 'ASC']],
  });
  return rows.map((m) => ({ userId: m.userId, email: m.user?.email ?? null, displayName: m.user?.displayName ?? null, status: m.status }));
}

/** PUT membership (idempotent). Org admins manage only their own organization. */
export async function upsertMember(actor: Actor, organizationId: string, userId: string, status: 'ACTIVE' | 'SUSPENDED' = 'ACTIVE') {
  if (!actor.global.has('platform.organizations.manage')) await assertInOrg(actor, 'platform.roles.manage', organizationId);
  const { sequelize, models } = getDb();
  const [org, user] = await Promise.all([models.Organization.findByPk(organizationId), models.User.findByPk(userId)]);
  if (!org) throw notFound('Organization');
  if (!user) throw notFound('User');
  await sequelize.transaction(async (transaction) => {
    const [m, created] = await models.OrganizationMembership.findOrCreate({
      where: { organizationId, userId },
      defaults: { organizationId, userId, status },
      transaction,
    });
    if (!created && m.status !== status) await m.update({ status }, { transaction });
    await enqueue(transaction, 'membership.updated.v1', { type: 'organization', id: organizationId }, { organizationId, userId, status });
    await audit({ actorId: actor.userId, action: 'membership.upsert', targetType: 'user', targetId: userId, organizationId, result: 'SUCCESS', metadata: { status }, requestId: actor.requestId }, transaction);
  });
}

/** Removing a member also removes their role assignments in that organization. */
export async function removeMember(actor: Actor, organizationId: string, userId: string) {
  if (!actor.global.has('platform.organizations.manage')) await assertInOrg(actor, 'platform.roles.manage', organizationId);
  const { sequelize, models } = getDb();
  await sequelize.transaction(async (transaction) => {
    const m = await models.OrganizationMembership.findOne({ where: { organizationId, userId }, transaction });
    if (!m) throw notFound('Membership');
    await m.update({ status: 'REMOVED' }, { transaction });
    await models.RoleAssignment.destroy({ where: { organizationId, userId }, transaction });
    await enqueue(transaction, 'membership.updated.v1', { type: 'organization', id: organizationId }, { organizationId, userId, status: 'REMOVED' });
    await audit({ actorId: actor.userId, action: 'membership.remove', targetType: 'user', targetId: userId, organizationId, result: 'SUCCESS', requestId: actor.requestId }, transaction);
  });
}
