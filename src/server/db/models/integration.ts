import {
  DataTypes,
  Model,
  type CreationOptional,
  type ForeignKey,
  type InferAttributes,
  type InferCreationAttributes,
  type Sequelize,
} from 'sequelize';
import { AuditResult, JobState, JobType, LinkStatus, OutboxState } from '@/shared/contracts';
import { enumColumn, uuidPk } from './helpers';
import type { User } from './identity';
import type { Service, ServiceClient } from './service';
import type { Organization } from './organization';

/** Stable link between a TEE user and an account in an integrated system (e.g. Moodle user id). */
export class IntegrationLink extends Model<
  InferAttributes<IntegrationLink>,
  InferCreationAttributes<IntegrationLink>
> {
  declare id: CreationOptional<string>;
  declare userId: ForeignKey<User['id']>;
  declare serviceId: ForeignKey<Service['id']>;
  declare externalUserId: string;
  declare status: CreationOptional<LinkStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    IntegrationLink.init(
      {
        id: uuidPk(),
        externalUserId: { type: DataTypes.STRING(255), allowNull: false },
        status: enumColumn(LinkStatus, 'PENDING_VERIFICATION'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'integration_links', modelName: 'IntegrationLink' },
    );
  }
}

/** Async operation tracked for the UI (`GET /admin/operations/:id`). */
export class IntegrationJob extends Model<
  InferAttributes<IntegrationJob>,
  InferCreationAttributes<IntegrationJob>
> {
  declare id: CreationOptional<string>;
  declare type: JobType;
  declare serviceId: ForeignKey<Service['id']> | null;
  declare serviceClientId: ForeignKey<ServiceClient['id']> | null;
  declare state: CreationOptional<JobState>;
  declare attemptCount: CreationOptional<number>;
  declare lastError: string | null;
  declare idempotencyKey: string | null;
  declare requestedBy: ForeignKey<User['id']> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    IntegrationJob.init(
      {
        id: uuidPk(),
        type: enumColumn(JobType),
        state: enumColumn(JobState, 'PENDING'),
        attemptCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        lastError: { type: DataTypes.TEXT, allowNull: true },
        idempotencyKey: { type: DataTypes.STRING(128), allowNull: true, unique: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'integration_jobs', modelName: 'IntegrationJob' },
    );
  }
}

/** Transactional outbox: written in the same DB transaction as the state change it describes. */
export class OutboxEvent extends Model<
  InferAttributes<OutboxEvent>,
  InferCreationAttributes<OutboxEvent>
> {
  declare id: CreationOptional<string>;
  declare type: string;
  declare aggregateType: string;
  declare aggregateId: string;
  declare payload: Record<string, unknown>;
  declare state: CreationOptional<OutboxState>;
  declare attempts: CreationOptional<number>;
  declare nextAttemptAt: CreationOptional<Date>;
  declare lockedAt: Date | null;
  declare lastError: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    OutboxEvent.init(
      {
        id: uuidPk(),
        type: { type: DataTypes.STRING(96), allowNull: false },
        aggregateType: { type: DataTypes.STRING(64), allowNull: false },
        aggregateId: { type: DataTypes.UUID, allowNull: false },
        payload: { type: DataTypes.JSONB, allowNull: false },
        state: enumColumn(OutboxState, 'PENDING'),
        attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
        nextAttemptAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
        lockedAt: { type: DataTypes.DATE, allowNull: true },
        lastError: { type: DataTypes.TEXT, allowNull: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'outbox_events', modelName: 'OutboxEvent' },
    );
  }
}

/** Append-only audit trail. Never store passwords, secrets or tokens in `metadata`. */
export class AuditLog extends Model<InferAttributes<AuditLog>, InferCreationAttributes<AuditLog>> {
  declare id: CreationOptional<string>;
  declare actorId: ForeignKey<User['id']> | null;
  declare action: string;
  declare targetType: string | null;
  declare targetId: string | null;
  declare organizationId: ForeignKey<Organization['id']> | null;
  declare result: AuditResult;
  declare requestId: string | null;
  declare ipAddress: string | null;
  declare metadata: Record<string, unknown> | null;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    AuditLog.init(
      {
        id: uuidPk(),
        action: { type: DataTypes.STRING(128), allowNull: false },
        targetType: { type: DataTypes.STRING(64), allowNull: true },
        targetId: { type: DataTypes.STRING(64), allowNull: true },
        result: enumColumn(AuditResult),
        requestId: { type: DataTypes.STRING(64), allowNull: true },
        ipAddress: { type: DataTypes.STRING(64), allowNull: true },
        metadata: { type: DataTypes.JSONB, allowNull: true },
        createdAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'audit_logs',
        modelName: 'AuditLog',
        updatedAt: false,
        hooks: {
          beforeUpdate() {
            throw new Error('Audit logs are append-only');
          },
          beforeDestroy() {
            throw new Error('Audit logs are append-only');
          },
        },
      },
    );
  }
}
