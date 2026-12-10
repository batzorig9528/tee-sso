# TEE Education — Identity & Service Platform

> `tee.education` экосистемийн нэгдсэн нэвтрэлт, хэрэглэгчийн удирдлага, динамик үйлчилгээний бүртгэл, эрхийн удирдлагын платформ.

**Төлөв:** Architecture / development specification (v0.1). Энэ нь хөгжүүлэлт эхлүүлэх README; ажиллаж буй код, бэлэн deployment биш. Домэйнууд, Moodle-ийн хувилбар болон одоогийн инфраструктур баталгаажаагүй. Доорх домэйн, технологи, хугацаа болон API нь санал болгож буй шийдэл.

## 1. Зорилго

- Нэг бүртгэлээр TEE Education-ийн бүртгэгдсэн бүх үйлчилгээнд нэвтрэх (SSO).
- Админ шинэ үйлчилгээ болон OAuth client-ийг үндсэн SSO кодыг өөрчлөхгүйгээр бүртгэх, засах, идэвхгүй болгох, архивлах.
- Хэрэглэгч, байгууллага, role, permission, service access-ийг төвлөрүүлэн удирдах.
- Хэрэглэгчийн эрхтэй үйлчилгээний жагсаалтыг portal дээр динамикаар харуулах.
- Moodle-ийг стандарт OAuth 2 / OpenID Connect болон шаардлагатай Web Service API-аар холбох.
- Шинэ Next.js, PHP, Flutter болон бусад системийг стандарт протокол эсвэл SDK-ээр холбох.
- Монгол, Англи хэлний интерфэйс; хэрэглэгчийн мэдээлэл, аудитын хамгаалалт.

### Хамрахгүй зүйлс (MVP)

Moodle-ийн сургалтын агуулга, шалгалт, төлбөрийн хөдөлгүүрийг шинээр хийхгүй. Service Registry нь программын код, DNS, TLS сертификат, серверийг автоматаар үүсгэхгүй; эдгээрийг тусдаа deployment/provisioning үе шатанд шийднэ. Бүх дэд домэйн автоматаар итгэмжлэгддэггүй.

## 2. Архитектур

```mermaid
flowchart TD
    U[Browser / Mobile] --> P[TEE Portal]
    U --> A[Admin Backoffice]
    U --> M[Moodle]
    U --> X[Other registered apps]
    P -->|OIDC| I[Keycloak Identity Provider]
    A -->|OIDC| I
    M -->|OAuth 2 / OIDC| I
    X -->|OIDC| I
    P -->|API| B[Platform API]
    A -->|API| B
    X -->|Access policy API| B
    B --> D[(Platform PostgreSQL)]
    I --> K[(Identity PostgreSQL)]
    B -->|Restricted Admin API| I
    B --> R[(Redis)]
    B --> Q[Outbox / Worker]
    Q -->|Web Service / Connector| M
    Q -->|Signed events| X
```

Keycloak нь authentication, credential, MFA, identity session, OIDC token болон client-ийг удирдана. Platform API нь байгууллага, бизнесийн RBAC, service каталог, access policy, audit болон integration-ийг удирдана. Moodle нь өөрийн сургалтын өгөгдөл, course context role, local session-ийг хариуцна.

| Домэйн (санал) | Үүрэг |
|---|---|
| `tee.education` | Нэгдсэн service portal |
| `sso.tee.education` | Keycloak / branded login |
| `admin.tee.education` | Admin Backoffice |
| `account.tee.education` | Profile, security, sessions |
| `api.tee.education` | Platform REST API |
| `lms.tee.education` | Moodle (бодит домэйнд тааруулна) |
| `exam.tee.education` | Шалгалтын service (ирээдүйд) |
| `developer.tee.education` | Integration docs / SDK (ирээдүйд) |

SSO-д бүртгүүлээгүй service нь нийтийн эсвэл дотоод үйлчилгээ хэвээр байж болно. Зөвхөн зөвшөөрсөн домэйн, OAuth client, callback URL-ийг бүртгэнэ.

## 3. Technology stack

| Layer | Technology |
|---|---|
| Monorepo | pnpm + Turborepo |
| Portal / Admin / Account | Next.js, TypeScript |
| Platform API | NestJS, REST, OpenAPI |
| Identity provider | Keycloak, OIDC Authorization Code Flow |
| Database | PostgreSQL (identity болон platform тусдаа DB/credentials) |
| ORM | Prisma (platform DB only) |
| Session/cache | Redis (шаардлагатай үед) |
| Background processing | PostgreSQL transactional outbox + worker; RabbitMQ optional |
| UI | Tailwind CSS, shadcn/ui |
| Deployment | Docker Compose (dev), Nginx/Traefik, HTTPS |
| Testing | Unit, integration, Playwright E2E |

