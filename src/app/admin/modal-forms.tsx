import { Blocks, Building2, Pencil, ShieldPlus, UserPlus, UsersRound } from 'lucide-react';
import { ICON_KEYS } from '@/components/brand';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Modal, ModalActions } from '@/components/modal';
import { Field, Input, Select, Textarea } from '@/components/ui';
import type { OrganizationDto, RoleDto, ServiceDto } from '@/shared/contracts';
import {
  addMemberAction,
  addMembershipForUserAction,
  assignRoleAction,
  createOrganizationAction,
  createRoleAction,
  createServiceAction,
  createUserAction,
  updateServiceAction,
} from './actions';

type TriggerProps = { variant?: 'default' | 'outline' | 'secondary'; size?: 'default' | 'sm' };

export function CreateUserModal({ variant, size }: TriggerProps) {
  return (
    <Modal
      trigger={<><UserPlus aria-hidden /> Хэрэглэгч бүртгэх</>}
      variant={variant}
      triggerSize={size}
      title="Хэрэглэгч бүртгэх"
      description="SSO бүртгэл шууд үүснэ. Хэрэглэгч анх нэвтрэхдээ түр нууц үгээ заавал солино."
      icon={<UserPlus />}
    >
      <ActionForm action={createUserAction} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Овог нэр" htmlFor="new-user-name">
            <Input id="new-user-name" name="displayName" required minLength={2} placeholder="Бат-Эрдэнэ Ганбат" autoFocus />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Имэйл" htmlFor="new-user-email" hint="Нэвтрэх нэр болно.">
            <Input id="new-user-email" name="email" type="email" required autoComplete="off" placeholder="name@tee.education" />
          </Field>
        </div>
        <Field label="Түр нууц үг" htmlFor="new-user-password" hint="Дор хаяж 12 тэмдэгт.">
          <Input id="new-user-password" name="password" type="password" required minLength={12} autoComplete="new-password" />
        </Field>
        <Field label="Нууц үг давтах" htmlFor="new-user-password2">
          <Input id="new-user-password2" name="passwordConfirm" type="password" required minLength={12} autoComplete="new-password" />
        </Field>
        <div className="sm:col-span-2">
          <ModalActions>
            <SubmitButton pendingLabel="Бүртгэж байна…">Бүртгэх</SubmitButton>
          </ModalActions>
        </div>
      </ActionForm>
    </Modal>
  );
}

export function CreateOrganizationModal({ orgs, variant, size }: TriggerProps & { orgs: OrganizationDto[] }) {
  return (
    <Modal
      trigger={<><Building2 aria-hidden /> Байгууллага нэмэх</>}
      variant={variant}
      triggerSize={size}
      title="Шинэ байгууллага"
      description="Сургууль, салбар эсвэл дэд нэгж."
      icon={<Building2 />}
    >
      <ActionForm action={createOrganizationAction} className="grid gap-4">
        <Field label="Нэр" htmlFor="org-name">
          <Input id="org-name" name="name" required minLength={2} placeholder="TEE Сургууль №1" autoFocus />
        </Field>
        <Field label="Код" htmlFor="org-code" hint="Жижиг латин үсэг, тоо, зураас. Жишээ: school-1">
          <Input id="org-code" name="code" required pattern="[a-z0-9][a-z0-9-]{1,63}" placeholder="school-1" />
        </Field>
        <Field label="Толгой байгууллага" htmlFor="org-parent">
          <Select id="org-parent" name="parentId" defaultValue="">
            <option value="">— Байхгүй —</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </Field>
        <ModalActions>
          <SubmitButton>Үүсгэх</SubmitButton>
        </ModalActions>
      </ActionForm>
    </Modal>
  );
}

export function AddMemberModal({ organizationId }: { organizationId: string }) {
  return (
    <Modal trigger={<><UsersRound aria-hidden /> Гишүүн нэмэх</>} title="Гишүүн нэмэх" description="Урьдчилан бүртгэгдсэн хэрэглэгчийг имэйлээр нь нэмнэ." icon={<UsersRound />}>
      <ActionForm action={addMemberAction} className="grid gap-4">
        <input type="hidden" name="organizationId" value={organizationId} />
        <Field label="Хэрэглэгчийн имэйл" htmlFor="member-email">
          <Input id="member-email" name="email" type="email" required autoFocus />
        </Field>
        <ModalActions>
          <SubmitButton>Нэмэх</SubmitButton>
        </ModalActions>
      </ActionForm>
    </Modal>
  );
}

