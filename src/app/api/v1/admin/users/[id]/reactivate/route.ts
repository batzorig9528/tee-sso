import { json, one, userRoute, uuid } from '@/server/http';
import { setUserStatus, toUserDto } from '@/server/services/users';

export const POST = userRoute(async (_req, ctx, p) =>
  json(toUserDto(await setUserStatus(ctx.actor, uuid.parse(one(p.id)), 'ACTIVE')), { requestId: ctx.requestId }),
);
