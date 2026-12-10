import 'server-only';
import { Op, UniqueConstraintError, type WhereOptions } from 'sequelize';
import type { UserDto, UserStatus } from '@/shared/contracts';
import { getDb, type User } from '@/server/db';
import { conflict, invalid, notFound } from '@/server/errors';
import { revokeUserSessions } from '@/server/auth/session';
import { audit } from './audit';
import { enqueue } from './outbox';
import { assertGlobal, type Actor } from './permissions';
import { env } from '@/server/env';
import { getIdp } from '@/server/idp';
import { KeycloakError } from '@/server/idp/keycloak';

export interface IdentityClaims {
  iss: string;
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
}

/**
 * Idempotently resolve (and if needed create) the platform user for an IdP identity.
 * Linking is by (issuer, subject). An admin-invited user (status INVITED, no identity yet)
 * is linked only when the IdP asserts a *verified* email — never an unverified email merge.
 */
export async function linkIdentity(claims: IdentityClaims): Promise<User> {
  const { sequelize, models } = getDb();
  const { User, UserIdentity } = models;

  const existing = await UserIdentity.findOne({
    where: { issuer: claims.iss, subject: claims.sub },
    include: [{ model: User, as: 'user' }],
  });
  if (existing?.user) {
    await existing.update({ lastLoginAt: new Date() });
    return existing.user;
  }

  const email = claims.email?.trim().toLowerCase();
  const displayName = claims.name ?? claims.preferred_username ?? null;

  try {
    return await sequelize.transaction(async (transaction) => {
      let user: User | null = null;
      if (email && claims.email_verified) {
        const invited = await User.findOne({ where: { email, status: 'INVITED' }, transaction, lock: transaction.LOCK.UPDATE });
        const hasIdentity = invited
          ? await UserIdentity.count({ where: { userId: invited.id, issuer: claims.iss }, transaction })
          : 0;
        if (invited && !hasIdentity) {
          user = await invited.update({ status: 'ACTIVE', displayName: invited.displayName ?? displayName }, { transaction });
        }
      }
      if (!user) {
        // Do not claim an email already used by another account (no implicit merge).
        const emailTaken = email ? await User.count({ where: { email }, transaction }) : 0;
        user = await User.create(
          { email: email && claims.email_verified && !emailTaken ? email : null, displayName },
          { transaction },
        );
        await enqueue(transaction, 'user.created.v1', { type: 'user', id: user.id }, { userId: user.id });
      }
      await UserIdentity.create(
        { userId: user.id, issuer: claims.iss, subject: claims.sub, lastLoginAt: new Date() },
        { transaction },
      );
      await audit({ actorId: user.id, action: 'identity.linked', targetType: 'user', targetId: user.id, result: 'SUCCESS' }, transaction);
      return user;
    });
  } catch (err) {
    // Concurrent first logins: the other request won the unique (issuer, subject) race.
    if (err instanceof UniqueConstraintError) {
      const winner = await UserIdentity.findOne({
        where: { issuer: claims.iss, subject: claims.sub },
        include: [{ model: User, as: 'user' }],
      });
      if (winner?.user) return winner.user;
    }
    throw err;
  }
}

export function toUserDto(u: User): UserDto {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    status: u.status,
    createdAt: u.createdAt.toISOString(),
    memberships: u.memberships?.map((m) => ({
      organizationId: m.organizationId,
      organizationName: m.organization?.name ?? '',
      status: m.status,
    })),
    roles: u.roleAssignments?.map((a) => ({ code: a.role?.code ?? '', name: a.role?.name ?? '', organizationName: a.organization?.name ?? null })),
  };
}

export async function listUsers(
  actor: Actor,
  params: { q?: string; status?: UserStatus; offset?: number; limit?: number },
) {
  assertGlobal(actor, 'platform.users.read');
  const { User, OrganizationMembership, Organization, RoleAssignment, Role } = getDb().models;
  const where: WhereOptions<User> = {};
  if (params.status) Object.assign(where, { status: params.status });
  if (params.q) {
    const like = `%${params.q.replace(/[%_\\]/g, '\\$&')}%`;
    Object.assign(where, { [Op.or]: [{ email: { [Op.iLike]: like } }, { displayName: { [Op.iLike]: like } }] });
  }
  const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const { rows, count } = await User.findAndCountAll({
    where,
    include: [
      { model: OrganizationMembership, as: 'memberships', include: [{ model: Organization, as: 'organization' }] },
      {
        model: RoleAssignment,
        as: 'roleAssignments',
        include: [
          { model: Role, as: 'role' },
          { model: Organization, as: 'organization' },
        ],
      },
    ],
    order: [['createdAt', 'DESC']],
    limit,
    offset,
    distinct: true,
  });
  return { data: rows.map(toUserDto), page: { offset, limit, total: count } };
}

