import Link from 'next/link';
import { CheckCircle2, ChevronLeft, ChevronRight, Search, ShieldAlert, XCircle } from 'lucide-react';
import { Avatar, FilterPills, timeAgo } from '@/components/display';
import { PageHeader } from '@/components/page-header';
import { Badge, Button, Card, EmptyState, Input, Table, TBody, TD, TH, THead, TR } from '@/components/ui';
import { AuditResult } from '@/shared/contracts';
import { requirePermission } from '@/server/auth/viewer';
import { listAuditLogs } from '@/server/services/dashboard';
import { formatDateTime } from '@/lib/utils';

export const metadata = { title: 'Аудит' };

const PAGE = 50;
const RESULT_ICON = { SUCCESS: CheckCircle2, DENIED: ShieldAlert, FAILURE: XCircle } as const;
const RESULT_TONE = { SUCCESS: 'text-tee-green', DENIED: 'text-[#a07400]', FAILURE: 'text-tee-red' } as const;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; result?: string; offset?: string }> }) {
  const { actor } = await requirePermission('platform.audit.read', '/admin/audit');
  const sp = await searchParams;
  const result = AuditResult.find((r) => r === sp.result);
  const offset = Number(sp.offset ?? 0) || 0;
  const { data, page } = await listAuditLogs(actor, { action: sp.action || undefined, result, offset, limit: PAGE });
  const href = (o: { result?: string; offset?: number }) => {
    const p = new URLSearchParams();
    if (sp.action) p.set('action', sp.action);
    if (o.result) p.set('result', o.result);
    if (o.offset) p.set('offset', String(o.offset));
    const s = p.toString();
    return s ? `?${s}` : '/admin/audit';
  };

  return (
    <>
      <PageHeader title="Аудит" description="Append-only бүртгэл. Нууц үг, secret, token хэзээ ч хадгалагдахгүй." />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center lg:justify-between">
          <FilterPills
            items={[
              { label: 'Бүгд', href: href({}), active: !result },
              ...AuditResult.map((r) => ({ label: r, href: href({ result: r }), active: result === r })),
            ]}
          />
          <form className="flex gap-2" role="search">
            {result ? <input type="hidden" name="result" value={result} /> : null}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input name="action" defaultValue={sp.action} placeholder="Action (жишээ: service.)" className="w-64 pl-9" aria-label="Action" />
            </div>
            <Button variant="outline" type="submit">
              Шүүх
            </Button>
          </form>
        </div>

        {data.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Бүртгэл олдсонгүй" />
          </div>
        ) : (
          <Table>
            <THead>
              <TR>
                <TH className="pl-5">Үр дүн</TH>
                <TH>Action</TH>
                <TH>Хэн</TH>
                <TH>Объект</TH>
                <TH>Дэлгэрэнгүй</TH>
                <TH className="pr-5 text-right">Хугацаа</TH>
              </TR>
            </THead>
            <TBody>
              {data.map((l) => {
                const Icon = RESULT_ICON[l.result];
                const who = l.actorEmail ?? (l.actorId ? l.actorId.slice(0, 8) : 'system');
                return (
                  <TR key={l.id}>
                    <TD className="pl-5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <Icon className={`size-4 ${RESULT_TONE[l.result]}`} aria-hidden /> {l.result}
                      </span>
                    </TD>
                    <TD className="font-mono text-xs font-medium">{l.action}</TD>
                    <TD>
                      <span className="flex items-center gap-2 text-xs">
                        <Avatar name={who} size="sm" /> {who}
                      </span>
                    </TD>
                    <TD>{l.targetType ? <Badge className="font-mono">{`${l.targetType}:${l.targetId?.slice(0, 8)}`}</Badge> : '—'}</TD>
                    <TD className="max-w-xs truncate font-mono text-xs text-muted-foreground" title={l.metadata ? JSON.stringify(l.metadata) : undefined}>
                      {l.metadata ? JSON.stringify(l.metadata) : ''}
                    </TD>
                    <TD className="pr-5 text-right text-xs whitespace-nowrap text-muted-foreground" title={formatDateTime(l.createdAt)}>
                      {timeAgo(l.createdAt)}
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
              <Link className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 hover:bg-secondary" href={href({ result, offset: Math.max(offset - PAGE, 0) })}>
                <ChevronLeft className="size-4" aria-hidden /> Өмнөх
              </Link>
            ) : null}
            {offset + PAGE < page.total ? (
              <Link className="inline-flex items-center gap-1 rounded-md border bg-card px-2.5 py-1 hover:bg-secondary" href={href({ result, offset: offset + PAGE })}>
                Дараах <ChevronRight className="size-4" aria-hidden />
              </Link>
            ) : null}
          </div>
        </div>
      </Card>
    </>
  );
}
