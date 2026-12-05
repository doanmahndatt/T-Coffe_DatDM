# T-Coffee — Dữ liệu đầu vào theo sprint

Cập nhật: 02/12/2026 · Nguồn: Review SRS v1.2, mục 9.2 và các quyết định vòng 2

**Cách dùng:** chủ quán **chỉ trả lời khi bắt đầu sprint tương ứng**, không trả lời trước. Đầu mỗi sprint, BA/dev mở file này, hỏi đúng các dòng của sprint đó, ghi câu trả lời vào cột "Trả lời" rồi đổi trạng thái. Sprint không có đủ dữ liệu thì không nghiệm thu được.

| # | Sprint | Dữ liệu cần | Vì sao cần | Trả lời | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| D-01 | 7 | Nhà cung cấp VPS (2 vCPU, 4 GB RAM; BA đề xuất BizFly Gói 4, ~264.000đ/tháng gồm VAT) | Staging + production từ Sprint 7. Sprint 0–6 staging chạy trên máy dev (Review 6.7) | | ☐ Chưa hỏi |
| D-02 | 0 | Tên miền; chuyển nameserver về Cloudflare | Cloudflare named tunnel cần quản lý DNS (Q10). **Chậm nhất trước Sprint 4**: Quick Tunnel không hỗ trợ SSE cho màn bar | `t-coffe.io.vn` (thuê 1 năm), nameserver Cloudflare, Active 02/12/2026 | ☑ Đã có |
| D-03 | 0 | Tài khoản Cloudflare (Tunnel + R2) | Đường vào hệ thống và nơi lưu backup 15 phút/lần (S-13) | Tunnel `tcoffee-staging` → `staging.t-coffe.io.vn`; R2: `tcoffee-backups`, `tcoffee-staging-private`, `tcoffee-staging-public` | ☑ Đã có |
| D-04 | 1 | Danh sách người dùng: họ tên, SĐT đăng nhập, role (OWNER/STAFF) | Mỗi người một tài khoản, đăng nhập trên điện thoại riêng (Q11) | Không gửi qua chat, không lưu git (dữ liệu cá nhân). OWNER đầu tiên: PO tự chạy lệnh tạo trên máy; STAFF: OWNER tự tạo trên màn O-08. Staging dùng SĐT của PO + số giả; danh sách thật nhập vào production ở Sprint 7 | ☑ Đã chốt cách làm |
| D-05 | 2 | Thực đơn thật: danh mục, món, size, giá từng size | Catalog | PO tự điền CSV trong `infra/initial-menu/menu-items/` theo menu chủ quán gửi, rồi chạy `pnpm menu:import` (một lần). Sau đó OWNER sửa trên O-02…O-05. **Chỉ ở máy PO**, không commit (repo public). 05/12/2026: đã có CSV 10 nhóm, 54 món (Review 6.10) | ☑ Đã có dữ liệu |
| D-06 | 2 | Topping/tùy chọn và giá; topping nào **dùng chung** cho nhiều món | Nhóm tùy chọn dùng chung (S-17) | Như D-05: `topping.csv` + `gan-topping.csv` trong `infra/initial-menu/menu-items/` | ☑ Đã chốt cách làm |
| D-07 | 2 | Ảnh món (nếu có) | Menu khách | PO chép ảnh vào `infra/initial-menu/pic-items/` (không commit); lệnh nạp tự thu nhỏ, lưu R2 `tcoffee-staging-public`. Sau đó OWNER đổi ảnh trên O-04. 05/12/2026: 49/54 món có ảnh minh họa CC0/public domain | ☑ Đã có dữ liệu |
| D-08 | 3 | Sơ đồ bàn: mã bàn, khu vực, sức chứa | Bàn và QR | | ☐ Chưa hỏi |
| D-09 | 3 | Số "bàn ảo Quầy" cho khách mang về (gợi ý 3–5), mỗi bàn một QR dán tại quầy | Bán mang về (Q7, S-14) | | ☐ Chưa hỏi |
| D-10 | 3 | Lý do hủy, chia **hai nhóm**: trước khi pha / sau khi pha. Lưu ý: v1.0 không có giảm giá hay chiêu đãi, nên nếu chủ quán muốn mời khách thì cần một lý do riêng (ví dụ "Chủ quán mời") để tách khỏi hao hụt | Hủy món (S-07, Q12, X1) | | ☐ Chưa hỏi |
| D-11 | 5 | Tài khoản ngân hàng **riêng cho quán** | Nhận chuyển khoản (Q9) | | ☐ Chưa hỏi |
| D-12 | 5 | Tài khoản SePay, API key **riêng cho production và staging** | Webhook thanh toán (S-04) | | ☐ Chưa hỏi |
| ~~D-13~~ | — | ~~Hạn mức giảm giá của STAFF~~ | Đã bỏ: v1.0 không có giảm giá (X1) | — | ✖ Hủy |
| ~~D-14~~ | — | ~~Danh sách lý do giảm giá~~ | Đã bỏ: v1.0 không có giảm giá (X1) | — | ✖ Hủy |
| D-16 | 4 | Tablet màn bar: chủ quán có duyệt ngân sách không; nếu có thì model cụ thể (đối chiếu đặc tả SRS v1.3 mục 10.6) | Màn bar always-on (X3) | | ☐ Chưa hỏi |
| D-17 | 5 | **Hai tài khoản ngân hàng cá nhân của PO** cho staging: A (nhận, liên kết SePay staging) và B (chuyển). Nếu được, A và B khác ngân hàng; thêm tài khoản Agribank nếu mượn được | Kiểm thử tiền thật tầng L4 mà tiền không mất (`Kế hoạch kiểm thử thanh toán.md`) | | ☐ Chưa hỏi |
| D-18 | UI/UX | **Danh sách màn hình theo từng role** (GUEST, STAFF, OWNER, màn bar) | PO tra cứu các hệ thống tương tự rồi quyết định. Hỏi khi bắt đầu phase UI/UX, trước khi code giao diện của module đầu tiên | | ☐ Chưa hỏi |
| D-15 | 6 | Ngưỡng chênh lệch quỹ khi kết ca (mặc định 20.000đ, so sánh ≥) | Kết ca (REQ-SHF-06) | | ☐ Chưa hỏi |
