export interface UrlPolicy {
  /** Registered service domains must equal, or be a subdomain of, one of these. */
  domainAllowlist: readonly string[];
  /** Permit http:// on localhost / 127.0.0.1 (development only). */
  allowInsecureLocalhost: boolean;
}

export type UrlCheck = { ok: true } | { ok: false; reason: string };

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DOMAIN_RE = /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)*[a-z0-9-]{1,63}(?<!-)$/;

export function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

export function checkServiceDomain(domain: string, policy: UrlPolicy): UrlCheck {
  const d = domain.trim().toLowerCase();
  if (!DOMAIN_RE.test(d)) return { ok: false, reason: 'Invalid domain name' };
  if (!policy.domainAllowlist.some((allowed) => hostMatches(d, allowed.toLowerCase()))) {
    return { ok: false, reason: `Domain must be within: ${policy.domainAllowlist.join(', ')}` };
  }
  return { ok: true };
}

/**
 * Validate a launch / redirect URL for a service. Exact URLs only:
 * no wildcards, no fragments, no credentials, HTTPS required (localhost exception in dev),
 * and the host must belong to the service's own registered domain.
 */
export function checkServiceUrl(raw: string, serviceDomain: string, policy: UrlPolicy): UrlCheck {
  if (raw.includes('*')) return { ok: false, reason: 'Wildcards are not allowed' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'Not an absolute URL' };
  }
  if (url.username || url.password) return { ok: false, reason: 'Credentials in URL are not allowed' };
  if (url.hash) return { ok: false, reason: 'Fragments are not allowed' };

  const host = url.hostname.toLowerCase();
  const isLocal = LOCAL_HOSTS.has(host);
  if (url.protocol === 'http:') {
    if (!(isLocal && policy.allowInsecureLocalhost)) return { ok: false, reason: 'HTTPS is required' };
  } else if (url.protocol !== 'https:') {
    return { ok: false, reason: 'Only https URLs are allowed' };
  }
  if (!hostMatches(host, serviceDomain.toLowerCase())) {
    return { ok: false, reason: `Host must belong to the service domain ${serviceDomain}` };
  }
  return { ok: true };
}

/** Only allow same-origin relative paths as post-login return targets (open-redirect guard). */
export function safeReturnTo(value: string | null | undefined, fallback = '/'): string {
  if (!value) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  return value;
}
