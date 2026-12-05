'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { api } from '@/lib/api';
import { ROLE_LABEL } from '@/lib/types';
import { useSession } from './session';

const OWNER_NAV = [
  { href: '/', label: 'Trang chính' },
  { href: '/owner/menu', label: 'Thực đơn' },
  { href: '/owner/accounts', label: 'Tài khoản' },
  { href: '/owner/audit', label: 'Nhật ký' },
  { href: '/me', label: 'Của tôi' },
];
/** Sprint 2 (Review 6.12): STAFF only reads the menu. Bàn and Thanh toán arrive in Sprints 3–5. */
const STAFF_NAV = [
  { href: '/', label: 'Trang chính' },
  { href: '/menu', label: 'Thực đơn' },
  { href: '/me', label: 'Của tôi' },
];

/** Top bar + role-based navigation. Hiding links is not access control — the API checks RBAC (UI-05). */
export function AppShell({ children }: { children: ReactNode }) {
  const { me } = useSession();
  const pathname = usePathname();
  const nav = me.account.role === 'OWNER' ? OWNER_NAV : STAFF_NAV;
  const logout = async () => {
    await api('/api/auth/logout', { body: {}, noRedirect: true }).catch(() => {});
    window.location.assign('/login');
  };
  return (
    <div className="shell">
      <header className="topbar">
        <div>
          <strong>T-Coffee</strong>
          <span className="who">
            {me.account.fullName} · {ROLE_LABEL[me.account.role]}
          </span>
        </div>
        <button type="button" className="btn btn-link" onClick={() => void logout()}>
          Đăng xuất
        </button>
      </header>
      <nav className="tabs" aria-label="Chức năng">
        {nav.map((n) => {
          const active = n.href === '/' ? pathname === '/' : pathname.startsWith(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`tab ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
            >
              {n.label}
            </Link>
          );
        })}
      </nav>
      <main className="content">{children}</main>
    </div>
  );
}

/** Client-side role gate for OWNER screens; the API refuses STAFF regardless (403). */
export function OwnerOnly({ children }: { children: ReactNode }) {
  const { me } = useSession();
  if (me.account.role !== 'OWNER') {
    return (
      <div className="state state-error" role="alert">
        <p>Màn hình này chỉ dành cho chủ quán.</p>
        <Link className="btn btn-secondary" href="/">
          Về trang chính
        </Link>
      </div>
    );
  }
  return <>{children}</>;
}
