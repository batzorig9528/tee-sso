import 'server-only';
import { cache } from 'react';
import { forbidden, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { getDb, type User } from '@/server/db';
import { getGlobalPermissions, type Actor } from '@/server/services/permissions';
import { getSession } from './session';

export interface Viewer {
  user: User;
  actor: Actor;
}

/** Current signed-in, ACTIVE user for this request (deduplicated per render). */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getSession();
  if (!session) return null;
  const user = await getDb().models.User.findByPk(session.userId);
  if (!user || user.status !== 'ACTIVE') return null;
  const h = await headers();
  return {
    user,
    actor: {
      userId: user.id,
      global: await getGlobalPermissions(user.id),
      requestId: h.get('x-request-id') ?? crypto.randomUUID(),
      ipAddress: h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    },
  };
});

export async function requireViewer(returnTo = '/'): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
  return viewer;
}

/** Require a platform-scope permission; renders the 403 page otherwise. */
export async function requirePermission(permission: string, returnTo = '/admin'): Promise<Viewer> {
  const viewer = await requireViewer(returnTo);
  if (!viewer.actor.global.has(permission)) forbidden();
  return viewer;
}

/** Admin area entry: any of the platform permissions grants access to the backoffice shell. */
export async function requireAdmin(returnTo = '/admin'): Promise<Viewer> {
  const viewer = await requireViewer(returnTo);
  if (![...viewer.actor.global].some((p) => p.startsWith('platform.'))) forbidden();
  return viewer;
}
