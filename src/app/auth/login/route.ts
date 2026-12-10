import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { safeReturnTo } from '@/shared/policy';
import { seal } from '@/server/crypto';
import { callbackUrl, getOidcConfig, oidc } from '@/server/auth/oidc';
import { env } from '@/server/env';

const AUTH_TX_COOKIE = 'tee_auth_tx';

/** Start OIDC Authorization Code flow with PKCE S256, state and nonce. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
  const config = await getOidcConfig();

  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  const authUrl = oidc.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl(),
    scope: 'openid profile email',
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    state,
    nonce,
    ...(url.searchParams.get('prompt') === 'login' ? { prompt: 'login' } : {}),
    ui_locales: 'mn en',
  });

  const jar = await cookies();
  jar.set(AUTH_TX_COOKIE, seal(JSON.stringify({ codeVerifier, state, nonce, returnTo }), 'auth-tx'), {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/auth',
    maxAge: 600,
  });
  return NextResponse.redirect(authUrl);
}
