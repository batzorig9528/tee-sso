import Image from 'next/image';
import Link from 'next/link';
import { Activity, AlertTriangle, ArrowRight, Blocks, Building2, CheckCircle2, ShieldAlert, Users, XCircle } from 'lucide-react';
import { JobStateBadge, ServiceIcon, ServiceStatusBadge } from '@/components/brand';
import { PersonCell, SectionTitle, StatTile, timeAgo } from '@/components/display';
import { Card, CardContent, EmptyState } from '@/components/ui';
import { ServiceStatus } from '@/shared/contracts';
import { env } from '@/server/env';
import { requirePermission } from '@/server/auth/viewer';
import { getDashboardStats, listAuditLogs } from '@/server/services/dashboard';
import { listOrganizations } from '@/server/services/organizations';
import { listServices } from '@/server/services/registry';
import { listUsers } from '@/server/services/users';
import { CreateOrganizationModal, CreateServiceModal, CreateUserModal } from './modal-forms';

const BAR: Record<ServiceStatus, string> = {
  ACTIVE: 'bg-[#0F9D38]',
  PROVISIONING: 'bg-[#4285F4]',
  DRAFT: 'bg-[#9ca3af]',
  DISABLING: 'bg-[#F4B400]',
  DISABLED: 'bg-[#EA4335]',
  ERROR: 'bg-[#b3261e]',
  ARCHIVED: 'bg-tee-ink',
};