export function AddToOrganizationModal({ userId, orgs }: { userId: string; orgs: OrganizationDto[] }) {
  return (
    <Modal trigger={<><Building2 aria-hidden /> Байгууллагад нэмэх</>} variant="outline" triggerSize="sm" title="Байгууллагад нэмэх" icon={<Building2 />} size="sm">
      {orgs.length === 0 ? (
        <p className="text-sm text-muted-foreground">Нэмэх боломжтой байгууллага алга.</p>
      ) : (
        <ActionForm action={addMembershipForUserAction} className="grid gap-4">
          <input type="hidden" name="userId" value={userId} />
          <Field label="Байгууллага" htmlFor="add-org">
            <Select id="add-org" name="organizationId" required>
              {orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
          </Field>
          <ModalActions>
            <SubmitButton>Нэмэх</SubmitButton>
          </ModalActions>
        </ActionForm>
      )}
    </Modal>
  );
}

export function AssignRoleModal({ userId, roles, memberships }: { userId: string; roles: RoleDto[]; memberships: { id: string; name: string }[] }) {
  return (
    <Modal
      trigger={<><ShieldPlus aria-hidden /> Эрх олгох</>}
      variant="outline"
      triggerSize="sm"
      title="Эрх олгох"
      description="Платформын эрх бүх байгууллагад, байгууллагын эрх зөвхөн сонгосон байгууллагад үйлчилнэ. Өөрт байхгүй зөвшөөрлийг олгох боломжгүй."
      icon={<ShieldPlus />}
    >
      <ActionForm action={assignRoleAction} className="grid gap-4">
        <input type="hidden" name="userId" value={userId} />
        <Field label="Хэрэглэгчийн эрх" htmlFor="assign-role">
          <Select id="assign-role" name="roleId" required>
            <optgroup label="Байгууллагын эрх">
              {roles
                .filter((r) => r.status === 'ACTIVE' && r.scope === 'ORGANIZATION')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
            </optgroup>
            <optgroup label="Платформын эрх">
              {roles
                .filter((r) => r.status === 'ACTIVE' && r.scope === 'PLATFORM')
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.code})
                  </option>
                ))}
            </optgroup>
          </Select>
        </Field>
        <Field label="Хамрах хүрээ" htmlFor="assign-scope" hint="Платформын эрхэд “Platform”-ыг сонгоно.">
          <Select id="assign-scope" name="organizationId">
            {memberships.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
            <option value="">— Platform —</option>
          </Select>
        </Field>
        <ModalActions>
          <SubmitButton>Олгох</SubmitButton>
        </ModalActions>
      </ActionForm>
    </Modal>
  );
}

export function CreateRoleModal({ orgs }: { orgs: OrganizationDto[] }) {
  return (
    <Modal trigger={<><ShieldPlus aria-hidden /> Шинэ хэрэглэгчийн эрх</>} title="Шинэ хэрэглэгчийн эрх" description="Зөвшөөрлүүдийг үүсгэсний дараа матрицаас сонгоно." icon={<ShieldPlus />}>
      <ActionForm action={createRoleAction} className="grid gap-4 sm:grid-cols-2">
        <Field label="Нэр" htmlFor="role-name">
          <Input id="role-name" name="name" required placeholder="Номын санч" autoFocus />
        </Field>
        <Field label="Код" htmlFor="role-code">
          <Input id="role-code" name="code" required pattern="[a-z][a-z0-9_-]{1,63}" placeholder="librarian" />
        </Field>
        <Field label="Хүрээ" htmlFor="role-scope">
          <Select id="role-scope" name="scope" defaultValue="ORGANIZATION">
            <option value="ORGANIZATION">Байгууллага</option>
            <option value="PLATFORM">Platform</option>
          </Select>
        </Field>
        <Field label="Хамаарах байгууллага" htmlFor="role-org">
          <Select id="role-org" name="organizationId" defaultValue="">
            <option value="">Бүх байгууллагад (template)</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="sm:col-span-2">
          <Field label="Тайлбар" htmlFor="role-desc">
            <Textarea id="role-desc" name="description" placeholder="Энэ эрх юунд зориулагдсан бэ?" />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <ModalActions>
            <SubmitButton>Үүсгэх</SubmitButton>
          </ModalActions>
        </div>
      </ActionForm>
    </Modal>
  );
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 rounded-xl border bg-secondary/30 p-4">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-tee-yellow text-sm font-bold text-tee-ink">{n}</span>
        <div>
          <h3 className="font-semibold">{title}</h3>
          {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        </div>
      </div>
      {children}
    </section>
  );
}

