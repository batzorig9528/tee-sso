import { BookOpen } from 'lucide-react';
import { DocsNav } from './docs-nav';

export const metadata = { title: 'API баримт бичиг' };

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-8 xl:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="xl:sticky xl:top-24 xl:self-start">
        <p className="mb-3 flex items-center gap-2 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <BookOpen className="size-4 text-tee-yellow" aria-hidden /> Баримт бичиг
        </p>
        <DocsNav />
      </aside>
      <div className="max-w-4xl min-w-0">{children}</div>
    </div>
  );
}
