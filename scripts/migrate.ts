import { createDatabase } from '@/server/db/connection';
import { createMigrator } from '@/server/db/migrator';
import { loadRootEnv } from './env';

async function main() {
  const command = process.argv[2] ?? 'up';
  const { url, logging } = loadRootEnv();
  const { sequelize } = createDatabase({ url, logging });
  const migrator = createMigrator(sequelize);
  try {
    if (command === 'up') {
      const done = await migrator.up();
      console.log(done.length ? `Applied: ${done.map((m) => m.name).join(', ')}` : 'Already up to date');
    } else if (command === 'down') {
      const undone = await migrator.down();
      console.log(undone.length ? `Reverted: ${undone.map((m) => m.name).join(', ')}` : 'Nothing to revert');
    } else if (command === 'status') {
      const executed = await migrator.executed();
      const pending = await migrator.pending();
      console.log('Executed:', executed.map((m) => m.name));
      console.log('Pending: ', pending.map((m) => m.name));
    } else {
      throw new Error(`Unknown command "${command}" (use up | down | status)`);
    }
  } finally {
    await sequelize.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
