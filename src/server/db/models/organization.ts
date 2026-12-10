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
import { MembershipStatus, OrganizationStatus } from '@/shared/contracts';
import { enumColumn, uuidPk } from './helpers';
import type { User } from './identity';

export class Organization extends Model<
  InferAttributes<Organization>,
  InferCreationAttributes<Organization>
> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare name: string;
  declare parentId: ForeignKey<Organization['id']> | null;
  declare status: CreationOptional<OrganizationStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare memberships?: NonAttribute<OrganizationMembership[]>;

  static initModel(sequelize: Sequelize) {
    Organization.init(
      {
        id: uuidPk(),
        code: {
          type: DataTypes.STRING(64),
          allowNull: false,
          unique: true,
          validate: { is: /^[a-z0-9][a-z0-9-]{1,63}$/ },
        },
        name: { type: DataTypes.STRING(200), allowNull: false },
        status: enumColumn(OrganizationStatus, 'ACTIVE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'organizations', modelName: 'Organization' },
    );
  }
}

export class OrganizationMembership extends Model<
  InferAttributes<OrganizationMembership>,
  InferCreationAttributes<OrganizationMembership>
> {
  declare id: CreationOptional<string>;
  declare organizationId: ForeignKey<Organization['id']>;
  declare userId: ForeignKey<User['id']>;
  declare status: CreationOptional<MembershipStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare organization?: NonAttribute<Organization>;
  declare user?: NonAttribute<User>;

  static initModel(sequelize: Sequelize) {
    OrganizationMembership.init(
      {
        id: uuidPk(),
        status: enumColumn(MembershipStatus, 'ACTIVE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'organization_memberships',
        modelName: 'OrganizationMembership',
        indexes: [{ unique: true, fields: ['organization_id', 'user_id'] }],
      },
    );
  }
}
