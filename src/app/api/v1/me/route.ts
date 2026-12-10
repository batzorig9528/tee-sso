import { json, userRoute } from '@/server/http';
import { getMe } from '@/server/services/access';

/** GET /api/v1/me — current profile and active organizations. */
export const GET = userRoute(async (_req, ctx) => json(await getMe(ctx.actor.userId), { requestId: ctx.requestId }));
