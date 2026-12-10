import Link from 'next/link';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, Building2, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { PersonCell, StatTile } from '@/components/display';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Badge, Card, EmptyState, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { requirePermission } from '@/server/auth/viewer';
import { getOrganization, listMembers } from '@/server/services/organizations';
import { listAssignments } from '@/server/services/roles';
import { DomainError } from '@/server/errors';
import { removeMemberAction } from '../../actions';
import { AddMemberModal } from '../../modal-forms';

export default async function OrganizationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await requirePermission('platform.users.read', '/admin/organizations');
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const org = await getOrganization(actor, parsed.data).catch((e) => {
    if (e instanceof DomainError && e.status === 404) notFound();
    throw e;
  });
  const [members, assignments] = await Promise.all([listMembers(actor, org.id), listAssignments(actor, { organizationId: org.id })]);
  const rolesByUser = new Map<string, string[]>();
  for (const a of assignments) rolesByUser.set(a.userId, [...(rolesByUser.get(a.userId) ?? []), a.roleCode]);
  const canManage = actor.global.has('platform.organizations.manage');
  const activeMembers = members.filter((m) => m.status === 'ACTIVE');

  return (
    <>
      <Link href="/admin/organizations" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Байгууллагууд
      </Link>

      <Card className="mb-6 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-tee-yellow text-tee-ink">
            <Building2 className="size-7" aria-hidden />
          </span>
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              {org.name} <Badge tone={org.status === 'ACTIVE' ? 'green' : 'ink'}>{org.status}</Badge>
            </h1>
            <p className="font-mono text-sm text-muted-foreground">{org.code}</p>
          </div>
        </div>
        {canManage ? <AddMemberModal organizationId={org.id} /> : null}
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Идэвхтэй гишүүд" value={activeMembers.length} icon={UserCheck} tone="green" />
        <StatTile label="Нийт гишүүнчлэл" value={members.length} icon={Users} tone="blue" />
        <StatTile label="Хэрэглэгчийн эрх" value={assignments.length} icon={ShieldCheck} tone="yellow" />
      </div>

      <Card className="overflow-hidden">
        <div className="border-b px-5 py-4">
          <h2 className="font-semibold">Гишүүд</h2>
        </div>
        {members.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Гишүүн алга">“Гишүүн нэмэх” товчоор урьдчилан бүртгэгдсэн хэрэглэгчийг нэмнэ.</EmptyState>
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH className="pl-5">Хэрэглэгч</TH>
                <TH>Role</TH>
                <TH>Төлөв</TH>
                <TH className="pr-5" />
              </TR>
            </THead>
            <TBody>
              {members.map((m) => (
                <TR key={m.userId}>
                  <TD className="py-3 pl-5">
                    <PersonCell name={m.displayName} email={m.email} href={`/admin/users/${m.userId}`} />
                  </TD>
                  <TD>
                    <div className="flex flex-wrap gap-1">
                      {(rolesByUser.get(m.userId) ?? []).length === 0 ? <span className="text-xs text-muted-foreground">—</span> : null}
                      {(rolesByUser.get(m.userId) ?? []).map((r) => (
                        <Badge key={r} tone="yellow">
                          {r}
                        </Badge>
                      ))}
                    </div>
                  </TD>
                  <TD>
                    <Badge tone={m.status === 'ACTIVE' ? 'green' : 'neutral'}>{m.status}</Badge>
                  </TD>
                  <TD className="pr-5 text-right">
                    {canManage && m.status !== 'REMOVED' ? (
                      <ActionForm action={removeMemberAction} confirm="Гишүүнийг болон түүний энэ байгууллага дахь эрхүүдийг хасах уу?">
                        <input type="hidden" name="organizationId" value={org.id} />
                        <input type="hidden" name="userId" value={m.userId} />
                        <SubmitButton variant="ghost" size="sm">
                          Хасах
                        </SubmitButton>
                      </ActionForm>
                    ) : null}
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