MVP-г modular monolith API + worker байдлаар эхлүүлнэ. Module бүрийг шууд тусдаа microservice болгохгүй. Ачаалал, deployment independence шаардлагатай болсон үед салгана. Identity protocol-ийг гараар хэрэгжүүлэхгүй.

## 4. Repository structure

```text
tee-education/
├── apps/
│   ├── portal/                  # User service launcher
│   ├── admin/                   # Backoffice
│   ├── account/                 # Account UI (optional separate app)
│   ├── api/
│   │   └── src/modules/
│   │       ├── identity/
│   │       ├── users/
│   │       ├── organizations/
│   │       ├── services/
│   │       ├── access-control/
│   │       ├── sessions/
│   │       ├── audit/
│   │       └── integrations/moodle/
│   └── worker/
├── packages/
│   ├── sso-sdk/
│   ├── auth-middleware/
│   ├── database/                # Prisma schema and migrations
│   ├── permissions/
│   ├── contracts/               # DTOs, event schemas
│   ├── ui/
│   └── config/
├── infrastructure/
│   ├── keycloak/                # Realm configuration, login theme
│   ├── proxy/
│   └── docker/
├── docs/
│   ├── architecture.md
│   ├── service-integration.md
│   ├── moodle.md
│   └── security.md
├── .env.example
├── compose.yaml
├── pnpm-workspace.yaml
├── turbo.json
└── README.md
```

## 5. Identity / SSO

### 5.1 Realm, client, user

- Realm: `tee`.
- Issuer: `https://sso.tee.education/realms/tee`.
- Discovery: `/realms/tee/.well-known/openid-configuration` (SSO домэйн дээр).
- Portal, admin, account, Moodle болон service бүр тусдаа client.
- Web backend: confidential client; browser-only / mobile app: public client, PKCE S256, client secret байхгүй.
- Нууц үг Keycloak-д хадгалагдана; Platform DB-д password/token хуулбарлахгүй.
- User identity-г өөрчлөгддөг email-ээр бус `(issuer, sub)`-аар холбоно. Нэвтэрсэн хэрэглэгчийн local platform profile-г idempotent байдлаар үүсгэнэ.
- Self-registration-ийг анх хаалттай эсвэл invitation-only байлгах; бодлогоо admin тохируулна. Admin-д MFA заавал.

### 5.2 Login flow

```mermaid
sequenceDiagram
    participant U as User Browser
    participant S as Registered Service
    participant I as Keycloak
    participant A as Platform API
    U->>S: Open protected page
    S->>I: Redirect authorize (state, nonce, PKCE)
    I->>U: Login if no SSO session
    I->>S: Authorization code via callback
    S->>I: Exchange code for tokens
    S->>S: Validate ID token and state/nonce
    S->>A: Check service access with authorized token
    A-->>S: Allow or deny
    S-->>U: Establish local session or deny access
```

Дээрх нь шинэ стандарт OIDC client-д зориулсан урсгал. Moodle-ийн үндсэн OAuth plugin-ийн дэмждэг функц, PKCE болон logout behavior-ийг бодит хувилбараар шалгана. Moodle-д нэмэлт access adapter шаардлагатай байж болно.

Хэрэглэгч `tee.education` дээр нэвтэрсэн бол өөр бүртгэгдсэн service дээр Keycloak session хүчинтэй үед дахин password оруулахгүй. Service өөрийн host-only cookie/session үүсгэнэ. `.tee.education` даяар нэг session cookie эсвэл token тараахгүй.

### 5.3 Token contract (жишээ)

```json
{
  "iss": "https://sso.tee.education/realms/tee",
  "sub": "stable-user-id",
  "aud": "tee-platform-api",
  "azp": "tee-portal",
  "exp": 1893456000,
  "scope": "openid profile email"
}
```

Энэ нь access token-ийн товчилсон жишээ; `aud`-г Keycloak client scope/audience mapper-аар зориудаар тохируулна. API нь JWKS signature, issuer, audience, expiry, зөвшөөрсөн client болон шаардлагатай scope-ийг шалгана. ID token-ийг API access token болгон ашиглахгүй. Business permission-ийг authoritative policy API/DB-ээс шалгана; token доторх role-ийг дангаар нь эцсийн шийдвэр болгохгүй.

