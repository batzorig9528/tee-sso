'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import type { ActionState } from '@/components/forms';
import { formLines, formString, runAction } from '@/server/actions';
import { requireViewer } from '@/server/auth/viewer';
import { getDb } from '@/server/db';
import { notFound } from '@/server/errors';
import { createOrganization, removeMember, upsertMember } from '@/server/services/organizations';
import {
  activateService,
  archiveService,
  createService,
  disableService,
  provisionService,
  rotateClientSecret,
  updateService,
} from '@/server/services/registry';
import { assignRole, createRole, revokeAssignment, setRolePermissions } from '@/server/services/roles';
import { createUser, setUserStatus } from '@/server/services/users';

const actor = async () => (await requireViewer('/admin')).actor;
const id = (fd: FormData, key = 'id') => z.uuid().parse(formString(fd, key));

/* ── Users ─────────────────────────────────────────────── */

export async function createUserAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const password = String(fd.get('password') ?? '');
    if (password !== String(fd.get('passwordConfirm') ?? '')) return { error: 'Нууц үг таарахгүй байна.' };
    const user = await createUser(await actor(), { email: formString(fd, 'email'), displayName: formString(fd, 'displayName'), password });
    redirect(`/admin/users/${user.id}`);
  });
}

export async function setUserStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const status = z.enum(['SUSPENDED', 'ACTIVE']).parse(formString(fd, 'status'));
    const userId = id(fd);
    await setUserStatus(await actor(), userId, status);
    revalidatePath(`/admin/users/${userId}`);
    return { ok: status === 'SUSPENDED' ? 'Хэрэглэгчийг түдгэлзүүлж, бүх төхөөрөмжөөс гаргалаа.' : 'Хэрэглэгчийг идэвхжүүллээ.' };
  });
}

/* ── Organizations & membership ───────────────────────── */

export async function createOrganizationAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const org = await createOrganization(await actor(), {
      code: formString(fd, 'code'),
      name: formString(fd, 'name'),
      parentId: formString(fd, 'parentId') || null,
    });
    redirect(`/admin/organizations/${org.id}`);
  });
}

export async function addMemberAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const organizationId = id(fd, 'organizationId');
    const email = formString(fd, 'email').toLowerCase();
    const user = await getDb().models.User.findOne({ where: { email } });
    if (!user) throw notFound('User with this email');
    await upsertMember(await actor(), organizationId, user.id);
    revalidatePath(`/admin/organizations/${organizationId}`);
    return { ok: `${email} нэмэгдлээ.` };
  });
}

export async function addMembershipForUserAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const userId = id(fd, 'userId');
    await upsertMember(await actor(), id(fd, 'organizationId'), userId);
    revalidatePath(`/admin/users/${userId}`);
    return { ok: 'Байгууллагад нэмлээ.' };
  });
}

export async function removeMemberAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const organizationId = id(fd, 'organizationId');
    const userId = id(fd, 'userId');
    await removeMember(await actor(), organizationId, userId);
    revalidatePath(`/admin/organizations/${organizationId}`);
    revalidatePath(`/admin/users/${userId}`);
  });
}

/* ── Roles & assignments ──────────────────────────────── */

export async function createRoleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await createRole(await actor(), {
      code: formString(fd, 'code'),
      name: formString(fd, 'name'),
      description: formString(fd, 'description') || null,
      scope: z.enum(['PLATFORM', 'ORGANIZATION']).parse(formString(fd, 'scope')),
      organizationId: formString(fd, 'organizationId') || null,
    });
    revalidatePath('/admin/roles');
    return { ok: 'Хэрэглэгчийн эрх үүслээ.' };
  });
}

export async function setRolePermissionsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const roleId = id(fd, 'roleId');
    const codes = fd.getAll('permission').map(String);
    await setRolePermissions(await actor(), roleId, codes);
    revalidatePath('/admin/roles');
    return { ok: 'Хадгаллаа.' };
  });
}

export async function assignRoleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const userId = id(fd, 'userId');
    await assignRole(await actor(), { userId, roleId: id(fd, 'roleId'), organizationId: formString(fd, 'organizationId') || null });
    revalidatePath(`/admin/users/${userId}`);
    return { ok: 'Эрх олголоо.' };
  });
}

export async function revokeAssignmentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await revokeAssignment(await actor(), id(fd));
    revalidatePath(`/admin/users/${formString(fd, 'userId')}`);
  });
}

/* ── Services ─────────────────────────────────────────── */

function permissionLines(fd: FormData) {
  return formLines(fd, 'permissions').map((line) => {
    const [code, ...rest] = line.split(/\s+/);
    return { code, description: rest.join(' ') || null };
  });
}

export async function createServiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const service = await createService(await actor(), {
      code: formString(fd, 'code'),
      permissionNamespace: formString(fd, 'permissionNamespace'),
      name: formString(fd, 'name'),
      description: formString(fd, 'description') || null,
      domain: formString(fd, 'domain'),
      launchUrl: formString(fd, 'launchUrl'),
      iconKey: formString(fd, 'iconKey') || null,
      category: formString(fd, 'category') || null,
      sortOrder: formString(fd, 'sortOrder') || 100,
      accessMode: formString(fd, 'accessMode') || 'RESTRICTED',
      integrationType: formString(fd, 'integrationType') || 'NONE',
      client: {
        clientId: formString(fd, 'clientId'),
        type: formString(fd, 'clientType'),
        redirectUris: formLines(fd, 'redirectUris'),
        postLogoutRedirectUris: formLines(fd, 'postLogoutRedirectUris'),
      },
      permissions: permissionLines(fd),
    });
    redirect(`/admin/services/${service.id}`);
  });
}

export async function updateServiceAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const serviceId = id(fd);
    await updateService(await actor(), serviceId, {
      name: formString(fd, 'name'),
      description: formString(fd, 'description') || null,
      launchUrl: formString(fd, 'launchUrl'),
      iconKey: formString(fd, 'iconKey') || null,
      category: formString(fd, 'category') || null,
      sortOrder: formString(fd, 'sortOrder') || 100,
      accessMode: formString(fd, 'accessMode'),
      redirectUris: formLines(fd, 'redirectUris'),
      postLogoutRedirectUris: formLines(fd, 'postLogoutRedirectUris'),
    });
    revalidatePath(`/admin/services/${serviceId}`);
    return { ok: 'Хадгаллаа.' };
  });
}

export async function serviceTransitionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    const serviceId = id(fd);
    const a = await actor();
    const op = z.enum(['provision', 'activate', 'disable', 'archive']).parse(formString(fd, 'op'));
    // One idempotency key per rendered form: double-submits do not create duplicate jobs.
    const key = formString(fd, 'idempotencyKey') || null;
    if (op === 'provision') await provisionService(a, serviceId, key);
    if (op === 'activate') await activateService(a, serviceId);
    if (op === 'disable') await disableService(a, serviceId, key);
    if (op === 'archive') await archiveService(a, serviceId);
    revalidatePath(`/admin/services/${serviceId}`);
    revalidatePath('/admin/services');
  });
}

export async function rotateSecretAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return runAction(async () => {
    await rotateClientSecret(await actor(), id(fd, 'clientId'));
    revalidatePath(`/admin/services/${formString(fd, 'serviceId')}`);
    return { ok: 'Secret солих ажил эхэллээ. Шинэ secret-ийг Keycloak-аас эрх бүхий оператор авна.' };
  });
}
