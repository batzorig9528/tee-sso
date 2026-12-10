import 'server-only';
import * as client from 'openid-client';
import { env } from '@/server/env';

const globalForOidc = globalThis as unknown as { __teeOidc?: Promise<client.Configuration>; __teeOidcLib?: unknown };

/** Discovered OIDC configuration for the SSO web's own confidential client (cached per process). */
export function getOidcConfig(): Promise<client.Configuration> {
  // After a dev hot reload the library module is a new instance; its `instanceof` checks
  // would reject a Configuration created by the old one, so re-discover.
  if (globalForOidc.__teeOidcLib !== client) {
    globalForOidc.__teeOidc = undefined;
    globalForOidc.__teeOidcLib = client;
  }
  if (!globalForOidc.__teeOidc) {
    const issuer = new URL(env.TEE_ISSUER);
    const options =
      issuer.protocol === 'http:' && env.NODE_ENV !== 'production'
        ? { execute: [client.allowInsecureRequests] }
        : undefined;
    globalForOidc.__teeOidc = client
      .discovery(issuer, env.TEE_CLIENT_ID, env.TEE_CLIENT_SECRET, client.ClientSecretPost(env.TEE_CLIENT_SECRET), options)
      .catch((err) => {
        globalForOidc.__teeOidc = undefined; // retry discovery on next request
        throw err;
      });
  }
  return globalForOidc.__teeOidc;
}

export const callbackUrl = () => new URL('/auth/callback', env.APP_URL).toString();

export { client as oidc };
