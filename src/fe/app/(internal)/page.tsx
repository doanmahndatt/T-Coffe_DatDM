'use client';

import Link from 'next/link';
import { useSession } from '@/components/session';

/** Home per role. Sprint 1 has only account screens; table map, bar and shift screens come in Sprints 3–6. */
export default function HomePage() {
  const { me } = useSession();
  const owner = me.account.role === 'OWNER';
  return (
    <section>
      <h1>Xin chào, {me.account.fullName}</h1>
      {owner ? (
        <ul className="cards">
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
        <div className="state state-empty">
          <p>Sơ đồ bàn và các màn phục vụ sẽ có ở bản cập nhật tới.</p>
          <Link className="btn btn-secondary" href="/me">
            Đổi mật khẩu hoặc PIN
          </Link>
        </div>
      )}
    </section>
  );
}