## 6. Dynamic Service Registry

### 6.1 Service fields

```json
{
  "code": "moodle",
  "permissionNamespace": "lms",
  "name": "Moodle LMS",
  "description": "Сургалтын систем",
  "domain": "lms.tee.education",
  "launchUrl": "https://lms.tee.education/",
  "iconKey": "graduation-cap",
  "protocol": "OIDC",
  "clientId": "moodle",
  "clientType": "CONFIDENTIAL",
  "redirectUris": ["https://lms.tee.education/admin/oauth2callback.php"],
  "postLogoutRedirectUris": [],
  "accessMode": "RESTRICTED",
  "status": "DRAFT",
  "permissions": ["lms.access"],
  "integrationType": "MOODLE"
}
```

Service code нь unique, тогтвортой; client ID болон Keycloak internal client UUID тусдаа хадгалагдана. Нэг service олон client-тэй (web/mobile/API) байж болно. Redirect URI-г яг тааруулах; wildcard болон хэрэглэгчийн дурын URL хориглоно. HTTPS шаардлагатай (local development exception тусдаа).

### 6.2 Lifecycle

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PROVISIONING
    PROVISIONING --> ACTIVE: Verified
    PROVISIONING --> ERROR: Failed
    ERROR --> PROVISIONING: Retry
    ACTIVE --> DISABLING
    DISABLING --> DISABLED: Access blocked and sync complete
    DISABLING --> ERROR: Partial failure
    DISABLED --> PROVISIONING: Re-enable
    DISABLED --> ARCHIVED
    ARCHIVED --> [*]
```

| Action | Үр дүн |
|---|---|
| Create | DRAFT service үүсгэх, metadata шалгах |
| Provision | Keycloak client create/update; retry, reconciliation |
| Activate | Integration test амжилттай, portal дээр харагдах |
| Edit | Metadata/redirect/client policy өөрчлөх, audit бичих |
| Disable | Platform access нэн даруй deny; client disable, local session revoke оролдлого |
| Rotate secret | Secret шинэчлэх, service-д secure delivery, шаардлагатай rollback |
| Archive | Disabled service-г portal-аас бүрэн нуух, audit болон өгөгдөл хадгалах |
| Delete | Retention хугацаа, dependency, админ баталгаажуулалт шалгасны дараа устгах |

DB болон Keycloak хооронд нэг transaction байхгүй. DB transaction + outbox event ашиглах; worker нь operation ID-аар idempotent ажиллаж, provisioning failure-г UI-д үзүүлнэ. Partial failure үед service-д default deny. Шууд DB-ээс Keycloak schema-г өөрчлөхгүй.

### 6.3 Service add example

1. Admin `Services → Add service` рүү орно.
2. Domain, launch URL, client type, callback URI, permission, icon оруулна.
3. Backend domain allowlist болон permission шалгаж DRAFT service бүртгэнэ.
4. Worker Keycloak Admin REST API ашиглан client үүсгэнэ.
5. Confidential client secret-ийг зөвшөөрөгдсөн operator-д нэг удаа аюулгүй сувгаар өгөх; шаардлагатай үед secret manager reference хадгалах.
6. Тухайн application дээр OIDC middleware болон access enforcement тохируулна.
7. Login, denied-user, logout, disable test хийсний дараа activate.
8. `GET /v1/me/services` API-д автоматаар гарч ирнэ.

### 6.4 Disable болон logout

Service disabled болсон даруй policy API deny буцаана. Keycloak client disable, refresh/session revocation, боломжтой бол back-channel logout, integration-ийн local session invalidation хийнэ. Өмнө олгосон self-contained access token нь expiry хүртэл хүчинтэй байж болох тул service бүр policy check эсвэл gateway/short-lived token ашиглана. Portal-аас нуух нь access control биш.

Moodle-ийн local session-ийг Keycloak client disable дангаараа хаахгүй. Moodle adapter/plugin, network gateway эсвэл зохих session invalidation механизм шаардлагатай. Бүрэн хаагдаагүй бол operation-ийг амжилттай гэж тэмдэглэхгүй.

## 7. User, organization, RBAC

### Үндсэн entity

- User: profile, status, identity reference.
- Organization: сургууль/салбар, parent organization (optional).
- Membership: user + organization + status.
- Role: platform эсвэл organization scope-тэй, admin үүсгэнэ.
- Permission: immutable code, service namespace, description.
- Role assignment: user/organization context дахь role.
- Role permission: role-д permission холбоно.

```text
User
 └─ Organization membership
     └─ Role assignment
         └─ Role permissions
             └─ Service access + actions
