import { C, Callout, Code, DocArticle, DocSection, DocSub, Endpoint, Method, ParamTable, ValueRow } from '@/components/docs';
import { requirePermission } from '@/server/auth/viewer';
import { docEndpoints } from '../endpoints';

export const metadata = { title: 'API Endpoints' };

const ADMIN: [string, string, string, string][] = [
  ['GET', '/admin/users', 'platform.users.read', 'Хэрэглэгчийн жагсаалт (?q, ?status, ?offset, ?limit)'],
  ['POST', '/admin/users', 'platform.users.manage', 'Хэрэглэгч шууд бүртгэх { email, displayName, password }'],
  ['GET', '/admin/users/{id}', 'platform.users.read', 'Нэг хэрэглэгч'],
  ['PATCH', '/admin/users/{id}', 'platform.users.manage', 'Нэр, хэл өөрчлөх'],
  ['POST', '/admin/users/{id}/suspend', 'platform.users.manage', 'Түдгэлзүүлэх + бүх төхөөрөмжөөс гаргах'],
  ['POST', '/admin/users/{id}/reactivate', 'platform.users.manage', 'Дахин идэвхжүүлэх'],
  ['GET', '/admin/organizations', 'platform.users.read', 'Байгууллагууд'],
  ['POST', '/admin/organizations', 'platform.organizations.manage', 'Байгууллага үүсгэх'],
  ['PUT', '/admin/organizations/{id}/members/{userId}', 'organizations.manage (эсвэл байгууллагын roles.manage)', 'Гишүүн нэмэх/төлөв'],
  ['DELETE', '/admin/organizations/{id}/members/{userId}', 'organizations.manage (эсвэл байгууллагын roles.manage)', 'Гишүүн хасах (тухайн байгууллагын эрхүүд мөн хасагдана)'],
  ['GET', '/admin/permissions', 'нэвтэрсэн хэрэглэгч', 'Бүх зөвшөөрлийн каталог'],
  ['GET', '/admin/roles', 'platform.users.read / roles.manage', 'Хэрэглэгчийн эрхүүд (?organizationId)'],
  ['POST', '/admin/roles', 'platform.roles.manage', 'Хэрэглэгчийн эрх үүсгэх'],
  ['PUT', '/admin/roles/{id}/permissions', 'platform.roles.manage', 'Зөвшөөрлийн жагсаалтыг бүтнээр солих'],
  ['GET', '/admin/role-assignments', 'platform.users.read', 'Олголтууд (?userId, ?organizationId)'],
  ['POST', '/admin/role-assignments', 'platform.roles.manage', 'Эрх олгох (escalation шалгалттай)'],
  ['DELETE', '/admin/role-assignments/{id}', 'platform.roles.manage', 'Эрх хураах'],
  ['GET', '/admin/services', 'platform.services.read', 'Сервисүүд'],
  ['POST', '/admin/services', 'platform.services.create', 'Сервис бүртгэх (DRAFT)'],
  ['GET', '/admin/services/{id}', 'platform.services.read', 'Нэг сервис'],
  ['PATCH', '/admin/services/{id}', 'platform.services.manage', 'Засах (callback URL өөрчлөлт дахин provision хийгдэнэ)'],
  ['POST', '/admin/services/{id}/provision', 'platform.services.manage', 'Async, 202 + operation. Idempotency-Key дэмжинэ'],
  ['POST', '/admin/services/{id}/activate', 'platform.services.manage', 'ACTIVE болгох'],
  ['POST', '/admin/services/{id}/disable', 'platform.services.manage', 'Async, 202. Хандалт шууд хаагдана'],
  ['POST', '/admin/services/{id}/archive', 'platform.services.manage', 'Архивлах'],
  ['POST', '/admin/service-clients/{id}/rotate-secret', 'platform.services.rotate_secret', 'Secret солих (async)'],
  ['GET', '/admin/operations/{id}', 'platform.services.read', 'Async үйлдлийн төлөв'],
  ['GET', '/admin/audit-logs', 'platform.audit.read', 'Аудит (?action, ?result, ?offset, ?limit)'],
];

