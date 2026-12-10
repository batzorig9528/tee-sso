import 'server-only';
import { createDatabase, type Database } from './connection';
import { models as currentModels } from './models';
import { env } from '@/server/env';

/**
 * One Sequelize instance per *models module instance*. Next.js may load this module in
 * more than one bundle (e.g. instrumentation vs. app routes), and Sequelize model classes
 * can only be bound to one instance — so each bundle gets its own, created once and reused
 * across dev hot reloads.
 */
const globalForDb = globalThis as unknown as { __teeDbs?: WeakMap<object, Database> };

export function getDb(): Database {
  globalForDb.__teeDbs ??= new WeakMap();
  let db = globalForDb.__teeDbs.get(currentModels);
  if (!db) {
    db = createDatabase({ url: env.DATABASE_URL, logging: env.DATABASE_LOGGING });
    globalForDb.__teeDbs.set(currentModels, db);
  }
  return db;
}

export * from './models';
