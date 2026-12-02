# Review SRS v1.3 — vòng cuối trước Sprint 0

02/12/2026 · Hai lượt review độc lập: một agent đọc SRS từ đầu theo `claude_RoleBA.md` (F1–F19), và BA soát độ phủ quyết định, file rule dev, mức sẵn sàng Sprint 0 (G1–G5). Mọi phát hiện đã đối chiếu nguyên văn trên SRS v1.3.

**Trạng thái: CHỜ PO DUYỆT** — chưa sửa SRS.

## 1. Kết luận

**Sprint 0 bắt đầu được ngay** sau khi chốt G2 (môi trường staging) và có dữ liệu D-01…D-03. Không còn lỗi P0.

Có **3 lỗi P1** đều nằm ở module thanh toán (Sprint 5). Lỗi nặng nhất là F1: khách đã chuyển khoản một phần rồi bỏ về thì bill bị kẹt, kéo theo không kết được ca và hôm sau không mở bán được. Lộ trình sprint (F14) cũng phải sắp lại trước Sprint 3.

| Mức | Số lượng | Chặn |
| --- | :-: | --- |
| P1 | 3 | Sprint 5 |
| P2 | 15 | Phần lớn là sửa chữ; F14 chặn Sprint 3; G2 chặn Sprint 0 |
| P3 | 6 | Không chặn |

## 2. Phát hiện

### 2.1. P1 — Rủi ro tài chính

| ID | Vị trí | Lỗi | Hệ quả | Hướng sửa |
| --- | --- | --- | --- | --- |
| F1 | REQ-PAY-15, §6.4 ↔ REQ-PAY-19 | Hủy bill PARTIALLY_PAID yêu cầu hoàn tiền trước, nhưng hoàn tiền chỉ cho phép trên bill CLOSED, mà bill PARTIALLY_PAID không bao giờ tới được CLOSED | Khách CK một phần rồi bỏ về thì bill kẹt; không kết được ca (REQ-SHF-09); hôm sau không mở được ca (REQ-SHF-10) | Cho OWNER hoàn tiền trên bill PARTIALLY_PAID **chỉ trong thao tác hủy bill**: một thao tác "Hủy bill và trả lại khoản đã nhận", tạo Refund rồi CANCELLED trong cùng transaction |
| F2 | Glossary Gross/Net ↔ REQ-PAY-15 ↔ REQ-RPT-02 | Bill CANCELLED không nằm trong gross, nhưng Refund của nó vẫn bị trừ ở net. Thu theo phương thức vẫn cộng payment của bill đã hủy | Net sales bị trừ hai lần; tổng theo phương thức ≠ gross | Refund của bill CANCELLED **không trừ vào net**. Báo cáo theo phương thức chỉ tính payment của bill PAID/CLOSED; khoản thu rồi trả lại của bill hủy thành dòng riêng "Thu – trả lại do hủy bill" |
| F3 | REQ-PAY-17 (NOT_RECEIVED, CK về ít hơn) ↔ §6.5 ↔ Gross | CK thủ công mà tiền không về hoặc về thiếu thì không có bút toán nào | Mẫu gian lận: thu tiền mặt, ghi "CK thủ công" kèm ảnh giả, bỏ túi tiền mặt; két vẫn khớp blind count, báo cáo không lộ ra | Doanh thu giữ nguyên (món đã bán). Phần không về ghi thành dòng **"Thất thoát CK thủ công"** trong báo cáo ngày, gắn tên người xác nhận, cách xử lý giống VOID_REJECTED. Business date = ngày OWNER đánh dấu |

### 2.2. P2 — Thiếu hoặc mâu thuẫn

