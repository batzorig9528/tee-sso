import { C, Callout, Code, DocArticle, DocSection, DocSub, Endpoint, ParamTable, ValueRow } from '@/components/docs';
import { requirePermission } from '@/server/auth/viewer';
import { docEndpoints } from '../endpoints';

export const metadata = { title: 'OAuth 2.0 / OIDC' };

export default async function OAuthDocs() {
  await requirePermission('platform.services.read', '/admin/docs/oauth');
  const e = docEndpoints();
  const cb = 'https://exam.tee.education/auth/callback';

  return (
    <DocArticle
      title="TEE SSO — OAuth 2.0 / OpenID Connect"
      lead="Хэрэглэгчийг OAuth 2.0 Authorization Code Flow + PKCE (S256)-ээр нэвтрүүлнэ. PKCE нь бүх client-д заавал."
      toc={[
        { id: 'base', label: 'Base URL-ууд' },
        {
          id: 'flow',
          label: 'Authorization Flow',
          children: [
            { id: 'step-1', label: '1. Authorization Request' },
            { id: 'step-2', label: '2. Authorization Response (callback)' },
            { id: 'step-3', label: '3. Token Exchange' },
            { id: 'step-4', label: '4. Token Response' },
          ],
        },
        { id: 'refresh', label: 'Refresh Token Flow' },
        { id: 'userinfo', label: 'Хэрэглэгчийн мэдээлэл авах' },
        { id: 'logout', label: 'Гарах (Logout)' },
        { id: 'client-credentials', label: 'Service token (Client Credentials)' },
        { id: 'pkce', label: 'PKCE хэрэгжүүлэлт' },
        { id: 'errors', label: 'Алдааны лавлах' },
      ]}
    >
      <DocSection id="base" title="Base URL-ууд">
        <div className="grid gap-2">
          <ValueRow label="Issuer" value={e.issuer} />
          <ValueRow label="Discovery" value={e.discovery} />
          <ValueRow label="Authorize" value={e.authorize} />
          <ValueRow label="Token" value={e.token} />
          <ValueRow label="UserInfo" value={e.userinfo} />
          <ValueRow label="End session (logout)" value={e.logout} />
          <ValueRow label="JWKS" value={e.jwks} />
        </div>
        <Callout tone="tip">Endpoint-уудыг hard-code хийхийн оронд discovery document-оос уншихыг зөвлөж байна — OIDC сангууд үүнийг автоматаар хийдэг.</Callout>
      </DocSection>

      <DocSection id="flow" title="Authorization Flow">
        <Code title="Ерөнхий урсгал" lang="text">{`
Browser            Таны сервис (backend)              TEE SSO (Keycloak)
   |  /auth/login        |                                   |
   |-------------------->|  state, nonce, code_verifier үүсгэнэ
   |   302 → /auth?...   |                                   |
   |<--------------------|                                   |
   |---------------------------- нэвтрэх ------------------->|
   |<------ 302 → login callback URL ?code=…&state=… --------|
   |  /auth/callback     |                                   |
   |-------------------->|  POST /token (code + verifier) -->|
   |                     |<--- access / id / refresh token --|
   |   session cookie    |                                   |
   |<--------------------|                                   |
`}</Code>

        <DocSub id="step-1" title="1. Authorization Request">
          <p>Хэрэглэгчийн browser-ийг дараах URL руу redirect хийнэ.</p>
          <Endpoint method="GET" path="/protocol/openid-connect/auth" auth="Browser redirect" />
          <ParamTable
            rows={[
              ['response_type', 'string', 'Тийм', <C key="1">code</C>],
              ['client_id', 'string', 'Тийм', 'Бүртгэлтэй client ID (жишээ: tee-exam)'],
              ['redirect_uri', 'string', 'Тийм', 'Бүртгэлтэй login callback URL-тай яг тэнцүү'],
              ['scope', 'string', 'Тийм', <><C>openid profile email</C></>],
              ['state', 'string', 'Тийм', 'CSRF хамгаалалт. Санамсаргүй утга, session-д хадгалж callback дээр харьцуулна'],
              ['nonce', 'string', 'Тийм', 'Replay хамгаалалт. id_token-ий nonce-той таарах ёстой'],
              ['code_challenge', 'string', 'Тийм', 'BASE64URL(SHA256(code_verifier))'],
              ['code_challenge_method', 'string', 'Тийм', <C key="2">S256</C>],
              ['prompt', 'string', 'Үгүй', <><C>login</C> — дахин нэвтрэхийг шаардах</>],
              ['ui_locales', 'string', 'Үгүй', <><C>mn</C> эсвэл <C>en</C></>],
            ]}
          />
          <Code title="Жишээ URL" lang="http">{`
${e.authorize}
  ?response_type=code
  &client_id=tee-exam
  &redirect_uri=${encodeURIComponent(cb)}
  &scope=openid%20profile%20email
  &state=af0ifjsldkj
  &nonce=n-0S6_WzA2Mj
  &code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM
  &code_challenge_method=S256
`}</Code>
        </DocSub>

        <DocSub id="step-2" title="2. Authorization Response (login callback)">
          <p>
            Амжилттай нэвтэрсний дараа SSO хэрэглэгчийг таны <strong>login callback URL</strong> руу буцаана:
          </p>
          <Code lang="http">{`
GET ${cb}?code=SplxlOBeZQQYbYS6WxSbIA&state=af0ifjsldkj&session_state=…&iss=${encodeURIComponent(e.issuer)}
`}</Code>
          <ParamTable
            rows={[
              ['code', 'string', '—', 'Нэг удаагийн authorization code. ~1 минутын дотор солих ёстой'],
              ['state', 'string', '—', 'Таны илгээсэн state. Таарахгүй бол хүсэлтийг ЗААВАЛ татгалзана'],
              ['iss', 'string', '—', <>Issuer. <C>{e.issuer}</C>-тэй тэнцүү эсэхийг шалгана (mix-up хамгаалалт)</>],
              ['error', 'string', '—', <>Алдаа гарвал <C>code</C>-ын оронд ирнэ (жишээ: <C>access_denied</C>)</>],
            ]}
          />
          <Callout tone="danger">Callback дээр <C>code</C>, token-ийг log-д бичих, URL-д дамжуулах, browser-ийн localStorage-д хадгалахыг хориглоно.</Callout>
        </DocSub>

        <DocSub id="step-3" title="3. Token Exchange">
          <p>Backend-ээс (browser-оос биш) token endpoint руу POST илгээнэ.</p>
          <Endpoint method="POST" path="/protocol/openid-connect/token" auth="client_secret_basic / PKCE" />
          <ParamTable
            rows={[
              ['grant_type', 'string', 'Тийм', <C key="g">authorization_code</C>],
              ['code', 'string', 'Тийм', 'Callback дээр ирсэн code'],
              ['redirect_uri', 'string', 'Тийм', '1-р алхамтай яг ижил утга'],
              ['code_verifier', 'string', 'Тийм', 'PKCE-ийн анхны санамсаргүй утга'],
              ['client_id', 'string', 'Тийм', 'Client ID'],
              ['client_secret', 'string', 'CONFIDENTIAL үед', 'Basic auth-аар эсвэл body-д. PUBLIC client-д байхгүй'],
            ]}
          />
          <Code title="curl" lang="bash">{`
curl -X POST '${e.token}' \\
  -u 'tee-exam:$TEE_CLIENT_SECRET' \\
  -H 'Content-Type: application/x-www-form-urlencoded' \\
  -d grant_type=authorization_code \\
  -d code=SplxlOBeZQQYbYS6WxSbIA \\
  -d redirect_uri=${cb} \\
  -d code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk
`}</Code>
        </DocSub>

        <DocSub id="step-4" title="4. Token Response">
          <Code title="200 OK" lang="json">{`
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9…",
  "expires_in": 300,
  "refresh_expires_in": 1800,
  "refresh_token": "eyJhbGciOiJIUzUxMiIsInR5cCI6IkpXVCJ9…",
  "token_type": "Bearer",
  "id_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9…",
  "session_state": "3824ace1-0511-ad46-730a-abf7e235c1ee",
  "scope": "openid profile email"
}
`}</Code>
          <ParamTable
            head={['Token', 'Хугацаа', 'Зориулалт']}
            rows={[
              ['access_token', '5 минут', <>API дуудахад (<C>Authorization: Bearer …</C>). <C>aud</C>-д <C>{e.audience}</C> орсон</>],
              ['id_token', '5 минут', <>Хэн нэвтэрснийг баталгаажуулах. <C>sub</C>, <C>email</C>, <C>name</C>, <C>nonce</C>. API-д ашиглахгүй</>],
              ['refresh_token', '30 минут (idle)', 'Шинэ access token авах. Нэг удаа хэрэглэгдэнэ (rotation)'],
            ]}
          />
          <p>
            Хэрэглэгчийн тогтвортой танигч бол <C>sub</C> (IdP subject). Имэйл өөрчлөгдөж болох тул хэрэглэгчээ <strong>sub-аар</strong> холбоно уу.
          </p>
        </DocSub>
      </DocSection>

      <DocSection id="refresh" title="Refresh Token Flow">
        <p>Access token дуусахад хэрэглэгчийг дахин нэвтрүүлэхгүйгээр шинэ token авна.</p>
        <Code title="curl" lang="bash">{`
curl -X POST '${e.token}' \\
  -u 'tee-exam:$TEE_CLIENT_SECRET' \\
  -d grant_type=refresh_token \\
  -d refresh_token=$REFRESH_TOKEN
`}</Code>
        <Callout tone="warn" title="Refresh token rotation">
          Хариунд ирсэн <strong>шинэ</strong> refresh_token-оор хуучныг заавал солино. Хуучин refresh token дахин ашиглагдвал SSO session цуцлагдана. Хэрэглэгч түдгэлзсэн, гарсан
          эсвэл сервис DISABLED болсон үед refresh <C>400 invalid_grant</C> буцаана — энэ үед local session-ийг устгаад дахин нэвтрүүлнэ.
        </Callout>
      </DocSection>

      <DocSection id="userinfo" title="Хэрэглэгчийн мэдээлэл авах">
        <p>Хоёр арга бий:</p>
        <Endpoint method="GET" path="/protocol/openid-connect/userinfo" auth="Bearer access_token" />
        <Code title="OIDC UserInfo" lang="bash">{`
curl '${e.userinfo}' -H "Authorization: Bearer $ACCESS_TOKEN"

{ "sub": "6f1c9a52-…", "email": "student@tee.local", "email_verified": true, "name": "Dev Student" }
`}</Code>
        <Endpoint method="GET" path="/api/v1/me" auth="Bearer access_token" />
        <Code title="TEE Platform API — байгууллагатай нь" lang="bash">{`
curl '${e.api}/me' -H "Authorization: Bearer $ACCESS_TOKEN"

{
  "id": "3f24f917-…",
  "email": "student@tee.local",
  "displayName": "Dev Student",
  "status": "ACTIVE",
  "organizations": [{ "id": "a1b2…", "code": "tee", "name": "TEE Education" }]
}
`}</Code>
      </DocSection>

      <DocSection id="logout" title="Гарах (Logout)">
        <DocSub id="logout-rp" title="RP-initiated logout">
          <p>Local session-оо устгаад хэрэглэгчийг SSO-ийн end-session endpoint руу илгээнэ. Ингэснээр бүх TEE сервисээс зэрэг гарна.</p>
          <Code lang="http">{`
GET ${e.logout}
  ?client_id=tee-exam
  &id_token_hint=<id_token>
  &post_logout_redirect_uri=https://exam.tee.education/
`}</Code>
          <p>
            <C>post_logout_redirect_uri</C> нь сервисийн бүртгэлийн “Post-logout redirect URI”-д байх ёстой.
          </p>
        </DocSub>
        <DocSub id="logout-bc" title="Back-channel logout">
          <p>
            Хэрэглэгч өөр сервисээс гарах эсвэл админ түдгэлзүүлэх үед SSO session дуусна. Таны сервис дараагийн refresh дээр <C>invalid_grant</C> авна. Шууд хариу үйлдэл хүсвэл
            OIDC Back-Channel Logout endpoint хэрэгжүүлж (<C>logout_token</C> JWT-г JWKS-ээр шалгаад <C>sid</C>-ээр local session-оо устгана), URL-аа платформ админд өгнө.
          </p>
        </DocSub>
      </DocSection>

      <DocSection id="client-credentials" title="Service token (Client Credentials)">
        <p>
          Хэрэглэгчгүйгээр, сервис өөрөө Platform API дуудах үед (жишээ: эрх шалгах). Зөвхөн CONFIDENTIAL client-д боломжтой.
        </p>
        <Code title="curl" lang="bash">{`
curl -X POST '${e.token}' \\
  -u 'tee-exam:$TEE_CLIENT_SECRET' \\
  -d grant_type=client_credentials

{ "access_token": "eyJ…", "expires_in": 300, "token_type": "Bearer" }
`}</Code>
        <p>Энэ token-ийг кэшлээд, хугацаа дуусахаас ~30 секундын өмнө шинээр авна.</p>
      </DocSection>

      <DocSection id="pkce" title="PKCE хэрэгжүүлэлт">
        <p>
          <C>code_verifier</C> — 43–128 тэмдэгттэй санамсаргүй мөр. <C>code_challenge</C> = BASE64URL(SHA-256(code_verifier)). Сан ашиглахгүй бол:
        </p>
        <Code title="Node.js" lang="ts">{`
import { createHash, randomBytes } from 'node:crypto';

const b64url = (b: Buffer) => b.toString('base64url');

export function createPkce() {
  const codeVerifier = b64url(randomBytes(32));                       // 43 тэмдэгт
  const codeChallenge = b64url(createHash('sha256').update(codeVerifier).digest());
  return { codeVerifier, codeChallenge, method: 'S256' as const };
}
`}</Code>
        <Code title="Python" lang="python">{`
import base64, hashlib, secrets

code_verifier = secrets.token_urlsafe(32)
code_challenge = base64.urlsafe_b64encode(
    hashlib.sha256(code_verifier.encode()).digest()
).rstrip(b"=").decode()
`}</Code>
      </DocSection>

      <DocSection id="errors" title="Алдааны лавлах">
        <ParamTable
          head={['Алдаа', 'Хаана', 'Шалтгаан / шийдэл']}
          rows={[
            ['invalid_redirect_uri', 'Authorize', 'redirect_uri бүртгэлтэй login callback URL-тай яг тэнцүү биш. Төгсгөлийн “/”, http/https, порт-ыг шалгана'],
            ['invalid_client', 'Token', 'client_id/secret буруу, эсвэл сервис DISABLED болсон'],
            ['invalid_grant', 'Token', 'code хугацаа дууссан/дахин ашигласан, code_verifier таараагүй, refresh token цуцлагдсан'],
            ['invalid_scope', 'Authorize', 'Зөвшөөрөгдөөгүй scope. openid profile email ашиглана'],
            ['access_denied', 'Callback', 'Хэрэглэгч цуцалсан эсвэл бүртгэл идэвхгүй'],
            ['unauthorized_client', 'Token', 'Client-д тухайн grant (жишээ: client_credentials PUBLIC client-д) зөвшөөрөгдөөгүй'],
          ]}
        />
      </DocSection>
    </DocArticle>
  );
}
