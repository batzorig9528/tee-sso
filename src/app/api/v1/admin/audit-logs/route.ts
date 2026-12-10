import { z } from 'zod';
import { AuditResult } from '@/shared/contracts';
import { json, pageParams, userRoute } from '@/server/http';
import { listAuditLogs } from '@/server/services/dashboard';

export const GET = userRoute(async (req, ctx) => {
  const url = new URL(req.url);
  const q = z
    .object({ action: z.string().max(128).optional(), result: z.enum(AuditResult).optional(), actorId: z.uuid().optional(), targetId: z.string().max(64).optional() })
    .parse(Object.fromEntries(['action', 'result', 'actorId', 'targetId'].flatMap((k) => (url.searchParams.get(k) ? [[k, url.searchParams.get(k)]] : []))));
  return json(await listAuditLogs(ctx.actor, { ...q, ...pageParams(url) }), { requestId: ctx.requestId });
});
