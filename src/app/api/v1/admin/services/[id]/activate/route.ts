import { json, one, userRoute, uuid } from '@/server/http';
import { activateService } from '@/server/services/registry';

export const POST = userRoute(async (_req, ctx, p) => json(await activateService(ctx.actor, uuid.parse(one(p.id))), { requestId: ctx.requestId }));
