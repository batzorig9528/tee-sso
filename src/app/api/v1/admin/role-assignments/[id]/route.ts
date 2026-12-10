import { json, one, userRoute, uuid } from '@/server/http';
import { revokeAssignment } from '@/server/services/roles';

export const DELETE = userRoute(async (_req, ctx, p) => {
  await revokeAssignment(ctx.actor, uuid.parse(one(p.id)));
  return json({ ok: true }, { requestId: ctx.requestId });
});
