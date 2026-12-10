import type { Metadata } from 'next';
import { Noto_Sans, Noto_Sans_Mono } from 'next/font/google';
import './globals.css';

const notoSans = Noto_Sans({ variable: '--font-noto-sans', subsets: ['latin', 'cyrillic'] });
const notoMono = Noto_Sans_Mono({ variable: '--font-noto-mono', subsets: ['latin', 'cyrillic'] });

export const metadata: Metadata = {
  title: { default: 'TEE Education — Нэгдсэн нэвтрэлт', template: '%s · TEE SSO' },
  description: 'TEE Education экосистемийн нэгдсэн нэвтрэлт, хэрэглэгч, сервисийн удирдлага.',
  icons: { icon: '/brand/tee-mark.svg' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mn" className={`${notoSans.variable} ${notoMono.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
