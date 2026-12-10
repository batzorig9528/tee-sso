import 'server-only';
import { cookies } from 'next/headers';
import { Op } from 'sequelize';
import { getDb } from '@/server/db';
import { randomToken, seal, sha256, unseal } from '@/server/crypto';
import { env } from '@/server/env';
import { getOidcConfig, oidc } from './oidc';

export const SESSION_COOKIE = env_isProd() ? '__Host-tee_session' : 'tee_session';
const SESSION_MAX_AGE_S = 10 * 60 * 60; // aligned with Keycloak ssoSessionMaxLifespan (10h)
const REFRESH_SKEW_MS = 30_000;

function env_isProd() {
  return process.env.NODE_ENV === 'production';
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
}

export interface ActiveSession {
  id: string;
  userId: string;
  tokens: SessionTokens;
}

export function sessionCookieOptions(maxAge = SESSION_MAX_AGE_S) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

/** Create a server-side session and return the opaque cookie value. */
export async function createSession(params: {
  userId: string;
  idpSessionId: string | null;
  tokens: SessionTokens;
  accessTokenExpiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
}): Promise<string> {
  const { WebSession } = getDb().models;
  const handle = randomToken(32);
  const id = sha256(handle);
  await WebSession.create({
    id,
    userId: params.userId,
    idpSessionId: params.idpSessionId,
    tokensEncrypted: seal(JSON.stringify(params.tokens), id),
    accessTokenExpiresAt: params.accessTokenExpiresAt,
    expiresAt: new Date(Date.now() + SESSION_MAX_AGE_S * 1000),
    userAgent: params.userAgent?.slice(0, 500) ?? null,
    ipAddress: params.ipAddress,
  });
  return handle;
}

/**
 * Resolve the current session from the cookie. Refreshes the access token when it is
 * about to expire; if refresh fails (SSO session ended / revoked) the session is destroyed.
 */
export async function getSession(): Promise<ActiveSession | null> {
  const jar = await cookies();
  const handle = jar.get(SESSION_COOKIE)?.value;
  if (!handle) return null;
  const { WebSession } = getDb().models;
  const id = sha256(handle);
  const row = await WebSession.findOne({ where: { id, expiresAt: { [Op.gt]: new Date() } } });
  if (!row) return null;

  const raw = unseal(row.tokensEncrypted, id);
  if (!raw) {
    await row.destroy();
    return null;
  }
  let tokens = JSON.parse(raw) as SessionTokens;

  if (row.accessTokenExpiresAt.getTime() - REFRESH_SKEW_MS < Date.now()) {
    if (!tokens.refreshToken) {
      await row.destroy();
      return null;
    }
    try {
      const config = await getOidcConfig();
      const refreshed = await oidc.refreshTokenGrant(config, tokens.refreshToken);
      tokens = {
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token ?? tokens.refreshToken,
        idToken: refreshed.id_token ?? tokens.idToken,
      };
      await row.update({
        tokensEncrypted: seal(JSON.stringify(tokens), id),
        accessTokenExpiresAt: new Date(Date.now() + (refreshed.expires_in ?? 300) * 1000),
        lastSeenAt: new Date(),
      });
    } catch {
      await row.destroy();
      return null;
    }
  }
  return { id, userId: row.userId, tokens };
}

/** Destroy the current session row and return the id_token (for RP-initiated logout). */
export async function destroyCurrentSession(): Promise<string | null> {
  const jar = await cookies();
  const handle = jar.get(SESSION_COOKIE)?.value;
  if (!handle) return null;
  const { WebSession } = getDb().models;
  const id = sha256(handle);
  const row = await WebSession.findByPk(id);
  let idToken: string | null = null;
  if (row) {
    const raw = unseal(row.tokensEncrypted, id);
    idToken = raw ? (JSON.parse(raw) as SessionTokens).idToken : null;
    await row.destroy();
  }
  return idToken;
}

/** Revoke all web sessions of a user (suspend / role removal / back-channel logout). */
export async function revokeUserSessions(userId: string): Promise<number> {
  return getDb().models.WebSession.destroy({ where: { userId } });
}

export async function revokeIdpSession(idpSessionId: string): Promise<number> {
  return getDb().models.WebSession.destroy({ where: { idpSessionId } });
}

export async function purgeExpiredSessions(): Promise<number> {
  return getDb().models.WebSession.destroy({ where: { expiresAt: { [Op.lt]: new Date() } } });
}
