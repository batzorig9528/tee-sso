import { z } from 'zod';
import { json, readJson, serviceRoute } from '@/server/http';
import { checkServiceAccess } from '@/server/services/access';

const body = z.object({
  subject: z.string().min(1).max(255),
  organizationId: z.uuid(),
  permission: z.string().regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/).optional(),
});

/**
 * POST /api/v1/internal/access/check — called by a registered service with its own
 * client-credentials token. The service can only ask about itself (derived from the token).
 */
export const POST = serviceRoute(async (req, ctx) => {
  const input = body.parse(await readJson(req));
  const decision = await checkServiceAccess({ callerClientId: ctx.clientId, ...input, requestId: ctx.requestId });
  return json(decision, { requestId: ctx.requestId });
});
