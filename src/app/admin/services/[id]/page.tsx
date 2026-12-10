import { randomUUID } from 'node:crypto';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import Link from 'next/link';
import { ArrowLeft, BookOpen, CircleCheck, CircleDashed, ExternalLink, Globe, KeyRound, Lock, PlugZap, Users } from 'lucide-react';
import { JobStateBadge, ServiceIcon, ServiceStatusBadge } from '@/components/brand';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Alert, Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, } from '@/components/ui';
import { SERVICE_TRANSITIONS } from '@/shared/policy';
import type { ServiceStatus } from '@/shared/contracts';
import { requirePermission } from '@/server/auth/viewer';
import { DomainError } from '@/server/errors';
import { getService, listOperations } from '@/server/services/registry';
import { formatDateTime } from '@/lib/utils';
import { AutoRefresh } from './auto-refresh';
import { ValueRow } from '@/components/docs';
import { docEndpoints } from '../../docs/endpoints';
import { rotateSecretAction, serviceTransitionAction } from '../../actions';
import { EditServiceModal } from '../../modal-forms';

const LIFECYCLE: ServiceStatus[] = ['DRAFT', 'PROVISIONING', 'ACTIVE', 'DISABLING', 'DISABLED', 'ARCHIVED'];

const ACTIONS: { op: 'provision' | 'activate' | 'disable' | 'archive'; to: ServiceStatus; label: string; variant: 'default' | 'success' | 'destructive' | 'outline'; confirm?: string }[] = [
  { op: 'provision', to: 'PROVISIONING', label: 'Provision (Keycloak client)', variant: 'default' },
  { op: 'activate', to: 'ACTIVE', label: 'Activate', variant: 'success', confirm: 'Login, denied-user, logout тестүүд амжилттай болсон уу? Идэвхжүүлэх үү?' },
  { op: 'disable', to: 'DISABLING', label: 'Disable', variant: 'destructive', confirm: 'Хандалтыг нэн даруй хааж, client-ийг идэвхгүй болгох уу?' },
  { op: 'archive', to: 'ARCHIVED', label: 'Archive', variant: 'outline', confirm: 'Архивлах уу? Өгөгдөл ба аудит хадгалагдана.' },
];

