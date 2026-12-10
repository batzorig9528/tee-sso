import { z } from 'zod';
import { json, one, readJson, userRoute, uuid } from '@/server/http';
import { removeMember, upsertMember } from '@/server/services/organizations';

const putBody = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']).default('ACTIVE') });

export const PUT = userRoute(async (req, ctx, p) => {
  const body = req.headers.get('content-length') === '0' ? {} : await readJson(req).catch(() => ({}));
  await upsertMember(ctx.actor, uuid.parse(one(p.id)), uuid.parse(one(p.userId)), putBody.parse(body).status);
  return json({ ok: true }, { requestId: ctx.requestId });
});

export const DELETE = userRoute(async (_req, ctx, p) => {
  await removeMember(ctx.actor, uuid.parse(one(p.id)), uuid.parse(one(p.userId)));
  return json({ ok: true }, { requestId: ctx.requestId });
});
