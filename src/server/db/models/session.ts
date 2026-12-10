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
import type { User } from './identity';

export class WebSession extends Model<InferAttributes<WebSession>, InferCreationAttributes<WebSession>> {
  /** SHA-256 hex of the opaque cookie value. */
  declare id: string;
  declare userId: ForeignKey<User['id']>;
  declare idpSessionId: string | null;
  declare tokensEncrypted: string;
  declare accessTokenExpiresAt: Date;
  declare expiresAt: Date;
  declare lastSeenAt: CreationOptional<Date>;
  declare userAgent: string | null;
  declare ipAddress: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare user?: NonAttribute<User>;

  static initModel(sequelize: Sequelize) {
    WebSession.init(
      {
        id: { type: DataTypes.STRING(64), primaryKey: true },
        idpSessionId: { type: DataTypes.STRING(128), allowNull: true },
        tokensEncrypted: { type: DataTypes.TEXT, allowNull: false },
        accessTokenExpiresAt: { type: DataTypes.DATE, allowNull: false },
        expiresAt: { type: DataTypes.DATE, allowNull: false },
        lastSeenAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        userAgent: { type: DataTypes.STRING(500), allowNull: true },
        ipAddress: { type: DataTypes.STRING(64), allowNull: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'web_sessions', modelName: 'WebSession' },
    );
  }
}
