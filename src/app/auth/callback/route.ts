import { cookies, headers } from 'next/headers';
import { NextResponse } from 'next/server';
import { unseal } from '@/server/crypto';
import { env } from '@/server/env';
import { callbackUrl, getOidcConfig, oidc } from '@/server/auth/oidc';
import { createSession, SESSION_COOKIE, sessionCookieOptions } from '@/server/auth/session';
import { audit } from '@/server/services/audit';
import { linkIdentity } from '@/server/services/users';

const AUTH_TX_COOKIE = 'tee_auth_tx';

function fail(reason: string) {
  const url = new URL('/auth/error', env.APP_URL);
  url.searchParams.set('reason', reason);
  return NextResponse.redirect(url);
}

/** OIDC redirect URI: validate state/nonce/PKCE, exchange code, create a server-side session. */
export async function GET(req: Request) {
  const jar = await cookies();
  const raw = jar.get(AUTH_TX_COOKIE)?.value;
  jar.delete({ name: AUTH_TX_COOKIE, path: '/auth' });
  const tx = raw ? unseal(raw, 'auth-tx') : null;
  if (!tx) return fail('expired');
  const { codeVerifier, state, nonce, returnTo } = JSON.parse(tx) as {
    codeVerifier: string;
    state: string;
    nonce: string;
    returnTo: string;
  };

  const incoming = new URL(req.url);
  if (incoming.searchParams.get('error')) return fail('denied');

  // Rebuild the callback URL from configuration (not the Host header) before validation.
  const current = new URL(callbackUrl());
  current.search = incoming.search;

  let tokens;
  try {
    tokens = await oidc.authorizationCodeGrant(await getOidcConfig(), current, {
      pkceCodeVerifier: codeVerifier,
      expectedState: state,
      expectedNonce: nonce,
      idTokenExpected: true,
    });
  } catch (err) {
    console.warn('[auth] code exchange failed:', err instanceof Error ? err.message : err);
    return fail('invalid');
  }

  const claims = tokens.claims();
  if (!claims) return fail('invalid');
  const user = await linkIdentity({
    iss: claims.iss,
    sub: claims.sub,
    email: claims.email as string | undefined,
    email_verified: claims.email_verified as boolean | undefined,
    name: claims.name as string | undefined,
    preferred_username: claims.preferred_username as string | undefined,
  });
  const h = await headers();
  const ip = h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

  if (user.status !== 'ACTIVE') {
    await audit({ actorId: user.id, action: 'auth.login', targetType: 'user', targetId: user.id, result: 'DENIED', ipAddress: ip, metadata: { status: user.status } });
    return fail('suspended');
  }

  const handle = await createSession({
    userId: user.id,
    idpSessionId: (claims.sid as string | undefined) ?? null,
    tokens: { accessToken: tokens.access_token, refreshToken: tokens.refresh_token ?? null, idToken: tokens.id_token ?? null },
    accessTokenExpiresAt: new Date(Date.now() + (tokens.expires_in ?? 300) * 1000),
    userAgent: h.get('user-agent'),
    ipAddress: ip,
  });
  // Fresh session id on every login (session fixation protection).
  jar.set(SESSION_COOKIE, handle, sessionCookieOptions());
  await audit({ actorId: user.id, action: 'auth.login', targetType: 'user', targetId: user.id, result: 'SUCCESS', ipAddress: ip });
  return NextResponse.redirect(new URL(returnTo || '/', env.APP_URL));
}
