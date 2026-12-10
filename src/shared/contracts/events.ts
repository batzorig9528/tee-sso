/**
 * Outbox / integration event contracts. Payloads carry IDs only — no PII, no credentials.
 */

export interface EventEnvelope<TType extends string = string, TData = unknown> {
  id: string;
  type: TType;
  occurredAt: string;
  data: TData;
}

/** Internal command events consumed by the worker. */
export type InternalEvent =
  | EventEnvelope<'service.provision.requested', { jobId: string; serviceId: string }>
  | EventEnvelope<'service.disable.requested', { jobId: string; serviceId: string }>
  | EventEnvelope<'client.rotate_secret.requested', { jobId: string; serviceClientId: string }>;

/** Public integration events (webhooks, versioned). */
export const PublicEventTypes = [
  'user.created.v1',
  'user.suspended.v1',
  'membership.updated.v1',
  'role.assignment.changed.v1',
  'service.activated.v1',
  'service.disabled.v1',
] as const;
export type PublicEventType = (typeof PublicEventTypes)[number];

export type OutboxEventType = InternalEvent['type'] | PublicEventType;