| ID | Vị trí | Lỗi | Hướng sửa |
| --- | --- | --- | --- |
| F4 | Glossary + INV-09 ("ngày thực hiện") ↔ REQ-PAY-19 ("ca đang mở") | Hoàn tiền lúc 06:05 khi ca hôm trước còn LOCKED thì ra hai ngày khác nhau | Thống nhất: **theo ca chứa giao dịch** (đúng REQ-PAY-19); sửa glossary và INV-09 |
| F5 | REQ-PAY-13 (RETURNED) ↔ `cash_movements.type` | Trả lại người chuyển nhầm bằng tiền mặt thì không có loại biến động quỹ | RETURNED ghi phương thức. Nếu là tiền mặt thì sinh CashMovement `BANK_RETURN` và thêm vế này vào công thức quỹ |
| F6 | §6.10 ↔ REQ-ORD-13 ↔ REQ-PAY-05 | Hủy món bắt buộc phải hủy bill, sau đó bill mới có **mã CK mới**. Khách đang chuyển theo QR cũ sẽ bị đẩy vào UNMATCHED | **Gắn mã CK theo phiên** (`TCF` + `session.code`). Webhook khớp vào bill đang hiệu lực của phiên; phiên không có bill nhận tiền được thì mới vào UNMATCHED |
| F7 | §6.3 dòng GUEST ↔ REQ-ORD-13 | Khách tự hủy món trong 60 giây sau khi đã gọi thanh toán, khiến bill sai tổng | Khách chỉ tự hủy được khi phiên OPEN (chưa gọi thanh toán) |
| F8 | REQ-ORD-13 ↔ §6.3 | Hủy món khi bill đã **PAID** (chưa đóng) không được quy định | Chặn. Muốn trả lại tiền thì đóng bill rồi hoàn tiền |
| F9 | RBAC ↔ §6.3, REQ-KDS-01/03/04 | OWNER có quyền đổi trạng thái món trong RBAC nhưng không có trong state machine, trong khi **chủ quán đứng pha chế** | Thêm OWNER vào mọi transition và REQ của màn bar |
| F10 | REQ-SHF-07 ↔ §6.7 ↔ REQ-SHF-04 | Đếm tiền xong vẫn thu thêm tiền mặt được (ca LOCKED vẫn nhận tiền), nên chênh lệch sai. Sửa `counted_cash` làm mất số đếm đầu | **Submit số đếm = đóng ca**: chỉ cho submit khi đã thỏa REQ-SHF-09, cùng một transaction. Bỏ quyền sửa số đếm; sai thì OWNER ghi chú (REQ-SHF-11) |
| F11 | REQ-TBL-08 ↔ REQ-TBL-11 ↔ REQ-TBL-05 | Phiên do STAFF mở thì không có thiết bị nào hiện join code. Quét QR vào bàn PENDING hoặc CLEANING thì hành vi không được quy định | Join code hiện trên màn STAFF. Thêm ma trận "quét QR theo trạng thái phiên" (mục 3) |
| F12 | REQ-PAY-07 ↔ §6.8 | Không rõ lưu giao dịch và khớp bill có chung một transaction không. Nếu tách ra mà bước khớp lỗi, SePay gửi lại sẽ bị coi là trùng, tiền mất dấu | Cùng một transaction; lỗi thì rollback và trả 5xx để SePay gửi lại |
| F13 | REQ-PAY-09a | Hai payment thủ công cùng chờ đối soát trên một bill thì không biết gắn giao dịch vào cái nào | Gắn theo thứ tự tạo (FIFO); ưu tiên payment có số tiền bằng đúng giao dịch |
| F14 | §10.4 ↔ REQ-TBL-05, REQ-ORD-06 | Ca làm việc nằm ở Sprint 6, nhưng từ Sprint 3 đã cần có ca để mở phiên và nhận đơn. Nhiều AC được test trước khi tính năng phụ thuộc được làm | Đưa **mở ca + khóa bán** lên Sprint 3; dời AC theo mục 4 |
| G1 | `products.image_url`, `payments.manual_proof_url` | Không quy định nơi lưu file. Ảnh chụp xác nhận CK là **bằng chứng tài chính** nhưng `pg_dump` không sao lưu file | Lưu trên Cloudflare R2: bucket riêng tư cho ảnh xác nhận (link tạm có hạn, chỉ OWNER/STAFF xem), bucket công khai cho ảnh menu |
| G2 | Toàn SRS | Không có môi trường thử nghiệm. Test SePay sandbox và diễn tập khôi phục sẽ đụng dữ liệu thật | **Cùng VPS, hai stack Docker Compose tách biệt**: `staging.{domain}` và `{domain}`, mỗi stack có DB và tunnel hostname riêng. Không tốn thêm tiền |
| G3 | Toàn SRS ↔ `claude_RoleDev.md` Bước 4 | Không có danh sách màn hình theo role. Rule dev yêu cầu có thiết kế giao diện được duyệt trước khi code UI | BA viết phụ lục **10.7 — danh sách màn hình và luồng chính** trước Sprint 2. Không chặn Sprint 0–1 |
| G4 | `claude_RoleDev.md` | Rule dev chưa biết dự án đã có SRS: Bước 1 hỏi lại "web app hay mobile app?"; Bước 3 gợi ý Supabase (mâu thuẫn quyết định PostgreSQL tự host trên VPS) | Thêm mục "Ngữ cảnh dự án T-Coffee" vào rule dev: Bước 1–3 đã xong bằng SRS v1.3, bắt đầu từ Bước 5; không dùng Supabase; 10 INV là luật cứng |

