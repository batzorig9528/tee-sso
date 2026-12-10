import { ChevronDown, KeyRound, Layers, ShieldCheck } from 'lucide-react';
import { StatTile } from '@/components/display';
import { ActionForm, SubmitButton } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { Badge, Card } from '@/components/ui';
import { requirePermission } from '@/server/auth/viewer';
import { listOrganizations } from '@/server/services/organizations';
import { listPermissions, listRoles } from '@/server/services/roles';
import { cn } from '@/lib/utils';
import { setRolePermissionsAction } from '../actions';
import { CreateRoleModal } from '../modal-forms';

export const metadata = { title: 'Хэрэглэгчийн эрх' };

export default async function RolesPage() {
  const { actor } = await requirePermission('platform.roles.manage', '/admin/roles');
  const [roles, permissions, orgs] = await Promise.all([listRoles(actor), listPermissions(), listOrganizations(actor)]);
  const orgName = new Map(orgs.map((o) => [o.id, o.name]));
  const namespaces = [...new Set(permissions.map((p) => p.code.split('.')[0]))];

  return (
    <>
      <PageHeader
        title="Хэрэглэгчийн эрх"
        description="Хэрэглэгчийн эрх бүр ямар зөвшөөрөл (permission) агуулахыг энд тохируулна. Seed хийгдсэн боловч бүрэн засагдана."
        actions={<CreateRoleModal orgs={orgs.filter((o) => o.status === 'ACTIVE')} />}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="Хэрэглэгчийн эрх" value={roles.length} sub={`${roles.filter((r) => r.scope === 'PLATFORM').length} platform · ${roles.filter((r) => r.scope === 'ORGANIZATION').length} байгууллагын`} icon={ShieldCheck} tone="yellow" />
        <StatTile label="Зөвшөөрөл (permission)" value={permissions.length} icon={KeyRound} tone="blue" />
        <StatTile label="Namespace" value={namespaces.length} sub={namespaces.join(', ')} icon={Layers} tone="green" />
      </div>

      <div className="grid gap-3">
        {roles.map((role, i) => {
          const has = new Set(role.permissions);
          const platform = role.scope === 'PLATFORM';
          return (
            <Card key={role.id} className="overflow-hidden">
              <details open={i === 0} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 hover:bg-secondary/40 [&::-webkit-details-marker]:hidden">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={cn('rounded-xl p-2.5', platform ? 'bg-tee-ink text-white' : 'bg-[#F4B400]/15 text-[#a07400]')}>
                      <ShieldCheck className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-semibold">
                        {role.name} <span className="font-mono text-xs font-normal text-muted-foreground">{role.code}</span>
                      </p>
                      {role.description ? <p className="truncate text-sm text-muted-foreground">{role.description}</p> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={platform ? 'ink' : 'yellow'}>{platform ? 'Platform' : 'Байгууллага'}</Badge>
                    {role.organizationId ? <Badge>{orgName.get(role.organizationId) ?? 'org'}</Badge> : null}
                    {role.status !== 'ACTIVE' ? <Badge tone="red">{role.status}</Badge> : null}
                    <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
                      {role.permissions.length}/{permissions.length} зөвшөөрөл
                    </span>
                    <ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </div>
                </summary>
                <div className="border-t bg-secondary/20 p-5">
                  <ActionForm action={setRolePermissionsAction}>
                    <input type="hidden" name="roleId" value={role.id} />
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {namespaces.map((ns) => {
                        const items = permissions.filter((p) => p.code.startsWith(`${ns}.`));
                        const on = items.filter((p) => has.has(p.code)).length;
                        return (
                          <fieldset key={ns} className="rounded-xl border bg-card p-3">
                            <legend className="flex items-center gap-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                              {ns}
                              <span className={cn('rounded-full px-1.5 tabular-nums normal-case', on ? 'bg-[#F4B400]/20 text-[#8a6400]' : 'bg-secondary')}>
                                {on}/{items.length}
                              </span>
                            </legend>
                            <div className="grid gap-1.5">
                              {items.map((p) => (
                                <label key={p.id} className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-0.5 text-sm hover:bg-secondary/60" title={p.description ?? undefined}>
                                  <input type="checkbox" name="permission" value={p.code} defaultChecked={has.has(p.code)} className="mt-0.5 size-4 accent-[#F4B400]" />
                                  <span className="font-mono text-xs leading-5">{p.code.slice(ns.length + 1)}</span>
                                </label>
                              ))}
                            </div>
                          </fieldset>
                        );
                      })}
                    </div>
                    <div className="mt-4 flex justify-end">
                      <SubmitButton size="sm">Хадгалах</SubmitButton>
                    </div>
                  </ActionForm>
                </div>
              </details>
            </Card>
          );
        })}
      </div>
    </>
  );
}
