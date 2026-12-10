import { json, one, readJson, userRoute, uuid } from '@/server/http';
import { getService, updateService } from '@/server/services/registry';

export const GET = userRoute(async (_req, ctx, p) => json(await getService(ctx.actor, uuid.parse(one(p.id))), { requestId: ctx.requestId }));

export const PATCH = userRoute(async (req, ctx, p) =>
  json(await updateService(ctx.actor, uuid.parse(one(p.id)), await readJson(req)), { requestId: ctx.requestId }),
);