export function CreateServiceModal({ allowlist }: { allowlist: string[] }) {
  return (
    <Modal
      trigger={<><Blocks aria-hidden /> Сервис нэмэх</>}
      size="xl"
      title="Сервис бүртгэх"
      description="DRAFT төлөвтэй бүртгэгдэнэ → Provision (Keycloak client) → тест → Activate."
      icon={<Blocks />}
    >
      <ActionForm action={createServiceAction} className="grid gap-4">
        <Section n={1} title="Үндсэн мэдээлэл">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Нэр" htmlFor="svc-name">
              <Input id="svc-name" name="name" required minLength={2} placeholder="Шалгалтын систем" autoFocus />
            </Field>
            <Field label="Код" htmlFor="svc-code" hint="Тогтвортой, давтагдашгүй. Жишээ: exam">
              <Input id="svc-code" name="code" required pattern="[a-z][a-z0-9-]{1,63}" />
            </Field>
            <Field label="Permission namespace" htmlFor="svc-ns" hint="`<namespace>.access` эрх автоматаар үүснэ.">
              <Input id="svc-ns" name="permissionNamespace" required pattern="[a-z][a-z0-9_]{1,31}" placeholder="exam" />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Icon" htmlFor="svc-icon">
                <Select id="svc-icon" name="iconKey" defaultValue="graduation-cap">
                  {ICON_KEYS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Ангилал" htmlFor="svc-cat">
                <Input id="svc-cat" name="category" placeholder="learning" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Тайлбар" htmlFor="svc-desc">
                <Textarea id="svc-desc" name="description" className="min-h-16" />
              </Field>
            </div>
          </div>
        </Section>

        <Section n={2} title="Домэйн ба хандалт" hint={`Зөвшөөрөгдсөн домэйн: ${allowlist.join(', ')}. URL яг тохирох, HTTPS, wildcard хориотой.`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Домэйн" htmlFor="svc-domain">
              <Input id="svc-domain" name="domain" required placeholder="exam.tee.education" />
            </Field>
            <Field label="Launch URL" htmlFor="svc-launch">
              <Input id="svc-launch" name="launchUrl" type="url" required placeholder="https://exam.tee.education/" />
            </Field>
            <Field label="Хандалтын горим" htmlFor="svc-access" hint="RESTRICTED: <namespace>.access эрх шаардана.">
              <Select id="svc-access" name="accessMode" defaultValue="RESTRICTED">
                <option value="RESTRICTED">RESTRICTED</option>
                <option value="ALL_MEMBERS">ALL_MEMBERS</option>
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Интеграц" htmlFor="svc-int">
                <Select id="svc-int" name="integrationType" defaultValue="NONE">
                  <option value="NONE">Стандарт OIDC</option>
                  <option value="MOODLE">Moodle</option>
                </Select>
              </Field>
              <Field label="Эрэмбэ" htmlFor="svc-sort">
                <Input id="svc-sort" name="sortOrder" type="number" min={0} max={10000} defaultValue={100} />
              </Field>
            </div>
          </div>
        </Section>

        <Section n={3} title="OIDC client" hint="Web backend → CONFIDENTIAL. SPA/mobile → PUBLIC (PKCE S256, secret байхгүй).">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Client ID" htmlFor="svc-client">
              <Input id="svc-client" name="clientId" required pattern="[a-z][a-z0-9-]{1,127}" placeholder="tee-exam" />
            </Field>
            <Field label="Client төрөл" htmlFor="svc-ctype">
              <Select id="svc-ctype" name="clientType" defaultValue="CONFIDENTIAL">
                <option value="CONFIDENTIAL">CONFIDENTIAL</option>
                <option value="PUBLIC">PUBLIC</option>
              </Select>
            </Field>
            <Field label="Login callback URL (мөр бүрт нэг)" htmlFor="svc-redirects" hint="Нэвтэрсний дараа SSO code-ыг илгээх таны сервисийн хаяг.">
              <Textarea id="svc-redirects" name="redirectUris" required placeholder="https://exam.tee.education/auth/callback" className="font-mono text-xs" />
            </Field>
            <Field label="Post-logout redirect URI" htmlFor="svc-logout" hint="Гарсны дараа буцах хаяг.">
              <Textarea id="svc-logout" name="postLogoutRedirectUris" placeholder="https://exam.tee.education/" className="font-mono text-xs" />
            </Field>
          </div>
        </Section>

        <Section n={4} title="Нэмэлт эрхүүд" hint="Заавал биш. Мөр бүрт `код тайлбар`, зөвхөн өөрийн namespace дотор.">
          <Textarea name="permissions" placeholder="exam.test.publish Шалгалт нийтлэх" className="font-mono text-xs" aria-label="Нэмэлт эрхүүд" />
        </Section>

        <ModalActions>
          <SubmitButton pendingLabel="Бүртгэж байна…">DRAFT-аар бүртгэх</SubmitButton>
        </ModalActions>
      </ActionForm>
    </Modal>
  );
}

export function EditServiceModal({ service }: { service: ServiceDto }) {
  const client = service.clients[0];
  const login = client?.redirectUris.filter((r) => r.kind === 'LOGIN').map((r) => r.uri) ?? [];
  const logout = client?.redirectUris.filter((r) => r.kind === 'POST_LOGOUT').map((r) => r.uri) ?? [];
  return (
    <Modal
      trigger={<><Pencil aria-hidden /> Засах</>}
      variant="outline"
      size="lg"
      title={`${service.name} — засах`}
      description="ACTIVE үед redirect URI өөрчлөлтийг Keycloak руу автоматаар дахин provision хийнэ. Домэйн, код, namespace тогтмол."
      icon={<Pencil />}
    >
      <ActionForm action={updateServiceAction} className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" name="id" value={service.id} />
        <Field label="Нэр" htmlFor="edit-name">
          <Input id="edit-name" name="name" defaultValue={service.name} required />
        </Field>
        <Field label="Launch URL" htmlFor="edit-launch">
          <Input id="edit-launch" name="launchUrl" defaultValue={service.launchUrl} required />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Тайлбар" htmlFor="edit-desc">
            <Textarea id="edit-desc" name="description" defaultValue={service.description ?? ''} className="min-h-16" />
          </Field>
        </div>
        <Field label="Icon" htmlFor="edit-icon">
          <Select id="edit-icon" name="iconKey" defaultValue={service.iconKey ?? ''}>
            {ICON_KEYS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </Select>
        </Field>
        <Field label="Хандалтын горим" htmlFor="edit-access">
          <Select id="edit-access" name="accessMode" defaultValue={service.accessMode}>
            <option value="RESTRICTED">RESTRICTED</option>
            <option value="ALL_MEMBERS">ALL_MEMBERS</option>
          </Select>
        </Field>
        <Field label="Ангилал" htmlFor="edit-cat">
          <Input id="edit-cat" name="category" defaultValue={service.category ?? ''} />
        </Field>
        <Field label="Эрэмбэ" htmlFor="edit-sort">
          <Input id="edit-sort" name="sortOrder" type="number" defaultValue={service.sortOrder} />
        </Field>
        <Field label="Login callback URL" htmlFor="edit-redirects">
          <Textarea id="edit-redirects" name="redirectUris" defaultValue={login.join('\n')} className="font-mono text-xs" required />
        </Field>
        <Field label="Post-logout redirect URI" htmlFor="edit-logout">
          <Textarea id="edit-logout" name="postLogoutRedirectUris" defaultValue={logout.join('\n')} className="font-mono text-xs" />
        </Field>
        <div className="sm:col-span-2">
          <ModalActions>
            <SubmitButton>Хадгалах</SubmitButton>
          </ModalActions>
        </div>
      </ActionForm>
    </Modal>
  );
}