### 2.3. P3 — Sửa chữ

| ID | Lỗi | Hướng sửa |
| --- | --- | --- |
| F15 | §6.1 thiếu transition PAYMENT_REQUESTED → OPEN cho trường hợp hủy bill PARTIALLY_PAID | Thêm dòng (OWNER, kèm F1) |
| F16 | RBAC "STAFF không xem tiền mặt kỳ vọng" ↔ REQ-SHF-07 cho STAFF thấy sau khi submit | Ghi ngoại lệ "chỉ sau khi đã đóng ca" |
| F17 | §6.6 QR COMPLETED khi bill PAID ↔ REQ-PAY-18 khi đóng bill | Chọn: **khi bill PAID** |
| F18 | INV-09 nói Payment có `business_date` nhưng bảng không có cột này; Overpayment không có ngày | Payment suy ra qua `shift_id`; thêm `business_date` cho `overpayments` |
| F19 | REQ-LOG-01 liệt kê thiếu đổi trạng thái món, sinh QR | Đổi thành "mọi thao tác theo INV-06", danh sách chỉ là ví dụ |
| G5 | RoleBA §10 ghi "10 state machine", thực tế §6 có 9 | Sửa thành 9 |

## 3. Ma trận quét QR theo trạng thái phiên (sửa F11)

| Bàn đang… | Khách quét QR thấy gì |
| --- | --- |
| Trống, ca OPEN | Tạo phiên PENDING (REQ-TBL-05) |
| Trống, ca LOCKED hoặc không có ca | "Quán hiện chưa nhận khách" |
| PENDING | Màn hình nhập join code. Join code của phiên PENDING hiện trên máy khách đầu tiên |
| OPEN, PAYMENT_REQUESTED | Nhập join code (REQ-TBL-08) |
| CLEANING | "Bàn đang được dọn, vui lòng chờ hoặc gọi nhân viên". Không tạo phiên |

## 4. Lộ trình sau khi sửa F14

| Sprint | Thay đổi so với SRS v1.3 |
| --- | --- |
| 0 | Thêm: hai stack staging/production (G2), bucket R2 (G1), khởi tạo git, `CLAUDE.md` chứa 10 INV |
| 3 | Thêm: **mở ca, khóa bán (thủ công + 00:00)**. AC-11 dời từ Sprint 2 sang đây; thêm AC-12, AC-26 (phần khóa bán) |
| 4 | Bỏ AC-15 (cần thanh toán) |
| 5 | Thêm AC-15, AC-30 |
| 6 | Kết ca blind count, báo cáo, dashboard. Thêm AC-01, AC-05 và AC-07 (phần báo cáo), AC-25, AC-31 (phần tiền mặt kỳ vọng) |
| 7 | AC-28 (tải 40 đơn/phút) dời từ Sprint 1 sang; Sprint 1 chỉ kiểm rate limit không chặn nhầm |

## 5. Cần PO quyết

Mặc định ★ là khuyến nghị của BA.

| # | Quyết định | Phương án |
| --- | --- | --- |
| V1 | F10 — kết ca | **A★** Submit số đếm = đóng ca, bỏ quyền sửa số đếm · B Giữ quyền OWNER duyệt sửa, thêm trạng thái "đang đếm" khóa thu tiền mặt |
| V2 | F6 — mã chuyển khoản | **A★** Theo phiên bàn · B Giữ theo bill, chấp nhận khoản CK trong lúc hủy bill phải chờ OWNER gán |
| V3 | F3 — CK thủ công không về | **A★** Doanh thu giữ nguyên, ghi dòng "Thất thoát CK thủ công" gắn tên người xác nhận · B Bút toán giảm doanh thu |
| V4 | G2 — staging | **A★** Cùng VPS, hai stack · B Thuê VPS thứ hai |
| V5 | G4 — sửa `claude_RoleDev.md` | **A★** BA thêm mục ngữ cảnh dự án · B PO tự sửa |

