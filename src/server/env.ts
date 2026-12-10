import 'server-only';
import { z } from 'zod';

const csv = z
  .string()
  .default('')
  .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));
const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_URL: z.url(),
  DATABASE_URL: z.string().min(1),
  DATABASE_LOGGING: bool,

  TEE_ISSUER: z.url(),
  TEE_CLIENT_ID: z.string().min(1),
  TEE_CLIENT_SECRET: z.string().min(1),
  TEE_API_AUDIENCE: z.string().min(1),
  /** azp values whose user access tokens the external API accepts. */
  TEE_ALLOWED_USER_CLIENTS: csv,

  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),

  KEYCLOAK_ADMIN_BASE_URL: z.url(),
  KEYCLOAK_REALM: z.string().min(1),
  KEYCLOAK_ADMIN_CLIENT_ID: z.string().min(1),
  KEYCLOAK_ADMIN_CLIENT_SECRET: z.string().min(1),

  SERVICE_DOMAIN_ALLOWLIST: csv,
  ALLOW_INSECURE_LOCALHOST_REDIRECTS: bool,
  WORKER_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(250).default(2000),
});

export type Env = z.infer<typeof schema>;

function load(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.ALLOW_INSECURE_LOCALHOST_REDIRECTS) {
    throw new Error('ALLOW_INSECURE_LOCALHOST_REDIRECTS must be false in production');
  }
  return parsed.data;
}

let cached: Env | undefined;
/** Lazily validated so `next build` does not require runtime secrets. */
export const env = new Proxy({} as Env, {
  get(_t, key: string) {
    cached ??= load();
    return cached[key as keyof Env];
  },
});