export default async function AdminDashboard() {
  const { actor, user } = await requirePermission('platform.services.read');
  const can = (p: string) => actor.global.has(p);
  const [stats, services, users, audit, orgs] = await Promise.all([
    getDashboardStats(actor),
    listServices(actor),
    can('platform.users.read') ? listUsers(actor, { limit: 5 }) : null,
    can('platform.audit.read') ? listAuditLogs(actor, { limit: 8 }) : null,
    can('platform.organizations.manage') ? listOrganizations(actor) : [],
  ]);
  const totalServices = ServiceStatus.reduce((n, s) => n + (s === 'ARCHIVED' ? 0 : stats.services[s]), 0);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Өглөөний мэнд' : hour < 18 ? 'Өдрийн мэнд' : 'Оройн мэнд';
  const firstName = (user.displayName ?? user.email ?? '').split(/[\s@]/)[0];

  return (
    <>
      {/* Welcome banner */}
      <section className="hero-dark relative mb-6 overflow-hidden rounded-2xl p-6 text-white sm:p-8">
        <div className="tee-stripe absolute inset-x-0 top-0 h-1.5" aria-hidden />
        <Image src="/brand/tee-mark.svg" alt="" width={180} height={180} className="pointer-events-none absolute -right-6 -bottom-10 opacity-15 select-none" />
        <p className="text-sm text-white/70">{greeting}, {firstName}</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Хянах самбар</h1>
        <p className="mt-2 max-w-xl text-sm text-white/70">
          TEE Education платформын хэрэглэгч, байгууллага, сервисүүдийг нэг дороос удирдана.
        </p>
        <div className="relative mt-5 flex flex-wrap gap-2">
          {can('platform.services.create') ? <CreateServiceModal allowlist={env.SERVICE_DOMAIN_ALLOWLIST} /> : null}
          {can('platform.users.manage') ? <CreateUserModal variant="secondary" /> : null}
          {can('platform.organizations.manage') ? <CreateOrganizationModal orgs={orgs.filter((o) => o.status === 'ACTIVE')} variant="secondary" /> : null}
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Идэвхтэй хэрэглэгч" value={stats.users.active} sub={`Нийт ${stats.users.total} бүртгэл`} icon={Users} tone="blue" href="/admin/users" />
        <StatTile label="Байгууллага" value={stats.organizations} sub="Идэвхтэй" icon={Building2} tone="green" href="/admin/organizations" />
        <StatTile label="Идэвхтэй сервис" value={stats.services.ACTIVE} sub={`Нийт ${totalServices} · Draft ${stats.services.DRAFT}`} icon={Blocks} tone="yellow" href="/admin/services" />
        <StatTile label="Интеграцийн алдаа" value={stats.failedOperations} sub="Амжилтгүй async үйлдэл" icon={AlertTriangle} tone="red" />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        {/* Services */}
        <Card>
          <CardContent className="pt-6">
            <SectionTitle
              icon={Blocks}
              action={
                <Link href="/admin/services" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                  Бүгд <ArrowRight className="size-4" aria-hidden />
                </Link>
              }
            >
              Сервисүүд
            </SectionTitle>
            {totalServices > 0 ? (
              <>
                <div className="flex h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label="Сервисийн төлөвийн хуваарилалт">
                  {ServiceStatus.filter((s) => s !== 'ARCHIVED' && stats.services[s] > 0).map((s) => (
                    <span key={s} className={BAR[s]} style={{ width: `${(stats.services[s] / totalServices) * 100}%` }} title={`${s}: ${stats.services[s]}`} />
                  ))}
                </div>
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {ServiceStatus.filter((s) => s !== 'ARCHIVED' && stats.services[s] > 0).map((s) => (
                    <li key={s} className="inline-flex items-center gap-1.5">
                      <span className={`size-2.5 rounded-full ${BAR[s]}`} aria-hidden /> {s} <span className="font-semibold text-foreground tabular-nums">{stats.services[s]}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {services.length === 0 ? (
              <div className="mt-4">
                <EmptyState title="Сервис бүртгэгдээгүй">Дээрх “Сервис нэмэх” товчоор эхний сервисээ бүртгэнэ үү.</EmptyState>
              </div>
            ) : (
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {services.slice(0, 6).map((s) => (
                  <li key={s.id}>
                    <Link href={`/admin/services/${s.id}`} className="card-hover flex items-center gap-3 rounded-xl border p-3">
                      <ServiceIcon iconKey={s.iconKey} seed={s.code} className="size-10 [&_svg]:size-5" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{s.name}</span>
                        <span className="block truncate font-mono text-xs text-muted-foreground">{s.domain}</span>
                      </span>
                      <ServiceStatusBadge status={s.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Activity */}
        <Card>
          <CardContent className="pt-6">
            <SectionTitle
              icon={Activity}
              action={
                audit ? (
                  <Link href="/admin/audit" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                    Аудит <ArrowRight className="size-4" aria-hidden />
                  </Link>
                ) : null
              }
            >
              Сүүлийн үйл ажиллагаа
            </SectionTitle>
            {!audit ? (
              <EmptyState title="Аудит харах эрхгүй" />
            ) : audit.data.length === 0 ? (
              <EmptyState title="Одоогоор бүртгэл алга" />
            ) : (
              <ol className="relative grid gap-4 border-l pl-5">
                {audit.data.map((l) => {
                  const Icon = l.result === 'SUCCESS' ? CheckCircle2 : l.result === 'DENIED' ? ShieldAlert : XCircle;
                  const tone = l.result === 'SUCCESS' ? 'text-tee-green' : l.result === 'DENIED' ? 'text-[#a07400]' : 'text-tee-red';
                  return (
                    <li key={l.id} className="relative">
                      <span className="absolute top-0.5 -left-[29px] rounded-full bg-card p-0.5">
                        <Icon className={`size-4 ${tone}`} aria-label={l.result} />
                      </span>
                      <p className="font-mono text-xs font-semibold">{l.action}</p>
                      <p className="text-xs text-muted-foreground">
                        {l.actorEmail ?? 'system'} · {timeAgo(l.createdAt)}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* Recent users */}
        {users ? (
          <Card>
            <CardContent className="pt-6">
              <SectionTitle
                icon={Users}
                action={
                  <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                    Бүгд <ArrowRight className="size-4" aria-hidden />
                  </Link>
                }
              >
                Шинэ хэрэглэгчид
              </SectionTitle>
              <ul className="divide-y">
                {users.data.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-2.5">
                    <PersonCell name={u.displayName} email={u.email} href={`/admin/users/${u.id}`} />
                    <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(u.createdAt)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ) : null}

        {/* Failures */}
        <Card>
          <CardContent className="pt-6">
            <SectionTitle icon={AlertTriangle}>Интеграцийн алдаанууд</SectionTitle>
            {stats.recentFailures.length === 0 ? (
              <div className="flex items-center gap-3 rounded-xl border border-[#0F9D38]/25 bg-[#0F9D38]/8 p-4 text-sm">
                <CheckCircle2 className="size-5 text-tee-green" aria-hidden /> Бүх интеграц хэвийн ажиллаж байна.
              </div>
            ) : (
              <ul className="grid gap-2">
                {stats.recentFailures.map((op) => (
                  <li key={op.id} className="rounded-xl border border-[#EA4335]/25 bg-[#EA4335]/5 p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{op.type}</span>
                      <JobStateBadge state={op.state} />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{op.lastError}</p>
                    <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                      <span>{timeAgo(op.updatedAt)}</span>
                      {op.serviceId ? (
                        <Link className="hover:underline" href={`/admin/services/${op.serviceId}`}>
                          Сервис →
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