```

Global platform operator болон organization administrator-г ялгана. Organization admin зөвхөн өөрийн байгууллагад эрх олгож, өөрт байхгүй privilege-ийг бусдад оноохгүй. Student/teacher нь seed role болохоос hard-coded цорын ганц role биш.

| Permission | Description |
|---|---|
| `platform.users.read` | User list/read |
| `platform.users.manage` | User create/update/suspend |
| `platform.services.create` | Service бүртгэх |
| `platform.services.manage` | Edit / activate / disable |
| `platform.services.rotate_secret` | Secret rotation |
| `platform.roles.manage` | Role болон permission тохируулах |
| `platform.audit.read` | Audit харах |
| `lms.access` | Moodle ашиглах |
| `lms.course.manage` | Moodle course management (mapping шаардлагатай) |
| `exam.access` | Exam service ашиглах |
| `exam.test.publish` | Exam publish |

Шинэ service өөрийн permission manifest илгээх буюу админ бүртгэнэ. Backend нь өөрийн namespace доторх permission-ийг л бүртгүүлэхийг зөвшөөрнө. Permission өөрөө үүссэнээр үйлдэл хамгаалагдахгүй; service-ийн backend тухайн үйлдэл дээр заавал шалгана.

### Access decision

```ts
// Pseudocode: production guard-д token validation болон tenant check нэмнэ.
async function canAccess(userId: string, orgId: string, serviceCode: string) {
  const user = await users.get(userId);
  const service = await services.get(serviceCode);
  if (user.status !== 'ACTIVE' || service.status !== 'ACTIVE') return false;
  if (!(await memberships.isActive(userId, orgId))) return false;
  return permissions.has(userId, orgId, `${service.permissionNamespace}.access`);
}
```

Service code болон permission namespace тусдаа байж болно (Moodle: `moodle` → `lms`); namespace-г registry-д unique, тогтвортой утгаар бүртгэнэ. Global service нь тусдаа тодорхойлсон policy хэрэглэнэ. Default deny, resource ownership болон Moodle course context шалгалтыг service өөрөө гүйцэтгэнэ.

## 8. Database design

| Table | Main fields / constraints |
|---|---|
| `users` | id, email, status, display_name, created_at |
| `user_identities` | user_id, issuer, subject; unique(issuer, subject) |
| `organizations` | id, name, code UNIQUE, parent_id, status |
| `organization_memberships` | org_id, user_id, status; unique(org_id, user_id) |
| `roles` | id, scope, org_id nullable, code, status |
| `permissions` | id, service_id nullable, code UNIQUE, description |
| `role_permissions` | role_id, permission_id; composite PK |
| `role_assignments` | user_id, role_id, org_id nullable; scoped uniqueness |
| `services` | id, code UNIQUE, permission_namespace UNIQUE, name, domain, launch_url, status, access_mode |
| `service_clients` | id, service_id, client_id UNIQUE, provider_client_id, type, secret_ref |
| `service_redirect_uris` | client_id, uri, kind; unique(client_id, uri, kind) |
| `service_organizations` | service_id, org_id, status (optional tenant allowlist) |
| `integration_links` | user_id, service_id, external_user_id, status; unique(service_id, external_user_id) |
| `integration_jobs` | id, type, service_id, state, attempt_count, last_error |
| `outbox_events` | id, type, payload, state, created_at, next_attempt_at |
| `audit_logs` | id, actor_id, action, target_type, target_id, result, request_id, created_at |
| `webhook_subscriptions` | id, service_id, endpoint, secret_ref, status |

UUID PK, FK constraints, UTC timestamps, tenant-aware indexes ашиглана. Nullable scope дээрх uniqueness-ийг PostgreSQL partial unique index эсвэл тохирох constraint-аар баталгаажуулна. Нууц үг, client secret plaintext, access/refresh token-ийг audit log-д хадгалахгүй. Keycloak database-г Prisma migration-д оруулахгүй.

## 9. API specification (proposed)

Base: `https://api.tee.education/v1`. JSON REST, OpenAPI, pagination, correlation ID, validated DTOs. User API-д Bearer access token эсвэл BFF session; internal integrations-д тусдаа service identity.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/me` | Current profile |
| GET | `/me/services` | Current organization-д ашиглах service-үүд |
| GET | `/me/permissions` | Effective permissions |
| GET/POST | `/admin/users` | List/create users |
| PATCH | `/admin/users/:id` | Update user |
| POST | `/admin/users/:id/suspend` | Suspend + revoke |
| GET/POST | `/admin/organizations` | Organization management |
| PUT/DELETE | `/admin/organizations/:id/members/:userId` | Membership |
| GET/POST | `/admin/roles` | Role management |
| PUT | `/admin/roles/:id/permissions` | Set role permissions |
| POST | `/admin/role-assignments` | Assign scoped role |
| DELETE | `/admin/role-assignments/:id` | Revoke role |
| GET/POST | `/admin/services` | List/register services |
| GET/PATCH | `/admin/services/:id` | View/edit service |
| POST | `/admin/services/:id/provision` | Provision client |
| POST | `/admin/services/:id/activate` | Activate |
| POST | `/admin/services/:id/disable` | Disable and revoke |
| POST | `/admin/services/:id/archive` | Archive |
| POST | `/admin/service-clients/:id/rotate-secret` | Rotate secret |
| GET | `/admin/operations/:id` | Async operation status |
| POST | `/internal/access/check` | Authorized service access decision |
| GET | `/admin/audit-logs` | Audit events |
| POST | `/admin/integrations/moodle/sync` | Start reconciliation |

