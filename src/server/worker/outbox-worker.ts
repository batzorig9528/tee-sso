import { createHmac } from 'node:crypto';
import { QueryTypes } from 'sequelize';
import { PublicEventTypes, type PublicEventType } from '@/shared/contracts';
import { checkServiceUrl, type UrlPolicy } from '@/shared/policy';
import type { Database } from '@/server/db/connection';
import type { OutboxEvent } from '@/server/db/models';
import type { IdentityProviderAdapter } from '@/server/idp/adapter';

const MAX_ATTEMPTS = 8;
const BATCH = 10;
const STALE_LOCK_MINUTES = 5;

export interface WorkerDeps {
  db: Database;
  idp: IdentityProviderAdapter;
  issuer: string;
  urlPolicy: UrlPolicy;
  /** Decrypt a stored webhook secret reference. */
  resolveSecret: (secretRef: string) => string | null;
  log?: Pick<Console, 'info' | 'warn' | 'error'>;
}

/** Exponential backoff with jitter: 5s, 10s, 20s … capped at 10 min. */
export function backoffMs(attempt: number): number {
  const base = Math.min(5_000 * 2 ** Math.max(attempt - 1, 0), 600_000);
  return base + Math.floor(Math.random() * 1_000);
}

class PermanentError extends Error {}

/**
 * Transactional-outbox processor. Claims events with FOR UPDATE SKIP LOCKED so several
 * app instances can run it safely; every handler is idempotent (keyed by job/event id),
 * delivery is at-least-once.
 */
export class OutboxWorker {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private readonly log: Pick<Console, 'info' | 'warn' | 'error'>;

  constructor(private readonly deps: WorkerDeps) {
    this.log = deps.log ?? console;
  }

  start(intervalMs: number) {
    if (this.timer) return;
    const tick = async () => {
      try {
        await this.runOnce();
      } catch (err) {
        this.log.error('[outbox] tick failed:', err instanceof Error ? err.message : err);
      } finally {
        this.timer = setTimeout(tick, intervalMs);
        this.timer.unref?.();
      }
    };
    this.timer = setTimeout(tick, 500);
    this.timer.unref?.();
    this.log.info(`[outbox] worker started (every ${intervalMs}ms)`);
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Process one batch. Returns the number of events handled. */
  async runOnce(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    try {
      const events = await this.claim();
      for (const e of events) await this.process(e);
      return events.length;
    } finally {
      this.running = false;
    }
  }

  private async claim(): Promise<OutboxEvent[]> {
    const { sequelize, models } = this.deps.db;
    const rows = await sequelize.query<{ id: string }>(
      `UPDATE outbox_events SET state = 'PROCESSING', locked_at = now(), attempts = attempts + 1, updated_at = now()
        WHERE id IN (
          SELECT id FROM outbox_events
           WHERE (state = 'PENDING' AND next_attempt_at <= now())
              OR (state = 'PROCESSING' AND locked_at < now() - interval '${STALE_LOCK_MINUTES} minutes')
           ORDER BY created_at
           LIMIT ${BATCH}
           FOR UPDATE SKIP LOCKED)
        RETURNING id`,
      { type: QueryTypes.SELECT },
    );
    if (!rows.length) return [];
    return models.OutboxEvent.findAll({ where: { id: rows.map((r) => r.id) }, order: [['createdAt', 'ASC']] });
  }

  private async process(event: OutboxEvent) {
    try {
      await this.handle(event);
      await event.update({ state: 'DONE', lockedAt: null, lastError: null });
    } catch (err) {
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 1000);
      const terminal = err instanceof PermanentError || event.attempts >= MAX_ATTEMPTS;
      this.log.warn(`[outbox] ${event.type} ${event.id} attempt ${event.attempts} failed: ${message}`);
      await event.update({
        state: terminal ? 'DEAD' : 'PENDING',
        lockedAt: null,
        lastError: message,
        nextAttemptAt: new Date(Date.now() + backoffMs(event.attempts)),
      });
      await this.onFailure(event, message, terminal);
    }
  }

  private data<T>(event: OutboxEvent): T {
    return (event.payload as { data: T }).data;
  }

  private async handle(event: OutboxEvent) {
    switch (event.type) {
      case 'service.provision.requested':
        return this.provision(this.data(event));
      case 'service.disable.requested':
        return this.disable(this.data(event));
      case 'client.rotate_secret.requested':
        return this.rotateSecret(this.data(event));
      default:
        if ((PublicEventTypes as readonly string[]).includes(event.type)) {
          if (event.type === 'user.suspended.v1') await this.logoutSuspendedUser(this.data(event));
          return this.deliverWebhooks(event, event.type as PublicEventType);
        }
        throw new PermanentError(`Unknown event type ${event.type}`);
    }
  }

  private async startJob(jobId: string) {
    const job = await this.deps.db.models.IntegrationJob.findByPk(jobId);
    if (!job) throw new PermanentError(`Job ${jobId} not found`);
    if (job.state === 'SUCCEEDED') return null; // idempotent replay
    await job.update({ state: 'RUNNING', attemptCount: job.attemptCount + 1 });
    return job;
  }

