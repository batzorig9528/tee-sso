import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, Building2, CalendarDays, Fingerprint, KeyRound, LogIn, ShieldCheck, X } from 'lucide-react';
import { UserStatusBadge } from '@/components/brand';
import { Avatar, SectionTitle, timeAgo } from '@/components/display';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Badge, Card, CardContent, EmptyState } from '@/components/ui';
import { requirePermission } from '@/server/auth/viewer';
import { getDb } from '@/server/db';
import { listOrganizations } from '@/server/services/organizations';
import { listAssignments, listRoles } from '@/server/services/roles';
import { formatDateTime } from '@/lib/utils';
import { removeMemberAction, revokeAssignmentAction, setUserStatusAction } from '../../actions';
import { AddToOrganizationModal, AssignRoleModal } from '../../modal-forms';

export default async function UserDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await requirePermission('platform.users.read', '/admin/users');
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const userId = parsed.data;
  const { models } = getDb();
  const user = await models.User.findByPk(userId, {
    include: [
      { model: models.OrganizationMembership, as: 'memberships', include: [{ model: models.Organization, as: 'organization' }] },
      { model: models.UserIdentity, as: 'identities' },
    ],
  });
  if (!user) notFound();

  const [assignments, roles, orgs] = await Promise.all([listAssignments(actor, { userId }), listRoles(actor), listOrganizations(actor)]);
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  const roleName = new Map(roles.map((r) => [r.id, r.name]));
  const activeMemberships = (user.memberships ?? []).filter((m) => m.status === 'ACTIVE');
  const identities = user.identities ?? [];
  const lastLogin = identities.map((i) => i.lastLoginAt).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const canManageUsers = actor.global.has('platform.users.manage');
  const canManageRoles = actor.global.has('platform.roles.manage');
  const canManageOrgs = actor.global.has('platform.organizations.manage');
  const isSelf = actor.userId === user.id;
  const label = user.displayName ?? user.email ?? 'Хэрэглэгч';

  const facts = [
    { icon: Building2, label: 'Байгууллага', value: String(activeMemberships.length) },
    { icon: ShieldCheck, label: 'Хэрэглэгчийн эрх', value: String(assignments.length) },
    { icon: LogIn, label: 'Сүүлд нэвтэрсэн', value: lastLogin ? timeAgo(lastLogin) : 'Хэзээ ч' },
    { icon: CalendarDays, label: 'Бүртгэсэн', value: timeAgo(user.createdAt) },
  ];

  return (
    <>
      <Link href="/admin/users" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Хэрэглэгчийн бүртгэл
      </Link>

      <Card className="mb-6 overflow-hidden">
        <div className="hero-dark h-24" aria-hidden />
        <CardContent className="pb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-end gap-4">
              <Avatar name={label} size="xl" className="-mt-10 size-20 text-2xl ring-4 ring-card" />
              <div className="pt-3">
                <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
                  {label} <UserStatusBadge status={user.status} />
                  {isSelf ? <Badge tone="yellow">Та</Badge> : null}
                </h1>
                <p className="text-sm text-muted-foreground">{user.email ?? '—'}</p>
              </div>
            </div>
            {canManageUsers && !isSelf ? (
              <ActionForm action={setUserStatusAction} confirm={user.status === 'SUSPENDED' ? undefined : 'Хэрэглэгчийг түдгэлзүүлж бүх төхөөрөмжөөс гаргах уу?'}>
                <input type="hidden" name="id" value={user.id} />
                <input type="hidden" name="status" value={user.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED'} />
                <SubmitButton variant={user.status === 'SUSPENDED' ? 'success' : 'destructive'}>
                  {user.status === 'SUSPENDED' ? 'Идэвхжүүлэх' : 'Түдгэлзүүлэх'}
                </SubmitButton>
              </ActionForm>
            ) : null}
          </div>
          <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="flex items-center gap-3 rounded-xl border bg-secondary/30 px-4 py-3">
                <f.icon className="size-5 text-tee-yellow" aria-hidden />
                <div>
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="font-semibold">{f.value}</dd>
                </div>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <Card>
          <CardContent className="pt-6">
            <SectionTitle
              icon={Building2}
              action={
                canManageOrgs ? (
                  <AddToOrganizationModal userId={user.id} orgs={orgs.filter((o) => o.status === 'ACTIVE' && !activeMemberships.some((m) => m.organizationId === o.id))} />
                ) : null
              }
            >
              Байгууллага
            </SectionTitle>
            {activeMemberships.length === 0 ? (
              <EmptyState title="Гишүүнчлэлгүй">Байгууллагад нэмэгдээгүй хэрэглэгч порталд сервис харахгүй.</EmptyState>
            ) : (
              <ul className="grid gap-2">
                {activeMemberships.map((m) => (
                  <li key={m.id} className="flex items-center justify-between rounded-xl border px-4 py-3">
                    <Link href={`/admin/organizations/${m.organizationId}`} className="flex items-center gap-3 hover:underline">
                      <span className="rounded-lg bg-[#4285F4]/12 p-2 text-[#1a5fd0]">
                        <Building2 className="size-4" aria-hidden />
                      </span>
                      <span className="font-medium">{m.organization?.name}</span>
                    </Link>
                    {canManageOrgs ? (
                      <ActionForm action={removeMemberAction} confirm="Гишүүнчлэл болон тухайн байгууллага дахь эрхүүдийг хасах уу?">
                        <input type="hidden" name="organizationId" value={m.organizationId} />
                        <input type="hidden" name="userId" value={user.id} />
                        <SubmitButton variant="ghost" size="sm">
                          Хасах
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <SectionTitle
              icon={KeyRound}
              action={
                canManageRoles ? (
                  <AssignRoleModal
                    userId={user.id}
                    roles={roles}
                    memberships={activeMemberships.map((m) => ({ id: m.organizationId, name: m.organization?.name ?? '' }))}
                  />
                ) : null
              }
            >
              Хэрэглэгчийн эрх
            </SectionTitle>
            {assignments.length === 0 ? (
              <EmptyState title="Эрх олгоогүй">Платформын эрх бүх байгууллагад, байгууллагын эрх зөвхөн тухайн байгууллагад үйлчилнэ.</EmptyState>
            ) : (
              <ul className="grid gap-2">
                {assignments.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-xl border px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={a.organizationId ? 'rounded-lg bg-[#F4B400]/15 p-2 text-[#a07400]' : 'rounded-lg bg-tee-ink p-2 text-white'}>
                        <ShieldCheck className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium">{roleName.get(a.roleId) ?? a.roleCode}</p>
                        <p className="font-mono text-xs text-muted-foreground">{a.roleCode}</p>
                      </div>
                      <Badge tone={a.organizationId ? 'yellow' : 'ink'}>{a.organizationId ? orgName.get(a.organizationId) ?? 'org' : 'platform'}</Badge>
                    </div>
                    {canManageRoles ? (
                      <ActionForm action={revokeAssignmentAction} confirm={`${a.roleCode} эрхийг хурааж авах уу?`}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="userId" value={user.id} />
                        <SubmitButton variant="ghost" size="sm" aria-label={`${a.roleCode} хасах`}>
                          <X aria-hidden />
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardContent className="pt-6">
            <SectionTitle icon={Fingerprint}>SSO identity</SectionTitle>
            {identities.length === 0 ? (
              <EmptyState title="Холбогдоогүй">Хэрэглэгч баталгаажсан имэйлээрээ анх нэвтрэхэд автоматаар холбогдоно.</EmptyState>
            ) : (
              <ul className="grid gap-2">
                {identities.map((i) => (
                  <li key={i.id} className="grid gap-1 rounded-xl border bg-secondary/30 px-4 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
                    <div className="min-w-0">
                      <p className="font-mono text-xs break-all">{i.subject}</p>
                      <p className="text-xs text-muted-foreground">{i.issuer}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">Сүүлд: {i.lastLoginAt ? formatDateTime(i.lastLoginAt) : '—'}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 font-mono text-xs text-muted-foreground">User ID: {user.id}</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