`/internal/access/check` нь caller-ийн service identity болон end-user identity-г баталгаажуулж, caller өөр service/tenant-ийн эрх дураараа шалгахгүй. Access policy-ийн service болон user/organization scope нь trusted credential болон membership-аар тогтоогдоно.

Example portal response:

```json
{
  "data": [
    {
      "code": "moodle",
      "name": "Сургалт",
      "launchUrl": "https://lms.tee.education/",
      "iconKey": "graduation-cap"
    }
  ]
}
```

Алдаа: 401 unauthenticated; 403 forbidden; 404 not found (resource enumeration хамгаалалт); 409 conflict; 422 invalid payload; 429 rate limit; 503 unavailable. Long operations: 202 + operation ID; failure reason sanitized. Create/transition operations-д idempotency key ашиглах.

## 10. Moodle integration

### 10.1 Prerequisites

Moodle Site administrator эрх, бодит base URL, Moodle version, HTTPS, Keycloak issuer болон client configuration шаардлагатай. Teacher эрх дангаараа хүрэлцэхгүй. Production-ийн өмнө staging Moodle дээр шалгана.

### 10.2 Keycloak client setup

| Setting | Value |
|---|---|
| Client ID | `moodle` |
| Client type | OpenID Connect |
| Client authentication | ON (confidential) |
| Standard flow | ON |
| Direct access grants | OFF |
| Valid redirect URI | `https://lms.tee.education/admin/oauth2callback.php` |
| Scopes | `openid profile email` |

Moodle version-ийн OAuth implementation-тэй нийцүүлж PKCE policy-г шалгана. Web origins болон logout URI-г үнэхээр хэрэгтэй үед exact allowlist-аар тохируулна.

### 10.3 Moodle settings

1. `Site administration → Server → OAuth 2 services → Create new custom service`.
2. Name: TEE Education; Client ID: moodle; client secret: secure configuration; Service base URL: `https://sso.tee.education/realms/tee`.
3. Discovery ажиллах эсэхийг шалгаж, шаардлагатай бол дараах endpoints-ийг гараар тохируулна.

```text
Issuer:    https://sso.tee.education/realms/tee
Authorize: https://sso.tee.education/realms/tee/protocol/openid-connect/auth
Token:     https://sso.tee.education/realms/tee/protocol/openid-connect/token
Userinfo:  https://sso.tee.education/realms/tee/protocol/openid-connect/userinfo
JWKS:      https://sso.tee.education/realms/tee/protocol/openid-connect/certs
```

4. `Site administration → Plugins → Authentication → Manage authentication` хэсэгт OAuth 2-г enable хийнэ. Issuer дээр login page-д үзүүлэх тохиргоо болон `openid profile email` scope-г тохируулна.
5. User field mappings тохируулна.

| OIDC userinfo field | Moodle field |
|---|---|
| preferred_username | username |
| given_name | firstname |
| family_name | lastname |
| email | email |

6. Шинэ хэрэглэгч, өмнөх Moodle бүртгэлтэй хэрэглэгч, denied хэрэглэгч, logout, disabled service гэсэн scenario-уудыг тестлэнэ.

### 10.4 Account linking

