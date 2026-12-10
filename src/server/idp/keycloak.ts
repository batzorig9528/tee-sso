import type { ClientSpec, IdentityProviderAdapter, UserSpec } from './adapter';

export interface KeycloakAdminConfig {
  baseUrl: string;
  realm: string;
  clientId: string;
  clientSecret: string;
  /** Audience required by /api/v1 (TEE_API_AUDIENCE). */
  apiAudience: string;
  timeoutMs?: number;
}

export class KeycloakError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'KeycloakError';
  }
}

/**
 * Keycloak Admin REST adapter. Authenticates with the least-privilege `tee-provisioner`
 * service account of the `tee` realm (never the master realm admin).
 */
export class KeycloakAdapter implements IdentityProviderAdapter {
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly cfg: KeycloakAdminConfig) {}

  private get adminBase() {
    return `${this.cfg.baseUrl.replace(/\/$/, '')}/admin/realms/${encodeURIComponent(this.cfg.realm)}`;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 10_000) return this.token.value;
    const res = await fetch(
      `${this.cfg.baseUrl.replace(/\/$/, '')}/realms/${encodeURIComponent(this.cfg.realm)}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.cfg.clientId,
          client_secret: this.cfg.clientSecret,
        }),
        signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 10_000),
      },
    );
    if (!res.ok) throw new KeycloakError(`Provisioner authentication failed (${res.status})`, res.status);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.token = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return body.access_token;
  }

  private async request<T = unknown>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T; headers: Headers }> {
    const res = await fetch(`${this.adminBase}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await this.accessToken()}`,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(this.cfg.timeoutMs ?? 10_000),
    });
    if (!res.ok) {
      // Keep error text short and free of request bodies (no secrets in logs).
      const text = (await res.text()).slice(0, 300);
      throw new KeycloakError(`Keycloak ${method} ${path.split('?')[0]} → ${res.status} ${text}`, res.status);
    }
    const contentType = res.headers.get('content-type') ?? '';
    const data = (contentType.includes('json') ? await res.json() : undefined) as T;
    return { status: res.status, data, headers: res.headers };
  }

  private representation(spec: ClientSpec) {
    const confidential = spec.type === 'CONFIDENTIAL';
    return {
      clientId: spec.clientId,
      name: spec.name,
      enabled: true,
      protocol: 'openid-connect',
      publicClient: !confidential,
      clientAuthenticatorType: 'client-secret',
      standardFlowEnabled: true,
      implicitFlowEnabled: false,
      directAccessGrantsEnabled: false,
      // Lets confidential services obtain a token to call /internal/access/check.
      serviceAccountsEnabled: confidential,
      redirectUris: spec.redirectUris,
      webOrigins: ['+'],
      attributes: {
        'pkce.code.challenge.method': spec.requirePkce ? 'S256' : '',
        'post.logout.redirect.uris': spec.postLogoutRedirectUris.join('##'),
        'backchannel.logout.session.required': 'true',
      },
      defaultClientScopes: ['web-origins', 'acr', 'basic', 'profile', 'email'],
      // Tokens of registered services must carry the Platform API audience to call /api/v1.
      protocolMappers: [
        {
          name: 'platform-api-audience',
          protocol: 'openid-connect',
          protocolMapper: 'oidc-audience-mapper',
          consentRequired: false,
          config: {
            'included.custom.audience': this.cfg.apiAudience,
            'id.token.claim': 'false',
            'access.token.claim': 'true',
            'introspection.token.claim': 'true',
          },
        },
      ],
    };
  }

  async upsertClient(spec: ClientSpec): Promise<{ providerClientId: string }> {
    const { data: existing } = await this.request<{ id: string }[]>('GET', `/clients?clientId=${encodeURIComponent(spec.clientId)}&search=false`);
    const rep = this.representation(spec);
    if (existing.length) {
      const id = existing[0].id;
      const { protocolMappers, ...withoutMappers } = rep;
      await this.request('PUT', `/clients/${id}`, { ...withoutMappers, id });
      // PUT does not manage mappers; ensure the audience mapper exists (idempotent).
      const { data: mappers } = await this.request<{ name: string }[]>('GET', `/clients/${id}/protocol-mappers/models`);
      for (const m of protocolMappers) {
        if (!mappers.some((x) => x.name === m.name)) await this.request('POST', `/clients/${id}/protocol-mappers/models`, m);
      }
      return { providerClientId: id };
    }
    const { headers } = await this.request('POST', '/clients', rep);
    const id = headers.get('location')?.split('/').pop();
    if (!id) throw new KeycloakError('Keycloak did not return the new client id');
    return { providerClientId: id };
  }

  async disableClient(providerClientId: string): Promise<void> {
    const { data: client } = await this.request<Record<string, unknown>>('GET', `/clients/${providerClientId}`);
    await this.request('PUT', `/clients/${providerClientId}`, {
      ...client,
      enabled: false,
      // Tokens issued to this client before now are no longer accepted (incl. refresh).
      notBefore: Math.floor(Date.now() / 1000),
    });
  }

  async rotateClientSecret(providerClientId: string): Promise<{ secretRef: string }> {
    await this.request('POST', `/clients/${providerClientId}/client-secret`);
    return { secretRef: `keycloak:${this.cfg.realm}/clients/${providerClientId}/client-secret` };
  }

  async logoutUser(subject: string): Promise<void> {
    try {
      await this.request('POST', `/users/${encodeURIComponent(subject)}/logout`);
    } catch (err) {
      if (err instanceof KeycloakError && err.status === 404) return; // already gone
      throw err;
    }
  }

  async createUser(spec: UserSpec): Promise<{ subject: string }> {
    const { headers } = await this.request('POST', '/users', {
      username: spec.email,
      email: spec.email,
      emailVerified: true,
      firstName: spec.firstName,
      lastName: spec.lastName,
      enabled: true,
      credentials: [{ type: 'password', value: spec.temporaryPassword, temporary: true }],
    });
    const subject = headers.get('location')?.split('/').pop();
    if (!subject) throw new KeycloakError('Keycloak did not return the new user id');
    return { subject };
  }

  async deleteUser(subject: string): Promise<void> {
    try {
      await this.request('DELETE', `/users/${encodeURIComponent(subject)}`);
    } catch (err) {
      if (err instanceof KeycloakError && err.status === 404) return;
      throw err;
    }
  }
}
