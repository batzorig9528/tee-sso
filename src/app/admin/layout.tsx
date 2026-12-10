import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowLeft, LogOut } from 'lucide-react';
import { Avatar } from '@/components/display';
import { Badge } from '@/components/ui';
import { requireAdmin } from '@/server/auth/viewer';
import { getDb } from '@/server/db';
import { AdminNav } from './admin-nav';

export const metadata: Metadata = { title: { default: 'Удирдлага', template: '%s · TEE Удирдлага' } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin('/admin');
  const { models } = getDb();
  const [users, orgs, services] = await Promise.all([
    models.User.count(),
    models.Organization.count({ where: { status: 'ACTIVE' } }),
    models.Service.count({ where: { status: ['DRAFT', 'PROVISIONING', 'ACTIVE', 'ERROR', 'DISABLING', 'DISABLED'] } }),
  ]);
  const name = viewer.user.displayName ?? viewer.user.email ?? 'Admin';
  const isPlatformAdmin = viewer.actor.global.has('platform.roles.manage');
  const today = new Intl.DateTimeFormat('mn-MN', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'Asia/Ulaanbaatar' }).format(new Date());

  return (
    <div className="flex min-h-dvh flex-col bg-[#fafaf7] lg:flex-row">
      <div className="shrink-0 bg-sidebar">
      <aside className="flex flex-col gap-6 p-4 text-sidebar-foreground lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:overflow-y-auto">
        <Link href="/admin" className="flex items-center justify-center rounded-xl bg-white px-3 py-2.5 shadow-sm">
          <Image src="/brand/tee-logo.png" alt="TEE Education" width={180} height={70} className="h-10 w-auto" priority />
        </Link>
        <AdminNav
          permissions={[...viewer.actor.global]}
          counts={{ '/admin/users': users, '/admin/organizations': orgs, '/admin/services': services }}
        />
        <div className="mt-auto grid gap-1 border-t border-white/10 pt-4 text-sm">
          <Link href="/" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sidebar-foreground/80 hover:bg-white/8 hover:text-white">
            <ArrowLeft className="size-4" aria-hidden /> Портал руу
          </Link>
          <form action="/auth/logout" method="post">
            <button type="submit" className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-sidebar-foreground/80 hover:bg-white/8 hover:text-white">
              <LogOut className="size-4" aria-hidden /> Гарах
            </button>
          </form>
        </div>
      </aside>
      </div>

      <div className="min-w-0 flex-1">
        <div className="tee-stripe h-1" aria-hidden />
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b bg-card/85 px-4 backdrop-blur sm:px-8">
          <p className="text-sm text-muted-foreground first-letter:uppercase">{today}</p>
          <div className="flex items-center gap-3">
            {isPlatformAdmin ? (
              <Badge tone="ink" className="hidden md:inline-flex">
                Platform admin
              </Badge>
            ) : null}
            <Link href="/account" className="flex items-center gap-3 rounded-full py-1 pr-1 pl-3 hover:bg-secondary">
              <span className="hidden text-right sm:block">
                <span className="block text-sm leading-tight font-semibold">{name}</span>
                <span className="block text-xs leading-tight text-muted-foreground">{viewer.user.email}</span>
              </span>
              <Avatar name={name} />
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-8">{children}</main>
      </div>
    </div>
  );
}
