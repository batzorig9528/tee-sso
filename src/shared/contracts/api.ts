import type {
  AuditResult,
  ClientType,
  IntegrationType,
  JobState,
  JobType,
  MembershipStatus,
  OrganizationStatus,
  RedirectUriKind,
  RoleScope,
  RoleStatus,
  ServiceAccessMode,
  ServiceClientStatus,
  ServiceStatus,
  UserStatus,
} from './enums';

/** Response DTOs of the Platform API (`/v1`). */

export interface Paginated<T> {
  data: T[];
  page: { offset: number; limit: number; total: number };
}

export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
  requestId?: string;
}

export interface MeOrganization {
  id: string;
  code: string;
  name: string;
}

export interface MeDto {
  id: string;
  email: string | null;
  displayName: string | null;
  status: UserStatus;
  organizations: MeOrganization[];
}

export interface PortalServiceDto {
  code: string;
  name: string;
  description: string | null;
  launchUrl: string;
  iconKey: string | null;
  category: string | null;
  sortOrder: number;
}

export interface EffectivePermissionsDto {
  organizationId: string | null;
  permissions: string[];
}

export interface UserDto {
  id: string;
  email: string | null;
  displayName: string | null;
  status: UserStatus;
  createdAt: string;
  memberships?: { organizationId: string; organizationName: string; status: MembershipStatus }[];
  roles?: { code: string; name: string; organizationName: string | null }[];
}

export interface OrganizationDto {
  id: string;
  code: string;
  name: string;
  parentId: string | null;
  status: OrganizationStatus;
  memberCount?: number;
}

export interface MemberDto {
  userId: string;
  email: string | null;
  displayName: string | null;
  status: MembershipStatus;
}

export interface PermissionDto {
  id: string;
  code: string;
  description: string | null;
  serviceId: string | null;
}

export interface RoleDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  scope: RoleScope;
  organizationId: string | null;
  status: RoleStatus;
  permissions: string[];
}

export interface RoleAssignmentDto {
  id: string;
  userId: string;
  roleId: string;
  roleCode: string;
  organizationId: string | null;
}

export interface RedirectUriDto {
  uri: string;
  kind: RedirectUriKind;
}

export interface ServiceClientDto {
  id: string;
  clientId: string;
  providerClientId: string | null;
  type: ClientType;
  status: ServiceClientStatus;
  hasSecret: boolean;
  redirectUris: RedirectUriDto[];
}

export interface ServiceDto {
  id: string;
  code: string;
  permissionNamespace: string;
  name: string;
  description: string | null;
  domain: string;
  launchUrl: string;
  iconKey: string | null;
  category: string | null;
  sortOrder: number;
  protocol: 'OIDC';
  accessMode: ServiceAccessMode;
  status: ServiceStatus;
  integrationType: IntegrationType;
  clients: ServiceClientDto[];
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface OperationDto {
  id: string;
  type: JobType;
  state: JobState;
  serviceId: string | null;
  attemptCount: number;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  organizationId: string | null;
  result: AuditResult;
  requestId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface DashboardStatsDto {
  users: { total: number; active: number };
  organizations: number;
  services: Record<ServiceStatus, number>;
  failedOperations: number;
  recentFailures: OperationDto[];
}

export interface AccessCheckRequest {
  /** End-user subject (`sub`) from the caller's validated ID/access token. */
  subject: string;
  organizationId: string;
  /** Optional specific permission; defaults to `<namespace>.access`. */
  permission?: string;
}

export interface AccessCheckResponse {
  allowed: boolean;
  reason: string;
}
