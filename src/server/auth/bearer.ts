import 'server-only';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTPayload } from 'jose';
import { getDb } from '@/server/db';
import { env } from '@/server/env';
import { DomainError } from '@/server/errors';

const ALLOWED_ALGS = ['RS256', 'PS256', 'ES256'];
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function getJwks() {
  jwks ??= createRemoteJWKSet(new URL(`${env.TEE_ISSUER.replace(/\/$/, '')}/protocol/openid-connect/certs`), {
    cooldownDuration: 30_000,
    cacheMaxAge: 10 * 60_000,
  });
  return jwks;
}

export interface AccessTokenClaims extends JWTPayload {
  sub: string;
  azp?: string;
  typ?: string;
  scope?: string;
  sid?: string;
  preferred_username?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

const unauthorized = (msg = 'Invalid or missing access token') => new DomainError(401, 'UNAUTHENTICATED', msg);

/**
 * Verify an access token for /api/v1: signature (JWKS, alg allowlist), issuer, audience,
 * expiry and token type. ID tokens are rejected (wrong `aud`/`typ`).
 */
export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  try {
    const { payload } = await jwtVerify<AccessTokenClaims>(token, getJwks(), {
      issuer: env.TEE_ISSUER,
      audience: env.TEE_API_AUDIENCE,
      algorithms: ALLOWED_ALGS,
      clockTolerance: 5,
      requiredClaims: ['sub', 'exp', 'iat'],
    });
    if (payload.typ && payload.typ !== 'Bearer') throw unauthorized('Not an access token');
    if (!payload.azp) throw unauthorized('Token has no authorized party');
    return payload;
  } catch (err) {
    if (err instanceof DomainError) throw err;
    if (err instanceof joseErrors.JOSEError) throw unauthorized();
    throw err;
  }
}

export function bearerFrom(req: Request): string | null {
  const h = req.headers.get('authorization');
  if (!h) return null;
  const [scheme, value] = h.split(' ');
  return scheme?.toLowerCase() === 'bearer' && value ? value.trim() : null;
}

/** Is `azp` a client allowed to call user endpoints: our own web, or an ACTIVE registered service? */
export async function isTrustedUserClient(azp: string): Promise<boolean> {
  if (env.TEE_ALLOWED_USER_CLIENTS.includes(azp)) return true;
  const { models } = getDb();
  const client = await models.ServiceClient.findOne({
    where: { clientId: azp, status: 'PROVISIONED' },
    include: [{ model: models.Service, as: 'service', where: { status: 'ACTIVE' } }],
  });
  return Boolean(client);
}

/** A Keycloak client-credentials token: the service account user of client `azp`. */
export function isServiceAccountToken(claims: AccessTokenClaims): boolean {
  return Boolean(claims.azp && claims.preferred_username === `service-account-${claims.azp}`);
}
