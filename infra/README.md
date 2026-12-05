# Hạ tầng T-Coffee

Hai stack Docker Compose tách biệt (staging và production) dùng chung `infra/compose.yml`, đi vào qua Cloudflare Tunnel, không mở cổng nào. Tham chiếu: SRS v1.3 REQ-NFR-19…21, 38…42; lộ trình ở Review SRS 6.7.

| Giai đoạn | Nơi chạy | Môi trường |
| --- | --- | --- |
| **A.** Sprint 0–6 | Máy dev + Cloudflare named tunnel | Chỉ `staging`, giới hạn 2 CPU / 4 GB (`compose.devhost.yml`) |
| **B.** Sprint 7 | VPS thuê theo tháng (D-01) | `staging` + `production` |
| **C.** Release | Cùng VPS | `production` phục vụ quán |

```text
Internet ── Cloudflare (DNS, TLS) ── Tunnel ──► cloudflared ──► app:3000 ──► db (mạng internal, không ra internet)
                                                                  backup ──► R2 (mã hóa age)
```

## 1. Chuẩn bị Cloudflare (một lần, dùng cho cả hai giai đoạn)

| Việc | Ghi chú |
| --- | --- |
| Tên miền (D-02) | Chuyển nameserver về Cloudflare. **Bắt buộc trước Sprint 4**: Quick Tunnel (`trycloudflare.com`) không hỗ trợ SSE, màn bar cần SSE |
| Cloudflare Tunnel (D-03) | Zero Trust → Networks → Tunnels → tạo tunnel `tcoffee-staging`, public hostname `staging.<domain>` → `http://app:3000`. Tunnel `tcoffee-production` (`<domain>`) tạo ở Sprint 7. Copy token của từng tunnel |
| Cloudflare cache | Cache Rule: **bypass** cho `/api/*` (REQ-NFR-39) |
| R2 | Bucket **riêng tư** `tcoffee-backups`. Tạo API token R2 quyền Object Read & Write cho bucket này |
| R2 ảnh món (Sprint 2) | Bucket **công khai** `tcoffee-staging-public` (production: `tcoffee-production-public`, tạo ở Sprint 7). Settings → Public Development URL → Enable, copy URL `https://pub-….r2.dev` vào `R2_PUBLIC_BASE_URL`. Tạo API token **riêng** quyền Object Read & Write, chỉ áp dụng cho bucket này → `R2_MEDIA_ACCESS_KEY_ID`, `R2_MEDIA_SECRET_ACCESS_KEY`. Thiếu biến nào thì stack báo lỗi ngay khi `up` |
| Khóa mã hóa backup | Trên máy của bạn: `age-keygen -o age-key.txt`. Lấy dòng `public key: age1...` cho `BACKUP_AGE_RECIPIENT` (age ≥ 1.4 tạo khóa hậu lượng tử `age1pq...`, rất dài; image backup dùng age 1.3.2 nên đọc được). Cất `age-key.txt` ở nơi an toàn (password manager + bản in), **không** để trong repo hay trên VPS. Mất khóa = không khôi phục được backup |

## 2. Giai đoạn A — staging trên máy dev (Sprint 0–6)

Yêu cầu: Docker Desktop (hoặc Docker Engine). Máy phải bật thì `staging.<domain>` mới truy cập được; tắt máy thì tunnel ngắt, dữ liệu vẫn nằm trong volume và backup trên R2.

```bash
cp infra/env/stack.env.example infra/env/staging.env   # điền giá trị staging, APP_ENV=staging

docker compose -p tcoffee-staging --env-file infra/env/staging.env \
  -f infra/compose.yml -f infra/compose.devhost.yml up -d --build
```

- `compose.devhost.yml` giới hạn tổng 2 CPU, app 1,5 GB, db 1 GB để mô phỏng VPS 2 vCPU / 4 GB. Số đo hiệu năng ở giai đoạn này chỉ để phát hiện sớm vấn đề; số chính thức đo lại trên VPS ở Sprint 7.
- Stack staging (project `tcoffee-staging`) độc lập với DB dev `pnpm db:up` (project `tcoffee-dev`, cổng 5433), hai bên không dùng chung dữ liệu.
- **Bắt buộc kiểm tra sau mỗi lần `up`:** `curl https://staging.<domain>/api/health` phải trả `"env":"staging"`. Nếu ra `"env":"local"` thì shell đang chạy lệnh có sẵn biến môi trường trùng tên (ví dụ terminal đã nạp `.env` của dev): **Docker Compose ưu tiên biến của shell hơn `--env-file`**, nên stack chạy sai cấu hình và sai cả `AUTH_JWT_SECRET`. Mở terminal mới (hoặc `Remove-Item Env:APP_ENV, Env:AUTH_JWT_SECRET, Env:DATABASE_URL`) rồi chạy lại lệnh `up`.
- Cập nhật: đặt `APP_VERSION=<git sha>` trong `staging.env`, chạy lại lệnh `up -d --build`.

## 3. Giai đoạn B, C — VPS (từ Sprint 7)

