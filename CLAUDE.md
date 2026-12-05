# CLAUDE.md — T-Coffee

Đọc file này trước mọi việc trong repo. Quy trình làm việc đầy đủ ở `AI_Role/claude_RoleDev.md` (mục VI), tiêu chí nghiệm thu ở `AI_Role/claude_RoleQA.md`.

## Nguồn sự thật

- **SRS v1.3:** `docs/SRS/Hệ thống quản lý và bán hàng T-Coffee — Thiết kế v1.3.md`. Mọi việc gắn REQ-ID và AC. SRS thiếu hoặc mâu thuẫn thì dừng lại và báo, không tự quyết.
- Màn hình: `docs/UIUX/UIUX_Screen-Checklist.md` (mã S-xx, O-xx, G-xx; checklist nghiệm thu giao diện mục 7).
- Lộ trình sprint: SRS mục 10.4. Dữ liệu chủ quán: `docs/Checklist/Dữ liệu đầu vào theo sprint.md` (chỉ hỏi đầu đúng sprint).
- Thanh toán: mọi thay đổi phải qua `docs/Checklist/Kế hoạch kiểm thử thanh toán.md` trên staging.

## Cấu trúc

| Thư mục | Vai trò |
| --- | --- |
| `src/fe` (`@tcoffee/fe`) | Next.js 15 App Router: màn hình theo role + API route **mỏng** (validate, xác thực, gọi `@tcoffee/be`) |
| `src/be` (`@tcoffee/be`) | `src/domain`: logic thuần (tiền, state machine, khớp giao dịch, công thức quỹ, business date) — không DB, không mạng, nhận `now` làm tham số, **viết test trước**. Sau này: `src/services` (transaction DB), `src/integrations` (SePay, R2), `src/infra` (logger, SSE) |
| `src/db` (`@tcoffee/db`) | Drizzle schema theo SRS mục 8, migration (forward-only, backward-compatible), kết nối |
| `infra/` | Dockerfile, Compose staging/production, backup R2, hướng dẫn chạy staging trên máy dev (Sprint 0–6) và VPS (từ Sprint 7) |

## Lệnh

```bash
pnpm install
pnpm db:up && pnpm db:migrate   # PostgreSQL local ở cổng 5433
pnpm dev                        # http://localhost:3000, /api/health
pnpm db:create-owner            # tạo OWNER đầu tiên (hỏi tên, SĐT, mật khẩu, PIN; chỉ chạy khi chưa có OWNER)
pnpm menu:import --url <url> [--dry-run]   # nạp thực đơn ban đầu từ infra/initial-menu, một lần (xem README trong đó)
pnpm check                      # format + lint + typecheck + test (phải xanh trước khi commit; test tích hợp cần pnpm db:up)
pnpm db:generate                # sau khi sửa schema; commit cả file migration
```

## Luật cứng

- 10 INV dưới đây không bao giờ được vi phạm; code review từ chối PR vi phạm.
- Công nghệ đã chốt: Next.js + PostgreSQL tự host + SSE một process. Không Supabase, Firebase, Vercel, Workers, WebSocket, Redis.
- Không có giảm giá, Web Push, hóa đơn điện tử ở v1.0. Không làm tính năng ngoài SRS.
- Git: một nhánh `main`, **chỉ commit cuối mỗi sprint**, sau khi cập nhật hết tài liệu liên quan và `pnpm check` xanh. Không commit giữa sprint, không tách nhánh theo sprint.
- Không bao giờ commit `.env`, `infra/env/*.env`, khóa `age`, API key.
- Staging không bao giờ dùng tài khoản ngân hàng của quán.

## 4. Quy tắc nghiệp vụ bất biến

10 quy tắc này áp dụng cho **mọi chức năng, mọi phase**. Code review phải từ chối PR vi phạm.

| ID | Quy tắc | Cách implement bắt buộc |
| --- | --- | --- |
| **INV-01** | **Tiền là số nguyên VND.** Không `float`, `double`, `Decimal` ở bất kỳ tầng nào. Nếu có phép chia, làm tròn xuống (floor) đúng một lần tại bước đó | `BIGINT` trong PostgreSQL. TypeScript `number` integer, validate bằng Zod `.int()` |
| **INV-02** | **Snapshot giá khi tạo OrderItem**: `product_name`, `variant_name`, `unit_price`, tên và `price_delta` từng modifier | Cột `*_snapshot`. Không JOIN sang catalog để lấy giá khi hiển thị đơn cũ |
| **INV-03** | **Không xóa, không sửa số tiền dữ liệu giao dịch**: Order, OrderItem, Bill, Payment, PaymentRequest, BankTransaction, Overpayment, Refund, Shift, CashMovement. Sai sót → hủy, hoàn tiền hoặc bút toán bổ sung kèm lý do + actor | Không có endpoint DELETE. Không có UPDATE trên cột tiền của Payment, Refund, CashMovement |
| **INV-04** | **Soft delete cho danh mục**: categories, products, product_variants, option_groups, modifiers, tables, void_reasons dùng `archived_at`. Account dùng `is_active` | Query lọc `archived_at IS NULL`. `is_available` (hết hàng) là cờ riêng, không thay cho archive |
| **INV-05** | **Doanh thu là dữ liệu dẫn xuất**, tính từ Bill, OrderItem, Payment, Refund | Không có bảng hay ô doanh thu sửa tay |
| **INV-06** | **Mọi thao tác chạm tiền hoặc đổi trạng thái ghi audit log**: `actor_type` (ACCOUNT, GUEST_DEVICE, BAR_DEVICE, SYSTEM), `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at`. Chỉ INSERT | Ghi trong cùng transaction với thao tác chính. Không dùng trigger DB |
| **INV-07** | **Idempotency cho webhook ngoài.** Mỗi giao dịch SePay định danh bằng field `id` của SePay, lưu vào `bank_transactions.external_txn_id` UNIQUE | Nhận trùng → trả `{"success": true}`, không xử lý lại |
| **INV-08** | **Idempotency cho mọi request ghi từ client** qua header `Idempotency-Key`. Một cơ chế duy nhất: bảng `idempotency_keys`, khóa theo `(actor_scope, key)`, lưu `endpoint`, `request_hash`, `status`, `response`, TTL 24h | Cùng key, cùng request hash → trả response đã lưu. Cùng key, khác hash → 422. Đang xử lý → 409 |
| **INV-09** | **Business date lấy từ ca**, không từ `now()`. Ca có business date = ngày lịch VN của `opened_at` | Order, Bill, Refund lưu `shift_id` và `business_date`. Payment lưu `shift_id`, business date suy ra từ ca. Overpayment lưu `business_date` của ca đang mở lúc phát sinh, hoặc ngày lịch VN nếu không có ca |
| **INV-10** | **Tiền mặt bán hàng chỉ ghi một nơi**: `payments` với `method = CASH`. `cash_movements` chỉ cho tiền ngoài luồng bán hàng | Không tạo CashMovement khi thu tiền mặt bán hàng |

