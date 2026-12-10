import { DataTypes, Op, literal, type QueryInterface } from 'sequelize';
import {
  AuditResult,
  ClientType,
  IntegrationType,
  JobState,
  JobType,
  LinkStatus,
  MembershipStatus,
  OrganizationStatus,
  OutboxState,
  RedirectUriKind,
  RoleScope,
  RoleStatus,
  ServiceAccessMode,
  ServiceClientStatus,
  ServiceProtocol,
  ServiceStatus,
  UserStatus,
  WebhookStatus,
} from '@/shared/contracts';
import type { MigrationFn } from '../migrator';

const id = () => ({
  type: DataTypes.UUID,
  primaryKey: true,
  allowNull: false,
  defaultValue: literal('gen_random_uuid()'),
});
const timestamps = () => ({
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
  updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
});
const createdAt = () => ({
  created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
});
const fk = (table: string, onDelete: 'CASCADE' | 'RESTRICT' | 'SET NULL', allowNull = false) => ({
  type: DataTypes.UUID,
  allowNull,
  references: { model: table, key: 'id' },
  onUpdate: 'CASCADE',
  onDelete,
});
const status = (values: readonly string[], defaultValue?: string) => ({
  type: DataTypes.STRING(32),
  allowNull: false,
  ...(defaultValue ? { defaultValue } : {}),
});

async function check(qi: QueryInterface, table: string, column: string, values: readonly string[]) {
  await qi.addConstraint(table, {
    type: 'check',
    name: `${table}_${column}_check`,
    fields: [column],
    where: { [column]: { [Op.in]: values as string[] } },
  });
}

