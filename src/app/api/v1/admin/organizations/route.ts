import { z } from 'zod';
import { json, readJson, userRoute } from '@/server/http';
import { createOrganization, listOrganizations } from '@/server/services/organizations';

export const GET = userRoute(async (_req, ctx) => json({ data: await listOrganizations(ctx.actor) }, { requestId: ctx.requestId }));

const createBody = z.object({
  code: z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/),
  name: z.string().trim().min(2).max(200),
  parentId: z.uuid().nullish(),
});

export const POST = userRoute(async (req, ctx) =>
  json(await createOrganization(ctx.actor, createBody.parse(await readJson(req))), { status: 201, requestId: ctx.requestId }),
);