Các mục còn lại (F1, F2, F4, F5, F7–F9, F11–F19, G1, G3, G5) là sửa cho nhất quán, BA tự áp dụng khi PO duyệt báo cáo này.

## 6. Phản hồi PO và kết quả áp dụng (02/12/2026)

### 6.1. PO chốt

| Mục | PO trả lời | BA xử lý |
| --- | --- | --- |
| Luồng thanh toán | Khách chọn **Tiền mặt** (STAFF ra bàn thu, thối từ két, két có `opening_cash`) hoặc **Chuyển khoản** (QR tài khoản quán đúng số tiền, tối đa 15 phút, ẩn khi SePay xác nhận, màn bar báo thành công, mã duy nhất) | Viết lại module 5.4 theo luồng này. Mã duy nhất tinh chỉnh thành **mã theo phiên** (không chứa tên khách, ngày giờ) → chờ P-A |
| F1 | QR đúng số tiền xử lý được CK sai số tiền; gộp với luồng thanh toán | Gộp. QR đúng số tiền **giảm mạnh** CK sai, nhưng vẫn giữ xử lý thiếu/thừa làm lưới an toàn (app cho sửa số tiền, khách lưu ảnh QR, hai người cùng quét). Thêm thao tác OWNER "Hủy bill và trả lại khoản đã nhận" (REQ-PAY-15) |
| F2 | Đồng ý | Áp dụng: Refund `CANCEL_RETURN`, báo cáo theo phương thức chỉ tính bill PAID/CLOSED |
| F3 | Luồng thanh toán mới chặn được gian lận | Đúng một phần: CK tự động không giả được. Lỗ hổng còn lại nằm ở **xác nhận CK thủ công** → đề xuất chỉ OWNER làm, kiểm tra trong app ngân hàng của quán (P-B); giữ dòng "Thất thoát CK thủ công" (V3) |
| Staging | Đề xuất kiểm thử kỹ, dùng 2 tài khoản của PO | Viết `Kế hoạch kiểm thử thanh toán.md` (L1–L5); thêm D-17 |
| Danh sách màn hình | Hỏi lại ở phase UI/UX | Thay G3: không viết phụ lục 10.7; thêm D-18 và mục 10.3 |
| Rule AI_Role | Cập nhật theo SRS mới nhất cho mọi file | `claude_RoleDev.md` thêm mục VI; `claude_RoleQA.md` viết lại theo v1.3; `claude_RoleBA.md` mục 10 cập nhật |

### 6.2. Trạng thái các phát hiện

| Trạng thái | Phát hiện |
| --- | --- |
| Đã áp dụng vào SRS | F1, F2, F3 (phần dòng thất thoát), F4, F5, F6, F7, F8, F9, F11, F12, F13, F14, F15, F17, F18, F19, G1, G2, G4, G5 |
| Đổi hướng theo PO | G3 → hỏi ở phase UI/UX (D-18) |
| Chờ PO | F10 (V1), F16 (phụ thuộc V1) |

### 6.3. Câu hỏi mới phát sinh

| # | Câu hỏi | Đề xuất BA |
| --- | --- | --- |
| P-A | Định dạng mã thanh toán | `TCF` + mã bàn 3 ký tự + 4 ký tự ngẫu nhiên, một mã cho cả phiên |
| P-B | Ai xác nhận CK thủ công | **Chỉ OWNER**, kiểm tra trong app ngân hàng của quán. Đây là **thay đổi quyết định đã chốt** ở v1.3 ("STAFF cũng được xác nhận thủ công") nên cần PO đồng ý rõ |
| P-C | Bill đủ tiền có tự đóng không | Có: bỏ nút "Đóng bill", bàn tự sang "đang dọn" |

### 6.4. PO chốt vòng 2 (02/12/2026)

| Mục | PO trả lời | Áp dụng |
| --- | --- | --- |
| P-A | Đồng ý | REQ-PAY-05 |
| P-B | Thêm trạng thái phương thức thanh toán cho mỗi bàn/bill; khách đổi bằng nút "Đổi phương thức"; chủ quán thấy phương thức của từng bàn | REQ-PAY-21, REQ-TBL-10, REQ-RPT-11 (d), AC-37. **Còn mở:** STAFF có được xác nhận CK thủ công không (BA đề xuất chỉ OWNER) |
| P-C | Đồng ý; bàn "đang dọn" thì STAFF dọn ngay và bấm "Đã dọn" | REQ-TBL-10, REQ-TBL-13 |
| V1 | Kết ca thủ công bằng nút "Xác nhận kết ca", **chỉ chủ quán** kiểm tra tiền mặt + CK; STAFF không kết ca, không thấy doanh thu | REQ-SHF-06…10, §6.7, AC-08/09/10/16. F10, F16 đóng. **Phát sinh V1a:** chủ quán vắng buổi sáng khi ca hôm trước chưa kết |
| V4 | Đồng ý | REQ-NFR-42 |

