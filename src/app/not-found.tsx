import Link from 'next/link';
import { buttonVariants } from '@/components/ui';

export default function NotFound() {
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="text-6xl font-bold text-tee-yellow">404</p>
      <h1 className="text-xl font-semibold">Хуудас олдсонгүй</h1>
      <Link href="/" className={buttonVariants({ variant: 'outline' })}>
        Нүүр хуудас
      </Link>
    </main>
  );
}
