import Link from 'next/link';
import { C, Callout, Code, DocArticle, DocSection, ParamTable, ValueRow } from '@/components/docs';
import { requirePermission } from '@/server/auth/viewer';
import { docEndpoints } from './endpoints';

export default async function DocsHome() {
  await requirePermission('platform.services.read', '/admin/docs');
  const e = docEndpoints();

  return (
    <DocArticle
      title="TEE SSO — Хөгжүүлэгчийн гарын авлага"
      lead="Шинэ сервисийг TEE-ийн нэг нэвтрэлт (SSO)-д холбож, хэрэглэгчийн эрхийг Platform API-аар шалгах бүрэн заавар."
      toc={[
        { id: 'base-urls', label: 'Base URL-ууд' },
        { id: 'how', label: 'Хэрхэн ажилладаг вэ' },
        { id: 'steps', label: 'Холбох алхмууд' },
        { id: 'callback', label: 'Login callback URL' },
        { id: 'minimal', label: 'Хамгийн энгийн жишээ' },
        { id: 'next', label: 'Дараагийн алхам' },
      ]}
    >
      <DocSection id="base-urls" title="Base URL-ууд">
        <p>Доорх утгууд энэ орчны (environment) бодит тохиргооноос авсан тул шууд хуулж ашиглаж болно.</p>
        <div className="grid gap-2">
          <ValueRow label="Issuer" value={e.issuer} />
          <ValueRow label="OIDC discovery" value={e.discovery} />
          <ValueRow label="Authorization endpoint" value={e.authorize} />
          <ValueRow label="Token endpoint" value={e.token} />
          <ValueRow label="UserInfo endpoint" value={e.userinfo} />
          <ValueRow label="Logout endpoint" value={e.logout} />
          <ValueRow label="JWKS (public keys)" value={e.jwks} />
          <ValueRow label="Platform API" value={e.api} />
          <ValueRow label="API audience (aud)" value={e.audience} />
        </div>
      </DocSection>

      <DocSection id="how" title="Хэрхэн ажилладаг вэ">
        <p>
          TEE SSO нь <strong>OpenID Connect (OAuth 2.0 Authorization Code + PKCE)</strong> стандартаар ажиллана. Таны сервис нууц үг огт харахгүй: хэрэглэгчийг SSO-ийн
          нэвтрэх хуудас руу илгээж, буцаж ирсэн <C>code</C>-ыг token-оор солино.
        </p>
        <ol className="ml-5 list-decimal space-y-1.5 text-[15px]">
          <li>Хэрэглэгч таны сервис дээр “Нэвтрэх” дарна.</li>
          <li>Таны backend хэрэглэгчийг <C>authorization endpoint</C> руу redirect хийнэ.</li>
          <li>Хэрэглэгч TEE SSO дээр нэвтэрнэ (аль хэдийн нэвтэрсэн бол шууд өнгөрнө).</li>
          <li>SSO хэрэглэгчийг таны <strong>login callback URL</strong> руу <C>?code=…&state=…</C>-тэй буцаана.</li>
          <li>Таны backend <C>code</C>-ыг token endpoint дээр <C>access_token</C>, <C>id_token</C>, <C>refresh_token</C>-оор солино.</li>
          <li>Хэрэв нарийн эрх хэрэгтэй бол <C>POST /api/v1/internal/access/check</C>-ээр шалгана.</li>
        </ol>
      </DocSection>

      <DocSection id="steps" title="Холбох алхмууд">
        <ParamTable
          head={['Алхам', 'Хэн', 'Юу хийх']}
          rows={[
            ['1. Бүртгэх', 'Платформ админ', <>Сервисүүд → <strong>Сервис нэмэх</strong>. Домэйн, launch URL, login callback URL, client ID оруулна. DRAFT төлөвтэй үүснэ.</>],
            ['2. Provision', 'Платформ админ', <>Сервисийн хуудаснаас <strong>Provision</strong> дарна. Keycloak-д OIDC client автоматаар үүснэ.</>],
            ['3. Client secret', 'Эрх бүхий оператор', <>CONFIDENTIAL client-ийн secret-ийг Keycloak admin console-оос (Clients → таны client → Credentials) аюулгүй сувгаар авна. SSO вэб secret-ийг хэзээ ч харуулахгүй.</>],
            ['4. Код бичих', 'Сервисийн хөгжүүлэгч', <><Link href="/admin/docs/oauth" className="text-[#1a5fd0] hover:underline">OAuth 2.0 заавар</Link>-ын дагуу нэвтрэлт хийнэ.</>],
            ['5. Тест', 'Хоёулаа', 'Нэвтрэх, эрхгүй хэрэглэгч татгалзагдах, гарах, disable хийхэд хаагдахыг шалгана.'],
            ['6. Activate', 'Платформ админ', <><strong>Activate</strong> дармагц порталд харагдаж, хэрэглэгчид нэвтэрч эхэлнэ.</>],
          ]}
        />
      </DocSection>

      <DocSection id="callback" title="Login callback URL (Redirect URI)">
        <p>
          <strong>Login callback URL</strong> гэдэг нь хэрэглэгч SSO-д нэвтэрсний дараа буцаж ирэх <em>таны сервисийн</em> хаяг. Сервис бүртгэхдээ “Login callback URL” талбарт
          мөр бүрт нэгийг оруулна. Authorization хүсэлтийн <C>redirect_uri</C> параметр нь бүртгэлтэй URL-тай <strong>тэмдэгт бүрээрээ яг тэнцүү</strong> байх ёстой.
        </p>
        <ParamTable
          head={['Төрөл', 'Жишээ', 'Тайлбар']}
          rows={[
            ['Login callback', 'https://exam.tee.education/auth/callback', <>SSO <C>code</C>, <C>state</C>-ийг энд илгээнэ. Таны backend энэ замыг боловсруулна.</>],
            ['Post-logout redirect', 'https://exam.tee.education/', 'Гарсны дараа хэрэглэгчийг буцаах хаяг.'],
          ]}
        />
        <Callout tone="warn" title="Дүрэм">
          HTTPS заавал (локалд зөвхөн <C>http://localhost</C>), wildcard (<C>*</C>) хориотой, домэйн нь сервисийн бүртгэлтэй домэйн дотор байх ёстой. Өөрчлөх бол сервисийн хуудаснаас
          “Засах” → Login callback URL. ACTIVE сервисийн өөрчлөлт Keycloak руу автоматаар дахин provision хийгдэнэ.
        </Callout>
        <p>
          TEE SSO вэб өөрөө мөн адил ажилладаг: түүний login callback нь <C>{e.webCallback}</C>.
        </p>
      </DocSection>

      <DocSection id="minimal" title="Хамгийн энгийн жишээ (Node.js, openid-client v6)">
        <Code title="auth.ts" lang="ts">{`
import * as oidc from 'openid-client';

const config = await oidc.discovery(
  new URL('${e.issuer}'),
  process.env.TEE_CLIENT_ID!,      // жишээ: tee-exam
  process.env.TEE_CLIENT_SECRET!,  // Keycloak-оос авсан secret (зөвхөн server талд)
);

// 1) GET /auth/login → SSO руу илгээх
export async function login(req, res) {
  const codeVerifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  req.session.oidc = { codeVerifier, state, nonce };   // server-side session-д хадгална
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: 'https://exam.tee.education/auth/callback',
    scope: 'openid profile email',
    code_challenge: await oidc.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: 'S256',
    state,
    nonce,
  });
  res.redirect(url.href);
}

// 2) GET /auth/callback → code-ыг token болгох
export async function callback(req, res) {
  const { codeVerifier, state, nonce } = req.session.oidc;
  const tokens = await oidc.authorizationCodeGrant(config, new URL(req.url, 'https://exam.tee.education'), {
    pkceCodeVerifier: codeVerifier,
    expectedState: state,
    expectedNonce: nonce,
  });
  const claims = tokens.claims();          // sub, email, name …
  req.session.user = { sub: claims.sub, email: claims.email };
  req.session.tokens = tokens;             // browser руу хэзээ ч бүү илгээ
  res.redirect('/');
}
`}</Code>
      </DocSection>

      <DocSection id="next" title="Дараагийн алхам">
        <ul className="ml-5 list-disc space-y-1.5 text-[15px]">
          <li>
            <Link href="/admin/docs/oauth" className="text-[#1a5fd0] hover:underline">OAuth 2.0 / OIDC</Link> — flow-ийн алхам бүр, refresh, logout, PKCE.
          </li>
          <li>
            <Link href="/admin/docs/api" className="text-[#1a5fd0] hover:underline">API Endpoints</Link> — <C>/me</C>, эрх шалгах, админ API.
          </li>
          <li>
            <Link href="/admin/docs/security" className="text-[#1a5fd0] hover:underline">Аюулгүй байдал</Link> — token шалгах дүрэм, secret хадгалалт.
          </li>
          <li>
            <Link href="/admin/docs/local-dev" className="text-[#1a5fd0] hover:underline">Локал хөгжүүлэлт</Link> — localhost дээр SSO-той ажиллах.
          </li>
        </ul>
      </DocSection>
    </DocArticle>
  );
}
