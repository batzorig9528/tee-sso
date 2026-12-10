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
import {
  ClientType,
  IntegrationType,
  OrganizationStatus,
  RedirectUriKind,
  ServiceAccessMode,
  ServiceClientStatus,
  ServiceProtocol,
  ServiceStatus,
  WebhookStatus,
} from '@/shared/contracts';
import { enumColumn, uuidPk } from './helpers';
import type { Organization } from './organization';
import type { Permission } from './rbac';
import type { User } from './identity';

const CODE_PATTERN = /^[a-z][a-z0-9-]{1,63}$/;
const NAMESPACE_PATTERN = /^[a-z][a-z0-9_]{1,31}$/;

export class Service extends Model<InferAttributes<Service>, InferCreationAttributes<Service>> {
  declare id: CreationOptional<string>;
  declare code: string;
  declare permissionNamespace: string;
  declare name: string;
  declare description: string | null;
  declare domain: string;
  declare launchUrl: string;
  declare iconKey: string | null;
  declare category: string | null;
  declare sortOrder: CreationOptional<number>;
  declare protocol: CreationOptional<ServiceProtocol>;
  declare accessMode: CreationOptional<ServiceAccessMode>;
  declare status: CreationOptional<ServiceStatus>;
  declare integrationType: CreationOptional<IntegrationType>;
  declare createdBy: ForeignKey<User['id']> | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare clients?: NonAttribute<ServiceClient[]>;
  declare permissions?: NonAttribute<Permission[]>;
  declare allowedOrganizations?: NonAttribute<ServiceOrganization[]>;

  static initModel(sequelize: Sequelize) {
    Service.init(
      {
        id: uuidPk(),
        code: { type: DataTypes.STRING(64), allowNull: false, unique: true, validate: { is: CODE_PATTERN } },
        permissionNamespace: {
          type: DataTypes.STRING(32),
          allowNull: false,
          unique: true,
          validate: { is: NAMESPACE_PATTERN, notIn: [['platform']] },
        },
        name: { type: DataTypes.STRING(200), allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        domain: { type: DataTypes.STRING(253), allowNull: false },
        // Validated by the URL policy (src/shared/policy/urls.ts), which is stricter than isUrl.
        launchUrl: { type: DataTypes.STRING(2048), allowNull: false },
        iconKey: { type: DataTypes.STRING(64), allowNull: true },
        category: { type: DataTypes.STRING(64), allowNull: true },
        sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 100 },
        protocol: enumColumn(ServiceProtocol, 'OIDC'),
        accessMode: enumColumn(ServiceAccessMode, 'RESTRICTED'),
        status: enumColumn(ServiceStatus, 'DRAFT'),
        integrationType: enumColumn(IntegrationType, 'NONE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'services', modelName: 'Service' },
    );
  }
}

/**
 * An OIDC client of a service. `clientId` is our stable identifier; `providerClientId`
 * is Keycloak's internal client UUID (set once provisioned). Secrets are never stored
 * here — only a reference to where the secret lives.
 */
export class ServiceClient extends Model<
  InferAttributes<ServiceClient>,
  InferCreationAttributes<ServiceClient>
> {
  declare id: CreationOptional<string>;
  declare serviceId: ForeignKey<Service['id']>;
  declare clientId: string;
  declare providerClientId: string | null;
  declare type: ClientType;
  declare secretRef: string | null;
  declare status: CreationOptional<ServiceClientStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare service?: NonAttribute<Service>;
  declare redirectUris?: NonAttribute<ServiceRedirectUri[]>;

  static initModel(sequelize: Sequelize) {
    ServiceClient.init(
      {
        id: uuidPk(),
        clientId: {
          type: DataTypes.STRING(128),
          allowNull: false,
          unique: true,
          validate: { is: /^[a-z][a-z0-9-]{1,127}$/ },
        },
        providerClientId: { type: DataTypes.STRING(64), allowNull: true },
        type: enumColumn(ClientType),
        secretRef: { type: DataTypes.STRING(500), allowNull: true },
        status: enumColumn(ServiceClientStatus, 'PENDING'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'service_clients', modelName: 'ServiceClient' },
    );
  }
}

export class ServiceRedirectUri extends Model<
  InferAttributes<ServiceRedirectUri>,
  InferCreationAttributes<ServiceRedirectUri>
> {
  declare id: CreationOptional<string>;
  declare serviceClientId: ForeignKey<ServiceClient['id']>;
  declare uri: string;
  declare kind: RedirectUriKind;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    ServiceRedirectUri.init(
      {
        id: uuidPk(),
        uri: { type: DataTypes.STRING(2048), allowNull: false },
        kind: enumColumn(RedirectUriKind),
        createdAt: DataTypes.DATE,
      },
      {
        sequelize,
        tableName: 'service_redirect_uris',
        modelName: 'ServiceRedirectUri',
        updatedAt: false,
        indexes: [{ unique: true, fields: ['service_client_id', 'uri', 'kind'] }],
      },
    );
  }
}

/** Optional tenant allowlist. If a service has any rows here, only those organizations may use it. */
export class ServiceOrganization extends Model<
  InferAttributes<ServiceOrganization>,
  InferCreationAttributes<ServiceOrganization>
> {
  declare serviceId: ForeignKey<Service['id']>;
  declare organizationId: ForeignKey<Organization['id']>;
  declare status: CreationOptional<OrganizationStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    ServiceOrganization.init(
      {
        serviceId: { type: DataTypes.UUID, primaryKey: true },
        organizationId: { type: DataTypes.UUID, primaryKey: true },
        status: enumColumn(OrganizationStatus, 'ACTIVE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'service_organizations', modelName: 'ServiceOrganization' },
    );
  }
}

export class WebhookSubscription extends Model<
  InferAttributes<WebhookSubscription>,
  InferCreationAttributes<WebhookSubscription>
> {
  declare id: CreationOptional<string>;
  declare serviceId: ForeignKey<Service['id']>;
  declare endpoint: string;
  declare secretRef: string | null;
  declare events: CreationOptional<string[]>;
  declare status: CreationOptional<WebhookStatus>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize) {
    WebhookSubscription.init(
      {
        id: uuidPk(),
        endpoint: { type: DataTypes.STRING(2048), allowNull: false },
        secretRef: { type: DataTypes.STRING(500), allowNull: true },
        events: { type: DataTypes.ARRAY(DataTypes.STRING(64)), allowNull: false, defaultValue: [] },
        status: enumColumn(WebhookStatus, 'ACTIVE'),
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, tableName: 'webhook_subscriptions', modelName: 'WebhookSubscription' },
    );
  }
}
