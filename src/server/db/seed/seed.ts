import type { Sequelize, Transaction } from 'sequelize';
import type { Models } from '../models';
import {
  DEV_ORGANIZATION,
  DEV_USERS,
  PLATFORM_PERMISSIONS,
  SEED_ROLES,
  SEED_SERVICES,
} from './catalog';

export interface SeedOptions {
  /** Also create dev organization/users. Never enabled in production. */
  dev: boolean;
  /** Issuer used for dev user identities, e.g. http://localhost:8080/realms/tee */
  issuer?: string;
  log?: (msg: string) => void;
}

/** Idempotent: safe to run repeatedly. Does not overwrite admin changes to existing rows. */
export async function seed(sequelize: Sequelize, models: Models, options: SeedOptions) {
  const log = options.log ?? (() => undefined);
  const { Permission, Role, RolePermission, Service, ServiceClient, ServiceRedirectUri } = models;

  await sequelize.transaction(async (transaction: Transaction) => {
    for (const p of PLATFORM_PERMISSIONS) {
      await Permission.findOrCreate({ where: { code: p.code }, defaults: { ...p, serviceId: null }, transaction });
    }

    for (const s of SEED_SERVICES) {
      const [service, created] = await Service.findOrCreate({
        where: { code: s.code },
        defaults: {
          code: s.code,
          permissionNamespace: s.permissionNamespace,
          name: s.name,
          description: s.description,
          domain: s.domain,
          launchUrl: s.launchUrl,
          iconKey: s.iconKey,
          category: s.category,
          integrationType: s.integrationType,
          createdBy: null,
        },
        transaction,
      });
      if (created) {
        const client = await ServiceClient.create(
          { serviceId: service.id, clientId: s.client.clientId, type: s.client.type, providerClientId: null, secretRef: null },
          { transaction },
        );
        for (const uri of s.client.redirectUris) {
          await ServiceRedirectUri.create({ serviceClientId: client.id, uri, kind: 'LOGIN' }, { transaction });
        }
        log(`service ${s.code} (DRAFT)`);
      }
      for (const p of s.permissions) {
        await Permission.findOrCreate({
          where: { code: p.code },
          defaults: { ...p, serviceId: service.id },
          transaction,
        });
      }
    }

    for (const r of SEED_ROLES) {
      const [role, created] = await Role.findOrCreate({
        where: { code: r.code, organizationId: null },
        defaults: { code: r.code, name: r.name, description: r.description, scope: r.scope, organizationId: null },
        transaction,
      });
      if (!created) continue; // keep admin-edited permission sets
      const permissions = await Permission.findAll({ where: { code: r.permissions }, transaction });
      await RolePermission.bulkCreate(
        permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
        { transaction, ignoreDuplicates: true },
      );
      log(`role ${r.code} (${permissions.length} permissions)`);
    }
  });

  if (options.dev) await seedDev(sequelize, models, options, log);
}

async function seedDev(sequelize: Sequelize, models: Models, options: SeedOptions, log: (m: string) => void) {
  if (!options.issuer) throw new Error('Dev seed requires an issuer (TEE_ISSUER)');
  const issuer = options.issuer;
  const { Organization, OrganizationMembership, Role, RoleAssignment, User, UserIdentity } = models;

  await sequelize.transaction(async (transaction) => {
    const [org] = await Organization.findOrCreate({
      where: { code: DEV_ORGANIZATION.code },
      defaults: { ...DEV_ORGANIZATION, parentId: null },
      transaction,
    });

    for (const u of DEV_USERS) {
      const existing = await UserIdentity.findOne({ where: { issuer, subject: u.subject }, transaction });
      let userId = existing?.userId;
      if (!userId) {
        const user = await User.create({ email: u.email, displayName: u.displayName }, { transaction });
        await UserIdentity.create({ userId: user.id, issuer, subject: u.subject, lastLoginAt: null }, { transaction });
        userId = user.id;
        log(`dev user ${u.email}`);
      }
      await OrganizationMembership.findOrCreate({
        where: { organizationId: org.id, userId },
        defaults: { organizationId: org.id, userId },
        transaction,
      });
      for (const code of u.platformRoles) {
        const role = await Role.findOne({ where: { code, organizationId: null }, transaction });
        if (role) {
          await RoleAssignment.findOrCreate({
            where: { userId, roleId: role.id, organizationId: null },
            defaults: { userId, roleId: role.id, organizationId: null, grantedBy: null },
            transaction,
          });
        }
      }
      for (const code of u.orgRoles) {
        const role = await Role.findOne({ where: { code, organizationId: null }, transaction });
        if (role) {
          await RoleAssignment.findOrCreate({
            where: { userId, roleId: role.id, organizationId: org.id },
            defaults: { userId, roleId: role.id, organizationId: org.id, grantedBy: null },
            transaction,
          });
        }
      }
    }
  });
}
