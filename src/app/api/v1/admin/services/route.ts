import { z } from 'zod';
import { ServiceStatus } from '@/shared/contracts';
import { json, readJson, userRoute } from '@/server/http';
import { createService, listServices } from '@/server/services/registry';

export const GET = userRoute(async (req, ctx) => {
  const url = new URL(req.url);
  const status = z.enum(ServiceStatus).optional().parse(url.searchParams.get('status') ?? undefined);
  return json({ data: await listServices(ctx.actor, { status, includeArchived: url.searchParams.get('includeArchived') === 'true' }) }, { requestId: ctx.requestId });
});

/** Register a service (DRAFT). Body follows README §6.1. */
export const POST = userRoute(async (req, ctx) =>
  json(await createService(ctx.actor, await readJson(req)), { status: 201, requestId: ctx.requestId }),
);
