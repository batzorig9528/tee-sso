import { json, one, userRoute, uuid } from '@/server/http';
import { getOperation } from '@/server/services/registry';

export const GET = userRoute(async (_req, ctx, p) => json(await getOperation(ctx.actor, uuid.parse(one(p.id))), { requestId: ctx.requestId }));
