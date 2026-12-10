import 'server-only';
import type { Transaction } from 'sequelize';
import type { OutboxEventType } from '@/shared/contracts';
import { getDb } from '@/server/db';

/** Write an outbox event inside the caller's transaction (atomic with the state change). */
export async function enqueue(
  transaction: Transaction,
  type: OutboxEventType,
  aggregate: { type: string; id: string },
  data: Record<string, unknown>,
): Promise<void> {
  await getDb().models.OutboxEvent.create(
    {
      type,
      aggregateType: aggregate.type,
      aggregateId: aggregate.id,
      payload: { occurredAt: new Date().toISOString(), data },
      lockedAt: null,
      lastError: null,
    },
    { transaction },
  );
}
