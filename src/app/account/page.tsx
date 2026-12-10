import type { Metadata } from 'next';
import { Building2, Monitor, ShieldCheck } from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { UserStatusBadge } from '@/components/brand';
import { requireViewer } from '@/server/auth/viewer';
import { getSession } from '@/server/auth/session';
import { getDb } from '@/server/db';
import { getMe } from '@/server/services/access';
import { getOrgPermissions } from '@/server/services/permissions';
import { formatDateTime } from '@/lib/utils';
import { revokeOtherSessions, revokeSession } from './actions';

export const metadata: Metadata = { title: 'Миний бүртгэл' };

export default async function AccountPage() {
  const viewer = await requireViewer('/account');
  const me = await getMe(viewer.user.id);
  const current = await getSession();
  const sessions = await getDb().models.WebSession.findAll({ where: { userId: viewer.user.id }, order: [['lastSeenAt', 'DESC']] });
  const orgPerms = await Promise.all(me.organizations.map(async (o) => ({ org: o, perms: [...(await getOrgPermissions(viewer.user.id, o.id))].sort() })));
  const isAdmin = [...viewer.actor.global].some((p) => p.startsWith('platform.'));

  return (
    <>
      <SiteHeader user={viewer.user} isAdmin={isAdmin} />
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold">Миний бүртгэл</h1>

        <Card>
          <CardHeader>
            <CardTitle>Хувийн мэдээлэл</CardTitle>
            <CardDescription>Нууц үг, MFA болон имэйлийг SSO (Keycloak) хуудаснаас солино.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">Нэр</dt>
                <dd className="font-medium">{me.displayName ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Имэйл</dt>
                <dd className="font-medium">{me.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Төлөв</dt>
                <dd>
                  <UserStatusBadge status={me.status} />
                </dd>
              </div>
            </dl>
            <a
              className="mt-4 inline-block text-sm font-medium text-info hover:underline"
              href={`${process.env.TEE_ISSUER}/account`}
              rel="noopener"
            >
              Нууц үг ба аюулгүй байдал →
            </a>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-4 text-tee-blue" aria-hidden /> Байгууллага ба эрх
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {orgPerms.length === 0 ? <p className="text-sm text-muted-foreground">Байгууллагад харьяалагдаагүй.</p> : null}
            {orgPerms.map(({ org, perms }) => (
              <div key={org.id}>
                <p className="font-medium">{org.name}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {perms.length ? perms.map((p) => <Badge key={p} tone={p.startsWith('platform.') ? 'blue' : 'yellow'}>{p}</Badge>) : <span className="text-sm text-muted-foreground">Эрх байхгүй</span>}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-tee-green" aria-hidden /> Нэвтэрсэн төхөөрөмжүүд
              </CardTitle>
              <CardDescription>Таны бүртгэлээр нэвтэрсэн хөтөч, төхөөрөмжүүд. Танихгүй төхөөрөмж байвал гаргана уу.</CardDescription>
            </div>
            {sessions.length > 1 ? (
              <form action={revokeOtherSessions}>
                <Button variant="outline" size="sm" type="submit">
                  Бусад төхөөрөмжөөс гаргах
                </Button>
              </form>
            ) : null}
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div className="flex min-w-0 items-center gap-3">
                    <Monitor className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{s.userAgent ?? 'Тодорхойгүй төхөөрөмж'}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.ipAddress ?? '—'} · {formatDateTime(s.lastSeenAt)}
                      </p>
                    </div>
                  </div>
                  {s.id === current?.id ? (
                    <Badge tone="green">Энэ төхөөрөмж</Badge>
                  ) : (
                    <form action={revokeSession}>
                      <input type="hidden" name="id" value={s.id} />
                      <Button variant="ghost" size="sm" type="submit">
                        Хаах
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </main>
    </>
  );
}
