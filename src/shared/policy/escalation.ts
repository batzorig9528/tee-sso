import type { RoleScope } from '@/shared/contracts';

export const ROLES_MANAGE = 'platform.roles.manage';

export interface ActorGrants {
  /** Permissions from platform-scope role assignments. */
  global: ReadonlySet<string>;
  /** Permissions the actor holds in the target organization (org-scope + global). */
  inOrg: ReadonlySet<string>;
}

export interface RoleGrantRequest {
  roleScope: RoleScope;
  /** The role's own organization (custom org role) or null (platform role / org template). */
  roleOrganizationId: string | null;
  rolePermissions: readonly string[];
  /** Where the assignment is made: null = platform scope. */
  targetOrganizationId: string | null;
}

export type GrantDecision =
  | { allowed: true }
  | {
      allowed: false;
      reason: 'SCOPE_MISMATCH' | 'ROLE_BELONGS_TO_OTHER_ORG' | 'NOT_ROLE_MANAGER' | 'PRIVILEGE_ESCALATION';
      missing?: string[];
    };

/**
 * Privilege escalation guard for role assignment (README §7):
 * - Platform roles can only be granted at platform scope by a global role manager.
 * - Org roles are granted inside one organization; custom roles only in their own org.
 * - A non-global actor must hold `platform.roles.manage` in that org AND every permission
 *   the role carries ("cannot give what you don't have").
 * Global role managers are trusted operators and may grant any role.
 */
export function canGrantRole(actor: ActorGrants, req: RoleGrantRequest): GrantDecision {
  if (req.roleScope === 'PLATFORM') {
    if (req.targetOrganizationId !== null) return { allowed: false, reason: 'SCOPE_MISMATCH' };
    if (!actor.global.has(ROLES_MANAGE)) return { allowed: false, reason: 'NOT_ROLE_MANAGER' };
    return { allowed: true };
  }

  if (req.targetOrganizationId === null) return { allowed: false, reason: 'SCOPE_MISMATCH' };
  if (req.roleOrganizationId && req.roleOrganizationId !== req.targetOrganizationId) {
    return { allowed: false, reason: 'ROLE_BELONGS_TO_OTHER_ORG' };
  }
  if (actor.global.has(ROLES_MANAGE)) return { allowed: true };
  if (!actor.inOrg.has(ROLES_MANAGE)) return { allowed: false, reason: 'NOT_ROLE_MANAGER' };

  const missing = req.rolePermissions.filter((p) => !actor.inOrg.has(p));
  if (missing.length) return { allowed: false, reason: 'PRIVILEGE_ESCALATION', missing };
  return { allowed: true };
}
