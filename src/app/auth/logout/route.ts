import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { env } from '@/server/env';
import { getOidcConfig, oidc } from '@/server/auth/oidc';
import { destroyCurrentSession, getSession, SESSION_COOKIE } from '@/server/auth/session';
import { audit } from '@/server/services/audit';

/** POST only (CSRF-safe with SameSite=Lax + origin check): local logout + RP-initiated Keycloak logout. */
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (origin && origin !== new URL(env.APP_URL).origin) {
    return new NextResponse('Cross-site logout blocked', { status: 403 });
  }
  const session = await getSession().catch(() => null);
  const idToken = await destroyCurrentSession();
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  if (session) await audit({ actorId: session.userId, action: 'auth.logout', targetType: 'user', targetId: session.userId, result: 'SUCCESS' });

  const config = await getOidcConfig();
  const endSession = oidc.buildEndSessionUrl(config, {
    post_logout_redirect_uri: new URL('/', env.APP_URL).toString(),
    client_id: env.TEE_CLIENT_ID,
    ...(idToken ? { id_token_hint: idToken } : {}),
  });
  return NextResponse.redirect(endSession, { status: 303 });
}
