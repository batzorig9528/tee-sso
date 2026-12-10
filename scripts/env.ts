import path from 'node:path';
import { config } from 'dotenv';

/** Load the project .env (CLI scripts live in scripts/). */
export function loadRootEnv() {
  config({ path: path.resolve(__dirname, '../.env'), quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env)');
  return { url, logging: process.env.DATABASE_LOGGING === 'true' };
}
