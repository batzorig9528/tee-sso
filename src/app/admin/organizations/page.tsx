import Link from 'next/link';
import { Building2, ChevronRight, GitBranch, Users } from 'lucide-react';
import { StatTile } from '@/components/display';
import { PageHeader } from '@/components/page-header';
import { Badge, Card, EmptyState } from '@/components/ui';
import { requirePermission } from '@/server/auth/viewer';
import { listOrganizations } from '@/server/services/organizations';
import { cn } from '@/lib/utils';
import { CreateOrganizationModal } from '../modal-forms';

export const metadata = { title: 'Байгууллагууд' };

const TONES = ['bg-[#F4B400] text-tee-ink', 'bg-[#4285F4] text-white', 'bg-[#0F9D38] text-white', 'bg-[#EA4335] text-white'];

export default async function OrganizationsPage() {
  const { actor } = await requirePermission('platform.users.read', '/admin/organizations');
  const orgs = await listOrganizations(actor);
  const byId = new Map(orgs.map((o) => [o.id, o]));
  const canManage = actor.global.has('platform.organizations.manage');
  const active = orgs.filter((o) => o.status === 'ACTIVE');
  const members = orgs.reduce((n, o) => n + (o.memberCount ?? 0), 0);
  const children = (id: string) => orgs.filter((o) => o.parentId === id).length;

  return (
    <>
      <PageHeader
        title="Байгууллагууд"
        description="Сургууль, салбар болон тэдгээрийн гишүүд. Хэрэглэгчийн эрх болон сервисийн хандалт байгууллага тус бүрээр тооцогдоно."
        actions={canManage ? <CreateOrganizationModal orgs={active} /> : null}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Идэвхтэй байгууллага" value={active.length} icon={Building2} tone="yellow" />
        <StatTile label="Нийт гишүүнчлэл" value={members} icon={Users} tone="blue" />
        <StatTile label="Дэд нэгж" value={orgs.filter((o) => o.parentId).length} icon={GitBranch} tone="green" />
      </div>

      {orgs.length === 0 ? (
        <EmptyState title="Байгууллага алга">Эхний байгууллагаа нэмээд хэрэглэгчдээ гишүүнээр оруулна уу.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {orgs.map((o, i) => (
            <Link key={o.id} href={`/admin/organizations/${o.id}`} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-tee-yellow">
              <Card className={cn('card-hover h-full p-5', o.status !== 'ACTIVE' && 'opacity-60')}>
                <div className="flex items-start justify-between gap-3">
                  <span className={cn('inline-flex size-11 items-center justify-center rounded-xl text-base font-bold', TONES[i % TONES.length])} aria-hidden>
                    {o.name.slice(0, 1).toUpperCase()}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </div>
                <h2 className="mt-4 flex items-center gap-2 font-semibold group-hover:underline">
                  {o.name} {o.status !== 'ACTIVE' ? <Badge tone="ink">{o.status}</Badge> : null}
                </h2>
                <p className="font-mono text-xs text-muted-foreground">{o.code}</p>
                <div className="mt-4 flex flex-wrap gap-2 border-t pt-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" aria-hidden /> {o.memberCount ?? 0} гишүүн
                  </span>
                  {children(o.id) ? (
                    <span className="inline-flex items-center gap-1">
                      <GitBranch className="size-3.5" aria-hidden /> {children(o.id)} дэд нэгж
                    </span>
                  ) : null}
                  {o.parentId ? <span>↳ {byId.get(o.parentId)?.name ?? '—'}</span> : null}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
