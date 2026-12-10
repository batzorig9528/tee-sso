import { z } from 'zod';
import { RoleScope } from '@/shared/contracts';
import { json, readJson, userRoute } from '@/server/http';
import { createRole, listRoles } from '@/server/services/roles';

export const GET = userRoute(async (req, ctx) => {
  const org = z.uuid().optional().parse(new URL(req.url).searchParams.get('organizationId') ?? undefined);
  return json({ data: await listRoles(ctx.actor, org) }, { requestId: ctx.requestId });
});

const createBody = z.object({
  code: z.string().regex(/^[a-z][a-z0-9_-]{1,63}$/),
  name: z.string().trim().min(2).max(200),
  description: z.string().max(2000).nullish(),
  scope: z.enum(RoleScope),
  organizationId: z.uuid().nullish(),
  permissions: z.array(z.string()).max(200).default([]),
});

export const POST = userRoute(async (req, ctx) => {
  const role = await createRole(ctx.actor, createBody.parse(await readJson(req)));
  return json({ id: role.id }, { status: 201, requestId: ctx.requestId });
});
