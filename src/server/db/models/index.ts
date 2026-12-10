import type { Sequelize } from 'sequelize';
import { User, UserIdentity } from './identity';
import { Organization, OrganizationMembership } from './organization';
import { Permission, Role, RoleAssignment, RolePermission } from './rbac';
import {
  Service,
  ServiceClient,
  ServiceOrganization,
  ServiceRedirectUri,
  WebhookSubscription,
} from './service';
import { AuditLog, IntegrationJob, IntegrationLink, OutboxEvent } from './integration';
import { WebSession } from './session';

export {
  User,
  UserIdentity,
  Organization,
  OrganizationMembership,
  Permission,
  Role,
  RoleAssignment,
  RolePermission,
  Service,
  ServiceClient,
  ServiceOrganization,
  ServiceRedirectUri,
  WebhookSubscription,
  AuditLog,
  IntegrationJob,
  IntegrationLink,
  OutboxEvent,
  WebSession,
};

export const models = {
  User,
  UserIdentity,
  Organization,
  OrganizationMembership,
  Permission,
  Role,
  RoleAssignment,
  RolePermission,
  Service,
  ServiceClient,
  ServiceOrganization,
  ServiceRedirectUri,
  WebhookSubscription,
  AuditLog,
  IntegrationJob,
  IntegrationLink,
  OutboxEvent,
  WebSession,
};
export type Models = typeof models;

let initialisedFor: Sequelize | null = null;

/** Initialise every model on the given Sequelize instance and wire up associations. */
export function initModels(sequelize: Sequelize): Models {
  if (initialisedFor === sequelize) return models;
  if (initialisedFor) {
    throw new Error('Models are already bound to another Sequelize instance');
  }

  for (const model of Object.values(models)) model.initModel(sequelize);

  // Identity
  User.hasMany(UserIdentity, { foreignKey: 'userId', as: 'identities', onDelete: 'CASCADE' });
  UserIdentity.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // Organizations
  Organization.belongsTo(Organization, { foreignKey: 'parentId', as: 'parent' });
  Organization.hasMany(Organization, { foreignKey: 'parentId', as: 'children' });
  Organization.hasMany(OrganizationMembership, { foreignKey: 'organizationId', as: 'memberships' });
  OrganizationMembership.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
  User.hasMany(OrganizationMembership, { foreignKey: 'userId', as: 'memberships' });
  OrganizationMembership.belongsTo(User, { foreignKey: 'userId', as: 'user' });

  // RBAC
  Role.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
  Role.belongsToMany(Permission, {
    through: RolePermission,
    foreignKey: 'roleId',
    otherKey: 'permissionId',
    as: 'permissions',
  });
  Permission.belongsToMany(Role, {
    through: RolePermission,
    foreignKey: 'permissionId',
    otherKey: 'roleId',
    as: 'roles',
  });
  Permission.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
  RoleAssignment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  RoleAssignment.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
  RoleAssignment.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
  RoleAssignment.belongsTo(User, { foreignKey: 'grantedBy', as: 'grantor' });
  User.hasMany(RoleAssignment, { foreignKey: 'userId', as: 'roleAssignments' });

  // Service registry
  Service.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
  Service.hasMany(ServiceClient, { foreignKey: 'serviceId', as: 'clients' });
  ServiceClient.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
  ServiceClient.hasMany(ServiceRedirectUri, {
    foreignKey: 'serviceClientId',
    as: 'redirectUris',
    onDelete: 'CASCADE',
  });
  ServiceRedirectUri.belongsTo(ServiceClient, { foreignKey: 'serviceClientId', as: 'client' });
  Service.hasMany(Permission, { foreignKey: 'serviceId', as: 'permissions' });
  Service.hasMany(ServiceOrganization, { foreignKey: 'serviceId', as: 'allowedOrganizations' });
  ServiceOrganization.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
  ServiceOrganization.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization' });
  Service.hasMany(WebhookSubscription, { foreignKey: 'serviceId', as: 'webhooks' });
  WebhookSubscription.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });

  // Integrations
  IntegrationLink.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  IntegrationLink.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
  IntegrationJob.belongsTo(Service, { foreignKey: 'serviceId', as: 'service' });
  IntegrationJob.belongsTo(ServiceClient, { foreignKey: 'serviceClientId', as: 'serviceClient' });
  IntegrationJob.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });

  // Sessions
  WebSession.belongsTo(User, { foreignKey: 'userId', as: 'user' });
  User.hasMany(WebSession, { foreignKey: 'userId', as: 'sessions' });

  // Audit
  AuditLog.belongsTo(User, { foreignKey: 'actorId', as: 'actor', constraints: false });
  AuditLog.belongsTo(Organization, { foreignKey: 'organizationId', as: 'organization', constraints: false });

  initialisedFor = sequelize;
  return models;
}
