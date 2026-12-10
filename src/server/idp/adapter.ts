import type { ClientType } from '@/shared/contracts';

export interface ClientSpec {
  clientId: string;
  name: string;
  type: ClientType;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  /** Require PKCE S256 (public clients always; confidential when the app supports it). */
  requirePkce: boolean;
}

/**
 * Everything the platform needs from the identity provider. Keycloak is one implementation;
 * the rest of the code never calls Keycloak's API directly (README §17).
 */
export interface UserSpec {
  email: string;
  firstName: string;
  lastName: string;
  /** Initial password; the IdP forces a change on first login. Never logged or stored. */
  temporaryPassword: string;
}

export interface IdentityProviderAdapter {
  /** Create or update a client so it matches the spec exactly. Idempotent. Returns the provider's internal id. */
  upsertClient(spec: ClientSpec): Promise<{ providerClientId: string }>;
  /** Disable the client and invalidate tokens issued to it before now. */
  disableClient(providerClientId: string): Promise<void>;
  /** Generate a new secret; the old one stops working immediately. Returns a secret reference, not the secret. */
  rotateClientSecret(providerClientId: string): Promise<{ secretRef: string }>;
  /** End every IdP session of a user (subject = IdP user id). */
  logoutUser(subject: string): Promise<void>;
  /** Create an SSO account (verified email, temporary password). Returns the IdP subject. */
  createUser(spec: UserSpec): Promise<{ subject: string }>;
  /** Delete an SSO account (compensation when local registration fails). */
  deleteUser(subject: string): Promise<void>;
}
