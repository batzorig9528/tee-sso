import { C, Callout, Code, DocArticle, DocSection, ParamTable } from '@/components/docs';
import { requirePermission } from '@/server/auth/viewer';
import { env } from '@/server/env';
import { docEndpoints } from '../endpoints';

export const metadata = { title: 'Локал хөгжүүлэлт' };

export default async function LocalDevDocs() {
  await requirePermission('platform.services.read', '/admin/docs/local-dev');
  const e = docEndpoints();
  const localhostAllowed = env.ALLOW_INSECURE_LOCALHOST_REDIRECTS;

  return (
    <DocArticle
      title="Локал хөгжүүлэлт"
      lead="Өөрийн компьютер дээр (localhost) ажиллаж буй сервисээ TEE SSO-той холбож тестлэх."
      toc={[
        { id: 'register', label: 'Локал сервис бүртгэх' },
        { id: 'env', label: 'Орчны хувьсагчид' },
        { id: 'next', label: 'Next.js жишээ' },
        { id: 'users', label: 'Тестийн хэрэглэгчид' },
        { id: 'trouble', label: 'Түгээмэл асуудал' },
      ]}
    >
      <DocSection id="register" title="Локал сервис бүртгэх">
        {localhostAllowed ? (
          <Callout tone="tip">Энэ орчинд <C>http://localhost</C> callback URL зөвшөөрөгдсөн.</Callout>
        ) : (
          <Callout tone="warn">Энэ орчинд localhost callback хаалттай (production). Dev/staging орчинд бүртгэнэ үү.</Callout>
        )}
        <ParamTable
          head={['Талбар', 'Жишээ утга']}
          rows={[
            ['Домэйн', 'localhost'],
            ['Launch URL', 'http://localhost:4100/'],
            ['Client ID', 'my-app-local'],
            ['Login callback URL', 'http://localhost:4100/auth/callback'],
            ['Post-logout redirect URI', 'http://localhost:4100/'],
            ['Хандалтын горим', 'ALL_MEMBERS (тестэд хялбар) эсвэл RESTRICTED'],
          ]}
        />
        <p>
          Бүртгээд <strong>Provision</strong> → тест → <strong>Activate</strong>. Порт солигдвол callback URL-ыг “Засах”-аар шинэчилнэ — порт ч гэсэн яг тэнцүү байх ёстой.
        </p>
      </DocSection>

      <DocSection id="env" title="Орчны хувьсагчид">
        <Code title=".env.local" lang="bash">{`
TEE_ISSUER=${e.issuer}
TEE_CLIENT_ID=my-app-local
TEE_CLIENT_SECRET=<Keycloak → Clients → my-app-local → Credentials>
TEE_REDIRECT_URI=http://localhost:4100/auth/callback
TEE_API_BASE=${e.api}
`}</Code>
        <Callout tone="danger"><C>.env.local</C>-ыг git-д бүү оруул (.gitignore-д нэм).</Callout>
      </DocSection>

      <DocSection id="next" title="Next.js (App Router) жишээ">
        <Code title="app/auth/login/route.ts" lang="ts">{`
import * as oidc from 'openid-client';
import { cookies } from 'next/headers';

const config = await oidc.discovery(new URL(process.env.TEE_ISSUER!), process.env.TEE_CLIENT_ID!, process.env.TEE_CLIENT_SECRET!);

export async function GET() {
  const verifier = oidc.randomPKCECodeVerifier();
  const state = oidc.randomState();
  const nonce = oidc.randomNonce();
  // Жишээг товчлохын тулд cookie-д; production-д server-side session ашиглана.
  (await cookies()).set('oidc', JSON.stringify({ verifier, state, nonce }), { httpOnly: true, sameSite: 'lax', maxAge: 600, path: '/' });
  const url = oidc.buildAuthorizationUrl(config, {
    redirect_uri: process.env.TEE_REDIRECT_URI!,
    scope: 'openid profile email',
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state,
    nonce,
  });
  return Response.redirect(url.href);
}
`}</Code>
        <Code title="app/auth/callback/route.ts" lang="ts">{`
export async function GET(req: Request) {
  const jar = await cookies();
  const { verifier, state, nonce } = JSON.parse(jar.get('oidc')?.value ?? '{}');
  jar.delete('oidc');
  const tokens = await oidc.authorizationCodeGrant(config, new URL(req.url), {
    pkceCodeVerifier: verifier,
    expectedState: state,
    expectedNonce: nonce,
  });
  const { sub, email, name } = tokens.claims()!;
  // → өөрийн session үүсгээд token-уудыг server талд хадгална
  return Response.redirect(new URL('/', req.url));
}
`}</Code>
      </DocSection>

      <DocSection id="users" title="Тестийн хэрэглэгчид (зөвхөн dev)">
        <p>
          Dev орчинд seed хийгдсэн хэрэглэгчид байна (нууц үгийг <C>README.md</C>-ээс харна уу). Шинэ хэрэглэгчийг Хэрэглэгчийн бүртгэл → <strong>Хэрэглэгч бүртгэх</strong>-ээр
          үүсгэж, байгууллагад нэмээд, шаардлагатай эрхийг олгоно.
        </p>
        <ParamTable
          head={['Хэрэглэгч', 'Зориулалт']}
          rows={[
            ['admin@tee.local', 'Платформ админ'],
            ['teacher@tee.local', 'Багш'],
            ['student@tee.local', 'Сурагч — эрхгүй хэрэглэгчийн тестэд'],
          ]}
        />
      </DocSection>

      <DocSection id="trouble" title="Түгээмэл асуудал">
        <ParamTable
          head={['Шинж тэмдэг', 'Шийдэл']}
          rows={[
            ['“Invalid parameter: redirect_uri”', 'Callback URL бүртгэлтэйгээс ялгаатай (порт, төгсгөлийн “/”, http/https). Сервис → Засах'],
            ['“Client not found” / invalid_client', 'Сервис Provision хийгдээгүй, DISABLED, эсвэл secret буруу'],
            ['Нэвтэрсэн ч порталд харагдахгүй', 'Сервис ACTIVE биш, хэрэглэгч байгууллагын гишүүн биш, эсвэл <ns>.access эрх алга'],
            ['/api/v1/* → 403 “Client not allowed”', 'Сервис ACTIVE болоогүй байна'],
            ['/api/v1/* → 401', <>Token хугацаа дууссан эсвэл <C>aud</C>-д <C>{e.audience}</C> алга (сервисийг дахин Provision хийнэ)</>],
          ]}
        />
      </DocSection>
    </DocArticle>
  );
}
