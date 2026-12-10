import 'server-only';
import { env } from '@/server/env';
import { KeycloakAdapter } from './keycloak';
import type { IdentityProviderAdapter } from './adapter';

const globalForIdp = globalThis as unknown as { __teeIdp?: IdentityProviderAdapter };

/** Shared IdP adapter (keeps the provisioner token cached across requests). */
export function getIdp(): IdentityProviderAdapter {
  globalForIdp.__teeIdp ??= new KeycloakAdapter({
    baseUrl: env.KEYCLOAK_ADMIN_BASE_URL,
    realm: env.KEYCLOAK_REALM,
    clientId: env.KEYCLOAK_ADMIN_CLIENT_ID,
    clientSecret: env.KEYCLOAK_ADMIN_CLIENT_SECRET,
    apiAudience: env.TEE_API_AUDIENCE,
  });
  return globalForIdp.__teeIdp;
}
