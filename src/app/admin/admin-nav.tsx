'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Blocks, BookOpen, Building2, Gauge, ScrollText, ShieldCheck, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

const GROUPS = [
  {
    label: 'Ерөнхий',
    items: [{ href: '/admin', label: 'Хянах самбар', icon: Gauge, perm: 'platform.services.read', exact: true }],
  },
  {
    label: 'Хэрэглэгч ба эрх',
    items: [
      { href: '/admin/users', label: 'Хэрэглэгчийн бүртгэл', icon: Users, perm: 'platform.users.read' },
      { href: '/admin/organizations', label: 'Байгууллагууд', icon: Building2, perm: 'platform.users.read' },
      { href: '/admin/roles', label: 'Хэрэглэгчийн эрх', icon: ShieldCheck, perm: 'platform.roles.manage' },
    ],
  },
  {
    label: 'Платформ',
    items: [
      { href: '/admin/services', label: 'Сервисүүд', icon: Blocks, perm: 'platform.services.read' },
      { href: '/admin/audit', label: 'Аудит', icon: ScrollText, perm: 'platform.audit.read' },
    ],
  },
  {
    label: 'Хөгжүүлэгч',
    items: [{ href: '/admin/docs', label: 'API баримт бичиг', icon: BookOpen, perm: 'platform.services.read' }],
  },
];

export function AdminNav({ permissions, counts }: { permissions: string[]; counts?: Record<string, number> }) {
  const pathname = usePathname();
  const allowed = new Set(permissions);
  return (
    <nav aria-label="Удирдлагын цэс" className="grid gap-5">
      {GROUPS.map((g) => {
        const items = g.items.filter((i) => allowed.has(i.perm));
        if (!items.length) return null;
        return (
          <div key={g.label}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-foreground/45 uppercase">{g.label}</p>
            <div className="grid gap-0.5">
              {items.map(({ href, label, icon: Icon, ...rest }) => {
                const exact = 'exact' in rest && rest.exact;
                const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
                const count = counts?.[href];
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active ? 'bg-tee-yellow text-tee-ink shadow-[0_6px_20px_rgba(244,180,0,0.25)]' : 'text-sidebar-foreground/80 hover:bg-white/8 hover:text-white',
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    <span className="flex-1">{label}</span>
                    {count !== undefined ? (
                      <span className={cn('rounded-full px-2 text-xs tabular-nums', active ? 'bg-tee-ink/10' : 'bg-white/10 text-sidebar-foreground/70')}>{count}</span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
