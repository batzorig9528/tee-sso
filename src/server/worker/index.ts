import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { unseal } from '@/server/crypto';
import { getIdp } from '@/server/idp';
import { purgeExpiredSessions } from '@/server/auth/session';
import { OutboxWorker } from './outbox-worker';

const globalForWorker = globalThis as unknown as { __teeWorker?: OutboxWorker; __teeSweeper?: NodeJS.Timeout };

export function createWorker() {
  return new OutboxWorker({
    db: getDb(),
    idp: getIdp(),
    issuer: env.TEE_ISSUER,
    urlPolicy: { domainAllowlist: env.SERVICE_DOMAIN_ALLOWLIST, allowInsecureLocalhost: env.ALLOW_INSECURE_LOCALHOST_REDIRECTS },
    resolveSecret: (ref) => (ref.startsWith('enc:') ? unseal(ref.slice(4), 'webhook') : null),
  });
}

/** Start the in-process outbox worker once per server process (monolith deployment). */
export function startBackgroundWorker() {
  if (!env.WORKER_ENABLED || globalForWorker.__teeWorker) return;
  const worker = createWorker();
  worker.start(env.WORKER_POLL_INTERVAL_MS);
  globalForWorker.__teeWorker = worker;
  globalForWorker.__teeSweeper = setInterval(() => {
    purgeExpiredSessions().catch(() => undefined);
  }, 15 * 60_000);
  globalForWorker.__teeSweeper.unref?.();
}
