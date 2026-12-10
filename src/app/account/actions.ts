'use server';

import { revalidatePath } from 'next/cache';
import { Op } from 'sequelize';
import { requireViewer } from '@/server/auth/viewer';
import { getSession } from '@/server/auth/session';
import { getDb } from '@/server/db';
import { audit } from '@/server/services/audit';

export async function revokeSession(formData: FormData) {
  const viewer = await requireViewer('/account');
  const id = String(formData.get('id') ?? '');
  // Scoped to the viewer's own sessions (IDOR-safe).
  const n = await getDb().models.WebSession.destroy({ where: { id, userId: viewer.user.id } });
  if (n) await audit({ actorId: viewer.user.id, action: 'session.revoke', targetType: 'user', targetId: viewer.user.id, result: 'SUCCESS' });
  revalidatePath('/account');
}

export async function revokeOtherSessions() {
  const viewer = await requireViewer('/account');
  const current = await getSession();
  await getDb().models.WebSession.destroy({ where: { userId: viewer.user.id, id: { [Op.ne]: current?.id ?? '' } } });
  await audit({ actorId: viewer.user.id, action: 'session.revoke_others', targetType: 'user', targetId: viewer.user.id, result: 'SUCCESS' });
  revalidatePath('/account');
}