Moodle local user ID-г integration_links хүснэгтээр TEE user ID-тай холбох. Хуучин account-уудыг email-ээр шууд, баталгаагүй merge хийхгүй; verified account-linking эсвэл admin-reviewed migration хийнэ. Username/email өөрчлөгдсөн ч stable identity холбоос хадгалагдана. Local admin emergency account-ыг хязгаарлагдмал, хамгаалалттай үлдээнэ.

### 10.5 Role & enrollment synchronization

Moodle-ийн OAuth login нь custom TEE roles, course enrollment, service access policy-г автоматаар хэрэгжүүлэхгүй. REST Web Services болон шаардлагатай бол `local_tee_sso` custom plugin ашиглана. Course ID mapping болон organization/course scope-г тодорхойлно.

| TEE permission/role | Moodle action |
|---|---|
| lms.access | Login allow (adapter / policy enforcement) |
| student | Assigned course-д Student enrollment |
| teacher | Assigned course-д Teacher / Editing teacher role |
| organization admin | Зөвхөн удирдах ёстой context-д зөвшөөрсөн role |

TEE admin бүр Moodle site administrator болохгүй. Role ID-г hardcode хийхгүй; тухайн Moodle instance дээр mapping configure хийнэ.

REST API functions (Moodle version, service configuration болон capability-аас хамаарна):

```text
core_user_create_users
core_user_update_users
core_user_get_users_by_field
core_role_assign_roles
core_role_unassign_roles
enrol_manual_enrol_users
enrol_manual_unenrol_users
```

Dedicated integration account + external service + minimum capabilities тохируулна. API token server-side secret manager-д, browser-д өгөхгүй. REST request timeout, retry with backoff, idempotent sync, audit шаардлагатай. Moodle API дотор бүх capability-г дур мэдэн нээхгүй.

### 10.6 Moodle custom adapter (шаардлагатай үед)

`local_tee_sso` эсвэл Moodle хувилбарт тохирох authentication extension нь login/access policy, stable identity linkage, role reconciliation, local session revocation, health check-ийг хариуцна. Moodle core файлыг өөрчлөхгүй. Plugin hook болон session API-г хувилбар тус бүрээр баталгаажуулсны дараа хэрэгжүүлнэ. Бүртгэгдээгүй/идэвхгүй хэрэглэгч existing session болон local login-аар policy-г тойрч гарахгүй байх шаардлагатай.

## 11. Admin and portal UI

| Module | Main screens |
|---|---|
| Dashboard | Active users, services, integration failures |
| Users | Search, create, profile, status, organization membership |
| Organizations | Tree/list, members, roles |
| Roles & Permissions | CRUD, permission matrix, assignment |
| Services | List, add wizard, client settings, lifecycle, health |
| Sessions | View / revoke authorized user sessions |
| Integrations | Moodle mapping, sync jobs, errors, retry |
| Audit | Filters, action details, result |
| Settings | Registration, password policy, MFA, branding |

Portal нь зөвхөн authorized + ACTIVE service-г динамикаар харуулна. Icon, name, category, sort order, organization switcher-тэй. Service дээр дарахад configured launch URL руу очно; access token-ийг URL query-д дамжуулахгүй. Access control service бүрд дахин шалгагдана.

## 12. SDK & integration contract

`@tee/sso-sdk` болон `@tee/auth-middleware` нь эхний ээлжид TypeScript; PHP/Moodle integration тусдаа. Стандарт OIDC library дээр суурилна. Доорх нь санал болгож буй интерфэйс, одоогоор бэлэн package биш.

```ts
import { createTeeAuth } from '@tee/sso-sdk';

const auth = createTeeAuth({
  issuer: process.env.TEE_ISSUER!,
  clientId: process.env.TEE_CLIENT_ID!,
  clientSecret: process.env.TEE_CLIENT_SECRET!, // server only
  redirectUri: process.env.TEE_REDIRECT_URI!,
  apiBaseUrl: process.env.TEE_API_URL!,
});

// Server-side examples (proposed contract)
const session = await auth.requireSession(request);
await auth.requirePermission(session, 'exam.access', organizationId);
```

SDK contracts: `beginLogin`, `handleCallback`, `requireSession`, `getProfile`, `requirePermission`, `logout`, `handleBackchannelLogout`. Provider-specific callback, state, nonce, PKCE, session store, error handling-ийг framework adapter хариуцна. SDK хэрэглэхгүйгээр стандарт OIDC client ашиглах боломжтой.

### Integration events

```json
{
  "id": "event-uuid",
  "type": "service.disabled.v1",
  "occurredAt": "2026-12-10T00:00:00Z",
  "data": { "serviceCode": "moodle" }
}
```

