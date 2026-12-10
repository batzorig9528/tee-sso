import 'server-only';
import { unstable_rethrow } from 'next/navigation';
import { ValidationError } from 'sequelize';
import { ZodError, z } from 'zod';
import { DomainError } from '@/server/errors';
import type { ActionState } from '@/components/forms';

/** Run a server-action body and map domain/validation errors to form state. */
export async function runAction(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try {
    return (await fn()) ?? null;
  } catch (err) {
    unstable_rethrow(err); // let redirect()/notFound()/forbidden() through
    if (err instanceof DomainError) {
      const details = flattenDetails(err.details);
      return { error: err.message, details };
    }
    if (err instanceof ValidationError) {
      return { error: 'Оруулсан мэдээлэл буруу байна', details: err.errors.map((e) => `${e.path}: ${e.message}`) };
    }
    if (err instanceof ZodError) {
      return { error: 'Оруулсан мэдээлэл буруу байна', details: flattenDetails(z.flattenError(err).fieldErrors) };
    }
    console.error('[action]', err);
    return { error: 'Алдаа гарлаа. Дахин оролдоно уу.' };
  }
}

function flattenDetails(details: unknown): string[] | undefined {
  if (!details) return undefined;
  if (Array.isArray(details)) return details.map(String);
  if (typeof details === 'object') {
    return Object.entries(details as Record<string, unknown>).flatMap(([k, v]) =>
      Array.isArray(v) ? v.map((m) => `${k}: ${m}`) : [`${k}: ${String(v)}`],
    );
  }
  return [String(details)];
}

export const formString = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
};
export const formLines = (fd: FormData, key: string) =>
  formString(fd, key)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
