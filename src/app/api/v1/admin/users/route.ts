import { z } from 'zod';
import { UserStatus } from '@/shared/contracts';
import { json, pageParams, readJson, userRoute } from '@/server/http';
import { createUser, listUsers, toUserDto } from '@/server/services/users';

export const GET = userRoute(async (req, ctx) => {
  const url = new URL(req.url);
  const status = z.enum(UserStatus).optional().parse(url.searchParams.get('status') ?? undefined);
  return json(await listUsers(ctx.actor, { q: url.searchParams.get('q') ?? undefined, status, ...pageParams(url) }), { requestId: ctx.requestId });
});

const createBody = z.object({ email: z.email(), displayName: z.string().min(2).max(200), password: z.string().min(12).max(256) });

/** Register a user directly (SSO account + temporary password, changed at first login). */
export const POST = userRoute(async (req, ctx) => {
  const user = await createUser(ctx.actor, createBody.parse(await readJson(req)));
  return json(toUserDto(user), { status: 201, requestId: ctx.requestId });
});
