'use client';

import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { SessionProvider } from '@/components/session';

/** OWNER and STAFF screens. Guests (Sprint 3) live outside this group and never need an account. */
export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <AppShell>{children}</AppShell>
    </SessionProvider>
  );
}
