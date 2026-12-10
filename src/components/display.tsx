import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

const AVATAR_TONES = [
  'bg-[#F4B400] text-tee-ink',
  'bg-[#4285F4] text-white',
  'bg-[#0F9D38] text-white',
  'bg-[#EA4335] text-white',
  'bg-tee-ink text-white',
];

function initials(name: string) {
  const parts = name.replace(/@.*/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Initials avatar with a stable brand colour per person. */
export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg' | 'xl'; className?: string }) {
  const tone = AVATAR_TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  const sizes = { sm: 'size-7 text-[10px]', md: 'size-9 text-xs', lg: 'size-12 text-sm', xl: 'size-16 text-lg' };
  return (
    <span aria-hidden className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold', tone, sizes[size], className)}>
      {initials(name)}
    </span>
  );
}

export function PersonCell({ name, email, href }: { name: string | null; email: string | null; href?: string }) {
  const label = name ?? email ?? '—';
  const content = (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={label} />
      <span className="min-w-0">
        <span className="block truncate font-medium group-hover:underline">{label}</span>
        {email && name ? <span className="block truncate text-xs text-muted-foreground">{email}</span> : null}
      </span>
    </span>
  );
  return href ? (
    <Link href={href} className="group">
      {content}
    </Link>
  ) : (
    content
  );
}

const TILE_TONES = {
  yellow: 'from-[#F4B400]/15 text-[#a07400]',
  blue: 'from-[#4285F4]/12 text-[#1a5fd0]',
  green: 'from-[#0F9D38]/12 text-[#0b7a2b]',
  red: 'from-[#EA4335]/12 text-[#b3261e]',
};

export function StatTile({
  label,
  value,
  sub,
  icon: Icon,
  tone,
  href,
}: {
  label: string;
  value: number | string;
  sub?: string;
  icon: LucideIcon;
  tone: keyof typeof TILE_TONES;
  href?: string;
}) {
  const body = (
    <div className={cn('card-hover relative overflow-hidden rounded-xl border bg-card bg-gradient-to-br to-transparent to-60% p-5 shadow-sm', TILE_TONES[tone])}>
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <span className="rounded-lg bg-card/80 p-2 shadow-xs">
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-4xl font-bold tracking-tight text-foreground tabular-nums">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-tee-yellow">
      {body}
    </Link>
  ) : (
    body
  );
}

/** Filter pills with counts (links, so filters are shareable URLs). */
export function FilterPills({ items }: { items: { label: string; href: string; count?: number; active: boolean }[] }) {
  return (
    <nav aria-label="Шүүлтүүр" className="flex flex-wrap gap-2">
      {items.map((i) => (
        <Link
          key={i.label}
          href={i.href}
          aria-current={i.active ? 'true' : undefined}
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
            i.active ? 'border-tee-ink bg-tee-ink text-white' : 'bg-card hover:bg-secondary',
          )}
        >
          {i.label}
          {i.count !== undefined ? (
            <span className={cn('rounded-full px-1.5 text-xs tabular-nums', i.active ? 'bg-white/20' : 'bg-secondary text-muted-foreground')}>{i.count}</span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

export function SectionTitle({ icon: Icon, children, action }: { icon?: LucideIcon; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        {Icon ? <Icon className="size-4 text-tee-yellow" aria-hidden /> : null}
        {children}
      </h2>
      {action}
    </div>
  );
}

export function timeAgo(date: Date | string) {
  const d = typeof date === 'string' ? new Date(date) : date;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return 'саяхан';
  if (s < 3600) return `${Math.floor(s / 60)} мин өмнө`;
  if (s < 86400) return `${Math.floor(s / 3600)} цагийн өмнө`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} өдрийн өмнө`;
  return d.toLocaleDateString('mn-MN');
}
