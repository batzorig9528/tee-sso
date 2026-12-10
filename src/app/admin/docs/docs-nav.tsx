'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText } from 'lucide-react';
import { cn } from '@/lib/utils';

export const DOC_PAGES = [
  { href: '/admin/docs', label: 'Эхлэх (Quick start)' },
  { href: '/admin/docs/oauth', label: 'OAuth 2.0 / OIDC нэвтрэлт' },
  { href: '/admin/docs/api', label: 'API Endpoints' },
  { href: '/admin/docs/security', label: 'Аюулгүй байдал' },
  { href: '/admin/docs/local-dev', label: 'Локал хөгжүүлэлт' },
];

export function DocsNav() {
  const path = usePathname();
  return (
    <nav aria-label="Баримт бичиг" className="grid gap-1">
      {DOC_PAGES.map((p) => {
        const active = path === p.href;
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              active ? 'bg-tee-ink text-white' : 'text-foreground/80 hover:bg-secondary',
            )}
          >
            <FileText className={cn('size-4 shrink-0', active ? 'text-tee-yellow' : 'text-muted-foreground')} aria-hidden />
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