export default async function ServiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { actor } = await requirePermission('platform.services.read', '/admin/services');
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  const service = await getService(actor, parsed.data).catch((e) => {
    if (e instanceof DomainError && e.status === 404) notFound();
    throw e;
  });
  const operations = await listOperations(actor, service.id, 10);
  const endpoints = docEndpoints();
  const canManage = actor.global.has('platform.services.manage');
  const canRotate = actor.global.has('platform.services.rotate_secret');
  const allowed = SERVICE_TRANSITIONS[service.status];
  // Busy = an async operation is still in flight (PROVISIONING alone also means "ready to activate").
  const busy = service.status === 'DISABLING' || operations.some((o) => o.state === 'PENDING' || o.state === 'RUNNING');
  const lastFailure = operations.find((o) => o.state === 'FAILED');

  return (
    <>
      {busy ? <AutoRefresh /> : null}
      <Link href="/admin/services" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Сервисүүд
      </Link>
      <Card className="mb-6 overflow-hidden">
        <div className="tee-stripe h-1.5" aria-hidden />
        <CardContent className="flex flex-col gap-5 pt-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <ServiceIcon iconKey={service.iconKey} seed={service.code} className="size-16 [&_svg]:size-8" />
            <div className="min-w-0">
              <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight">
                {service.name} <ServiceStatusBadge status={service.status} />
              </h1>
              <p className="text-sm text-muted-foreground">{service.description ?? 'Тайлбаргүй'}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Globe className="size-3.5" aria-hidden /> {service.domain}
                </span>
                <span className="inline-flex items-center gap-1">
                  {service.accessMode === 'RESTRICTED' ? <Lock className="size-3.5" aria-hidden /> : <Users className="size-3.5" aria-hidden />}
                  {service.accessMode === 'RESTRICTED' ? `${service.permissionNamespace}.access шаардана` : 'Бүх гишүүдэд'}
                </span>
                <span className="font-mono">code: {service.code}</span>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={service.launchUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium hover:bg-secondary">
              <ExternalLink className="size-4" aria-hidden /> Нээх
            </a>
            {canManage && service.status !== 'ARCHIVED' ? <EditServiceModal service={service} /> : null}
          </div>
        </CardContent>
      </Card>

      {/* Lifecycle */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Lifecycle</CardTitle>
          <CardDescription>Зөвхөн ACTIVE сервис портал дээр харагдаж, хандалт зөвшөөрнө. Бусад бүх төлөвт default deny.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ol className="flex flex-wrap items-center gap-2 text-xs">
            {LIFECYCLE.map((s, i) => {
              const current = s === service.status;
              const passed = LIFECYCLE.indexOf(service.status) > i && service.status !== 'ERROR';
              return (
                <li key={s} className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold ${current ? 'border-tee-yellow bg-[#F4B400]/15' : passed ? 'border-transparent bg-secondary text-muted-foreground' : 'text-muted-foreground'}`}
                    aria-current={current ? 'step' : undefined}
                  >
                    {passed ? <CircleCheck className="size-3.5 text-tee-green" aria-hidden /> : <CircleDashed className="size-3.5" aria-hidden />}
                    {s}
                  </span>
                  {i < LIFECYCLE.length - 1 ? <span className="text-muted-foreground">→</span> : null}
                </li>
              );
            })}
            {service.status === 'ERROR' ? <Badge tone="red">ERROR</Badge> : null}
          </ol>
          {service.status === 'ERROR' && lastFailure?.lastError ? <Alert tone="red">{lastFailure.lastError}</Alert> : null}
          {service.status === 'PROVISIONING' && !busy ? (
            <Alert tone="blue">Keycloak client бэлэн боллоо. Login, denied-user, logout, disable тестийг хийсний дараа Activate дарна уу.</Alert>
          ) : null}
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              {ACTIONS.filter((a) => allowed.includes(a.to)).map((a) => (
                <ActionForm key={a.op} action={serviceTransitionAction} confirm={a.confirm}>
                  <input type="hidden" name="id" value={service.id} />
                  <input type="hidden" name="op" value={a.op} />
                  <input type="hidden" name="idempotencyKey" value={randomUUID()} />
                  <SubmitButton variant={a.variant} disabled={busy && a.op !== 'disable'}>
                    {a.label}
                  </SubmitButton>
                </ActionForm>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="mb-6">
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <PlugZap className="size-4 text-tee-yellow" aria-hidden /> Холболтын мэдээлэл
            </CardTitle>
            <CardDescription>Сервисийн хөгжүүлэгчид өгөх OIDC тохиргоо. Client secret-ийг Keycloak-оос эрх бүхий оператор өгнө.</CardDescription>
          </div>
          <Link href="/admin/docs/oauth" className="inline-flex items-center gap-1 text-sm font-medium text-[#1a5fd0] hover:underline">
            <BookOpen className="size-4" aria-hidden /> OAuth заавар
          </Link>
        </CardHeader>
        <CardContent className="grid gap-2">
          {service.clients.map((c) => (
            <ValueRow key={c.id} label="client_id" value={c.clientId} />
          ))}
          {service.clients.flatMap((c) => c.redirectUris.filter((r) => r.kind === 'LOGIN')).map((r) => (
            <ValueRow key={r.uri} label="Login callback URL" value={r.uri} />
          ))}
          <ValueRow label="Issuer" value={endpoints.issuer} />
          <ValueRow label="Discovery" value={endpoints.discovery} />
          <ValueRow label="Authorization endpoint" value={endpoints.authorize} />
          <ValueRow label="Token endpoint" value={endpoints.token} />
          <ValueRow label="Logout endpoint" value={endpoints.logout} />
          <ValueRow label="Scope" value="openid profile email" />
          <ValueRow label="Access check" value={`${endpoints.api}/internal/access/check`} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>OIDC client</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {service.clients.map((c) => (
              <div key={c.id} className="grid gap-2 rounded-lg border p-4 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold">{c.clientId}</span>
                  <div className="flex gap-1">
                    <Badge>{c.type}</Badge>
                    <Badge tone={c.status === 'PROVISIONED' ? 'green' : c.status === 'ERROR' ? 'red' : 'neutral'}>{c.status}</Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Keycloak id: <span className="font-mono">{c.providerClientId ?? '—'}</span>
                </p>
                <ul className="grid gap-1 font-mono text-xs">
                  {c.redirectUris.map((r) => (
                    <li key={r.kind + r.uri}>
                      <Badge tone={r.kind === 'LOGIN' ? 'blue' : 'neutral'}>{r.kind === 'LOGIN' ? 'Login callback' : 'Post-logout'}</Badge> {r.uri}
                    </li>
                  ))}
                </ul>
                {canRotate && c.type === 'CONFIDENTIAL' && c.providerClientId ? (
                  <ActionForm action={rotateSecretAction} confirm="Secret солих уу? Хуучин secret шууд ажиллахаа болино.">
                    <input type="hidden" name="clientId" value={c.id} />
                    <input type="hidden" name="serviceId" value={service.id} />
                    <SubmitButton variant="outline" size="sm">
                      <KeyRound aria-hidden /> Secret солих
                    </SubmitButton>
                  </ActionForm>
                ) : null}
              </div>
            ))}
            <div>
              <p className="mb-1 text-sm font-medium">Зөвшөөрлүүд</p>
              <div className="flex flex-wrap gap-1.5">
                {service.permissions.map((p) => (
                  <Badge key={p} tone="yellow">
                    {p}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Үйлдлүүд (async)</CardTitle>
          </CardHeader>
          <CardContent>
            {operations.length === 0 ? (
              <p className="text-sm text-muted-foreground">Одоогоор үйлдэл алга.</p>
            ) : (
              <ul className="grid gap-2">
                {operations.map((o) => (
                  <li key={o.id} className="rounded-lg border p-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{o.type}</span>
                      <JobStateBadge state={o.state} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(o.updatedAt)} · оролдлого {o.attemptCount}
                    </p>
                    {o.lastError ? <p className="mt-1 text-xs text-[#b3261e]">{o.lastError}</p> : null}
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