### 6.5. PO chốt vòng 3 (02/12/2026) — đóng toàn bộ quyết định

| Mục | PO trả lời | Áp dụng |
| --- | --- | --- |
| P-B | STAFF **không** đổi được phương thức, chỉ khách đổi bằng "Đổi phương thức". SePay lỗi: STAFF chụp giao dịch CK của khách, đưa OWNER xem, OWNER xác nhận bill trên màn quản trị | RBAC, REQ-PAY-04/06/17/21, REQ-RPT-11 (d), §6.6, AC-37. Ngoại lệ do BA thêm: phiên không có thiết bị khách (bàn Quầy) thì STAFF chọn theo lời khách |
| V1a | Chủ quán luôn có mặt tới cuối ca, loại trừ | Giả định A-04 |

### 6.6. PO bỏ ngoại lệ "phiên không có điện thoại khách" (02/12/2026)

PO: mọi đơn đều gọi qua điện thoại khách, nên STAFF/OWNER không bao giờ chọn phương thức thanh toán. Đã gỡ khỏi RBAC, REQ-PAY-06/21, REQ-RPT-11, §6.6.

**Va chạm với quyết định đã chốt Q7 (bàn ảo Quầy):** REQ-TBL-11 cho STAFF mở phiên Quầy trực tiếp, không QR, và AC-30 mô tả khách mua tại quầy trả tiền mặt không cần điện thoại. Theo nguyên tắc mới, phiên như vậy **không thanh toán được** vì không có ai chọn phương thức. Cần PO chốt lại (mục 10.3 SRS):

| Phương án | Nội dung | Hệ quả |
| --- | --- | --- |
| **A★** | Bàn Quầy có QR dán tại quầy; khách mua mang về cũng quét QR, gọi món và thanh toán trên điện thoại như bàn thường. Bỏ REQ-TBL-11 (STAFF mở phiên trực tiếp) | Một luồng duy nhất cho mọi khách, đúng nguyên tắc PO. Khách mang về phải có điện thoại |
| B | Bỏ hẳn bàn Quầy, khách mang về ngồi tạm một bàn thường | Mất phân biệt tại chỗ / mang về trong báo cáo |

Câu phụ nếu chọn A: phiên Quầy có phải chờ duyệt như bàn thường không (đã chốt "luôn duyệt tay"); BA đề xuất **giữ duyệt tay** để không có ngoại lệ.

### 6.7. PO đổi lộ trình hạ tầng và quy tắc commit (02/12/2026)

PO thấy thuê VPS ngay từ Sprint 0 tốn chi phí khi đang dev, nên mở lại V4/G2 về **thời điểm** thuê VPS (không đổi kiến trúc).

| Giai đoạn | Nơi chạy | Ghi chú |
| --- | --- | --- |
| Sprint 0–6 | Máy dev, stack staging + Cloudflare named tunnel `staging.{domain}` | Docker giới hạn 2 CPU / 4 GB để mô phỏng VPS (`infra/compose.devhost.yml`). Quick Tunnel không hỗ trợ SSE nên cần tên miền (D-02) chậm nhất trước Sprint 4 |
| Sprint 7 | VPS thuê theo tháng (D-01) | Dựng staging + production, load test, diễn tập khôi phục, L5 |
| Release | Cùng VPS | Production |

Quy tắc git: một nhánh `main`, chỉ commit cuối mỗi sprint sau khi cập nhật hết tài liệu liên quan.

Đã áp dụng: SRS 0.6, mục 2 (hạ tầng, triển khai), REQ-NFR-42, 10.4 (Sprint 0, Sprint 7); `Dữ liệu đầu vào theo sprint.md` (D-01, D-02); `Kế hoạch kiểm thử thanh toán.md` mục 2; RoleBA mục 10; RoleDev mục VI; RoleQA Sprint 0 và 7; `CLAUDE.md`; `infra/README.md`.
