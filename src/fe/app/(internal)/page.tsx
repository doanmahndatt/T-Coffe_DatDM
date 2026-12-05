'use client';

import Link from 'next/link';
import { useSession } from '@/components/session';

/**
 * Home per role. Sprint 2 has the menu (O-02…O-05 for OWNER, read-only S-18 for STAFF);
 * table map, bar and shift screens come in Sprints 3–6.
 */
export default function HomePage() {
  const { me } = useSession();
  const owner = me.account.role === 'OWNER';
  return (
    <section>
      <h1>Xin chào, {me.account.fullName}</h1>
      {owner ? (
        <ul className="cards">
          <li>
            <Link className="card" href="/owner/menu">
              <strong>Thực đơn</strong>
              <span>Danh mục, món, size, giá, ảnh, nhóm tùy chọn, bật tắt còn hàng</span>
            </Link>
          </li>
          <li>
            <Link className="card" href="/owner/accounts">
              <strong>Tài khoản</strong>
              <span>Thêm nhân viên, đặt lại mật khẩu/PIN, vô hiệu tài khoản</span>
            </Link>
          </li>
          <li>
            <Link className="card" href="/owner/audit">
              <strong>Nhật ký thao tác</strong>
              <span>Ai làm gì, lúc nào</span>
            </Link>
          </li>
        </ul>
      ) : (
        <ul className="cards">
          <li>
            <Link className="card" href="/menu">
              <strong>Thực đơn</strong>
              <span>Xem giá và món đang hết hàng để trả lời khách</span>
            </Link>
          </li>
          <li>
            <Link className="card" href="/me">
              <strong>Của tôi</strong>
              <span>Đổi mật khẩu hoặc PIN</span>
            </Link>
          </li>
        </ul>
      )}
    </section>
  );
}