export async function getUser(actor: Actor, id: string) {
  assertGlobal(actor, 'platform.users.read');
  const { User, OrganizationMembership, Organization } = getDb().models;
  const user = await User.findByPk(id, {
    include: [{ model: OrganizationMembership, as: 'memberships', include: [{ model: Organization, as: 'organization' }] }],
  });
  if (!user) throw notFound('User');
  return user;
}

/** Split a display name into the given/family names the IdP profile requires. */
function splitName(displayName: string) {
  const parts = displayName.trim().split(/\s+/);
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') || parts[0] };
}

/**
 * Register a user directly: creates the SSO account (verified email, temporary password that
 * must be changed at first login) and the ACTIVE platform user with the identity already linked.
 * The password is passed straight to the IdP and never stored, logged or audited.
 */
export async function createUser(actor: Actor, input: { email: string; displayName: string; password: string }) {
  assertGlobal(actor, 'platform.users.manage');
  const { sequelize, models } = getDb();
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName?.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('Invalid email');
  if (!displayName || displayName.length < 2) throw invalid('Нэр заавал шаардлагатай');
  if (!input.password || input.password.length < 12) throw invalid('Нууц үг дор хаяж 12 тэмдэгт байна');
  if (await models.User.count({ where: { email } })) throw conflict('Энэ имэйлтэй хэрэглэгч бүртгэлтэй байна');

  const idp = getIdp();
  let subject: string;
  try {
    ({ subject } = await idp.createUser({ email, ...splitName(displayName), temporaryPassword: input.password }));
  } catch (err) {
    if (err instanceof KeycloakError && err.status === 409) throw conflict('Энэ имэйлтэй SSO бүртгэл аль хэдийн байна');
    if (err instanceof KeycloakError && err.status === 400) throw invalid('Нууц үг бодлогод нийцэхгүй байна (12+ тэмдэгт, имэйл/нэвтрэх нэртэй адилгүй)');
    throw err;
  }

  try {
    return await sequelize.transaction(async (transaction) => {
      const user = await models.User.create({ email, displayName, status: 'ACTIVE' }, { transaction });
      await models.UserIdentity.create({ userId: user.id, issuer: env.TEE_ISSUER, subject, lastLoginAt: null }, { transaction });
      await enqueue(transaction, 'user.created.v1', { type: 'user', id: user.id }, { userId: user.id });
      await audit(
        { actorId: actor.userId, action: 'user.create', targetType: 'user', targetId: user.id, result: 'SUCCESS', requestId: actor.requestId, ipAddress: actor.ipAddress },
        transaction,
      );
      return user;
    });
  } catch (err) {
    // Compensate: do not leave an orphan SSO account behind.
    await idp.deleteUser(subject).catch(() => undefined);
    if (err instanceof UniqueConstraintError) throw conflict('Энэ имэйлтэй хэрэглэгч бүртгэлтэй байна');
    throw err;
  }
}

export async function updateUser(actor: Actor, id: string, input: { displayName?: string | null; locale?: string }) {
  assertGlobal(actor, 'platform.users.manage');
  const user = await getDb().models.User.findByPk(id);
  if (!user) throw notFound('User');
  await user.update({
    ...(input.displayName !== undefined ? { displayName: input.displayName?.trim() || null } : {}),
    ...(input.locale ? { locale: input.locale === 'en' ? 'en' : 'mn' } : {}),
  });
  await audit({ actorId: actor.userId, action: 'user.update', targetType: 'user', targetId: id, result: 'SUCCESS', requestId: actor.requestId });
  return user;
}

/** Suspend: immediate policy deny, local sessions revoked, IdP sessions revoked by the worker. */
export async function setUserStatus(actor: Actor, id: string, status: 'SUSPENDED' | 'ACTIVE') {
  assertGlobal(actor, 'platform.users.manage');
  if (id === actor.userId && status === 'SUSPENDED') throw invalid('You cannot suspend yourself');
  const { sequelize, models } = getDb();
  const user = await models.User.findByPk(id);
  if (!user) throw notFound('User');
  await sequelize.transaction(async (transaction) => {
    await user.update({ status }, { transaction });
    if (status === 'SUSPENDED') {
      await enqueue(transaction, 'user.suspended.v1', { type: 'user', id }, { userId: id });
    }
    await audit(
      { actorId: actor.userId, action: status === 'SUSPENDED' ? 'user.suspend' : 'user.reactivate', targetType: 'user', targetId: id, result: 'SUCCESS', requestId: actor.requestId },
      transaction,
    );
  });
  if (status === 'SUSPENDED') await revokeUserSessions(id);
  return user;
}

/** Per-status user counts for list filters. */
export async function countUsersByStatus(actor: Actor): Promise<Record<UserStatus, number> & { all: number }> {
  assertGlobal(actor, 'platform.users.read');
  const rows = (await getDb().models.User.count({ group: ['status'] })) as unknown as { status: UserStatus; count: number }[];
  const out = { all: 0 } as Record<UserStatus, number> & { all: number };
  for (const r of rows) {
    out[r.status] = Number(r.count);
    out.all += Number(r.count);
  }
  return out;
}
