import { z } from 'zod';
import { json, readJson, userRoute } from '@/server/http';
import { assignRole, listAssignments } from '@/server/services/roles';

export const GET = userRoute(async (req, ctx) => {
  const url = new URL(req.url);
  const q = z.object({ userId: z.uuid().optional(), organizationId: z.uuid().optional() }).parse({
    userId: url.searchParams.get('userId') ?? undefined,
    organizationId: url.searchParams.get('organizationId') ?? undefined,
  });
  return json({ data: await listAssignments(ctx.actor, q) }, { requestId: ctx.requestId });
});

const body = z.object({ userId: z.uuid(), roleId: z.uuid(), organizationId: z.uuid().nullable().default(null) });

/** Assign a scoped role (privilege-escalation checked, denials audited). */
export const POST = userRoute(async (req, ctx) => {
  const a = await assignRole(ctx.actor, body.parse(await readJson(req)));
  return json({ id: a.id }, { status: 201, requestId: ctx.requestId });
});
