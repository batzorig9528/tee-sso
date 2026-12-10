import { json, userRoute } from '@/server/http';
import { getMyServices } from '@/server/services/access';

/** GET /api/v1/me/services?organizationId= — ACTIVE services the user may launch in that organization. */
export const GET = userRoute(async (req, ctx) => {
  const org = new URL(req.url).searchParams.get('organizationId');
  return json(await getMyServices(ctx.actor.userId, org), { requestId: ctx.requestId });
});
