import { C, Callout, Code, DocArticle, DocSection, ParamTable } from '@/components/docs';
import { requirePermission } from '@/server/auth/viewer';
import { docEndpoints } from '../endpoints';

export const metadata = { title: 'Аюулгүй байдал' };

export default async function SecurityDocs() {
  await requirePermission('platform.services.read', '/admin/docs/security');
  const e = docEndpoints();

  return (
    <DocArticle
      title="Аюулгүй байдал"
      lead="TEE SSO-д холбогдох сервис бүрийн заавал мөрдөх дүрэм. Аюулгүй байдлын шалгалтад эдгээрийг шалгана."
      toc={[
        { id: 'tokens', label: 'Token баталгаажуулах' },
        { id: 'storage', label: 'Token ба secret хадгалах' },
        { id: 'redirects', label: 'Login callback URL дүрэм' },
        { id: 'access', label: 'Эрх ба default deny' },
        { id: 'lifecycle', label: 'Түдгэлзүүлэх, disable хийхэд' },
        { id: 'checklist', label: 'Шалгах хуудас' },
      ]}
    >
      <DocSection id="tokens" title="Token баталгаажуулах">
        <p>Таны API руу ирсэн access token бүрийг дараах дүрмээр шалгана. Нэг ч алдвал 401.</p>
        <ParamTable
          head={['Шалгалт', 'Хүлээгдэх утга']}
          rows={[
            ['Гарын үсэг', <>JWKS-ээс (<C>{e.jwks}</C>). Алгоритм: RS256/PS256/ES256. <C>none</C>, HS256-г хэзээ ч бүү зөвшөөр</>],
            ['iss', <C key="i">{e.issuer}</C>],
            ['aud', <>Таны API-ийн audience (Platform API-д <C>{e.audience}</C>)</>],
            ['exp / iat', 'Хугацаа дуусаагүй, ±5 секундын зөрүүтэй'],
            ['typ', <><C>Bearer</C> (id_token-ийг access token болгож хүлээн авахгүй)</>],
            ['azp', 'Хүлээн зөвшөөрөх client-уудын жагсаалтад байх'],
          ]}
        />
        <Code title="Node.js (jose)" lang="ts">{`
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(new URL('${e.jwks}'));

export async function verify(token: string) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: '${e.issuer}',
    audience: 'tee-exam-api',
    algorithms: ['RS256', 'PS256', 'ES256'],
    clockTolerance: 5,
  });
  if (payload.typ && payload.typ !== 'Bearer') throw new Error('Not an access token');
  return payload;
}
`}</Code>
      </DocSection>

      <DocSection id="storage" title="Token ба secret хадгалах">
        <ul className="ml-5 list-disc space-y-1.5 text-[15px]">
          <li>Token-уудыг <strong>server-side session</strong>-д хадгална. Browser-т зөвхөн санамсаргүй session cookie (<C>HttpOnly; Secure; SameSite=Lax</C>).</li>
          <li>Token-ийг URL query, localStorage, sessionStorage, log-д хэзээ ч бүү хий.</li>
          <li>
            <C>client_secret</C> зөвхөн backend-ийн secret manager / орчны хувьсагчид. Git, frontend bundle, Docker image-д бүү оруул.
          </li>
          <li>Secret алдагдсан гэж сэжиглэвэл админ “Secret солих” дарна — хуучин нь шууд хүчингүй болно.</li>
          <li>SPA / mobile бол <strong>PUBLIC</strong> client (secret байхгүй, PKCE заавал), эсвэл BFF загвар ашиглана.</li>
        </ul>
      </DocSection>

      <DocSection id="redirects" title="Login callback URL дүрэм">
        <ul className="ml-5 list-disc space-y-1.5 text-[15px]">
          <li>Яг тэнцүү тааруулна — wildcard, regex, query-гоор ялгах хориотой.</li>
          <li>Зөвхөн HTTPS. Үл хамаарах зүйл: локал хөгжүүлэлтэд <C>http://localhost</C>.</li>
          <li>Домэйн нь сервисийн бүртгэлтэй домэйн, платформын зөвшөөрөгдсөн домэйн жагсаалт дотор байна.</li>
          <li>
            Callback дээр <C>state</C>, <C>nonce</C>, <C>iss</C>-ийг заавал шалгана. Нэвтэрсний дараах <C>returnTo</C> хаягийг зөвхөн өөрийн домэйн дотор зөвшөөрнө (open redirect).
          </li>
        </ul>
      </DocSection>

      <DocSection id="access" title="Эрх ба default deny">
        <p>
          SSO-д амжилттай нэвтэрсэн нь сервисийг ашиглах <em>эрхтэй</em> гэсэн үг биш. RESTRICTED сервис <C>{'<namespace>'}.access</C> зөвшөөрөл шаардана. Нарийн үйлдлийн өмнө (жишээ:
          шалгалт нийтлэх) <C>/internal/access/check</C>-ээр шалгаж, тодорхойгүй бол татгалзана.
        </p>
        <Callout tone="danger" title="Хэзээ ч бүү">
          Хэрэглэгчийн browser-оос ирсэн role / permission мэдээлэлд итгэх, эсвэл имэйлээр хэрэглэгч таних. Зөвхөн баталгаажуулсан token-ий <C>sub</C>-д тулгуурла.
        </Callout>
      </DocSection>

      <DocSection id="lifecycle" title="Түдгэлзүүлэх, disable хийхэд">
        <ParamTable
          head={['Үйл явдал', 'SSO юу хийдэг', 'Таны сервис']}
          rows={[
            ['Хэрэглэгч түдгэлзсэн', 'SSO session-уудыг хааж, access check USER_INACTIVE буцаана', 'Refresh invalid_grant → local session устгах'],
            ['Сервис DISABLED', 'Client идэвхгүй, өмнөх token-ууд хүчингүй (notBefore), порталаас нуугдана', 'Бүх хүсэлт татгалзагдана'],
            ['Гишүүнээс хасагдсан', 'Тухайн байгууллагын эрхүүд хасагдана', 'Access check NOT_A_MEMBER'],
            ['Secret солигдсон', 'Хуучин secret шууд ажиллахаа болино', 'Шинэ secret-ийг тохируулна'],
          ]}
        />
      </DocSection>

      <DocSection id="checklist" title="Шалгах хуудас (Activate-ийн өмнө)">
        <ul className="grid gap-2 text-[15px]">
          {[
            'Authorization Code + PKCE S256 ашигласан, implicit / password grant байхгүй',
            'state, nonce, iss шалгадаг',
            'Token-ууд server-side, cookie HttpOnly + Secure',
            'Access token-ийн iss / aud / exp / alg шалгадаг',
            'Login callback URL яг тэнцүү, HTTPS',
            'Эрхгүй хэрэглэгч татгалзагдана (тест хийсэн)',
            'Logout нь SSO end-session руу илгээдэг',
            'Сервис disable хийхэд хандалт хаагдана (тест хийсэн)',
            'client_secret репод, log-д байхгүй',
          ].map((t) => (
            <li key={t} className="flex items-start gap-2 rounded-lg border bg-card px-4 py-2.5">
              <span className="mt-1 size-3.5 shrink-0 rounded border-2 border-tee-yellow" aria-hidden /> {t}
            </li>
          ))}
        </ul>
      </DocSection>
    </DocArticle>
  );
}