export default async function ApiDocs() {
  await requirePermission('platform.services.read', '/admin/docs/api');
  const e = docEndpoints();

  return (
    <DocArticle
      title="TEE Platform API"
      lead="REST + JSON. Бүх хүсэлт HTTPS-ээр, Bearer access token-той. Хариу бүр x-request-id header-тэй."
      toc={[
        { id: 'base', label: 'Base URL ба нэвтрэлт' },
        { id: 'errors', label: 'Алдааны формат' },
        {
          id: 'user',
          label: 'Хэрэглэгчийн endpoint-ууд',
          children: [
            { id: 'me', label: 'GET /me' },
            { id: 'me-services', label: 'GET /me/services' },
            { id: 'me-permissions', label: 'GET /me/permissions' },
          ],
        },
        { id: 'access-check', label: 'POST /internal/access/check' },
        { id: 'admin', label: 'Admin API' },
        { id: 'health', label: 'GET /health' },
      ]}
    >
      <DocSection id="base" title="Base URL ба нэвтрэлт">
        <ValueRow label="Base URL" value={e.api} />
        <ParamTable
          head={['Token төрөл', 'Хэрхэн авах', 'Ашиглах endpoint']}
          rows={[
            ['User token', 'Authorization Code + PKCE (хэрэглэгч нэвтэрсэн)', <><C>/me</C>, <C>/me/*</C>, <C>/admin/*</C> (эрхтэй бол)</>],
            ['Service token', 'Client Credentials (зөвхөн CONFIDENTIAL)', <C key="s">/internal/access/check</C>],
          ]}
        />
        <Code lang="http">{`
GET ${e.api}/me
Authorization: Bearer eyJhbGciOiJSUzI1NiIs…
X-Request-Id: 0b8f3c1e-optional-trace-id
`}</Code>
        <Callout tone="info">
          Token-ийн <C>aud</C>-д <C>{e.audience}</C> байх ёстой — бүртгэгдсэн сервисийн client-д үүнийг автоматаар нэмдэг. Сервис ACTIVE биш бол түүний token-оор user endpoint
          дуудахад <C>403</C> буцна.
        </Callout>
      </DocSection>

      <DocSection id="errors" title="Алдааны формат">
        <Code title="4xx / 5xx" lang="json">{`
{
  "statusCode": 422,
  "error": "INVALID_PAYLOAD",
  "message": "Invalid payload",
  "details": { "organizationId": ["Invalid UUID"] },
  "requestId": "6c1f2a9e-…"
}
`}</Code>
        <ParamTable
          head={['HTTP', 'error', 'Утга']}
          rows={[
            ['401', 'UNAUTHENTICATED', 'Token байхгүй, хугацаа дууссан, гарын үсэг/aud/iss буруу'],
            ['403', 'FORBIDDEN', 'Эрх хүрэхгүй, хэрэглэгч идэвхгүй, буруу төрлийн token'],
            ['404', 'NOT_FOUND', 'Объект олдсонгүй'],
            ['409', 'CONFLICT', 'Давхардал (имэйл, код г.м.) эсвэл төлөвийн зөрчил'],
            ['422', 'INVALID_PAYLOAD', 'Хүсэлтийн бүтэц буруу; details-д талбар бүрээр'],
            ['500', 'INTERNAL', 'Серверийн алдаа — requestId-г дэмжлэгт илгээнэ үү'],
          ]}
        />
      </DocSection>

      <DocSection id="user" title="Хэрэглэгчийн endpoint-ууд">
        <DocSub id="me" title="GET /me">
          <Endpoint method="GET" path="/api/v1/me" auth="User token" />
          <p>Нэвтэрсэн хэрэглэгчийн профайл ба идэвхтэй байгууллагууд.</p>
          <Code title="200 OK" lang="json">{`
{
  "id": "3f24f917-070d-48a6-9a0d-b40c5c96e2ab",
  "email": "student@tee.local",
  "displayName": "Dev Student",
  "status": "ACTIVE",
  "organizations": [{ "id": "8a7c…", "code": "tee", "name": "TEE Education" }]
}
`}</Code>
        </DocSub>
        <DocSub id="me-services" title="GET /me/services">
          <Endpoint method="GET" path="/api/v1/me/services?organizationId={uuid}" auth="User token" />
          <p>Тухайн байгууллагад хэрэглэгчийн нээж болох ACTIVE сервисүүд (порталын жагсаалт).</p>
          <Code title="200 OK" lang="json">{`
{
  "data": [
    {
      "code": "exam",
      "name": "Шалгалтын систем",
      "description": null,
      "launchUrl": "https://exam.tee.education/",
      "iconKey": "graduation-cap",
      "category": "learning",
      "sortOrder": 100
    }
  ]
}
`}</Code>
        </DocSub>
        <DocSub id="me-permissions" title="GET /me/permissions">
          <Endpoint method="GET" path="/api/v1/me/permissions?organizationId={uuid}" auth="User token" />
          <p>Хэрэглэгчийн үр дүнтэй зөвшөөрлүүд. organizationId өгөхгүй бол зөвхөн платформын хүрээ.</p>
          <Code title="200 OK" lang="json">{`
{ "organizationId": "8a7c…", "permissions": ["exam.access", "exam.test.publish"] }
`}</Code>
        </DocSub>
      </DocSection>

      <DocSection id="access-check" title="POST /internal/access/check">
        <Endpoint method="POST" path="/api/v1/internal/access/check" auth="Service token" />
        <p>
          Сервис өөрийн хэрэглэгч тодорхой үйлдэл хийх эрхтэй эсэхийг шалгана. Сервис <strong>зөвхөн өөрийн namespace</strong>-ийн зөвшөөрлийг асууж болно; аль сервис болохыг
          token-оос тодорхойлно.
        </p>
        <ParamTable
          rows={[
            ['subject', 'string', 'Тийм', <>Хэрэглэгчийн <C>sub</C> (таны баталгаажуулсан id/access token-оос)</>],
            ['organizationId', 'uuid', 'Тийм', <>Аль байгууллагын хүрээнд (<C>/me</C>-ээс)</>],
            ['permission', 'string', 'Үгүй', <>Жишээ: <C>exam.test.publish</C>. Өгөхгүй бол <C>{'<namespace>'}.access</C></>],
          ]}
        />
        <Code title="Хүсэлт" lang="bash">{`
curl -X POST '${e.api}/internal/access/check' \\
  -H "Authorization: Bearer $SERVICE_TOKEN" \\
  -H 'Content-Type: application/json' \\
  -d '{ "subject": "6f1c9a52-…", "organizationId": "8a7c…", "permission": "exam.test.publish" }'
`}</Code>
        <Code title="200 OK" lang="json">{`
{ "allowed": false, "reason": "MISSING_PERMISSION" }
`}</Code>
        <ParamTable
          head={['reason', 'Утга']}
          rows={[
            ['ALLOWED', 'Зөвшөөрсөн'],
            ['USER_NOT_FOUND', 'Ийм sub-тай хэрэглэгч алга'],
            ['USER_INACTIVE', 'Хэрэглэгч түдгэлзсэн/идэвхгүй'],
            ['SERVICE_NOT_FOUND', 'Token-ий client бүртгэлтэй сервист харьяалагдахгүй'],
            ['SERVICE_INACTIVE', 'Таны сервис ACTIVE биш'],
            ['ORGANIZATION_INACTIVE', 'Байгууллага архивлагдсан эсвэл олдсонгүй'],
            ['NOT_A_MEMBER', 'Хэрэглэгч тухайн байгууллагын гишүүн биш'],
            ['ORGANIZATION_NOT_ALLOWED', 'Сервис энэ байгууллагад нээлттэй биш'],
            ['PERMISSION_OUT_OF_NAMESPACE', 'Өөр сервисийн зөвшөөрөл асуусан'],
            ['MISSING_PERMISSION', 'Шаардлагатай зөвшөөрөл алга'],
          ]}
        />
        <Callout tone="tip">Шийдвэр бүр аудитад бичигдэнэ. Хариуг богино хугацаагаар (≤ 60 сек) кэшлэж болно, гэхдээ disable/suspend шууд хүчинтэй болохыг санаарай.</Callout>
      </DocSection>

      <DocSection id="admin" title="Admin API">
        <p>
          Админ UI-ын хийдэг бүх үйлдлийг API-аар хийж болно. Хэрэглэгчийн token-д тухайн <C>platform.*</C> зөвшөөрөл байх ёстой. Бүгд <C>{e.api}</C>-ээс эхэлнэ.
        </p>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-secondary/60">
              <tr>
                {['Method', 'Path', 'Зөвшөөрөл', 'Тайлбар'].map((h) => (
                  <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {ADMIN.map(([m, p, perm, d]) => (
                <tr key={m + p}>
                  <td className="px-4 py-2">
                    <Method m={m} />
                  </td>
                  <td className="px-4 py-2 font-mono text-[13px] whitespace-nowrap">{p}</td>
                  <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{perm}</td>
                  <td className="px-4 py-2">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Code title="Жишээ: сервис бүртгэх" lang="bash">{`
curl -X POST '${e.api}/admin/services' \\
  -H "Authorization: Bearer $ADMIN_TOKEN" -H 'Content-Type: application/json' \\
  -d '{
    "code": "exam",
    "permissionNamespace": "exam",
    "name": "Шалгалтын систем",
    "domain": "exam.tee.education",
    "launchUrl": "https://exam.tee.education/",
    "accessMode": "RESTRICTED",
    "client": {
      "clientId": "tee-exam",
      "type": "CONFIDENTIAL",
      "redirectUris": ["https://exam.tee.education/auth/callback"],
      "postLogoutRedirectUris": ["https://exam.tee.education/"]
    },
    "permissions": [{ "code": "exam.test.publish", "description": "Шалгалт нийтлэх" }]
  }'
`}</Code>
      </DocSection>

      <DocSection id="health" title="GET /health">
        <Endpoint method="GET" path="/api/v1/health" auth="Нээлттэй" />
        <Code title="200 OK" lang="json">{`{ "status": "ok" }`}</Code>
      </DocSection>
    </DocArticle>
  );
}