Events: `user.created.v1`, `user.suspended.v1`, `membership.updated.v1`, `role.assignment.changed.v1`, `service.activated.v1`, `service.disabled.v1`. Webhook delivery signed HMAC (timestamp + body), replay protection, at-least-once, idempotency, retries, dead-letter handling. Event payload-д unnecessary PII болон credential оруулахгүй. Destination allowlist, SSRF protection хэрэгжүүлнэ.

## 13. Local development and deployment

Prerequisites: Node.js LTS (сонгосон supported version-ийг pin хийх), pnpm, Docker + Compose, Git. Keycloak/PostgreSQL/Moodle-ийн supported хувилбаруудыг compatibility test хийсний дараа pin хийнэ.

```dotenv
# .env.example (proposed, no actual secrets)
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://tee:CHANGE_ME@localhost:5432/tee_platform
REDIS_URL=redis://localhost:6379
TEE_ISSUER=http://localhost:8080/realms/tee
TEE_API_URL=http://localhost:4000/v1
TEE_CLIENT_ID=tee-portal
TEE_CLIENT_SECRET=
TEE_REDIRECT_URI=http://localhost:3000/auth/callback
KEYCLOAK_ADMIN_BASE_URL=http://localhost:8080
KEYCLOAK_REALM=tee
KEYCLOAK_ADMIN_CLIENT_ID=tee-provisioner
KEYCLOAK_ADMIN_CLIENT_SECRET=
MOODLE_BASE_URL=
MOODLE_API_TOKEN=
SESSION_SECRET=
```

Энэ нь host дээр app ажиллуулах dev жишээ; container хоорондын hostname болон browser-visible issuer-ийг Compose-д зөв тааруулна. Production-д HTTPS issuer, Vault/secret manager, restricted database accounts, trusted reverse proxy configuration, separate staging/prod realm болон credentials ашиглана.

Төслийн scaffold, compose болон package scripts бэлэн болсны дараа дараах command contract үйлчилнэ:

```bash
pnpm install
cp .env.example .env
# .env-д local-only secrets болон шаардлагатай тохиргоо оруулах
docker compose up -d postgres keycloak redis
pnpm db:migrate
pnpm db:seed
pnpm dev
pnpm lint
pnpm test
pnpm build
```

Эдгээр command одоогийн README дээр дангаар ажиллахгүй; хөгжүүлэлтээр scripts, Compose, realm bootstrap, migrations үүсгэнэ. `db:seed` нь default roles/permissions болон dev test data л үүсгэнэ; production admin password hardcode хийхгүй.

Production deployment: CI lint/test/build → immutable images → staging → migration backup → deploy → health/smoke tests → rollback plan. Reverse proxy HTTPS, DB backup/restore drills, Keycloak key rotation, audit retention, monitoring, error alerting. DNS A/AAAA/CNAME болон TLS provisioning тусдаа.

## 14. Security requirements

- Authorization Code Flow; PKCE S256 дэмждэг client-д заавал; state, nonce болон exact redirect URI validation.
- Server-side token storage; Secure, HttpOnly, host-only cookies; зохих SameSite, CSRF protection; session fixation хамгаалалт.
- Short-lived access tokens (жишээ 5 минут; бодит policy-оор тохируулна), refresh token rotation/revocation болон session timeout.
- No wildcard callback, no implicit/password grants for normal apps, no token in URLs/logs/localStorage.
- API audience, issuer, signature, expiry, tenant scope, permission validation; JWT `alg` allowlist, JWKS rotation.
- Admin MFA, rate limiting, brute-force protection, privileged action re-authentication, no default admin credentials.
- Keycloak provisioner-д зөвхөн шаардлагатай client/user management эрх; master realm admin token ашиглахгүй.
- Service disabled / user suspended / role revoked үед immediate policy deny; cache invalidation, local session handling, bounded token lifetime.
- Role assignment escalation checks; tenant isolation; IDOR, CSRF, XSS, SSRF болон open redirect tests.
- Secret rotation, encryption at rest/in transit, PII minimization, audit redaction, retention and backup.
- Integration failure үед protected action default deny; availability/incident recovery procedure тусдаа.

## 15. Testing & acceptance criteria

