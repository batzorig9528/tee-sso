import pg from 'pg';
import { Sequelize, type Options } from 'sequelize';
import { initModels, type Models } from './models';

export interface CreateDatabaseOptions {
  url: string;
  logging?: boolean;
  pool?: Options['pool'];
}

export interface Database {
  sequelize: Sequelize;
  models: Models;
}

/**
 * Create a Sequelize instance for the platform DB and register all models.
 * The Keycloak identity DB is never touched from here.
 */
export function createDatabase(options: CreateDatabaseOptions): Database {
  const sequelize = new Sequelize(options.url, {
    dialect: 'postgres',
    // Explicit driver: Sequelize's dynamic require does not survive bundling.
    dialectModule: pg,
    logging: options.logging ? (sql) => console.debug(sql) : false,
    pool: options.pool ?? { max: 10, min: 0, acquire: 30_000, idle: 10_000 },
    define: {
      underscored: true,
      timestamps: true,
    },
    // Always store/compare timestamps in UTC.
    timezone: '+00:00',
  });
  const models = initModels(sequelize);
  return { sequelize, models };
}
