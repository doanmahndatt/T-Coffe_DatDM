import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { OfflineBanner } from '@/components/ui';
import './globals.css';

export const metadata: Metadata = {
  title: 'T-Coffee',
  description: 'Gọi món và thanh toán tại bàn',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <OfflineBanner />
        {children}
      </body>
    </html>
  );
}
