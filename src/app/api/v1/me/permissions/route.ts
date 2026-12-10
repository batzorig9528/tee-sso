import { json, userRoute } from '@/server/http';
import { getMyPermissions } from '@/server/services/access';

/** GET /api/v1/me/permissions?organizationId= — effective permissions (platform scope if no org). */
export const GET = userRoute(async (req, ctx) => {
  const org = new URL(req.url).searchParams.get('organizationId');
  return json(await getMyPermissions(ctx.actor.userId, org), { requestId: ctx.requestId });
});
