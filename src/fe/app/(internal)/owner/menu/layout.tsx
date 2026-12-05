'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { OwnerOnly } from '@/components/app-shell';
import { CATALOG_TABS } from '@/components/catalog-ui';

/** Thực đơn (O-02…O-05): OWNER only; STAFF toggles availability on /availability. */
export default function MenuLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <OwnerOnly>
      <nav className="subtabs" aria-label="Thực đơn">
        {CATALOG_TABS.map((t) => {
          const active = pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`subtab ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      {children}
    </OwnerOnly>
  );
}
