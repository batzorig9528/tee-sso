import 'server-only';
import { NextResponse } from 'next/server';
import { ValidationError } from 'sequelize';
import { ZodError, z } from 'zod';
import { getDb } from '@/server/db';
import { DomainError } from '@/server/errors';
import { bearerFrom, isServiceAccountToken, isTrustedUserClient, verifyAccessToken, type AccessTokenClaims } from '@/server/auth/bearer';
import { getSession } from '@/server/auth/session';
import { getGlobalPermissions, type Actor } from '@/server/services/permissions';
import { linkIdentity } from '@/server/services/users';

export interface UserContext {
  kind: 'user';
  actor: Actor;
  requestId: string;
}
export interface ServiceContext {
  kind: 'service';
  clientId: string;
  claims: AccessTokenClaims;
  requestId: string;
}

type Params = Record<string, string | string[]>;
type RouteCtx = { params: Promise<Params> };

function requestIdOf(req: Request) {
  const incoming = req.headers.get('x-request-id');
  return incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
}

export function json(data: unknown, init: { status?: number; requestId?: string } = {}) {
  return NextResponse.json(data, {
    status: init.status ?? 200,
    headers: { 'cache-control': 'no-store', ...(init.requestId ? { 'x-request-id': init.requestId } : {}) },
  });
}

function errorResponse(err: unknown, requestId: string) {
  if (err instanceof DomainError) {
    // 404 instead of 403 would leak less in some places; callers choose via the error they throw.
    return json({ statusCode: err.status, error: err.code, message: err.message, details: err.details, requestId }, { status: err.status, requestId });
  }
  if (err instanceof ValidationError) {
    const details = err.errors.map((e) => `${e.path}: ${e.message}`);
    return json({ statusCode: 422, error: 'INVALID_PAYLOAD', message: 'Invalid payload', details, requestId }, { status: 422, requestId });
  }
  if (err instanceof ZodError) {
    return json({ statusCode: 422, error: 'INVALID_PAYLOAD', message: 'Invalid payload', details: z.flattenError(err).fieldErrors, requestId }, { status: 422, requestId });
  }
  console.error(`[api] ${requestId}`, err);
  return json({ statusCode: 500, error: 'INTERNAL', message: 'Internal error', requestId }, { status: 500, requestId });
}

/** Resolve the calling end user from a Bearer access token, or from the web session cookie (BFF). */
async function resolveUser(req: Request, requestId: string): Promise<UserContext> {
  const token = bearerFrom(req);
  let userId: string | null = null;
  if (token) {
    const claims = await verifyAccessToken(token);
    if (isServiceAccountToken(claims)) throw new DomainError(403, 'FORBIDDEN', 'Service tokens cannot call user endpoints');
    if (!(await isTrustedUserClient(claims.azp!))) throw new DomainError(403, 'FORBIDDEN', 'Client not allowed');
    const identity = await getDb().models.UserIdentity.findOne({ where: { issuer: claims.iss, subject: claims.sub } });
    // First API call before any web login: link the identity idempotently (by iss+sub).
    userId = identity?.userId ?? (await linkIdentity({ ...claims, iss: claims.iss! })).id;
  } else {
    // Cookie-authenticated API calls are same-site only (SameSite=Lax + this Origin check = CSRF guard).
    if (req.method !== 'GET') {
      const origin = req.headers.get('origin');
      if (!origin || origin !== new URL(req.url).origin) throw new DomainError(403, 'FORBIDDEN', 'Cross-site request blocked');
    }
    userId = (await getSession())?.userId ?? null;
  }
  if (!userId) throw new DomainError(401, 'UNAUTHENTICATED', 'Not signed in');
  const user = await getDb().models.User.findByPk(userId);
  if (!user || user.status !== 'ACTIVE') throw new DomainError(403, 'FORBIDDEN', 'User is not active');
  return {
    kind: 'user',
    requestId,
    actor: {
      userId,
      global: await getGlobalPermissions(userId),
      requestId,
      ipAddress: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    },
  };
}

/** Wrap a route handler that requires an authenticated, active end user. */
export function userRoute(handler: (req: Request, ctx: UserContext, params: Params) => Promise<Response>) {
  return async (req: Request, routeCtx: RouteCtx) => {
    const requestId = requestIdOf(req);
    try {
      const ctx = await resolveUser(req, requestId);
      return await handler(req, ctx, await routeCtx.params);
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}

/** Wrap a route handler callable only by a registered service with a client-credentials token. */
export function serviceRoute(handler: (req: Request, ctx: ServiceContext, params: Params) => Promise<Response>) {
  return async (req: Request, routeCtx: RouteCtx) => {
    const requestId = requestIdOf(req);
    try {
      const token = bearerFrom(req);
      if (!token) throw new DomainError(401, 'UNAUTHENTICATED', 'Bearer token required');
      const claims = await verifyAccessToken(token);
      if (!isServiceAccountToken(claims)) throw new DomainError(403, 'FORBIDDEN', 'A service (client credentials) token is required');
      return await handler(req, { kind: 'service', clientId: claims.azp!, claims, requestId }, await routeCtx.params);
    } catch (err) {
      return errorResponse(err, requestId);
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new DomainError(422, 'INVALID_PAYLOAD', 'Body must be valid JSON');
  }
}

export function pageParams(url: URL) {
  return {
    offset: Number(url.searchParams.get('offset') ?? 0) || 0,
    limit: Number(url.searchParams.get('limit') ?? 25) || 25,
  };
}

export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
export const uuid = z.uuid();
