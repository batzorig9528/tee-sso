import type { QueryInterface, Sequelize } from 'sequelize';
import { SequelizeStorage, Umzug, type MigrationParams } from 'umzug';
import * as m0001 from './migrations/0001-initial-schema';
import * as m0002 from './migrations/0002-web-sessions';

export type MigrationFn = (params: MigrationParams<QueryInterface>) => Promise<void>;

/**
 * Migrations are listed explicitly (not globbed) so the same list works from
 * TypeScript sources (tsx) and compiled output (dist). Append new ones at the end;
 * never edit an applied migration.
 */
const MIGRATIONS: { name: string; up: MigrationFn; down: MigrationFn }[] = [
  { name: '0001-initial-schema', ...m0001 },
  { name: '0002-web-sessions', ...m0002 },
];

export function createMigrator(sequelize: Sequelize) {
  return new Umzug<QueryInterface>({
    migrations: MIGRATIONS,
    context: sequelize.getQueryInterface(),
    storage: new SequelizeStorage({ sequelize, tableName: 'sequelize_meta' }),
    logger: console,
  });
}
