/** Shared enum values. Stored as VARCHAR + CHECK constraint in the DB (easier to evolve than PG enums). */

export const UserStatus = ['INVITED', 'ACTIVE', 'SUSPENDED', 'DISABLED'] as const;
export type UserStatus = (typeof UserStatus)[number];

export const OrganizationStatus = ['ACTIVE', 'ARCHIVED'] as const;
export type OrganizationStatus = (typeof OrganizationStatus)[number];

export const MembershipStatus = ['ACTIVE', 'SUSPENDED', 'REMOVED'] as const;
export type MembershipStatus = (typeof MembershipStatus)[number];

export const RoleScope = ['PLATFORM', 'ORGANIZATION'] as const;
export type RoleScope = (typeof RoleScope)[number];

export const RoleStatus = ['ACTIVE', 'DISABLED'] as const;
export type RoleStatus = (typeof RoleStatus)[number];

export const ServiceStatus = [
  'DRAFT',
  'PROVISIONING',
  'ACTIVE',
  'ERROR',
  'DISABLING',
  'DISABLED',
  'ARCHIVED',
] as const;
export type ServiceStatus = (typeof ServiceStatus)[number];

/** RESTRICTED: needs `<namespace>.access`; ALL_MEMBERS: any active member of an allowed org. */
export const ServiceAccessMode = ['RESTRICTED', 'ALL_MEMBERS'] as const;
export type ServiceAccessMode = (typeof ServiceAccessMode)[number];

export const ServiceProtocol = ['OIDC'] as const;
export type ServiceProtocol = (typeof ServiceProtocol)[number];

export const IntegrationType = ['NONE', 'MOODLE'] as const;
export type IntegrationType = (typeof IntegrationType)[number];

export const ClientType = ['CONFIDENTIAL', 'PUBLIC'] as const;
export type ClientType = (typeof ClientType)[number];

export const ServiceClientStatus = ['PENDING', 'PROVISIONED', 'DISABLED', 'ERROR'] as const;
export type ServiceClientStatus = (typeof ServiceClientStatus)[number];

export const RedirectUriKind = ['LOGIN', 'POST_LOGOUT'] as const;
export type RedirectUriKind = (typeof RedirectUriKind)[number];

export const LinkStatus = ['ACTIVE', 'PENDING_VERIFICATION', 'REVOKED'] as const;
export type LinkStatus = (typeof LinkStatus)[number];

export const JobType = [
  'SERVICE_PROVISION',
  'SERVICE_DISABLE',
  'CLIENT_ROTATE_SECRET',
  'MOODLE_SYNC',
] as const;
export type JobType = (typeof JobType)[number];

export const JobState = ['PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED'] as const;
export type JobState = (typeof JobState)[number];

export const OutboxState = ['PENDING', 'PROCESSING', 'DONE', 'DEAD'] as const;
export type OutboxState = (typeof OutboxState)[number];

export const AuditResult = ['SUCCESS', 'DENIED', 'FAILURE'] as const;
export type AuditResult = (typeof AuditResult)[number];

export const WebhookStatus = ['ACTIVE', 'DISABLED'] as const;
export type WebhookStatus = (typeof WebhookStatus)[number];
