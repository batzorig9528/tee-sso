import 'server-only';
import { Op, UniqueConstraintError } from 'sequelize';
import type { PermissionDto, RoleAssignmentDto, RoleDto, RoleScope } from '@/shared/contracts';
import { canGrantRole, ROLES_MANAGE } from '@/shared/policy';
import { getDb, type Role } from '@/server/db';
import { conflict, forbidden, invalid, notFound } from '@/server/errors';
import { audit } from './audit';
import { enqueue } from './outbox';
import { assertGlobal, getOrgPermissions, type Actor } from './permissions';

const toDto = (r: Role): RoleDto => ({
  id: r.id,
  code: r.code,
  name: r.name,
  description: r.description,
  scope: r.scope,
  organizationId: r.organizationId,
  status: r.status,
  permissions: (r.permissions ?? []).map((p) => p.code).sort(),
});

export async function listPermissions(): Promise<PermissionDto[]> {
  const rows = await getDb().models.Permission.findAll({ order: [['code', 'ASC']] });
  return rows.map((p) => ({ id: p.id, code: p.code, description: p.description, serviceId: p.serviceId }));
}

export async function listRoles(actor: Actor, organizationId?: string): Promise<RoleDto[]> {
  const { models } = getDb();
  if (!actor.global.has(ROLES_MANAGE) && !actor.global.has('platform.users.read')) {
    if (!organizationId) throw forbidden();
    const inOrg = await getOrgPermissions(actor.userId, organizationId);
    if (!inOrg.has(ROLES_MANAGE)) throw forbidden();
  }
  const where = organizationId
    ? { [Op.or]: [{ organizationId: null }, { organizationId }] }
    : {};
  const roles = await models.Role.findAll({
    where,
    include: [{ model: models.Permission, as: 'permissions', through: { attributes: [] } }],
    order: [['scope', 'DESC'], ['code', 'ASC']],
  });
  return roles.map(toDto);
}

export async function createRole(
  actor: Actor,
  input: { code: string; name: string; description?: string | null; scope: RoleScope; organizationId?: string | null; permissions?: string[] },
) {
  assertGlobal(actor, ROLES_MANAGE);
  const { sequelize, models } = getDb();
  if (input.scope === 'PLATFORM' && input.organizationId) throw invalid('Platform roles cannot belong to an organization');
  try {
    const role = await sequelize.transaction(async (transaction) => {
      const role = await models.Role.create(
        {
          code: input.code.trim().toLowerCase(),
          name: input.name.trim(),
          description: input.description?.trim() || null,
          scope: input.scope,
          organizationId: input.organizationId || null,
        },
        { transaction },
      );
      if (input.permissions?.length) await setRolePermissionsTx(role.id, input.permissions, transaction);
      await audit({ actorId: actor.userId, action: 'role.create', targetType: 'role', targetId: role.id, organizationId: role.organizationId, result: 'SUCCESS', requestId: actor.requestId }, transaction);
      return role;
    });
    return role;
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw conflict('Role code already exists in this scope');
    throw err;
  }
}

async function setRolePermissionsTx(roleId: string, codes: string[], transaction: import('sequelize').Transaction) {
  const { models } = getDb();
  const unique = [...new Set(codes)];
  const permissions = await models.Permission.findAll({ where: { code: unique }, transaction });
  if (permissions.length !== unique.length) {
    const found = new Set(permissions.map((p) => p.code));
    throw invalid(`Unknown permissions: ${unique.filter((c) => !found.has(c)).join(', ')}`);
  }
  await models.RolePermission.destroy({ where: { roleId }, transaction });
  await models.RolePermission.bulkCreate(permissions.map((p) => ({ roleId, permissionId: p.id })), { transaction });
}

/** PUT /admin/roles/:id/permissions — replaces the role's permission set. */
export async function setRolePermissions(actor: Actor, roleId: string, codes: string[]) {
  assertGlobal(actor, ROLES_MANAGE);
  const { sequelize, models } = getDb();
  const role = await models.Role.findByPk(roleId, { include: [{ model: models.Permission, as: 'permissions', through: { attributes: [] } }] });
  if (!role) throw notFound('Role');
  const before = (role.permissions ?? []).map((p) => p.code).sort();
  await sequelize.transaction(async (transaction) => {
    await setRolePermissionsTx(roleId, codes, transaction);
    await enqueue(transaction, 'role.assignment.changed.v1', { type: 'role', id: roleId }, { roleId });
    await audit(
      { actorId: actor.userId, action: 'role.permissions.set', targetType: 'role', targetId: roleId, result: 'SUCCESS', metadata: { before, after: [...new Set(codes)].sort() }, requestId: actor.requestId },
      transaction,
    );
  });
}

