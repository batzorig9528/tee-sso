/**
 * Built-in catalog seeded into every environment. Roles are seeds, not hard-coded:
 * admins can change their permissions or add new roles at runtime.
 */

export interface SeedService {
  code: string;
  permissionNamespace: string;
  name: string;
  description: string;
  domain: string;
  launchUrl: string;
  iconKey: string;
  category: string;
  integrationType: 'NONE' | 'MOODLE';
  client: { clientId: string; type: 'CONFIDENTIAL' | 'PUBLIC'; redirectUris: string[] };
}

export const PLATFORM_PERMISSIONS: { code: string; description: string }[] = [
  { code: 'platform.users.read', description: 'User list/read' },
  { code: 'platform.users.manage', description: 'User create/update/suspend' },
  { code: 'platform.organizations.manage', description: 'Organization and membership management' },
  { code: 'platform.services.read', description: 'Service registry read' },
  { code: 'platform.services.create', description: 'Service бүртгэх' },
  { code: 'platform.services.manage', description: 'Edit / activate / disable' },
  { code: 'platform.services.rotate_secret', description: 'Secret rotation' },
  { code: 'platform.roles.manage', description: 'Role болон permission тохируулах' },
  { code: 'platform.audit.read', description: 'Audit харах' },
];

/** Services registered as DRAFT; an admin provisions and activates them. */
export const SEED_SERVICES: (SeedService & { permissions: { code: string; description: string }[] })[] = [
  {
    code: 'moodle',
    permissionNamespace: 'lms',
    name: 'Moodle LMS',
    description: 'Сургалтын систем',
    domain: 'lms.tee.education',
    launchUrl: 'https://lms.tee.education/',
    iconKey: 'graduation-cap',
    category: 'learning',
    integrationType: 'MOODLE',
    client: {
      clientId: 'moodle',
      type: 'CONFIDENTIAL',
      redirectUris: ['https://lms.tee.education/admin/oauth2callback.php'],
    },
    permissions: [
      { code: 'lms.access', description: 'Moodle ашиглах' },
      { code: 'lms.course.manage', description: 'Moodle course management (mapping шаардлагатай)' },
    ],
  },
  {
    code: 'exam',
    permissionNamespace: 'exam',
    name: 'Шалгалт',
    description: 'Шалгалтын үйлчилгээ',
    domain: 'exam.tee.education',
    launchUrl: 'https://exam.tee.education/',
    iconKey: 'clipboard-check',
    category: 'assessment',
    integrationType: 'NONE',
    client: {
      clientId: 'tee-exam',
      type: 'CONFIDENTIAL',
      redirectUris: ['https://exam.tee.education/auth/callback'],
    },
    permissions: [
      { code: 'exam.access', description: 'Exam service ашиглах' },
      { code: 'exam.test.publish', description: 'Exam publish' },
    ],
  },
];

export const SEED_ROLES: {
  code: string;
  name: string;
  description: string;
  scope: 'PLATFORM' | 'ORGANIZATION';
  permissions: string[];
}[] = [
  {
    code: 'platform-admin',
    name: 'Platform administrator',
    description: 'Global platform operator. Requires MFA in production.',
    scope: 'PLATFORM',
    permissions: PLATFORM_PERMISSIONS.map((p) => p.code),
  },
  {
    code: 'platform-auditor',
    name: 'Platform auditor',
    description: 'Read-only access to users, services and audit logs.',
    scope: 'PLATFORM',
    permissions: ['platform.users.read', 'platform.services.read', 'platform.audit.read'],
  },
  {
    code: 'org-admin',
    name: 'Organization administrator',
    description: 'Manages members and role assignments inside its own organization only.',
    scope: 'ORGANIZATION',
    permissions: ['platform.users.read', 'platform.roles.manage', 'lms.access', 'exam.access'],
  },
  {
    code: 'teacher',
    name: 'Багш',
    description: 'Seed role for teachers',
    scope: 'ORGANIZATION',
    permissions: ['lms.access', 'lms.course.manage', 'exam.access', 'exam.test.publish'],
  },
  {
    code: 'student',
    name: 'Сурагч',
    description: 'Seed role for students',
    scope: 'ORGANIZATION',
    permissions: ['lms.access', 'exam.access'],
  },
];

/** Dev-only fixtures. IDs match infrastructure/keycloak/dev/realm-tee.json user ids (the OIDC `sub`). */
export const DEV_ORGANIZATION = { code: 'tee', name: 'TEE Education' };
export const DEV_USERS: {
  subject: string;
  email: string;
  displayName: string;
  platformRoles: string[];
  orgRoles: string[];
}[] = [
  {
    subject: '6f1c9a52-6b7e-4f0e-9a0b-0d5e8a1b2c01',
    email: 'admin@tee.local',
    displayName: 'Dev Admin',
    platformRoles: ['platform-admin'],
    orgRoles: ['org-admin'],
  },
  {
    subject: '6f1c9a52-6b7e-4f0e-9a0b-0d5e8a1b2c02',
    email: 'teacher@tee.local',
    displayName: 'Dev Teacher',
    platformRoles: [],
    orgRoles: ['teacher'],
  },
  {
    subject: '6f1c9a52-6b7e-4f0e-9a0b-0d5e8a1b2c03',
    email: 'student@tee.local',
    displayName: 'Dev Student',
    platformRoles: [],
    orgRoles: ['student'],
  },
];
