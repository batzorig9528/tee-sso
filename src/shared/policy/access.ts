import type { MembershipStatus, ServiceAccessMode, ServiceStatus, UserStatus } from '@/shared/contracts';

export interface AccessInput {
  user: { status: UserStatus } | null;
  service: { status: ServiceStatus; accessMode: ServiceAccessMode; permissionNamespace: string } | null;
  organization: { status: 'ACTIVE' | 'ARCHIVED' } | null;
  membership: { status: MembershipStatus } | null;
  /** null = no allowlist configured (all orgs allowed); otherwise whether this org is on it. */
  organizationAllowed: boolean | null;
  /** Effective permission codes of the user in this organization (incl. platform-scope grants). */
  permissions: ReadonlySet<string>;
  /** Specific permission to check; defaults to `<namespace>.access`. */
  permission?: string;
}

export type AccessReason =
  | 'ALLOWED'
  | 'USER_NOT_FOUND'
  | 'USER_INACTIVE'
  | 'SERVICE_NOT_FOUND'
  | 'SERVICE_INACTIVE'
  | 'ORGANIZATION_INACTIVE'
  | 'NOT_A_MEMBER'
  | 'ORGANIZATION_NOT_ALLOWED'
  | 'PERMISSION_OUT_OF_NAMESPACE'
  | 'MISSING_PERMISSION';

export interface AccessDecision {
  allowed: boolean;
  reason: AccessReason;
}

const deny = (reason: AccessReason): AccessDecision => ({ allowed: false, reason });

/**
 * Default-deny access decision (README §7 "Access decision").
 * Every check must pass; the first failure determines the reason.
 */
export function decideAccess(input: AccessInput): AccessDecision {
  const { user, service, organization, membership } = input;
  if (!user) return deny('USER_NOT_FOUND');
  if (user.status !== 'ACTIVE') return deny('USER_INACTIVE');
  if (!service) return deny('SERVICE_NOT_FOUND');
  if (service.status !== 'ACTIVE') return deny('SERVICE_INACTIVE');
  if (!organization || organization.status !== 'ACTIVE') return deny('ORGANIZATION_INACTIVE');
  if (!membership || membership.status !== 'ACTIVE') return deny('NOT_A_MEMBER');
  if (input.organizationAllowed === false) return deny('ORGANIZATION_NOT_ALLOWED');

  const ns = service.permissionNamespace;
  const required = input.permission ?? `${ns}.access`;
  // A service may only ask about permissions in its own namespace.
  if (!required.startsWith(`${ns}.`)) return deny('PERMISSION_OUT_OF_NAMESPACE');

  if (!input.permission && service.accessMode === 'ALL_MEMBERS') return { allowed: true, reason: 'ALLOWED' };
  if (!input.permissions.has(required)) return deny('MISSING_PERMISSION');
  return { allowed: true, reason: 'ALLOWED' };
}
