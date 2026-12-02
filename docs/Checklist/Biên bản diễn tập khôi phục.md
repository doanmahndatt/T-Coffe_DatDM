# Biên bản diễn tập khôi phục (REQ-NFR-20, REQ-NFR-21)

Mỗi lần diễn tập ghi thêm một dòng. Mục tiêu: khôi phục ≤ 2 giờ, mất ≤ 15 phút dữ liệu. Tần suất: ít nhất mỗi quý, và mỗi khi đổi hạ tầng.

| Ngày | Môi trường | Bản backup | Đích khôi phục | Thời gian | Đối chiếu | Kết quả | Người làm |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 02/12/2026 | staging (máy dev, Sprint 0) | `staging/15min/20261202T074317Z.dump.age` (bản đầu tiên) | PostgreSQL 17 trống, container tạm, mạng riêng | 7 giây (tải R2 + giải mã age PQ + `pg_restore`) | Số bảng 2 = 2; `settings` 0 = 0 dòng; `__drizzle_migrations` 1 = 1, md5 hash khớp | ✅ Đạt | Dev (Claude), khóa age của PO gắn chỉ-đọc |

Lưu ý: DB Sprint 0 gần như trống nên lần này chỉ chứng minh đường đi (R2 → giải mã → khôi phục). Diễn tập Sprint 7 phải dùng dữ liệu thật kích thước lớn, khôi phục sang VPS trống và đo đủ RTO/RPO.
