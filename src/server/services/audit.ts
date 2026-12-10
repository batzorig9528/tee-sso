import 'server-only';
import type { Transaction } from 'sequelize';
import type { AuditResult } from '@/shared/contracts';
import { getDb } from '@/server/db';

const SENSITIVE_KEY = /(secret|token|password|credential|authorization|cookie)/i;

/** Remove anything that looks like a credential before it reaches the audit log. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 5 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([k, v]) => [
      k,
      SENSITIVE_KEY.test(k) ? '[REDACTED]' : redact(v, depth + 1),
    ]),
  );
}

export interface AuditEntry {
  actorId: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  organizationId?: string | null;
  result: AuditResult;
  requestId?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown> | null;
}

export async function audit(entry: AuditEntry, transaction?: Transaction): Promise<void> {
  await getDb().models.AuditLog.create(
    {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      organizationId: entry.organizationId ?? null,
      result: entry.result,
      requestId: entry.requestId ?? null,
      ipAddress: entry.ipAddress ?? null,
      metadata: entry.metadata ? (redact(entry.metadata) as Record<string, unknown>) : null,
    },
    { transaction },
  );
}
