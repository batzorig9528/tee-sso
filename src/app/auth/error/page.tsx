import Link from 'next/link';
import { TeeLogo } from '@/components/brand';
import { buttonVariants, Card } from '@/components/ui';

const MESSAGES: Record<string, string> = {
  expired: 'Нэвтрэх хүсэлтийн хугацаа дууссан байна. Дахин оролдоно уу.',
  denied: 'Нэвтрэлт цуцлагдсан.',
  invalid: 'Нэвтрэх хариу хүчингүй байна (state/nonce/token шалгалт амжилтгүй).',
  suspended: 'Таны бүртгэл түр хаагдсан байна. Админтай холбогдоно уу.',
};

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <main className="hero-glow flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-md overflow-hidden text-center">
        <div className="tee-stripe h-1.5" aria-hidden />
        <div className="grid gap-4 p-8">
          <TeeLogo className="mx-auto" />
          <h1 className="text-xl font-bold">Нэвтэрч чадсангүй</h1>
          <p className="text-sm text-muted-foreground">{MESSAGES[reason ?? ''] ?? 'Тодорхойгүй алдаа гарлаа.'}</p>
          {reason !== 'suspended' ? (
            <Link href="/auth/login" className={buttonVariants()}>
              Дахин нэвтрэх
            </Link>
          ) : null}
        </div>
      </Card>
    </main>
  );
}
