'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Re-render the server page while an async operation is running. */
export function AutoRefresh({ everyMs = 2500 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [router, everyMs]);
  return (
    <p className="mb-4 text-xs text-muted-foreground" aria-live="polite">
      Үйлдэл гүйцэтгэгдэж байна… автоматаар шинэчилнэ.
    </p>
  );
}
