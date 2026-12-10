import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type NonAttribute,
  type Sequelize,
} from 'sequelize';
import { RoleScope, RoleStatus } from '@/shared/contracts';
import { enumColumn, uuidPk } from './helpers';
import type { User } from './identity';
import type { Organization } from './organization';
import type { Service } from './service';

/**
 * Role. PLATFORM roles are global (organizationId = null).
 * ORGANIZATION roles with organizationId = null are templates usable in every
 * organization (e.g. seeded `student`, `teacher`); with an organizationId they are custom to that org.
 */
export class Role extends Model<InferAttributes<Role>, InferCreationAttributes<Role>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare description: string | null;
  declare scope: RoleScope;
  declare organizationId: ForeignKey<Organization['id']> | null;
  declare status: CreationOptional<RoleStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare permissions?: NonAttribute<Permission[]>;

  static initModel(sequelize: Sequelize) {
    Role.init(
      {
        id: uuidPk(),
        code: {
          type: DataTypes.STRING(64),
          allowNull: false,
          validate: { is: /^[a-z][a-z0-9_-]{1,63}$/ },
        },
        name: { type: DataTypes.STRING(200), allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        scope: enumColumn(RoleScope),
        status: enumColumn(RoleStatus, 'ACTIVE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'roles', modelName: 'Role' },
    );
  }
}

/** Permission codes are immutable: `<namespace>.<action>` e.g. `lms.access`. */
export class Permission extends Model<
  InferAttributes<Permission>,
  InferCreationAttributes<Permission>
> {
  declare id: CreationOptional<string>;
  declare serviceId: ForeignKey<Service['id']> | null;
  declare code: string;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    Permission.init(
      {
        id: uuidPk(),
        code: {
          type: DataTypes.STRING(128),
          allowNull: false,
          unique: true,
          validate: { is: /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/ },
        },
        description: { type: DataTypes.TEXT, allowNull: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'permissions',
        modelName: 'Permission',
        hooks: {
          beforeUpdate(permission) {
            if (permission.changed('code')) throw new Error('Permission code is immutable');
          },
        },
      },
    );
  }
}

export class RolePermission extends Model<
  InferAttributes<RolePermission>,
  InferCreationAttributes<RolePermission>
> {
  declare roleId: ForeignKey<Role['id']>;
  declare permissionId: ForeignKey<Permission['id']>;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    RolePermission.init(
      {
        roleId: { type: DataTypes.UUID, primaryKey: true },
        permissionId: { type: DataTypes.UUID, primaryKey: true },
        createdAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'role_permissions', modelName: 'RolePermission', updatedAt: false },
    );
  }
}

export class RoleAssignment extends Model<
  InferAttributes<RoleAssignment>,
  InferCreationAttributes<RoleAssignment>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User['id']>;
  declare roleId: ForeignKey<Role['id']>;
  /** null = platform scope */
  declare organizationId: ForeignKey<Organization['id']> | null;
  declare grantedBy: ForeignKey<User['id']> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare role?: NonAttribute<Role>;
  declare user?: NonAttribute<User>;
  declare organization?: NonAttribute<Organization>;

  static initModel(sequelize: Sequelize) {
    RoleAssignment.init(
      {
        id: uuidPk(),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'role_assignments', modelName: 'RoleAssignment' },
    );
  }
}
