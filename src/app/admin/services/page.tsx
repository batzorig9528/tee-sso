import Link from 'next/link';
import { ArrowUpRight, Globe, KeyRound, Lock, Users } from 'lucide-react';
import { ServiceIcon, ServiceStatusBadge } from '@/components/brand';
import { FilterPills } from '@/components/display';
import { PageHeader } from '@/components/page-header';
import { Badge, Card, EmptyState } from '@/components/ui';
import { ServiceStatus } from '@/shared/contracts';
import { env } from '@/server/env';
import { requirePermission } from '@/server/auth/viewer';
import { listServices } from '@/server/services/registry';
import { cn } from '@/lib/utils';
import { CreateServiceModal } from '../modal-forms';

export const metadata = { title: 'Сервисүүд' };

const STRIPE: Record<ServiceStatus, string> = {
  DRAFT: 'bg-muted-foreground/30',
  PROVISIONING: 'bg-[#4285F4]',
  ERROR: 'bg-[#EA4335]',
  ACTIVE: 'bg-[#0F9D38]',
  DISABLING: 'bg-[#F4B400]',
  DISABLED: 'bg-[#EA4335]',
  ARCHIVED: 'bg-tee-ink',
};

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { actor } = await requirePermission('platform.services.read', '/admin/services');
  const sp = await searchParams;
  const status = ServiceStatus.find((s) => s === sp.status);
  const all = await listServices(actor, { includeArchived: true });
  const count = (s: ServiceStatus) => all.filter((x) => x.status === s).length;
  const services = status ? all.filter((s) => s.status === status) : all.filter((s) => s.status !== 'ARCHIVED');
  const allowlist = env.SERVICE_DOMAIN_ALLOWLIST;

  return (
    <>
      <PageHeader
        title="Сервисүүд"
        description="Dynamic Service Registry — SSO кодыг өөрчлөхгүйгээр шинэ сервис бүртгэнэ."
        actions={actor.global.has('platform.services.create') ? <CreateServiceModal allowlist={allowlist} /> : null}
      />

      <div className="mb-5">
        <FilterPills
          items={[
            { label: 'Бүгд', href: '/admin/services', count: all.length - count('ARCHIVED'), active: !status },
            ...ServiceStatus.filter((s) => count(s) > 0 || s === 'ACTIVE' || s === 'DRAFT').map((s) => ({
              label: s,
              href: `/admin/services?status=${s}`,
              count: count(s),
              active: status === s,
            })),
          ]}
        />
      </div>

      {services.length === 0 ? (
        <EmptyState title="Сервис олдсонгүй">“Сервис нэмэх” товчоор шинэ сервис DRAFT төлөвтэй бүртгэнэ.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {services.map((s) => (
            <Link key={s.id} href={`/admin/services/${s.id}`} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-tee-yellow">
              <Card className="card-hover relative h-full overflow-hidden p-5">
                <span className={cn('absolute inset-x-0 top-0 h-1', STRIPE[s.status])} aria-hidden />
                <div className="flex items-start justify-between gap-3">
                  <ServiceIcon iconKey={s.iconKey} seed={s.code} className="size-12 [&_svg]:size-6" />
                  <ServiceStatusBadge status={s.status} />
                </div>
                <h2 className="mt-4 flex items-center gap-1 font-semibold group-hover:underline">
                  {s.name} <ArrowUpRight className="size-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </h2>
                <p className="line-clamp-2 min-h-10 text-sm text-muted-foreground">{s.description ?? 'Тайлбаргүй'}</p>
                <div className="mt-4 grid gap-1.5 border-t pt-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5 truncate">
                    <Globe className="size-3.5 shrink-0" aria-hidden /> <span className="truncate font-mono">{s.domain}</span>
                  </span>
                  <span className="flex items-center gap-1.5 truncate">
                    <KeyRound className="size-3.5 shrink-0" aria-hidden />
                    <span className="truncate font-mono">{s.clients.map((c) => c.clientId).join(', ') || '—'}</span>
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Badge tone={s.accessMode === 'RESTRICTED' ? 'yellow' : 'green'}>
                    {s.accessMode === 'RESTRICTED' ? <Lock className="size-3" aria-hidden /> : <Users className="size-3" aria-hidden />}
                    {s.accessMode === 'RESTRICTED' ? `${s.permissionNamespace}.access` : 'Бүх гишүүд'}
                  </Badge>
                  {s.category ? <Badge>{s.category}</Badge> : null}
                  {s.integrationType !== 'NONE' ? <Badge tone="blue">{s.integrationType}</Badge> : null}
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