export async function listAssignments(actor: Actor, params: { userId?: string; organizationId?: string }): Promise<RoleAssignmentDto[]> {
  if (!actor.global.has('platform.users.read')) {
    if (!params.organizationId) throw forbidden();
    const inOrg = await getOrgPermissions(actor.userId, params.organizationId);
    if (!inOrg.has('platform.users.read')) throw forbidden();
  }
  const { models } = getDb();
  const where: Record<string, unknown> = {};
  if (params.userId) where.userId = params.userId;
  if (params.organizationId) where.organizationId = params.organizationId;
  const rows = await models.RoleAssignment.findAll({ where, include: [{ model: models.Role, as: 'role' }], order: [['createdAt', 'ASC']] });
  return rows.map((a) => ({ id: a.id, userId: a.userId, roleId: a.roleId, roleCode: a.role?.code ?? '', organizationId: a.organizationId }));
}

/** POST /admin/role-assignments with privilege-escalation checks; denials are audited. */
export async function assignRole(actor: Actor, input: { userId: string; roleId: string; organizationId: string | null }) {
  const { sequelize, models } = getDb();
  const role = await models.Role.findByPk(input.roleId, { include: [{ model: models.Permission, as: 'permissions', through: { attributes: [] } }] });
  if (!role || role.status !== 'ACTIVE') throw notFound('Role');
  const user = await models.User.findByPk(input.userId);
  if (!user) throw notFound('User');

  const inOrg = input.organizationId ? await getOrgPermissions(actor.userId, input.organizationId) : new Set<string>(actor.global);
  const decision = canGrantRole(
    { global: actor.global, inOrg },
    {
      roleScope: role.scope,
      roleOrganizationId: role.organizationId,
      rolePermissions: (role.permissions ?? []).map((p) => p.code),
      targetOrganizationId: input.organizationId,
    },
  );
  if (!decision.allowed) {
    await audit({
      actorId: actor.userId, action: 'role.assign', targetType: 'user', targetId: input.userId, organizationId: input.organizationId,
      result: 'DENIED', metadata: { roleId: role.id, roleCode: role.code, reason: decision.reason, missing: decision.missing }, requestId: actor.requestId,
    });
    throw forbidden(decision.reason === 'PRIVILEGE_ESCALATION' ? `Cannot grant permissions you do not hold: ${decision.missing?.join(', ')}` : decision.reason);
  }

  if (input.organizationId) {
    const membership = await models.OrganizationMembership.findOne({ where: { organizationId: input.organizationId, userId: input.userId, status: 'ACTIVE' } });
    if (!membership) throw invalid('User is not an active member of this organization');
  }

  try {
    return await sequelize.transaction(async (transaction) => {
      const a = await models.RoleAssignment.create(
        { userId: input.userId, roleId: role.id, organizationId: input.organizationId, grantedBy: actor.userId },
        { transaction },
      );
      await enqueue(transaction, 'role.assignment.changed.v1', { type: 'user', id: input.userId }, { userId: input.userId, roleId: role.id, organizationId: input.organizationId, change: 'granted' });
      await audit({ actorId: actor.userId, action: 'role.assign', targetType: 'user', targetId: input.userId, organizationId: input.organizationId, result: 'SUCCESS', metadata: { roleId: role.id, roleCode: role.code }, requestId: actor.requestId }, transaction);
      return a;
    });
  } catch (err) {
    if (err instanceof UniqueConstraintError) throw conflict('Role already assigned in this scope');
    throw err;
  }
}

/** DELETE /admin/role-assignments/:id. Takes effect immediately (permissions are read from DB per request). */
export async function revokeAssignment(actor: Actor, assignmentId: string) {
  const { sequelize, models } = getDb();
  const a = await models.RoleAssignment.findByPk(assignmentId, { include: [{ model: models.Role, as: 'role', include: [{ model: models.Permission, as: 'permissions', through: { attributes: [] } }] }] });
  if (!a) throw notFound('Role assignment');
  if (!actor.global.has(ROLES_MANAGE)) {
    if (!a.organizationId) throw forbidden();
    const inOrg = await getOrgPermissions(actor.userId, a.organizationId);
    if (!inOrg.has(ROLES_MANAGE)) throw forbidden();
    // Same "no more than you have" rule applies to revocation of privileged roles.
    const missing = (a.role?.permissions ?? []).map((p) => p.code).filter((c) => !inOrg.has(c));
    if (missing.length) throw forbidden(`Cannot revoke a role with permissions you do not hold: ${missing.join(', ')}`);
  }
  await sequelize.transaction(async (transaction) => {
    await a.destroy({ transaction });
    await enqueue(transaction, 'role.assignment.changed.v1', { type: 'user', id: a.userId }, { userId: a.userId, roleId: a.roleId, organizationId: a.organizationId, change: 'revoked' });
    await audit({ actorId: actor.userId, action: 'role.revoke', targetType: 'user', targetId: a.userId, organizationId: a.organizationId, result: 'SUCCESS', metadata: { roleId: a.roleId, roleCode: a.role?.code }, requestId: actor.requestId }, transaction);
  });
}
