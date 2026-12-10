import { json, one, userRoute, uuid } from '@/server/http';
import { archiveService } from '@/server/services/registry';

export const POST = userRoute(async (_req, ctx, p) => json(await archiveService(ctx.actor, uuid.parse(one(p.id))), { requestId: ctx.requestId }));
