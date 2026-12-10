import { z } from 'zod';
import { json, one, readJson, userRoute, uuid } from '@/server/http';
import { getUser, toUserDto, updateUser } from '@/server/services/users';

export const GET = userRoute(async (_req, ctx, p) => json(toUserDto(await getUser(ctx.actor, uuid.parse(one(p.id)))), { requestId: ctx.requestId }));

const patchBody = z.object({ displayName: z.string().max(200).nullish(), locale: z.enum(['mn', 'en']).optional() });

export const PATCH = userRoute(async (req, ctx, p) => {
  const user = await updateUser(ctx.actor, uuid.parse(one(p.id)), patchBody.parse(await readJson(req)));
  return json(toUserDto(user), { requestId: ctx.requestId });
});
