import 'server-only';
import { env } from '@/server/env';

/** Live values for the docs, so snippets match this deployment. */
export function docEndpoints() {
  const issuer = env.TEE_ISSUER.replace(/\/$/, '');
  const oidc = `${issuer}/protocol/openid-connect`;
  const app = env.APP_URL.replace(/\/$/, '');
  return {
    app,
    api: `${app}/api/v1`,
    issuer,
    discovery: `${issuer}/.well-known/openid-configuration`,
    authorize: `${oidc}/auth`,
    token: `${oidc}/token`,
    userinfo: `${oidc}/userinfo`,
    logout: `${oidc}/logout`,
    jwks: `${oidc}/certs`,
    audience: env.TEE_API_AUDIENCE,
    webCallback: `${app}/auth/callback`,
    backchannel: `${app}/auth/backchannel-logout`,
  };
}
