import { AlertTriangle, Info, Lightbulb, ShieldAlert } from 'lucide-react';
import { CopyButton } from '@/components/copy-button';
import { cn } from '@/lib/utils';

export type TocItem = { id: string; label: string; children?: TocItem[] };

/** A documentation article: title, lead, table of contents, body. */
export function DocArticle({ title, lead, toc, children }: { title: string; lead: string; toc: TocItem[]; children: React.ReactNode }) {
  return (
    <article className="min-w-0">
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-4 border-l-4 border-tee-yellow pl-4 text-muted-foreground">{lead}</p>
      <nav aria-label="Агуулга" className="mt-8 rounded-xl border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Агуулга</h2>
        <TocList items={toc} />
      </nav>
      <div className="mt-10 grid gap-12">{children}</div>
    </article>
  );
}

function TocList({ items, nested }: { items: TocItem[]; nested?: boolean }) {
  return (
    <ol className={cn('grid gap-1.5 text-sm', nested && 'mt-1.5 ml-5')}>
      {items.map((i) => (
        <li key={i.id}>
          <a href={`#${i.id}`} className="text-[#1a5fd0] hover:underline">
            {i.label}
          </a>
          {i.children ? <TocList items={i.children} nested /> : null}
        </li>
      ))}
    </ol>
  );
}

export function DocSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="group mb-4 border-b pb-2 text-2xl font-semibold tracking-tight">
        {title}
        <a href={`#${id}`} className="ml-2 text-muted-foreground opacity-0 group-hover:opacity-100" aria-label={`${title} холбоос`}>
          #
        </a>
      </h2>
      <div className="grid gap-4 leading-7 [&_p]:text-[15px]">{children}</div>
    </section>
  );
}

export function DocSub({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <div id={id} className="grid scroll-mt-24 gap-3">
      <h3 className="text-lg font-semibold">{title}</h3>
      {children}
    </div>
  );
}

export function Code({ children, title, lang }: { children: string; title?: string; lang?: string }) {
  const code = children.replace(/^\n/, '').replace(/\n\s*$/, '');
  return (
    <div className="overflow-hidden rounded-xl border border-tee-ink/80 bg-tee-ink text-[#e5e7eb] shadow-sm">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs text-white/60">
        <span className="font-medium">{title ?? lang ?? 'code'}</span>
        <CopyButton value={code} className="text-white/70 hover:bg-white/10 hover:text-white" />
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-6">
        <code>{code}</code>
      </pre>
    </div>
  );
}

/** Inline code */
export const C = ({ children }: { children: React.ReactNode }) => (
  <code className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[0.85em] text-tee-ink">{children}</code>
);

export function ParamTable({ head = ['Нэр', 'Төрөл', 'Заавал', 'Тайлбар'], rows }: { head?: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-secondary/60">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={i} className="align-top">
              {r.map((c, j) => (
                <td key={j} className={cn('px-4 py-2.5', j === 0 && 'font-mono text-[13px] font-medium whitespace-nowrap')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const METHOD_TONE: Record<string, string> = {
  GET: 'bg-[#4285F4]/12 text-[#1a5fd0]',
  POST: 'bg-[#0F9D38]/12 text-[#0b7a2b]',
  PUT: 'bg-[#F4B400]/20 text-[#8a6400]',
  PATCH: 'bg-[#F4B400]/20 text-[#8a6400]',
  DELETE: 'bg-[#EA4335]/12 text-[#b3261e]',
};

export function Method({ m }: { m: string }) {
  return <span className={cn('inline-block w-16 rounded-md py-0.5 text-center font-mono text-xs font-bold', METHOD_TONE[m])}>{m}</span>;
}

export function Endpoint({ method, path, auth }: { method: string; path: string; auth: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-4 py-3">
      <Method m={method} />
      <code className="font-mono text-sm font-semibold">{path}</code>
      <span className="ml-auto rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">{auth}</span>
    </div>
  );
}

const CALLOUT = {
  info: { icon: Info, cls: 'border-[#4285F4]/30 bg-[#4285F4]/6', ic: 'text-tee-blue' },
  tip: { icon: Lightbulb, cls: 'border-[#0F9D38]/30 bg-[#0F9D38]/6', ic: 'text-tee-green' },
  warn: { icon: AlertTriangle, cls: 'border-[#F4B400]/40 bg-[#F4B400]/8', ic: 'text-[#a07400]' },
  danger: { icon: ShieldAlert, cls: 'border-[#EA4335]/30 bg-[#EA4335]/6', ic: 'text-tee-red' },
};

export function Callout({ tone = 'info', title, children }: { tone?: keyof typeof CALLOUT; title?: string; children: React.ReactNode }) {
  const { icon: Icon, cls, ic } = CALLOUT[tone];
  return (
    <div className={cn('flex gap-3 rounded-xl border p-4 text-sm leading-6', cls)}>
      <Icon className={cn('mt-0.5 size-5 shrink-0', ic)} aria-hidden />
      <div>
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="text-foreground/80">{children}</div>
      </div>
    </div>
  );
}

/** Labelled value with a copy button (endpoints, IDs). */
export function ValueRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4">
      <span className="w-48 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span>
      <code className="min-w-0 flex-1 truncate font-mono text-[13px]">{value}</code>
      <CopyButton value={value} className="self-start text-muted-foreground hover:bg-secondary sm:self-auto" />
    </div>
  );
}
