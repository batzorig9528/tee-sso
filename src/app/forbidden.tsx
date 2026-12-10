import Link from 'next/link';
import { ShieldX } from 'lucide-react';
import { buttonVariants } from '@/components/ui';

export default function Forbidden() {
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <ShieldX className="size-12 text-tee-red" aria-hidden />
      <h1 className="text-2xl font-bold">Хандах эрхгүй (403)</h1>
      <p className="max-w-md text-muted-foreground">Энэ хуудсыг үзэх эрх танд олгогдоогүй байна.</p>
      <Link href="/" className={buttonVariants({ variant: 'outline' })}>
        Нүүр хуудас
      </Link>
    </main>
  );
}
