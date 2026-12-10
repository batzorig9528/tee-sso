import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env } from '@/server/env';
import { revokeIdpSession } from '@/server/auth/session';
import { getDb } from '@/server/db';

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;
const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';

/**
 * OIDC Back-Channel Logout: Keycloak POSTs a signed logout_token when an SSO session ends.
 * Configure in Keycloak: client tee-web → Backchannel logout URL = APP_URL/auth/backchannel-logout
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const token = form?.get('logout_token');
  if (typeof token !== 'string') return new Response('missing logout_token', { status: 400 });
  jwks ??= createRemoteJWKSet(new URL(`${env.TEE_ISSUER}/protocol/openid-connect/certs`));
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: env.TEE_ISSUER,
      audience: env.TEE_CLIENT_ID,
      algorithms: ['RS256', 'PS256', 'ES256'],
      maxTokenAge: '2 minutes',
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || !(BACKCHANNEL_EVENT in events) || 'nonce' in payload) {
      return new Response('invalid logout_token', { status: 400 });
    }
    if (typeof payload.sid === 'string') {
      await revokeIdpSession(payload.sid);
    } else if (payload.sub) {
      const identity = await getDb().models.UserIdentity.findOne({ where: { issuer: env.TEE_ISSUER, subject: payload.sub } });
      if (identity) await getDb().models.WebSession.destroy({ where: { userId: identity.userId } });
    }
    return new Response(null, { status: 200, headers: { 'cache-control': 'no-store' } });
  } catch {
    return new Response('invalid logout_token', { status: 400 });
  }
}