  private async provision({ jobId, serviceId, keepState }: { jobId: string; serviceId: string; keepState?: boolean }) {
    const job = await this.startJob(jobId);
    if (!job) return;
    const { models } = this.deps.db;
    const service = await models.Service.findByPk(serviceId, {
      include: [{ model: models.ServiceClient, as: 'clients', include: [{ model: models.ServiceRedirectUri, as: 'redirectUris' }] }],
    });
    if (!service) throw new PermanentError('Service not found');
    if (!keepState && service.status !== 'PROVISIONING') throw new PermanentError(`Service is ${service.status}, not PROVISIONING`);

    for (const client of service.clients ?? []) {
      const uris = client.redirectUris ?? [];
      // Re-validate against current policy before pushing anything to the IdP.
      for (const r of uris) {
        const check = checkServiceUrl(r.uri, service.domain, this.deps.urlPolicy);
        if (!check.ok) throw new PermanentError(`Redirect URI rejected: ${check.reason}`);
      }
      const { providerClientId } = await this.deps.idp.upsertClient({
        clientId: client.clientId,
        name: service.name,
        type: client.type,
        redirectUris: uris.filter((r) => r.kind === 'LOGIN').map((r) => r.uri),
        postLogoutRedirectUris: uris.filter((r) => r.kind === 'POST_LOGOUT').map((r) => r.uri),
        requirePkce: client.type === 'PUBLIC' || service.integrationType !== 'MOODLE',
      });
      await client.update({
        providerClientId,
        status: 'PROVISIONED',
        secretRef: client.type === 'CONFIDENTIAL' ? `keycloak:clients/${providerClientId}/client-secret` : null,
      });
    }
    await job.update({ state: 'SUCCEEDED', lastError: null });
    this.log.info(`[outbox] provisioned ${service.code}`);
  }

  private async disable({ jobId, serviceId }: { jobId: string; serviceId: string }) {
    const job = await this.startJob(jobId);
    if (!job) return;
    const { models } = this.deps.db;
    const service = await models.Service.findByPk(serviceId, { include: [{ model: models.ServiceClient, as: 'clients' }] });
    if (!service) throw new PermanentError('Service not found');
    if (service.status !== 'DISABLING') throw new PermanentError(`Service is ${service.status}, not DISABLING`);
    for (const client of service.clients ?? []) {
      if (client.providerClientId) await this.deps.idp.disableClient(client.providerClientId);
      await client.update({ status: 'DISABLED' });
    }
    if (service.integrationType === 'MOODLE') {
      // Disabling the Keycloak client does not end Moodle's local sessions (README §6.4).
      // Until the Moodle adapter exists this is a partial failure, never reported as success.
      throw new PermanentError('IdP client disabled, but Moodle local sessions were not revoked (Moodle adapter not configured)');
    }
    await service.update({ status: 'DISABLED' });
    await job.update({ state: 'SUCCEEDED', lastError: null });
    this.log.info(`[outbox] disabled ${service.code}`);
  }

  private async rotateSecret({ jobId, serviceClientId }: { jobId: string; serviceClientId: string }) {
    const job = await this.startJob(jobId);
    if (!job) return;
    const client = await this.deps.db.models.ServiceClient.findByPk(serviceClientId);
    if (!client?.providerClientId) throw new PermanentError('Client not provisioned');
    const { secretRef } = await this.deps.idp.rotateClientSecret(client.providerClientId);
    await client.update({ secretRef });
    await job.update({ state: 'SUCCEEDED', lastError: null });
  }

  private async logoutSuspendedUser({ userId }: { userId: string }) {
    const identities = await this.deps.db.models.UserIdentity.findAll({ where: { userId, issuer: this.deps.issuer } });
    const user = await this.deps.db.models.User.findByPk(userId);
    if (!user || user.status !== 'SUSPENDED') return; // reactivated in the meantime
    for (const i of identities) await this.deps.idp.logoutUser(i.subject);
  }

  /** Signed (HMAC-SHA256 over `${timestamp}.${body}`) at-least-once webhook delivery. */
  private async deliverWebhooks(event: OutboxEvent, type: PublicEventType) {
    const { models } = this.deps.db;
    const subs = await models.WebhookSubscription.findAll({
      where: { status: 'ACTIVE' },
      include: [{ model: models.Service, as: 'service', where: { status: 'ACTIVE' } }],
    });
    const body = JSON.stringify({ id: event.id, type, occurredAt: (event.payload as { occurredAt: string }).occurredAt, data: this.data(event) });
    for (const sub of subs) {
      if (!sub.events.includes(type)) continue;
      const service = (sub as unknown as { service: { domain: string } }).service;
      const check = checkServiceUrl(sub.endpoint, service.domain, this.deps.urlPolicy);
      if (!check.ok) {
        this.log.warn(`[outbox] webhook ${sub.id} skipped: ${check.reason}`);
        continue;
      }
      const secret = sub.secretRef ? this.deps.resolveSecret(sub.secretRef) : null;
      if (!secret) {
        this.log.warn(`[outbox] webhook ${sub.id} skipped: no signing secret`);
        continue;
      }
      const ts = Math.floor(Date.now() / 1000).toString();
      const signature = createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
      const res = await fetch(sub.endpoint, {
        method: 'POST',
        redirect: 'error', // SSRF: never follow redirects off the allowlisted host
        headers: {
          'content-type': 'application/json',
          'tee-event-id': event.id,
          'tee-event-type': type,
          'tee-timestamp': ts,
          'tee-signature': `v1=${signature}`,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Webhook ${sub.id} responded ${res.status}`);
    }
  }

  private async onFailure(event: OutboxEvent, message: string, terminal: boolean) {
    const { models } = this.deps.db;
    const data = this.data<{ jobId?: string; serviceId?: string; keepState?: boolean }>(event);
    if (!data?.jobId) return;
    const job = await models.IntegrationJob.findByPk(data.jobId);
    if (!job) return;
    await job.update({ state: terminal ? 'FAILED' : 'PENDING', lastError: message });
    if (!terminal || !data.serviceId || data.keepState) return;
    // Provisioning/disable gave up: surface it on the service (default deny remains).
    const service = await models.Service.findByPk(data.serviceId);
    if (service && (service.status === 'PROVISIONING' || service.status === 'DISABLING')) {
      await service.update({ status: 'ERROR' });
    }
  }
}
