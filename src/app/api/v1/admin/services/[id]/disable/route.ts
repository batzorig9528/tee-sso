import { json, one, userRoute, uuid } from '@/server/http';
import { disableService } from '@/server/services/registry';

/** Async: 202 + operation id. Supports the Idempotency-Key header. */
export const POST = userRoute(async (req, ctx, p) => {
  const key = req.headers.get('idempotency-key')?.slice(0, 128) ?? null;
  const result = await disableService(ctx.actor, uuid.parse(one(p.id)), key);
  return json(result, { status: 202, requestId: ctx.requestId });
});
