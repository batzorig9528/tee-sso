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
import { UserStatus } from '@/shared/contracts';
import { enumColumn, uuidPk } from './helpers';
import type { OrganizationMembership } from './organization';
import type { RoleAssignment } from './rbac';

export class User extends Model<InferAttributes<User>, InferCreationAttributes<User>> {
  declare id: CreationOptional<string>;
  declare email: string | null;
  declare displayName: string | null;
  declare status: CreationOptional<UserStatus>;
  declare locale: CreationOptional<string>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare identities?: NonAttribute<UserIdentity[]>;
  declare memberships?: NonAttribute<OrganizationMembership[]>;
  declare roleAssignments?: NonAttribute<RoleAssignment[]>;

  static initModel(sequelize: Sequelize) {
    User.init(
      {
        id: uuidPk(),
        email: { type: DataTypes.STRING(320), allowNull: true, validate: { isEmail: true } },
        displayName: { type: DataTypes.STRING(200), allowNull: true },
        status: enumColumn(UserStatus, 'ACTIVE'),
        locale: { type: DataTypes.STRING(8), allowNull: false, defaultValue: 'mn' },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'users',
        modelName: 'User',
        hooks: {
          beforeValidate(user) {
            if (user.email) user.email = user.email.trim().toLowerCase();
          },
        },
      },
    );
  }
}

/**
 * Links a platform user to an IdP identity. Users are linked by the stable
 * (issuer, subject) pair — never by email, which can change.
 */
export class UserIdentity extends Model<
  InferAttributes<UserIdentity>,
  InferCreationAttributes<UserIdentity>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User['id']>;
  declare issuer: string;
  declare subject: string;
  declare lastLoginAt: Date | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: NonAttribute<User>;

  static initModel(sequelize: Sequelize) {
    UserIdentity.init(
      {
        id: uuidPk(),
        issuer: { type: DataTypes.STRING(500), allowNull: false },
        subject: { type: DataTypes.STRING(255), allowNull: false },
        lastLoginAt: { type: DataTypes.DATE, allowNull: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'user_identities',
        modelName: 'UserIdentity',
        indexes: [{ unique: true, fields: ['issuer', 'subject'] }],
      },
    );
  }
}
