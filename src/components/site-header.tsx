import Link from 'next/link';
import { LogOut, Settings2, UserRound } from 'lucide-react';
import { TeeLogo } from '@/components/brand';
import { Button, buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';

export function SiteHeader({
  user,
  isAdmin,
}: {
  user: { displayName: string | null; email: string | null } | null;
  isAdmin?: boolean;
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur">
      <div className="tee-stripe h-1" aria-hidden />
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <TeeLogo priority />
        <nav className="flex items-center gap-1 sm:gap-2" aria-label="Үндсэн цэс">
          {user ? (
            <>
              {isAdmin ? (
                <Link href="/admin" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                  <Settings2 aria-hidden /> <span className="hidden sm:inline">Удирдлага</span>
                </Link>
              ) : null}
              <Link href="/account" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
                <UserRound aria-hidden />
                <span className="hidden max-w-40 truncate sm:inline">{user.displayName ?? user.email ?? 'Миний бүртгэл'}</span>
              </Link>
              <form action="/auth/logout" method="post">
                <Button variant="outline" size="sm" type="submit">
                  <LogOut aria-hidden /> <span className="hidden sm:inline">Гарах</span>
                </Button>
              </form>
            </>
          ) : (
            <Link href="/auth/login" className={buttonVariants({ size: 'sm' })}>
              Нэвтрэх
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
