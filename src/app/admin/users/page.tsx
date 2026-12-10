import Link from 'next/link';
import { ChevronLeft, ChevronRight, Search, UserCheck, UserRoundX, Users } from 'lucide-react';
import { UserStatusBadge } from '@/components/brand';
import { FilterPills, PersonCell, StatTile, timeAgo } from '@/components/display';
import { PageHeader } from '@/components/page-header';
import { Badge, Button, Card, EmptyState, Input, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { UserStatus } from '@/shared/contracts';
import { requirePermission } from '@/server/auth/viewer';
import { countUsersByStatus, listUsers } from '@/server/services/users';
import { CreateUserModal } from '../modal-forms';

export const metadata = { title: 'Хэрэглэгчийн бүртгэл' };

const PAGE = 25;

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; offset?: string }> }) {
  const { actor } = await requirePermission('platform.users.read', '/admin/users');
  const sp = await searchParams;
  const status = UserStatus.find((s) => s === sp.status);
  const offset = Number(sp.offset ?? 0) || 0;
  const [{ data, page }, counts] = await Promise.all([listUsers(actor, { q: sp.q, status, offset, limit: PAGE }), countUsersByStatus(actor)]);
  const canManage = actor.global.has('platform.users.manage');
  const href = (o: { status?: string; offset?: number }) => {
    const p = new URLSearchParams();
    if (sp.q) p.set('q', sp.q);
    if (o.status) p.set('status', o.status);
    if (o.offset) p.set('offset', String(o.offset));
    const s = p.toString();
    return s ? `?${s}` : '/admin/users';
  };

  return (
    <>
      <PageHeader
        title="Хэрэглэгчийн бүртгэл"
        description="SSO-р нэвтэрдэг бүх хүмүүс. Шинээр бүртгэсэн хэрэглэгч анх нэвтрэхдээ түр нууц үгээ солино."
        actions={canManage ? <CreateUserModal /> : null}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Нийт" value={counts.all} icon={Users} tone="yellow" href="/admin/users" />
        <StatTile label="Идэвхтэй" value={counts.ACTIVE ?? 0} icon={UserCheck} tone="green" href={href({ status: 'ACTIVE' })} />
        <StatTile
          label="Түдгэлзсэн"
          value={(counts.SUSPENDED ?? 0) + (counts.DISABLED ?? 0)}
          icon={UserRoundX}
          tone="red"
          href={href({ status: 'SUSPENDED' })}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterPills
            items={[
              { label: 'Бүгд', href: href({}), count: counts.all, active: !status },
              ...UserStatus.filter((s) => s !== 'INVITED' || (counts.INVITED ?? 0) > 0).map((s) => ({ label: s, href: href({ status: s }), count: counts[s] ?? 0, active: status === s })),
            ]}
          />
          <form className="flex gap-2" role="search">
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input name="q" defaultValue={sp.q} placeholder="Имэйл эсвэл нэр…" className="w-64 pl-9" aria-label="Хайх" />
            </div>
            <Button variant="outline" type="submit">
              Хайх
            </Button>
          </form>
        </div>

        {data.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Хэрэглэгч олдсонгүй">{sp.q ? `“${sp.q}” хайлтад тохирох хэрэглэгч алга.` : 'Шүүлтүүрийг өөрчилж үзнэ үү.'}</EmptyState>
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH className="pl-5">Хэрэглэгч</TH>
                <TH>Байгууллага</TH>
                <TH>Хэрэглэгчийн эрх</TH>
                <TH>Төлөв</TH>
                <TH className="pr-5 text-right">Бүртгэсэн</TH>
              </TR>
            </THead>
            <TBody>
              {data.map((u) => {
                const orgs = u.memberships?.filter((m) => m.status === 'ACTIVE') ?? [];
                return (
                  <TR key={u.id}>
                    <TD className="py-3 pl-5">
                      <PersonCell name={u.displayName} email={u.email} href={`/admin/users/${u.id}`} />
                    </TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {orgs.length === 0 ? <span className="text-xs text-muted-foreground">—</span> : null}
                        {orgs.slice(0, 2).map((m) => (
                          <Badge key={m.organizationId} tone="blue">
                            {m.organizationName}
                          </Badge>
                        ))}
                        {orgs.length > 2 ? <Badge>+{orgs.length - 2}</Badge> : null}
                      </div>
                    </TD>
                    <TD>
                      <div className="flex flex-wrap gap-1">
                        {(u.roles ?? []).length === 0 ? <span className="text-xs text-muted-foreground">—</span> : null}
                        {(u.roles ?? []).map((r) => (
                          <Badge key={r.code + (r.organizationName ?? '')} tone={r.organizationName ? 'yellow' : 'ink'} title={r.organizationName ? `${r.name} · ${r.organizationName}` : `${r.name} · Платформ`}>
                            {r.name}
                          </Badge>
                        ))}
                      </div>
                    </TD>
                    <TD>
                      <UserStatusBadge status={u.status} />
                    </TD>
                    <TD className="pr-5 text-right text-xs text-muted-foreground" title={new Date(u.createdAt).toLocaleString('mn-MN')}>
                      {timeAgo(u.createdAt)}
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}

        <div className="flex items-center justify-between border-t bg-secondary/30 px-5 py-3 text-sm text-muted-foreground">
          <span>
            {page.total === 0 ? 0 : offset + 1}–{Math.min(offset + PAGE, page.total)} / {page.total}
          </span>
          <div className="flex gap-2">
            {offset > 0 ? (
              <Link className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 hover:bg-secondary" href={href({ status, offset: Math.max(offset - PAGE, 0) })}>
                <ChevronLeft className="size-4" aria-hidden /> Өмнөх
              </Link>
            ) : null}
            {offset + PAGE < page.total ? (
              <Link className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 hover:bg-secondary" href={href({ status, offset: offset + PAGE })}>
                Дараах <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </Card>
    </>
  );
}
