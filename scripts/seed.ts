import { createDatabase } from '@/server/db/connection';
import { seed } from '@/server/db/seed/seed';
import { loadRootEnv } from './env';

async function main() {
  const { url, logging } = loadRootEnv();
  const isProduction = process.env.NODE_ENV === 'production';
  const dev = !isProduction && !process.argv.includes('--no-dev');
  const { sequelize, models } = createDatabase({ url, logging });
  try {
    await seed(sequelize, models, {
      dev,
      issuer: process.env.TEE_ISSUER,
      log: (m) => console.log(`  • ${m}`),
    });
    console.log(`Seed complete${dev ? ' (with dev fixtures)' : ''}`);
  } finally {
    await sequelize.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
