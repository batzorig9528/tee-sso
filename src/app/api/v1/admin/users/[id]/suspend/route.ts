import { json, one, userRoute, uuid } from '@/server/http';
import { setUserStatus, toUserDto } from '@/server/services/users';

/** Suspend + revoke: immediate deny, web sessions revoked, IdP sessions logged out by the worker. */
export const POST = userRoute(async (_req, ctx, p) =>
  json(toUserDto(await setUserStatus(ctx.actor, uuid.parse(one(p.id)), 'SUSPENDED')), { requestId: ctx.requestId }),
);