| Việc | Ghi chú |
| --- | --- |
| VPS Ubuntu 24.04, 2 vCPU, 4 GB RAM (D-01) | Cài Docker Engine + Compose plugin |
| Firewall | `ufw default deny incoming`, chỉ cho SSH (giới hạn IP của bạn). **Không** mở 80/443 |
| Tunnel production | Tạo tunnel `tcoffee-production`, hostname `<domain>` → `http://app:3000` |
| Chuyển staging | Chạy lại stack staging trên VPS bằng **cùng token** tunnel staging, rồi tắt stack trên máy dev. Dữ liệu staging chuyển sang bằng `restore.sh` (mục 4) nếu cần giữ |

```bash
git clone https://github.com/doanmahndatt/T-Coffe_DatDM.git /opt/tcoffee && cd /opt/tcoffee
cp infra/env/stack.env.example infra/env/staging.env      # điền giá trị staging
cp infra/env/stack.env.example infra/env/production.env   # điền giá trị production (mọi secret KHÁC staging)

docker compose -p tcoffee-staging    --env-file infra/env/staging.env    -f infra/compose.yml up -d --build
docker compose -p tcoffee-production --env-file infra/env/production.env -f infra/compose.yml up -d --build
```

Trên VPS **không** dùng `compose.devhost.yml`.

Cập nhật phiên bản: `git pull`, đặt `APP_VERSION=<git sha>` trong file env, chạy lại lệnh `up -d --build` của stack đó. **Luôn deploy staging trước.**

## 4. Chung cho mọi giai đoạn

Thứ tự khởi động tự động: `db` khỏe → `migrate` chạy xong (exit 0) → `app` → `cloudflared`. Migration lỗi thì `app` không khởi động, bản cũ vẫn chạy.

### Backup và khôi phục

- Container `backup` chạy `pg_dump` mỗi 15 phút, mã hóa bằng `age`, đẩy lên `r2:tcoffee-backups/<staging|production>/15min/`. Bản lúc 23:45 VN được chép thêm vào `daily/`. Tự xóa bản 15 phút sau 48 giờ, bản ngày sau 30 ngày.
- Lỗi 2 lần liên tiếp → POST tới `ALERT_WEBHOOK_URL` (nếu đặt).
- Xem log: `docker compose -p tcoffee-staging -f infra/compose.yml logs backup`.

**Khôi phục / diễn tập hằng quý (REQ-NFR-21)**: chạy trên máy có `age-key.txt`, vào một database **trống**:

```bash
AGE_IDENTITY=./age-key.txt TARGET_URL=postgres://user:pass@host:5432/empty_db R2_BUCKET=tcoffee-backups \
  RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare \
  RCLONE_CONFIG_R2_ACCESS_KEY_ID=... RCLONE_CONFIG_R2_SECRET_ACCESS_KEY=... \
  RCLONE_CONFIG_R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com \
  infra/backup/restore.sh production/15min/<file>.dump.age
```

Ghi biên bản: thời điểm bản backup, thời gian khôi phục (mục tiêu ≤ 2 giờ), số liệu đối chiếu.

### Tài khoản OWNER đầu tiên (REQ-ACC-01)

Tạo bằng lệnh trên máy chạy stack, không có API. Lệnh chỉ chạy khi chưa có OWNER nào đang hoạt động, hỏi họ tên, SĐT, mật khẩu (≥ 8 ký tự) và PIN 4 số (nhập ẩn, mỗi thứ hai lần), ghi audit `ACCOUNT_CREATE` với actor `SYSTEM`. Các tài khoản sau do OWNER thêm ở màn "Tài khoản" (O-08).

```bash
docker compose -p tcoffee-staging --env-file infra/env/staging.env   -f infra/compose.yml -f infra/compose.devhost.yml run --rm -it migrate node src/db/scripts/create-owner.mjs
```

PowerShell (Windows, máy dev): chạy từ thư mục gốc repo, xuống dòng bằng backtick thay cho `\`:

```powershell
docker compose -p tcoffee-staging --env-file infra/env/staging.env `
  -f infra/compose.yml -f infra/compose.devhost.yml `
  run --rm -it migrate node src/db/scripts/create-owner.mjs
```

Cần terminal tương tác (`-it`). Khi gõ mật khẩu và PIN màn hình không hiện ký tự, đó là chủ ý.

Trên VPS bỏ `-f infra/compose.devhost.yml`; production đổi `-p` và `--env-file`.

### Khóa phiên đăng nhập

`AUTH_JWT_SECRET` (≥ 32 ký tự ngẫu nhiên, mỗi stack một giá trị, tạo bằng `openssl rand -base64 48`). Đổi khóa này thì mọi người bị đăng xuất; máy đã tin cậy vẫn đăng nhập PIN được vì khóa thiết bị lưu ở DB.

### Nguyên tắc

- Migration chỉ đi xuôi và phải tương thích ngược (REQ-NFR-34). Cần quay lại thì deploy bản code cũ; dữ liệu hỏng thì khôi phục từ backup.
- Staging dùng tài khoản ngân hàng cá nhân A của PO (D-17), không bao giờ dùng tài khoản quán.
- Không publish port nào trong Compose; trên VPS không mở cổng nào cho ứng dụng.
