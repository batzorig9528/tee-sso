import 'server-only';
import { QueryTypes } from 'sequelize';
import { getDb } from '@/server/db';
import { forbidden } from '@/server/errors';

/** Permissions granted by platform-scope role assignments. */
export async function getGlobalPermissions(userId: string): Promise<Set<string>> {
  const rows = await getDb().sequelize.query<{ code: string }>(
    `SELECT DISTINCT p.code
       FROM role_assignments ra
       JOIN roles r ON r.id = ra.role_id AND r.status = 'ACTIVE'
       JOIN role_permissions rp ON rp.role_id = r.id
       JOIN permissions p ON p.id = rp.permission_id
      WHERE ra.user_id = :userId AND ra.organization_id IS NULL`,
    { replacements: { userId }, type: QueryTypes.SELECT },
  );
  return new Set(rows.map((r) => r.code));
}

/**
 * Effective permissions in an organization: platform-scope grants plus org-scope grants,
 * the latter only while the user is an ACTIVE member of an ACTIVE organization.
 */
export async function getOrgPermissions(userId: string, organizationId: string): Promise<Set<string>> {
  const rows = await getDb().sequelize.query<{ code: string }>(
    `SELECT DISTINCT p.code
       FROM role_assignments ra
       JOIN roles r ON r.id = ra.role_id AND r.status = 'ACTIVE'
       JOIN role_permissions rp ON rp.role_id = r.id
       JOIN permissions p ON p.id = rp.permission_id
      WHERE ra.user_id = :userId
        AND (
          ra.organization_id IS NULL
          OR (
            ra.organization_id = :organizationId
            AND EXISTS (
              SELECT 1 FROM organization_memberships m
                JOIN organizations o ON o.id = m.organization_id AND o.status = 'ACTIVE'
               WHERE m.user_id = ra.user_id AND m.organization_id = ra.organization_id AND m.status = 'ACTIVE'
            )
          )
        )`,
    { replacements: { userId, organizationId }, type: QueryTypes.SELECT },
  );
  return new Set(rows.map((r) => r.code));
}

/** The authenticated principal performing an action (from a web session or a bearer token). */
export interface Actor {
  userId: string;
  global: ReadonlySet<string>;
  requestId?: string;
  ipAddress?: string | null;
}

export function assertGlobal(actor: Actor, permission: string): void {
  if (!actor.global.has(permission)) throw forbidden(`Missing permission ${permission}`);
}

/** Pass if the actor holds the permission globally or inside the given organization. */
export async function assertInOrg(actor: Actor, permission: string, organizationId: string): Promise<Set<string>> {
  const inOrg = await getOrgPermissions(actor.userId, organizationId);
  if (!inOrg.has(permission)) throw forbidden(`Missing permission ${permission}`);
  return inOrg;
}
