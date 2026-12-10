import { json, userRoute } from '@/server/http';
import { listPermissions } from '@/server/services/roles';

export const GET = userRoute(async (_req, ctx) => json({ data: await listPermissions() }, { requestId: ctx.requestId }));
