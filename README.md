# T-Coffee

Hệ thống gọi món tại bàn qua QR, thanh toán tiền mặt / chuyển khoản (SePay + VietQR) và quản lý doanh thu cho một quán cà phê nhỏ.

- Đặc tả: [`docs/Hệ thống quản lý và bán hàng T-Coffee — Thiết kế v1.3.md`](docs/)
- Quy tắc cho AI agent: [`CLAUDE.md`](CLAUDE.md), [`AI_Role/`](AI_Role/)
- Hạ tầng và vận hành: [`infra/README.md`](infra/README.md)

## Chạy trên máy

Yêu cầu: Node 24, pnpm 11, Docker.

```bash
pnpm install
cp .env.example .env
pnpm db:up && pnpm db:migrate
pnpm dev            # http://localhost:3000/api/health
pnpm check          # format + lint + typecheck + test
```

## Cấu trúc

```text
src/fe   Next.js 15 — giao diện và API route
src/be   nghiệp vụ — domain thuần (có test), service, tích hợp
src/db   Drizzle schema + migration
infra    Docker, Compose staging/production, backup R2
```
