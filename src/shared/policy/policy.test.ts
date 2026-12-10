import { describe, expect, it } from 'vitest';
import { ServiceStatus } from '@/shared/contracts';
import {
  SERVICE_TRANSITIONS,
  assertTransition,
  canGrantRole,
  canTransition,
  checkServiceDomain,
  checkServiceUrl,
  decideAccess,
  safeReturnTo,
  type AccessInput,
} from './index';

describe('service lifecycle', () => {
  it('follows the README state machine', () => {
    expect(canTransition('DRAFT', 'PROVISIONING')).toBe(true);
    expect(canTransition('PROVISIONING', 'ACTIVE')).toBe(true);
    expect(canTransition('PROVISIONING', 'ERROR')).toBe(true);
    expect(canTransition('ERROR', 'PROVISIONING')).toBe(true);
    expect(canTransition('ACTIVE', 'DISABLING')).toBe(true);
    expect(canTransition('DISABLING', 'DISABLED')).toBe(true);
    expect(canTransition('DISABLING', 'ERROR')).toBe(true);
    expect(canTransition('DISABLED', 'PROVISIONING')).toBe(true);
    expect(canTransition('DISABLED', 'ARCHIVED')).toBe(true);
  });

  it('rejects shortcuts (e.g. DRAFT → ACTIVE, ACTIVE → ARCHIVED, leaving ARCHIVED)', () => {
    expect(canTransition('DRAFT', 'ACTIVE')).toBe(false);
    expect(canTransition('ACTIVE', 'ARCHIVED')).toBe(false);
    expect(canTransition('ACTIVE', 'DISABLED')).toBe(false);
    for (const s of ServiceStatus) expect(canTransition('ARCHIVED', s)).toBe(false);
    expect(() => assertTransition('DRAFT', 'ACTIVE')).toThrow(/DRAFT to ACTIVE/);
  });

  it('defines transitions for every status', () => {
    expect(Object.keys(SERVICE_TRANSITIONS).sort()).toEqual([...ServiceStatus].sort());
  });
});

describe('decideAccess (default deny)', () => {
  const base: AccessInput = {
    user: { status: 'ACTIVE' },
    service: { status: 'ACTIVE', accessMode: 'RESTRICTED', permissionNamespace: 'lms' },
    organization: { status: 'ACTIVE' },
    membership: { status: 'ACTIVE' },
    organizationAllowed: null,
    permissions: new Set(['lms.access']),
  };

  it('allows an active member with <namespace>.access', () => {
    expect(decideAccess(base)).toEqual({ allowed: true, reason: 'ALLOWED' });
  });

  it.each([
    [{ user: null }, 'USER_NOT_FOUND'],
    [{ user: { status: 'SUSPENDED' as const } }, 'USER_INACTIVE'],
    [{ service: null }, 'SERVICE_NOT_FOUND'],
    [{ service: { ...base.service!, status: 'DISABLING' as const } }, 'SERVICE_INACTIVE'],
    [{ service: { ...base.service!, status: 'PROVISIONING' as const } }, 'SERVICE_INACTIVE'],
    [{ organization: { status: 'ARCHIVED' as const } }, 'ORGANIZATION_INACTIVE'],
    [{ membership: null }, 'NOT_A_MEMBER'],
    [{ membership: { status: 'SUSPENDED' as const } }, 'NOT_A_MEMBER'],
    [{ organizationAllowed: false }, 'ORGANIZATION_NOT_ALLOWED'],
    [{ permissions: new Set<string>() }, 'MISSING_PERMISSION'],
    [{ permissions: new Set(['exam.access']) }, 'MISSING_PERMISSION'],
  ])('denies %o → %s', (override, reason) => {
    expect(decideAccess({ ...base, ...override })).toEqual({ allowed: false, reason });
  });

  it('ALL_MEMBERS services need membership but not a permission', () => {
    const service = { ...base.service!, accessMode: 'ALL_MEMBERS' as const };
    expect(decideAccess({ ...base, service, permissions: new Set() }).allowed).toBe(true);
    expect(decideAccess({ ...base, service, membership: null }).allowed).toBe(false);
  });

  it('a service cannot check permissions outside its namespace', () => {
    const r = decideAccess({ ...base, permission: 'platform.users.manage', permissions: new Set(['platform.users.manage']) });
    expect(r).toEqual({ allowed: false, reason: 'PERMISSION_OUT_OF_NAMESPACE' });
  });

  it('checks a specific in-namespace permission', () => {
    expect(decideAccess({ ...base, permission: 'lms.course.manage' }).allowed).toBe(false);
    expect(
      decideAccess({ ...base, permission: 'lms.course.manage', permissions: new Set(['lms.course.manage']) }).allowed,
    ).toBe(true);
  });
});