export const up: MigrationFn = async ({ context: qi }) => {
  await qi.sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');

  // ── users / identities ─────────────────────────────────────
  await qi.createTable('users', {
    id: id(),
    email: { type: DataTypes.STRING(320), allowNull: true },
    display_name: { type: DataTypes.STRING(200), allowNull: true },
    status: status(UserStatus, 'ACTIVE'),
    locale: { type: DataTypes.STRING(8), allowNull: false, defaultValue: 'mn' },
    ...timestamps(),
  });
  await check(qi, 'users', 'status', UserStatus);
  await qi.addIndex('users', ['email'], { unique: true, name: 'users_email_unique', where: { email: { [Op.ne]: null } } });
  await qi.addIndex('users', ['status']);

  await qi.createTable('user_identities', {
    id: id(),
    user_id: fk('users', 'CASCADE'),
    issuer: { type: DataTypes.STRING(500), allowNull: false },
    subject: { type: DataTypes.STRING(255), allowNull: false },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
    ...timestamps(),
  });
  await qi.addIndex('user_identities', ['issuer', 'subject'], { unique: true, name: 'user_identities_issuer_subject_unique' });
  await qi.addIndex('user_identities', ['user_id']);

  // ── organizations ──────────────────────────────────────────
  await qi.createTable('organizations', {
    id: id(),
    code: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(200), allowNull: false },
    parent_id: fk('organizations', 'RESTRICT', true),
    status: status(OrganizationStatus, 'ACTIVE'),
    ...timestamps(),
  });
  await check(qi, 'organizations', 'status', OrganizationStatus);
  await qi.addIndex('organizations', ['parent_id']);

  await qi.createTable('organization_memberships', {
    id: id(),
    organization_id: fk('organizations', 'CASCADE'),
    user_id: fk('users', 'CASCADE'),
    status: status(MembershipStatus, 'ACTIVE'),
    ...timestamps(),
  });
  await check(qi, 'organization_memberships', 'status', MembershipStatus);
  await qi.addIndex('organization_memberships', ['organization_id', 'user_id'], { unique: true, name: 'org_memberships_org_user_unique' });
  await qi.addIndex('organization_memberships', ['user_id', 'status']);

  // ── services (before permissions, which reference them) ────
  await qi.createTable('services', {
    id: id(),
    code: { type: DataTypes.STRING(64), allowNull: false, unique: true },
    permission_namespace: { type: DataTypes.STRING(32), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    domain: { type: DataTypes.STRING(253), allowNull: false },
    launch_url: { type: DataTypes.STRING(2048), allowNull: false },
    icon_key: { type: DataTypes.STRING(64), allowNull: true },
    category: { type: DataTypes.STRING(64), allowNull: true },
    sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 100 },
    protocol: status(ServiceProtocol, 'OIDC'),
    access_mode: status(ServiceAccessMode, 'RESTRICTED'),
    status: status(ServiceStatus, 'DRAFT'),
    integration_type: status(IntegrationType, 'NONE'),
    created_by: fk('users', 'SET NULL', true),
    ...timestamps(),
  });
  await check(qi, 'services', 'protocol', ServiceProtocol);
  await check(qi, 'services', 'access_mode', ServiceAccessMode);
  await check(qi, 'services', 'status', ServiceStatus);
  await check(qi, 'services', 'integration_type', IntegrationType);
  await qi.addIndex('services', ['status']);

  await qi.createTable('service_clients', {
    id: id(),
    service_id: fk('services', 'RESTRICT'),
    client_id: { type: DataTypes.STRING(128), allowNull: false, unique: true },
    provider_client_id: { type: DataTypes.STRING(64), allowNull: true },
    type: status(ClientType),
    secret_ref: { type: DataTypes.STRING(500), allowNull: true },
    status: status(ServiceClientStatus, 'PENDING'),
    ...timestamps(),
  });
  await check(qi, 'service_clients', 'type', ClientType);
  await check(qi, 'service_clients', 'status', ServiceClientStatus);
  await qi.addIndex('service_clients', ['service_id']);

  await qi.createTable('service_redirect_uris', {
    id: id(),
    service_client_id: fk('service_clients', 'CASCADE'),
    uri: { type: DataTypes.STRING(2048), allowNull: false },
    kind: status(RedirectUriKind),
    ...createdAt(),
  });
  await check(qi, 'service_redirect_uris', 'kind', RedirectUriKind);
  await qi.addIndex('service_redirect_uris', ['service_client_id', 'uri', 'kind'], { unique: true, name: 'service_redirect_uris_unique' });

  await qi.createTable('service_organizations', {
    service_id: { ...fk('services', 'CASCADE'), primaryKey: true },
    organization_id: { ...fk('organizations', 'CASCADE'), primaryKey: true },
    status: status(OrganizationStatus, 'ACTIVE'),
    ...timestamps(),
  });
  await check(qi, 'service_organizations', 'status', OrganizationStatus);

  // ── RBAC ───────────────────────────────────────────────────
  await qi.createTable('permissions', {
    id: id(),
    service_id: fk('services', 'RESTRICT', true),
    code: { type: DataTypes.STRING(128), allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps(),
  });
  await qi.addIndex('permissions', ['service_id']);

  await qi.createTable('roles', {
    id: id(),
    code: { type: DataTypes.STRING(64), allowNull: false },
    name: { type: DataTypes.STRING(200), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    scope: status(RoleScope),
    organization_id: fk('organizations', 'CASCADE', true),
    status: status(RoleStatus, 'ACTIVE'),
    ...timestamps(),
  });
  await check(qi, 'roles', 'scope', RoleScope);
  await check(qi, 'roles', 'status', RoleStatus);
  // PLATFORM roles never belong to an organization.
  await qi.addConstraint('roles', {
    type: 'check',
    name: 'roles_platform_scope_no_org',
    fields: ['scope'],
    where: { [Op.or]: [{ scope: 'ORGANIZATION' }, { organization_id: null }] },
  });
  // Nullable scope uniqueness via partial unique indexes.
  await qi.addIndex('roles', ['code'], { unique: true, name: 'roles_code_global_unique', where: { organization_id: null } });
  await qi.addIndex('roles', ['organization_id', 'code'], { unique: true, name: 'roles_org_code_unique', where: { organization_id: { [Op.ne]: null } } });

  await qi.createTable('role_permissions', {
    role_id: { ...fk('roles', 'CASCADE'), primaryKey: true },
    permission_id: { ...fk('permissions', 'CASCADE'), primaryKey: true },
    ...createdAt(),
  });
  await qi.addIndex('role_permissions', ['permission_id']);

  await qi.createTable('role_assignments', {
    id: id(),
    user_id: fk('users', 'CASCADE'),
    role_id: fk('roles', 'CASCADE'),
    organization_id: fk('organizations', 'CASCADE', true),
    granted_by: fk('users', 'SET NULL', true),
    ...timestamps(),
  });
  await qi.addIndex('role_assignments', ['user_id', 'role_id'], { unique: true, name: 'role_assignments_platform_unique', where: { organization_id: null } });
  await qi.addIndex('role_assignments', ['user_id', 'role_id', 'organization_id'], { unique: true, name: 'role_assignments_org_unique', where: { organization_id: { [Op.ne]: null } } });
  await qi.addIndex('role_assignments', ['user_id', 'organization_id'], { name: 'role_assignments_user_org_idx' });

  // ── integrations ───────────────────────────────────────────
  await qi.createTable('integration_links', {
    id: id(),
    user_id: fk('users', 'CASCADE'),
    service_id: fk('services', 'CASCADE'),
    external_user_id: { type: DataTypes.STRING(255), allowNull: false },
    status: status(LinkStatus, 'PENDING_VERIFICATION'),
    ...timestamps(),
  });
  await check(qi, 'integration_links', 'status', LinkStatus);
  await qi.addIndex('integration_links', ['service_id', 'external_user_id'], { unique: true, name: 'integration_links_service_external_unique' });
  await qi.addIndex('integration_links', ['service_id', 'user_id'], { unique: true, name: 'integration_links_service_user_unique' });

  await qi.createTable('integration_jobs', {
    id: id(),
    type: status(JobType),
    service_id: fk('services', 'CASCADE', true),
    service_client_id: fk('service_clients', 'CASCADE', true),
    state: status(JobState, 'PENDING'),
    attempt_count: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    last_error: { type: DataTypes.TEXT, allowNull: true },
    idempotency_key: { type: DataTypes.STRING(128), allowNull: true, unique: true },
    requested_by: fk('users', 'SET NULL', true),
    ...timestamps(),
  });
  await check(qi, 'integration_jobs', 'type', JobType);
  await check(qi, 'integration_jobs', 'state', JobState);
  await qi.addIndex('integration_jobs', ['service_id', 'created_at']);
  await qi.addIndex('integration_jobs', ['state']);

  await qi.createTable('outbox_events', {
    id: id(),
    type: { type: DataTypes.STRING(96), allowNull: false },
    aggregate_type: { type: DataTypes.STRING(64), allowNull: false },
    aggregate_id: { type: DataTypes.UUID, allowNull: false },
    payload: { type: DataTypes.JSONB, allowNull: false },
    state: status(OutboxState, 'PENDING'),
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    next_attempt_at: { type: DataTypes.DATE, allowNull: false, defaultValue: literal('now()') },
    locked_at: { type: DataTypes.DATE, allowNull: true },
    last_error: { type: DataTypes.TEXT, allowNull: true },
    ...timestamps(),
  });
  await check(qi, 'outbox_events', 'state', OutboxState);
  await qi.addIndex('outbox_events', ['next_attempt_at'], { name: 'outbox_events_pending_idx', where: { state: 'PENDING' } });

  await qi.createTable('audit_logs', {
    id: id(),
    actor_id: { type: DataTypes.UUID, allowNull: true },
    action: { type: DataTypes.STRING(128), allowNull: false },
    target_type: { type: DataTypes.STRING(64), allowNull: true },
    target_id: { type: DataTypes.STRING(64), allowNull: true },
    organization_id: { type: DataTypes.UUID, allowNull: true },
    result: status(AuditResult),
    request_id: { type: DataTypes.STRING(64), allowNull: true },
    ip_address: { type: DataTypes.STRING(64), allowNull: true },
    metadata: { type: DataTypes.JSONB, allowNull: true },
    ...createdAt(),
  });
  await check(qi, 'audit_logs', 'result', AuditResult);
  await qi.addIndex('audit_logs', ['created_at']);
  await qi.addIndex('audit_logs', ['actor_id', 'created_at']);
  await qi.addIndex('audit_logs', ['target_type', 'target_id']);
  await qi.addIndex('audit_logs', ['organization_id', 'created_at']);
  // Append-only at the DB level as well.
  await qi.sequelize.query(`
    CREATE OR REPLACE FUNCTION audit_logs_append_only() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs is append-only';
    END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW EXECUTE FUNCTION audit_logs_append_only();
  `);

  await qi.createTable('webhook_subscriptions', {
    id: id(),
    service_id: fk('services', 'CASCADE'),
    endpoint: { type: DataTypes.STRING(2048), allowNull: false },
    secret_ref: { type: DataTypes.STRING(500), allowNull: true },
    events: { type: DataTypes.ARRAY(DataTypes.STRING(64)), allowNull: false, defaultValue: [] },
    status: status(WebhookStatus, 'ACTIVE'),
    ...timestamps(),
  });
  await check(qi, 'webhook_subscriptions', 'status', WebhookStatus);
  await qi.addIndex('webhook_subscriptions', ['service_id']);
};

export const down: MigrationFn = async ({ context: qi }) => {
  for (const table of [
    'webhook_subscriptions',
    'audit_logs',
    'outbox_events',
    'integration_jobs',
    'integration_links',
    'role_assignments',
    'role_permissions',
    'roles',
    'permissions',
    'service_organizations',
    'service_redirect_uris',
    'service_clients',
    'services',
    'organization_memberships',
    'organizations',
    'user_identities',
    'users',
  ]) {
    await qi.dropTable(table, { cascade: true });
  }
  await qi.sequelize.query('DROP FUNCTION IF EXISTS audit_logs_append_only();');
};
