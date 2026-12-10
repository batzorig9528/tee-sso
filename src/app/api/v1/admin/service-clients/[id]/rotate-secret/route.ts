import { json, one, userRoute, uuid } from '@/server/http';
import { rotateClientSecret } from '@/server/services/registry';

export const POST = userRoute(async (_req, ctx, p) =>
  json(await rotateClientSecret(ctx.actor, uuid.parse(one(p.id))), { status: 202, requestId: ctx.requestId }),
);