describe('canGrantRole (privilege escalation)', () => {
  const none = new Set<string>();
  const orgAdmin = { global: none, inOrg: new Set(['platform.roles.manage', 'lms.access', 'exam.access']) };
  const operator = { global: new Set(['platform.roles.manage']), inOrg: new Set(['platform.roles.manage']) };

  it('org admin may grant a role whose permissions they hold, in their org', () => {
    expect(
      canGrantRole(orgAdmin, {
        roleScope: 'ORGANIZATION',
        roleOrganizationId: null,
        rolePermissions: ['lms.access', 'exam.access'],
        targetOrganizationId: 'org-1',
      }),
    ).toEqual({ allowed: true });
  });

  it('org admin may not grant privileges they lack', () => {
    expect(
      canGrantRole(orgAdmin, {
        roleScope: 'ORGANIZATION',
        roleOrganizationId: null,
        rolePermissions: ['lms.access', 'lms.course.manage'],
        targetOrganizationId: 'org-1',
      }),
    ).toEqual({ allowed: false, reason: 'PRIVILEGE_ESCALATION', missing: ['lms.course.manage'] });
  });

  it('org admin may not grant platform roles', () => {
    expect(
      canGrantRole(orgAdmin, {
        roleScope: 'PLATFORM',
        roleOrganizationId: null,
        rolePermissions: [],
        targetOrganizationId: null,
      }),
    ).toEqual({ allowed: false, reason: 'NOT_ROLE_MANAGER' });
  });

  it('custom org roles cannot be used in another organization', () => {
    expect(
      canGrantRole(operator, {
        roleScope: 'ORGANIZATION',
        roleOrganizationId: 'org-1',
        rolePermissions: [],
        targetOrganizationId: 'org-2',
      }),
    ).toEqual({ allowed: false, reason: 'ROLE_BELONGS_TO_OTHER_ORG' });
  });

  it('scope must match', () => {
    expect(
      canGrantRole(operator, { roleScope: 'PLATFORM', roleOrganizationId: null, rolePermissions: [], targetOrganizationId: 'org-1' }),
    ).toMatchObject({ allowed: false, reason: 'SCOPE_MISMATCH' });
    expect(
      canGrantRole(operator, { roleScope: 'ORGANIZATION', roleOrganizationId: null, rolePermissions: [], targetOrganizationId: null }),
    ).toMatchObject({ allowed: false, reason: 'SCOPE_MISMATCH' });
  });

  it('users without platform.roles.manage cannot grant anything', () => {
    expect(
      canGrantRole({ global: none, inOrg: new Set(['lms.access']) }, {
        roleScope: 'ORGANIZATION',
        roleOrganizationId: null,
        rolePermissions: ['lms.access'],
        targetOrganizationId: 'org-1',
      }),
    ).toMatchObject({ allowed: false, reason: 'NOT_ROLE_MANAGER' });
  });
});

describe('URL policy', () => {
  const policy = { domainAllowlist: ['tee.education', 'localhost'], allowInsecureLocalhost: false };

  it('accepts allowlisted domains and subdomains only', () => {
    expect(checkServiceDomain('lms.tee.education', policy).ok).toBe(true);
    expect(checkServiceDomain('tee.education', policy).ok).toBe(true);
    expect(checkServiceDomain('evil-tee.education', policy).ok).toBe(false);
    expect(checkServiceDomain('tee.education.evil.com', policy).ok).toBe(false);
    expect(checkServiceDomain('*.tee.education', policy).ok).toBe(false);
  });

  it('requires exact https URLs within the service domain', () => {
    const d = 'lms.tee.education';
    expect(checkServiceUrl('https://lms.tee.education/admin/oauth2callback.php', d, policy).ok).toBe(true);
    expect(checkServiceUrl('http://lms.tee.education/cb', d, policy).ok).toBe(false);
    expect(checkServiceUrl('https://lms.tee.education/*', d, policy).ok).toBe(false);
    expect(checkServiceUrl('https://exam.tee.education/cb', d, policy).ok).toBe(false);
    expect(checkServiceUrl('https://lms.tee.education.evil.com/cb', d, policy).ok).toBe(false);
    expect(checkServiceUrl('https://user:pw@lms.tee.education/cb', d, policy).ok).toBe(false);
    expect(checkServiceUrl('https://lms.tee.education/cb#x', d, policy).ok).toBe(false);
    expect(checkServiceUrl('javascript:alert(1)', d, policy).ok).toBe(false);
  });

  it('allows http://localhost only when explicitly enabled', () => {
    expect(checkServiceUrl('http://localhost:4100/cb', 'localhost', policy).ok).toBe(false);
    expect(checkServiceUrl('http://localhost:4100/cb', 'localhost', { ...policy, allowInsecureLocalhost: true }).ok).toBe(true);
  });

  it('safeReturnTo blocks open redirects', () => {
    expect(safeReturnTo('/admin/users')).toBe('/admin/users');
    expect(safeReturnTo('https://evil.com')).toBe('/');
    expect(safeReturnTo('//evil.com')).toBe('/');
    expect(safeReturnTo('/\\evil.com')).toBe('/');
    expect(safeReturnTo(null)).toBe('/');
  });
});
