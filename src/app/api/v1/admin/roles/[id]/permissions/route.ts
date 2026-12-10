import { z } from 'zod';
import { json, one, readJson, userRoute, uuid } from '@/server/http';
import { setRolePermissions } from '@/server/services/roles';

const body = z.object({ permissions: z.array(z.string()).max(500) });

/** PUT replaces the full permission set of the role. */
export const PUT = userRoute(async (req, ctx, p) => {
  await setRolePermissions(ctx.actor, uuid.parse(one(p.id)), body.parse(await readJson(req)).permissions);
  return json({ ok: true }, { requestId: ctx.requestId });
});