| ID | Scenario | Expected result |
|---|---|---|
| AC-01 | Portal login → Moodle login | Existing SSO session үед password дахин шаардахгүй (Moodle setup баталгаажсан) |
| AC-02 | New service register/activate | Keycloak client provision, permitted portal users see service, no SSO source change |
| AC-03 | User without service permission | Portal-д харагдахгүй, direct URL/API мөн deny |
| AC-04 | Disable active service | New login denied; protected existing sessions blocked/revoked per adapter policy |
| AC-05 | Remove role | Policy deny, stale cache/token bypass үүсэхгүй |
| AC-06 | Cross-organization request | Forbidden, data leakage байхгүй |
| AC-07 | Existing Moodle account | Verified linking, duplicate/unsafe merge байхгүй |
| AC-08 | Moodle enrollment | Correct course/context role only |
| AC-09 | Keycloak API failure | Retry/reconcile, no ACTIVE partial service |
| AC-10 | Secret rotation | Old secret retired, new credential tested, logs redacted |
| AC-11 | Global logout | Supported client sessions revoked; unsupported ones explicitly reported/handled |
| AC-12 | Invalid callback/token | Reject invalid redirect, signature, issuer, audience, expired token |
| AC-13 | Admin privilege escalation | Unauthorized role/service mutations denied and audited |
| AC-14 | Archive | No access; audit/history retained; data not silently deleted |

Unit tests: policy, lifecycle transitions, validation. Integration tests: PostgreSQL, Keycloak admin API, outbox, Moodle sandbox. E2E: portal/admin/Moodle login and denied flows. Negative tests: tenant isolation, session revocation, webhook replay, duplicate provisioning.

## 16. Development roadmap

| Phase | Deliverable | Exit condition |
|---|---|---|
| 0 | Inventory existing domains, Moodle version, hosting, users | Confirm actual topology and account migration plan |
| 1 | Monorepo, Docker, DB, Keycloak realm, login theme | Portal/admin OIDC login works |
| 2 | Users, organizations, dynamic RBAC | Scoped permission tests pass |
| 3 | Service Registry, Keycloak provisioning, lifecycle/outbox | Register/disable test client from API |
| 4 | Admin Backoffice, Portal | UI-driven service registration and permission assignment |
| 5 | Moodle SSO, account linkage, enrollment adapter | AC-01, 03, 04, 07, 08 pass on staging |
| 6 | SDK, docs, webhook integration | Second independently developed service connects |
| 7 | Logout/revocation, MFA, audit, monitoring | Security, backup and release checks pass |
| 8 | Optional DNS/TLS provisioning, additional services | Separate infra authorization, validated deployment workflow |

**MVP:** Phase 0–5 болон Phase 7-ийн зайлшгүй security controls. Production release нь revocation/tenant/security tests баталгаажсаны дараа.

## 17. AI coding agent instructions

- Энэ README-г architecture contract болгон ашигла; эхлээд Phase 0–1-ийг хэрэгжүүл. Бодит домэйн, Moodle version болон existing repository-г шалгалгүй migration эсвэл production change хийхгүй.
- Feature бүрд module, typed DTO, migration (шаардлагатай бол), authorization guard, tests, OpenAPI docs, `.env.example` update үүсгэ.
- Keycloak API-г `IdentityProviderAdapter` interface-ийн цаана хэрэгжүүл; Moodle-г `MoodleIntegrationAdapter`-аар салга.
- Service/permission-ийн нэрсийг UI-д hardcode хийхгүй. Built-in platform roles-ыг seed хийж, metadata ба RBAC-аар удирдана.
- Keycloak authentication, Platform business authorization, Moodle course authorization-ийг тусгаарла.
- Idempotent provisioning, default-deny guard, tenant filter, audit-ыг эхний үеэс хэрэгжүүл.
- Secret, real credential, token commit хийхгүй. Mock integration test-ийг production readiness гэж тооцохгүй.
- Phase бүрийн төгсгөлд implemented files, migration/commands, test results, blockers, дараагийн phase-г тэмдэглэ. Бодитоор ажиллуулаагүй тестийг passed гэж бичихгүй.

## 18. References

- [Keycloak Server Administration Guide](https://www.keycloak.org/docs/latest/server_admin/)
- [Keycloak Admin REST API](https://www.keycloak.org/docs-api/latest/rest-api/index.html)
- [Keycloak OIDC endpoints](https://www.keycloak.org/securing-apps/oidc-layers)
- [Moodle OAuth 2 services](https://docs.moodle.org/en/OAuth_2_services)
- [Moodle OAuth 2 callback and user mapping documentation](https://docs.moodle.org/401/en/admin/tool/oauth2/issuers)

Moodle-ийн бодит хувилбарын documentation, endpoint support болон session behavior-г deployment-ийн өмнө шалгана.

---

**TEE Education — One identity, many services.**
