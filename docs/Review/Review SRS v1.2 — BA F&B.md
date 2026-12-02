# Review SRS T-Coffee v1.2 — góc nhìn BA F&B

02/12/2026 · Review theo `claude_RoleBA.md` (6 pass) · Đối tượng review: `Hệ thống quản lý và bán hàng T-Coffee — Thiết kế v1.2.md`

**Trạng thái: CHỜ PO DUYỆT GIẢI PHÁP** — chưa sửa SRS, chưa đổi bất kỳ quyết định đã chốt nào.

## Giả định khi review

- Chỉ review trên SRS v1.2. Hai tài liệu liên quan (REQ Addendum v1.2, Market Review) không có trong repo nên không đối chiếu được.
- Các chốt ở mục 10 của RoleBA (post-paid, PWA, Next.js + PostgreSQL, SSE một VPS, STAFF được xác nhận thủ công, quy mô ≤100 khách / 40 bàn / 1 trạm) được giữ nguyên. Không đề xuất lại các tính năng chủ quán đã loại.
- Thông tin pháp lý về hóa đơn điện tử lấy từ nguồn thứ cấp (báo, trang tư vấn), **phải đối chiếu văn bản gốc** trước khi chốt.

---

## 1. Kết luận một dòng

**Chưa đủ để dev bắt đầu toàn bộ.** Sprint 0 (hạ tầng) chạy được ngay. Sprint 1 bị chặn bởi R-03 và R-04 (schema audit log và business date). Sprint 3–6 bị chặn bởi 6 mâu thuẫn P0 trong vòng đời Phiên–Hóa đơn–Thanh toán. Ngoài ra có 15 lỗ hổng P1, trong đó 4 lỗ hổng cho phép rút tiền mặt khỏi két mà không bị phát hiện.

| Mức | Số phát hiện | Ý nghĩa |
| --- | :-: | --- |
| P0 — Chặn | 7 | Phải chốt trước khi code module liên quan |
| P1 — Rủi ro tài chính | 15 | Sửa trong SRS v1.3, không đẩy sang phase sau |
| P2 — Thiếu nghiệp vụ | 13 | Phần lớn rẻ, nên đưa vào MVP |
| P3 — Cải thiện | 6 | Dọn tài liệu |

---

## 2. Điểm mạnh — những chỗ tốt hơn mặt bằng

Mục này để hiệu chỉnh thang đánh giá. Tài liệu này **tốt hơn rõ rệt** so với phần lớn spec POS tự xây mà tôi từng review:

1. **Tách đủ 4 tầng Phiên → Đơn → Hóa đơn → Thanh toán**, có `PARTIALLY_PAID` và mixed payment ngay từ MVP. Đa số hệ thống tự xây gộp Bill với Payment và phải đập lại sau 3 tháng.
2. **Bất biến được viết kèm cách implement**, không dừng ở khẩu hiệu: `BIGINT`, snapshot columns, không có endpoint DELETE, audit log ghi trong cùng transaction. RBAC có hẳn một dòng "không ai được xóa", đúng chuẩn chống gian lận.
3. **Đối soát quỹ đúng nghề**: blind count, công thức đủ vế, ngưỡng chênh lệch bắt buộc giải trình, `business_date` tách khỏi ngày lịch, có AC-16 chứng minh "tổng tháng = tổng các ngày".
4. **Thanh toán CK được nghĩ đến case xấu**: thiếu, thừa, sai nội dung, trùng webhook, cổng chết. Quan trọng nhất: **không tự khớp theo số tiền** (REQ-PAY-10). Đây là cái bẫy mà cả vài POS thương mại vẫn mắc.
5. **NFR đo được, phạm vi có kỷ luật**: không Redis, không WebSocket, có ngưỡng số và cách đo, 18 AC dạng Given/When/Then gắn với sprint.

Các vấn đề bên dưới chủ yếu nằm ở **chỗ nối giữa các module**, không phải ở từng module riêng lẻ. Đó cũng là nơi các spec tốt thường hỏng.

---

## 3. Bảng phát hiện (rủi ro)

Cột "Vị trí" trích mục trong SRS v1.2. Mỗi dòng một lỗi.

### 3.1. P0 — Chặn

| ID | Vị trí | Lỗi | Hệ quả nghiệp vụ | Hướng sửa |
| --- | --- | --- | --- | --- |
| R-01 | 8.4 `bills.session_id UNIQUE` ↔ REQ-PAY-18, REQ-PAY-19, 6.1 | Hủy bill thì phiên quay lại OPEN, khách gọi thêm món rồi gọi thanh toán lần nữa. Lúc đó **không tạo được bill thứ hai** vì UNIQUE trên `session_id`. | Bàn bị kẹt giữa giờ cao điểm. Nhân viên không thu được tiền trên hệ thống nên thu ngoài. | S-01 |
| R-02 | 6.1 (PAYMENT_REQUESTED → **PAID** → CLEANING) ↔ REQ-TBL-11 ("bill PAID thì session chuyển **CLEANING**") ↔ REQ-PAY-14 ("**đóng bill** mới chuyển CLEANING") | Ba mô tả khác nhau cho cùng một bước chuyển. Thêm nữa, "đóng bill" không phải một state của Bill (6.4 không có CLOSED) dù bảng có `closed_at`, `closed_by`. | Mỗi dev hiểu một kiểu. Màn sơ đồ bàn và điều kiện kết ca (REQ-SHF-07) cho kết quả khác nhau. | S-01 |
| R-03 | 8.6 `audit_logs.actor_id FK` → `accounts` ↔ REQ-LOG-01 (log "gửi đơn" của GUEST), REQ-ORD-09, AC-14, quy tắc "mỗi thiết bị" ở 5.2 | GUEST không có account. Hành động của System (webhook, tự đóng phiên PENDING) cũng không có account. **Data model không có `device_id`** ở `orders` hay `table_sessions`, nên không biết đơn do thiết bị nào gửi. | AC-14 không implement được. Audit log của Sprint 1 phải đập lại ở Sprint 3. | S-02 |
| R-04 | Glossary "Business date" (theo giờ đồng hồ 06:00→05:59) ↔ REQ-ORD-02 (lấy theo **ca đang mở**) ↔ 8.5 `business_days UNIQUE` ↔ REQ-SHF-08 | **Hai định nghĩa business date.** (a) Nhân viên mở ca 05:30 để kịp bán 06:00: theo đồng hồ thì vẫn là ngày hôm qua, trùng `business_date` đã có nên **không mở được ca**. (b) Quên kết ca: REQ-SHF-08 chỉ chặn mở ca mới, nhưng ca cũ vẫn OPEN nên REQ-ORD-06 vẫn nhận đơn. **Doanh thu sáng hôm sau rơi vào ngày hôm trước.** (c) REQ-SHF-08 bắt "OWNER kết ca cũ", trong khi RBAC 3.2 cho STAFF kết ca. | Quán không mở bán được buổi sáng, hoặc báo cáo ngày sai vĩnh viễn. Nếu chủ quán vắng mặt lúc sáng thì doanh thu bị chặn. | S-03 |
| R-05 | 6.5 `AWAITING → CONFIRMED`: "webhook khớp payment_code **và số tiền**" ↔ REQ-PAY-11 (CK thiếu), REQ-PAY-12 (CK thừa) | Nếu bắt buộc khớp số tiền thì case thiếu/thừa không bao giờ được CONFIRMED. Nếu không bắt buộc thì 6.5 sai. | AC-04 và AC-05 mâu thuẫn với state machine, Sprint 5 không code được. | S-04 |
| R-06 | REQ-PAY-06 (`payment_code = TCF + bill_id`, "sinh mã mới, mã cũ vô hiệu") ↔ REQ-PAY-13, 6.5 `AWAITING → EXPIRED` | (a) Mã cố định theo `bill_id` thì **mã mới và mã cũ giống hệt nhau**, nên "vô hiệu mã cũ" là bất khả thi. (b) Ngân hàng không biết QR đã "hết hạn": khách quét lúc 14 phút, chuyển lúc 16 phút thì tiền vẫn về tài khoản. Payment đã EXPIRED, và 6.5 **không có đường đi từ EXPIRED**. | Tiền đã vào tài khoản nhưng bill vẫn "chưa trả". Nhân viên đòi lần hai, khách bức xúc, hoặc thu tiền mặt lần hai rồi tiền CK nằm treo. | S-04 |
| R-07 | 1.2, 10.1 (HĐĐT xếp Phase 3), 10.3 | Theo NĐ 254/2026 (hiệu lực **01/07/2026**, thay NĐ 70/2025), hộ kinh doanh có doanh thu **trên 1 tỷ/năm** bắt buộc dùng hóa đơn điện tử. Quán 40 bàn chỉ cần khoảng 2,8 triệu/ngày là vượt ngưỡng. **Hiện đã là 12/2026.** | Lên production mà thiếu HĐĐT có thể bị phạt. Nếu phải thêm sau thì `bills` thiếu các trường liên kết hóa đơn. | S-12 + câu hỏi Q3 |

### 3.2. P1 — Rủi ro tài chính

| ID | Vị trí | Lỗi | Hệ quả nghiệp vụ | Hướng sửa |
| --- | --- | --- | --- | --- |
| R-08 | AC-17, REQ-PAY-17 | AC-17 khẳng định "webhook đến trễ thì INV-07 chặn trùng". **Sai.** INV-07 chặn theo `external_txn_id`, mà payment xác nhận thủ công không có `external_txn_id`. Webhook đến trễ sẽ tạo Payment thứ hai, bill bị thừa tiền, sinh CK_OVERPAY, và STAFF được phép chi tiền mặt khỏi két (REQ-PAY-12). | **Đường rút tiền két hoàn chỉnh:** xác nhận thủ công một bill khách đã CK, chờ webhook về, rồi "hoàn CK dư" bằng tiền mặt cho chính mình. Mọi bước đều hợp lệ trên hệ thống. | S-05 |
| R-09 | REQ-PAY-05 (thanh toán TM tạo Payment **và** CashMovement IN) ↔ Glossary ("CashMovement: tiền **ngoài luồng bán hàng**") ↔ REQ-SHF-04 (danh sách loại không có IN) | Tiền mặt bán hàng được ghi ở **hai nơi**. Dev cộng `payments` CASH + `cash_movements` IN vào "Thu TM" thì quỹ kỳ vọng bị nhân đôi. | Kết ca nào cũng "thiếu quỹ" bằng đúng doanh thu TM. Nhân viên mất niềm tin vào hệ thống và bỏ qua cột chênh lệch. | S-06 |
| R-10 | REQ-PAY-05 ↔ 8.4 `payments` (chỉ có `amount`) | Không có chỗ lưu **tiền khách đưa** và **tiền thối**. Nếu `amount` = tiền khách đưa (500k cho bill 85k) thì doanh thu TM bị thổi phồng. Mixed payment, trả TM phần còn thiếu khi khách đưa tờ lớn, cũng không xử lý được. | Quỹ kỳ vọng sai ngay từ đơn đầu tiên. | S-06 |
| R-11 | REQ-SHF-03 (màn ca hiển thị real-time "**tiền mặt kỳ vọng hiện tại**" cho STAFF) ↔ REQ-SHF-05 (blind count) | Nhân viên chỉ cần xem màn ca trước khi bấm kết ca là biết số kỳ vọng. **Blind count bị vô hiệu.** | Mất chỉ số chống thất thoát số 1: nhân viên luôn "đếm" ra đúng số kỳ vọng. | S-06 |
| R-12 | 6.2 (Order chỉ VOID từ PLACED/PREPARING), 6.3 (OrderItem chỉ VOID từ QUEUED/IN_PROGRESS) ↔ ghi chú 6.3 "pha sai thì **hủy món cũ**" ↔ REQ-SHF-07 | Món đã DONE thì không hủy được, nhưng ghi chú lại bảo hủy món pha sai (vốn đã DONE). Nghiêm trọng hơn là **khách bỏ về không trả**: phiên còn món DONE thì không đóng được, nên không kết ca được, nên **không mở được ca hôm sau** (xem chuỗi I-09). | Một khách quỵt 35k làm cả quán không bán được sáng hôm sau, hoặc nhân viên tự bỏ tiền túi trả cho xong. Thất thoát không được ghi nhận ở đâu. | S-07 |
| R-13 | 6.2 (void khi "bill chưa thanh toán") ↔ 8.4 (`bills` lưu cứng `gross/net/paid_amount`) ↔ REQ-PAY-06 (QR mang số tiền), REQ-PAY-04 | Bill OPEN hoặc PARTIALLY_PAID vẫn cho hủy món và giảm giá, nhưng tài liệu không nói bill tính lại lúc nào. QR đang hiển thị trên máy khách vẫn mang số tiền cũ. | Khách CK theo QR cũ: thừa tiền thì nhân viên chi tiền mặt, thiếu thì đòi lại. Nếu đã trả một phần rồi mới hủy món thì `paid > net` và không có luật xử lý. | S-01 |
| R-14 | REQ-PAY-16 ("trừ vào doanh thu thuần của **business date gốc**") ↔ REQ-SHF-09 (ca CLOSED bất biến), REQ-RPT-01, REQ-PRD-10 | Hoàn tiền hôm nay cho bill hôm qua thì báo cáo hôm qua, thậm chí **tháng đã chốt**, tự thay đổi. Trong khi đó tiền mặt lại ra từ két **hôm nay**. Hoàn tiền lúc không có ca mở thì CashMovement không có `shift_id`. Hoàn CK thì không mô tả. | Chủ quán gửi số tháng cho kế toán, tuần sau số tháng đó đổi. Kết quả là một ngày lệch doanh thu, một ngày lệch quỹ, không khớp nhau. | S-08 + Q2 |
| R-15 | REQ-PAY-12, AC-05 ↔ AC-07, REQ-RPT-02 ("chia theo TM và CK") | CK thừa thì Payment ghi 120k, nhưng net sales 100k. Báo cáo cộng theo phương thức ra TM + CK = 120k ≠ net 100k. Ngoài ra không nói CK_OVERPAY chờ có chặn kết ca không, khách đã đi thì sao, và STAFF tự chi không cần duyệt. | Báo cáo tự mâu thuẫn. Kết hợp với R-08 thành đường rút tiền. | S-05 |
| R-16 | REQ-TBL-07 ("nhiều thiết bị quét cùng QR thì **tham gia đúng session đang mở**") | Duyệt phiên chỉ chặn **thiết bị đầu tiên**. Ai đã chụp QR bàn 5 (khách cũ, nhân viên cũ) có thể từ ngoài quán gửi đơn vào bàn 5 khi bàn đang có khách. | Bar pha món không ai gọi, khách bàn 5 cãi bill, nhân viên phải hủy món. Mất nguyên liệu và mất uy tín. | S-09 |
| R-17 | INV-10 / BA-INV-10, 3.3 (PIN chỉ mở khóa phiên **của chính mình**), AC-15 | Quán nhỏ thường chỉ có **một tablet tại quầy** dùng chung 2–3 nhân viên. Đổi người phải logout rồi login bằng SĐT + mật khẩu. Thực tế nhân viên sẽ dùng chung một tài khoản suốt ca. | AC-15 pass trong test nhưng trượt ngoài đời. Mọi audit log đều mang tên một người, không truy được ai thu tiền, ai hủy món. | S-11 |
| R-18 | REQ-PAY-10 ("OWNER xử lý tay"), REQ-PAY-17 | Không đặc tả **hành động xử lý** unmatched: gán vào bill nào, sinh Payment ra sao, thuộc ca nào. Khách sửa nội dung CK hoặc app ngân hàng cắt nội dung là chuyện **hằng ngày**. Giờ cao điểm nhân viên sẽ xác nhận thủ công (dù PAY-17 chỉ dành cho "SePay lỗi"), sau đó OWNER lại gán unmatched vào cùng bill. | Một khoản tiền thành hai Payment, tức trùng doanh thu, kéo theo R-08. | S-04, S-05 |
| R-19 | 6.4, REQ-PAY-07 | Webhook về cho bill đã **CANCELLED** (nhân viên hủy bill đúng lúc khách đang CK) hoặc đã **PAID** (khách CK hai lần, hoặc đã trả tiền mặt) thì không có luật. | Tiền vào tài khoản nhưng không có chỗ ghi, hoặc bị ghi đè lên bill đã đóng. | S-04 |
| R-20 | REQ-PAY-07 | SePay gửi webhook cho **cả tiền ra** (`transferType = out`). Spec không yêu cầu lọc. Nếu tài khoản quán có chuyển đi (trả nhà cung cấp) mà nội dung chứa chuỗi giống `TCF...` thì bị ghi thành tiền vào. | Ghi nhận doanh thu ảo. | S-04 |
| R-21 | REQ-NFR-19 (backup **hằng ngày**) ↔ REQ-NFR-20 (**RPO 15 phút**) | Backup hằng ngày cho RPO tối đa 24 giờ, không phải 15 phút. | VPS hỏng lúc 20:00 thì mất toàn bộ giao dịch trong ngày, **không đối soát được ca**. | S-13 + Q10 |
| R-22 | 1.2 (mang về ngoài phạm vi) | Quán cà phê Việt Nam luôn có khách mua mang về tại quầy. Hệ thống không có cách ghi, nên nhân viên **thu tiền ngoài hệ thống**. | Mọi giao dịch ngoài hệ thống là thất thoát không phát hiện được, và làm số đếm quỹ lệch hằng ngày, khiến ngưỡng chênh lệch mất ý nghĩa. | S-14 + Q7 |

### 3.3. P2 — Thiếu nghiệp vụ

| ID | Vị trí | Lỗi | Hệ quả | Hướng sửa |
| --- | --- | --- | --- | --- |
| R-23 | REQ-PAY-07, REQ-PAY-09, REQ-NFR-16 | Spec yêu cầu HMAC trên header. **SePay mặc định xác thực bằng `Authorization: Apikey <key>`** (HMAC chỉ là khuyến nghị bảo mật), và yêu cầu response JSON `{"success": true}` với HTTP 200/201, nếu không sẽ **retry tối đa 7 lần**. Spec chỉ nói "HTTP 200". SePay khuyến nghị chống trùng bằng field `id`. | Dev code theo spec thì xác thực fail hoặc bị retry dồn dập. Không pass được AC-02 trên sandbox. | S-04 |
| R-24 | REQ-TBL-05, REQ-TBL-06, REQ-TBL-13 | **Mọi lượt quét** đều chờ STAFF duyệt. Lúc 12h, 15 bàn quét cùng lúc trong khi 2 nhân viên đang pha chế. Quá 10 phút thì phiên tự đóng và khách phải quét lại. | Vi phạm ưu tiên số 2: nhân viên bị chặn giữa giờ cao điểm, khách ngồi chờ không gọi được món. | S-09 + Q8 |
| R-25 | REQ-NFR-28, REQ-NFR-29, REQ-KDS-02 | Chưa có yêu cầu cho thực tế thiết bị: trình duyệt **chặn âm thanh tự phát** khi chưa có thao tác chạm; iPad khóa màn hình thì **EventSource bị ngắt**; reverse proxy (nginx/Cloudflare) **buffer SSE**; HTTP/1.1 giới hạn 6 kết nối/domain. | Đơn lên màn bar nhưng không kêu, hoặc tablet tắt màn hình là mất đơn. AC-18 pass trên máy dev, trượt tại quán. | S-16 |
| R-26 | 8.1 `option_groups(product_id FK)` | Nhóm tùy chọn gắn cứng từng sản phẩm. "Topping" dùng cho 30 món nghĩa là nhập 30 lần, và tăng giá trân châu phải sửa 30 chỗ. | Giá topping lệch giữa các món. Chủ quán sửa menu mất cả buổi. | S-17 |
| R-27 | 1.2 (ghép/chuyển bàn ngoài MVP) | Khách đổi chỗ (ra ngoài hút thuốc, ghép nhóm) là chuyện **mỗi ngày** ở quán cà phê. Không có workaround nào trong spec. | Bàn cũ "có khách" mà trống, bàn mới thì khách không gọi được món. | S-18 |
| R-28 | REQ-SHF-07, REQ-TBL-12, 6.1 | Lúc đang làm thủ tục kết ca, khách mới vẫn quét QR tạo phiên PENDING nên kết ca bị chặn lại, thành vòng lặp. Phiên CLEANING cũng chặn kết ca nhưng spec không nói. | Kết ca kéo dài và nhân viên ức chế cuối ngày. | S-15 |
| R-29 | REQ-SHF-04, công thức 5.5 | Thiếu loại **nạp thêm tiền lẻ vào két** (chủ quán mang tiền lẻ tới giữa ngày). MVP 1 ca/ngày nhưng thực tế có thể 2 lượt nhân viên giao nhau **mà không đếm tiền**. | Nạp tiền thì quỹ "thừa" vô cớ. Thiếu quỹ thì không biết thuộc lượt ai. | S-06 + Q6 |
| R-30 | REQ-PAY-17 ("OWNER review danh sách xác nhận thủ công hằng ngày"), REQ-RPT-02 | Không có REQ nào cho **màn hình** danh sách xác nhận thủ công, danh sách hủy món theo lý do/người, danh sách CK thừa/unmatched. | Chủ quán được yêu cầu review nhưng không có chỗ để xem. | S-10 |
| R-31 | REQ-ORD-09 (GUEST tự hủy **món**) ↔ 6.3 (OrderItem VOIDED chỉ STAFF/OWNER) ↔ 6.2 (GUEST hủy **đơn**) | Không rõ khách hủy cấp món hay cấp đơn. Lý do hủy bắt buộc thì khách chọn lý do gì? | Dev tự suy diễn. | S-07 |
| R-32 | REQ-PAY-04, RBAC 3.2 | Chỉ OWNER được giảm giá hoặc chiêu đãi, trong khi OWNER thường **xem từ xa**. Món pha hỏng, khách quen, khách phàn nàn đều cần xử lý tại chỗ. | Nhân viên xoay xở ngoài hệ thống (thu ít tiền hơn mà không ghi). | Q5 |
| R-33 | 6.1 `PAYMENT_REQUESTED → OPEN` (điều kiện "Bill ở OPEN hoặc CANCELLED") | Khách bấm nhầm "gọi thanh toán", hoặc bạn đến sau muốn gọi thêm, trong khi **chưa có bill**: điều kiện không bao phủ trường hợp này. | Bàn bị khóa gọi món. | S-01 |
| R-34 | 10.4 | Không có độ dài sprint nên không kiểm chứng được tính khả thi. Ngoài ra Sprint 0 cần deploy lên domain thật, nhưng 10.3 ghi VPS và domain "cần trước Sprint 1". | Không cam kết được ngày mở bán. | S-19 |
| R-35 | REQ-SHF-06 ("**vượt** ngưỡng", tức >) ↔ AC-09 (−20.000 **bằng** ngưỡng nhưng vẫn bắt nhập lý do, tức ≥) | Lệch ở biên. | Test case fail theo cách dev hiểu. | S-15 |

### 3.4. P3 — Cải thiện

| ID | Vị trí và lỗi | Hướng sửa |
| --- | --- | --- |
| R-36 | 3.1 (OWNER đăng nhập bằng **email**) ↔ 8.6 `accounts`, REQ-ACC-01 (chỉ có `phone`) | Chọn một: đăng nhập bằng SĐT cho cả hai role. |
| R-37 | INV-04 (Modifier soft delete) ↔ 8.1 (`modifiers` không có `is_active`/`archived_at`; `categories` không có archive; `products` có cả `is_active` lẫn `archived_at`) | Thống nhất một cờ `archived_at` cho mọi bảng danh mục, tách khỏi `is_available` (hết hàng). |
| R-38 | INV-08 ↔ 8.3–8.5 | Hai cơ chế idempotency song song (bảng `idempotency_keys` và cột UNIQUE trên từng bảng). Chọn bảng chung làm chuẩn; cột UNIQUE trên `payments.external_txn_id` vẫn giữ cho INV-07. |
| R-39 | 8.3 `orders.confirmed_by`; 6.2; REQ-PRD-06 | `confirmed_by` không gắn với state nào (tàn dư). Hủy hết món trong đơn thì đơn tự VOIDED hay không: chưa nói. Hết hàng chỉ ở cấp sản phẩm, không ở cấp size (hết ly L). |
| R-40 | REQ-PAY-16 ("CashMovement loại **OUT**") ↔ 8.5 enum (`REFUND`) | Đổi thành `REFUND`. |
| R-41 | REQ-PAY-04 ("không vượt **net_amount**") | Vòng lặp định nghĩa, vì net là sau giảm giá. Đổi thành "không vượt `gross_amount`". Nếu cho giảm theo %, ghi rõ floor về đồng. |

---

## 4. Bản đồ tác động chéo giữa các flow

Đây là phần trả lời câu hỏi "các flow có impact nhau ở giai đoạn nào". Từng module riêng lẻ đều ổn. **Rủi ro nằm ở các điểm nối.**

### 4.1. Chuỗi vận hành một ngày và các điểm va chạm

```text
 [Mở ca] ─► [Quét QR / Phiên] ─► [Gọi món] ─► [Bar/KDS] ─► [Gọi TT / Bill] ─► [Thanh toán TM/CK/thủ công] ─► [Đóng bill / Dọn bàn] ─► [Kết ca] ─► [Báo cáo]
    ▲  I-01        I-11, I-14       I-03          I-13           I-02, I-03          I-04 I-05 I-06 I-07 I-12          I-02              I-09 I-10    I-08
    └──────────────────────────────────── I-09: kẹt ở cuối ngày chặn luôn đầu ngày hôm sau ◄───────────────────────────────────────────────────────┘
```

| ID | Giai đoạn A ↔ Giai đoạn B | Kịch bản va chạm | Hậu quả lan truyền | Phát hiện |
| --- | --- | --- | --- | --- |
| I-01 | Mở ca ↔ Business date ↔ Báo cáo | Mở ca trước 06:00, hoặc quên kết ca qua đêm | Không mở được ca, hoặc doanh thu sáng nay rơi vào hôm qua. Báo cáo ngày/tháng sai vĩnh viễn | R-04 |
| I-02 | Phiên ↔ Bill | Hủy bill, phiên quay về OPEN rồi gọi thanh toán lại; bill PAID thì phiên đi đâu | Không tạo được bill mới; sơ đồ bàn và điều kiện kết ca hiểu khác nhau | R-01, R-02, R-33 |
| I-03 | Hủy món / giảm giá ↔ Số tiền bill ↔ Số tiền trên QR | Hủy món sau khi đã hiện QR, hoặc sau khi đã nhận một phần | Khách CK theo số cũ, thừa hoặc thiếu; `paid > net` không có luật | R-13 |
| I-04 | Hủy bill ↔ Webhook đang bay | Nhân viên hủy bill đúng lúc khách bấm chuyển | Tiền về nhưng bill đã CANCELLED, không có chỗ ghi | R-19 |
| I-05 | Hết hạn QR ↔ Ngân hàng | Khách chuyển sau 15 phút | Payment EXPIRED, tiền đã vào tài khoản, nhân viên đòi lần hai | R-06 |
| I-06 | Xác nhận thủ công ↔ Webhook trễ ↔ CK_OVERPAY ↔ Két tiền | **Chuỗi gian lận**: thủ công → webhook về → bill thừa → STAFF "hoàn" tiền mặt | Rút được tiền két, mọi bước đều hợp lệ trên log | R-08, R-15 |
| I-07 | Thanh toán TM ↔ CashMovement ↔ Quỹ kỳ vọng | Tiền mặt ghi hai nơi; tiền khách đưa ≠ tiền áp vào bill | Quỹ kỳ vọng sai, chênh lệch luôn lớn nên nhân viên bỏ qua | R-09, R-10, R-11 |
| I-08 | Hoàn tiền ↔ Ca đã đóng ↔ Báo cáo quá khứ ↔ `product_sales_summary` | Hoàn tiền bill hôm qua | Số ngày hoặc tháng đã chốt thay đổi; két hôm nay lệch; bảng Bán chạy không cập nhật | R-14 |
| I-09 | Món DONE chưa thu ↔ Phiên ↔ Kết ca ↔ Mở ca hôm sau | Khách bỏ về không trả | **Dây chuyền chặn**: không đóng được phiên, không kết được ca, không mở được ca mới, sáng hôm sau không bán được | R-12, R-04 |
| I-10 | Kết ca ↔ Phiên mới | Đang kết ca thì khách quét QR | Kết ca bị chặn lặp lại | R-28 |
| I-11 | QR ↔ Phiên đang mở ↔ Bill | Thiết bị lạ tham gia phiên của bàn khác | Đơn ảo vào bill khách thật, tranh chấp, hủy món | R-16 |
| I-12 | Unmatched ↔ Xác nhận thủ công | Khách CK sai nội dung, nhân viên xác nhận tay, chủ quán sau đó gán unmatched vào cùng bill | Một khoản tiền thành hai Payment | R-18 |
| I-13 | SSE / âm thanh ↔ Màn bar ↔ Khách chờ | Tablet khóa màn hình, trình duyệt chặn âm thanh | Đơn nằm im, khách chờ, gọi nhân viên, bàn tắc | R-25 |
| I-14 | Tài khoản dùng chung ↔ Audit ↔ Đối soát quỹ | Một tablet quầy, một tài khoản | Lệch quỹ không quy được trách nhiệm | R-17 |

### 4.2. Race condition giữa các state machine

Mục 6 đã yêu cầu `SELECT ... FOR UPDATE`. Điều đó đúng nhưng **chưa đủ**: khóa chỉ đảm bảo hai thao tác chạy tuần tự, **không đảm bảo thao tác thứ hai bị từ chối**. Các cặp sau cần luật nghiệp vụ, không chỉ khóa kỹ thuật:

| Cặp chạy song song | Khóa xong vẫn sai vì | Luật cần thêm |
| --- | --- | --- |
| Webhook CK ↔ STAFF xác nhận thủ công cùng bill | Cả hai đều hợp lệ nên bill nhận gấp đôi | S-05: webhook phải tìm payment thủ công chưa đối soát trước khi tạo mới |
| Webhook CK ↔ STAFF hủy bill | Hủy chạy trước thì webhook gặp bill CANCELLED | S-04: tiền về bill không còn nhận được thì vào hàng chờ OWNER |
| STAFF hủy món ↔ Khách đang CK theo QR | Bill giảm nhưng QR đã phát | S-01: bill đã mở thì khóa hủy món, hủy bill trước |
| Tự đóng phiên PENDING (10 phút) ↔ STAFF bấm duyệt | Duyệt phiên đã CLOSED | Kiểm tra state trong transaction, trả lỗi "phiên đã hết hạn" |
| GUEST tự hủy (60 giây) ↔ Bar chuyển IN_PROGRESS | Ổn nếu khóa theo OrderItem | Đã đủ, giữ nguyên |

---

## 5. Giải pháp đề xuất — CHỜ DUYỆT

Mỗi giải pháp đã qua 4 câu hỏi kỷ luật phạm vi (mục 8 RoleBA). Effort tính theo **1 dev + AI agent**, đơn vị ngày công. Phần lớn giải pháp là **sửa đặc tả và schema**, không thêm module mới.

Cột cuối để anh/chị đánh dấu: **✅ Đồng ý · ✏️ Đồng ý có sửa · ❌ Từ chối**.

| ID | Giải quyết | Đề xuất | Phương án thay thế | Effort | Sửa mục SRS | Quyết định |
| --- | --- | --- | --- | :-: | --- | :-: |
| **S-01** | R-01, R-02, R-13, R-33 | **Chuẩn hóa vòng đời Phiên–Bill.** (1) Đổi UNIQUE thành partial index: `bills(session_id) WHERE status <> 'CANCELLED'`. (2) Một nguồn sự thật duy nhất: bill PAID **không** tự chuyển phiên; phiên chỉ sang CLEANING khi STAFF bấm "Đóng bill" (giữ REQ-PAY-14). Bỏ state `PAID` khỏi TableSession; thêm state `CLOSED` vào Bill (PAID → CLOSED). (3) **Bill đã mở thì khóa hủy món và giảm giá.** Muốn sửa thì hủy bill (chỉ được khi chưa nhận tiền), sửa, rồi mở lại. Bill PARTIALLY_PAID thì chỉ OWNER được sửa và net mới phải ≥ đã nhận. (4) Cho phép `PAYMENT_REQUESTED → OPEN` khi chưa có bill. | Tính bill động (không lưu cột tiền), mỗi lần đọc tính lại. Linh hoạt hơn nhưng QR đã phát vẫn lệch, nên không giải được R-13. | 1 | 5.2, 5.4, 6.1, 6.4, 8.4 | ☐ |
| **S-02** | R-03 | **Danh tính actor.** `audit_logs` thêm `actor_type` (ACCOUNT / GUEST_DEVICE / SYSTEM), `actor_id` cho phép NULL, thêm `device_id`. Thiết bị khách sinh UUID lưu localStorage, gắn vào JWT riêng của từng thiết bị. `orders` thêm `device_id`. | Không log hành động của GUEST. Rẻ hơn nhưng mất truy vết đơn ảo (R-16). | 0,5 | 4 INV-06, 5.6, 8.3, 8.6 | ☐ |
| **S-03** | R-04 | **Business date theo giờ mở ca, có giờ cắt cấu hình được.** `business_date = ngày(opened_at theo giờ VN − cutoff)`, cutoff mặc định **04:00** (setting). Mọi đơn lấy business date của ca (giữ REQ-ORD-02). **Quên kết ca:** qua giờ cutoff thì ca cũ ngừng nhận phiên và đơn mới; **STAFF hoặc OWNER** kết ca cũ bằng blind count, rồi mở ca mới. Dashboard OWNER hiện trạng thái "Ca hôm qua chưa kết" (là trạng thái, không phải cảnh báo tự động). | Tự động đóng ca lúc cutoff. **Không khuyến nghị** vì mất bước đếm tiền thực tế. | 1 | 2, 5.5, 6.6, 8.5, AC-16 | ☐ |
| **S-04** | R-05, R-06, R-18, R-19, R-20, R-23 | **Thiết kế lại khớp tiền CK, đơn giản hơn bản hiện tại.** (1) Tách **"Yêu cầu QR"** (chỉ để hiển thị, có `expires_at` cho UI) khỏi **Payment** (tiền thật đã về). Payment CK chỉ được tạo khi webhook về, và ở thẳng trạng thái CONFIRMED, nên bỏ INIT/AWAITING/EXPIRED. (2) Webhook khớp **bill** theo mã, **không bắt khớp số tiền**; thiếu hay thừa xử lý theo PAY-11/12. QR "hết hạn" mà tiền vẫn về thì **vẫn ghi nhận**. (3) Bill đã CANCELLED, PAID hoặc CLOSED thì tiền vào `unmatched_transactions` với lý do cụ thể. (4) Bỏ qua `transferType = out`, chỉ ghi log. (5) Xác thực theo đúng SePay: `Authorization: Apikey`, so sánh constant-time, cộng IP whitelist; response `{"success": true}`; chống trùng bằng `id` của SePay (lưu vào `external_txn_id`). (6) OWNER xử lý unmatched bằng một trong hai hành động: **"Gán vào bill X"** (tạo Payment mang `external_txn_id`, UNIQUE bảo đảm chỉ một lần) hoặc **"Không liên quan quán"**. | Giữ mô hình Payment AWAITING và thêm transition EXPIRED → CONFIRMED. Ít đổi chữ hơn nhưng state machine phức tạp hơn và vẫn hở R-19. | 2,5 | 5.4, 6.5, 7.3, 8.4, AC-02, AC-06 | ☐ |
| **S-05** | R-08, R-15 | **Chặn chuỗi gian lận xác nhận thủ công và CK thừa.** (1) Payment thủ công có `reconcile_status = PENDING_BANK`. Webhook về cho bill có payment thủ công chưa đối soát thì **gắn vào payment đó** (điền `external_txn_id`, chuyển RECONCILED) thay vì tạo payment mới. (2) CK_OVERPAY: STAFF chỉ chi trả khi phiên còn mở (khách còn ở quán). Khách đã đi thì chuyển hàng chờ OWNER. Hạn mức STAFF tự chi do OWNER quyết (Q4). (3) Báo cáo TM/CK dùng **số tiền áp vào bill** (`applied_amount`); phần thừa là một dòng riêng "CK thừa: chờ hoàn / đã hoàn". | Cấm hẳn STAFF chi CK thừa, chỉ OWNER. An toàn nhất nhưng chặn nhân viên khi chủ vắng. | 1,5 | 5.4, 5.5, 8.4, AC-05, AC-07, AC-17 | ☐ |
| **S-06** | R-09, R-10, R-11, R-29 | **Một nguồn cho tiền mặt.** (1) Tiền mặt bán hàng **chỉ** nằm trong `payments` (CASH); `cash_movements` chỉ cho tiền ngoài luồng bán. Bỏ type `IN`, thêm `DEPOSIT` (nạp quỹ). (2) `payments` thêm `tendered_amount`, `change_amount`; `amount` = số áp vào bill. (3) Công thức: `Kỳ vọng = Đầu ca + Σ payment CASH + DEPOSIT − EXPENSE − REFUND(TM) − WITHDRAWAL − CK_OVERPAY(đã chi)`. (4) **STAFF không thấy tiền mặt kỳ vọng và doanh thu TM** trên màn ca; chỉ OWNER thấy. | Giữ CashMovement IN và bỏ cộng từ payments. Được, nhưng mất liên kết giữa tiền mặt và bill. | 0,5 | 2, 5.4, 5.5, 8.4, 8.5, AC-09 | ☐ |
| **S-07** | R-12, R-31, R-39 | **Hủy món đã làm và khách bỏ về.** (1) Cho phép VOID món DONE/SERVED với nhóm lý do riêng ("Pha hỏng", "Khách bỏ về", "Khách trả món"); món này tính vào **hao hụt**, không phải doanh thu. (2) Phiên chỉ còn món đã hủy thì đóng được, nên kết ca không bị chặn. (3) Đơn tự VOIDED khi mọi món đã hủy. (4) GUEST hủy **ở cấp món**, lý do tự gán "Khách tự hủy". Người được hủy món DONE do chủ quán quyết (Q12). | Bắt buộc OWNER duyệt từ xa cho món DONE. Chặt hơn, nhưng chủ vắng thì quán kẹt. | 1 | 5.3, 6.2, 6.3 | ☐ |
| **S-08** | R-14, R-40 | **Hoàn tiền ghi vào ngày thực hiện** (chuẩn Square/Toast/KiotViet): ngày gốc giữ nguyên, ngày hoàn có dòng "Hoàn tiền" trừ vào net. Hoàn TM bắt buộc có ca mở. Hoàn CK chỉ ghi nhận (chủ quán tự chuyển qua app ngân hàng), không sinh CashMovement. Cho phép hoàn **một phần số tiền** (≤ đã nhận); chưa làm hoàn theo từng món. | Giữ "trừ vào ngày gốc" như hiện tại. Khi đó phải chấp nhận báo cáo quá khứ thay đổi và cần thêm khái niệm "khóa sổ tháng". | 1 | 5.4, 5.7, 6.4 | ☐ |
| **S-09** | R-16, R-24 | **Bảo vệ phiên và giảm tải duyệt.** (1) Thiết bị đầu tiên vẫn cần STAFF duyệt (giữ). Trong lúc PENDING, khách **vẫn xem menu và bỏ món vào giỏ**, chỉ chưa gửi được. (2) Thiết bị thứ hai trở đi muốn vào phiên đang mở phải nhập **mã bàn 4 số** hiện trên máy người đầu tiên, không cần nhân viên. (3) Màn sơ đồ bàn hiện số thiết bị trong phiên. | Thêm setting tự duyệt (AUTO) giờ cao điểm. Nhẹ việc cho nhân viên nhưng mở lại rủi ro QR chụp lại; để chủ quán chọn (Q8). | 1 | 5.2, 6.1, AC-14 | ☐ |
| **S-10** | R-30 | **Ba danh sách kiểm soát dạng xem, không phải cảnh báo**, trong báo cáo ngày của OWNER: (a) món hủy theo lý do và người hủy, tách hủy trước khi pha / sau khi pha; (b) payment thủ công và trạng thái đối soát; (c) CK thừa và unmatched. **Lưu ý:** đây không phải "cảnh báo bất thường tự động" hay "theo dõi hiệu suất nhân viên" (hai mục chủ quán đã loại). Không có push, không chấm điểm; chỉ là danh sách để chủ quán thực hiện việc REQ-PAY-17 đã yêu cầu. | Bỏ (a), giữ (b) và (c) vì REQ-PAY-17 đã bắt buộc review. | 1 | 5.7 | ☐ |
| **S-11** | R-17 | **Đổi người nhanh trên thiết bị chung.** Thiết bị quầy giữ đăng nhập. Mỗi thao tác chạm tiền (thu tiền, hủy món, ghi quỹ, kết ca) hiện "Chọn tên + PIN" (2 chạm + 4 số). Audit ghi đúng người. Màn bar không hỏi PIN (giữ như 3.3). | Mỗi nhân viên dùng điện thoại riêng. Không tốn dev nhưng khó ép buộc. | 1,5 | 3.3, 5.6, REQ-NFR-23 | ☐ |
| **S-12** | R-07 | **Chốt HĐĐT trước production và để sẵn móc nối ngay bây giờ.** `bills` thêm `einvoice_status`, `einvoice_no`, `einvoice_provider_ref`, `buyer_tax_info` (tùy chọn). Phần tích hợp nhà cung cấp HĐĐT là quyết định riêng sau khi có ý kiến kế toán (Q3). | Giữ Phase 3. Chỉ hợp lệ nếu doanh thu dưới ngưỡng và có xác nhận của kế toán. | 0,5 (móc nối) · 3–5 (tích hợp) | 1.2, 8.4, 10.1, 10.3 | ☐ |
| **S-13** | R-21 | **Đạt RPO bằng WAL archiving** (pgBackRest hoặc wal-g) đẩy ra lưu trữ ngoài VPS, cộng base backup hằng ngày. Chi phí lưu trữ khoảng vài chục nghìn đồng/tháng. | Nới RPO thành 24 giờ và chấp nhận rủi ro mất một ngày giao dịch. | 1 | 7.4 | ☐ |
| **S-14** | R-22 | **Bán tại quầy và mang về mà không thêm module**: tạo các "bàn ảo" `QUẦY-01..05` (khu vực Quầy). STAFF mở phiên trực tiếp (không cần duyệt), gọi món (REQ-ORD-12), thu tiền ngay. Không làm đóng gói, phí mang về hay giao hàng. | Giữ ngoài phạm vi và chấp nhận thu ngoài hệ thống. | 0,5 | 5.2, 10.1 | ☐ |
| **S-15** | R-28, R-35 | **Chế độ "Đang kết ca"**: bấm bắt đầu kết ca thì chặn tạo phiên mới (khách thấy thông báo như REQ-TBL-05) và cho đóng hàng loạt phiên CLEANING. Thống nhất ngưỡng là **≥** (khớp AC-09). | — | 0,5 | 5.5, 6.6, AC-09 | ☐ |
| **S-16** | R-25 | **NFR và AC cho thiết bị thật tại quán**: SSE heartbeat 15 giây; nginx tắt `proxy_buffering`; HTTP/2; màn bar có nút "Bắt đầu" để mở khóa âm thanh, cộng Screen Wake Lock; hiện chỉ báo "Mất kết nối" rõ ràng. Thêm AC: tablet để yên 30 phút vẫn nhận đơn có âm thanh. | — | 1 | 7.6, 9 | ☐ |
| **S-17** | R-26 | **Nhóm tùy chọn dùng chung**: bảng nối `product_option_groups`. Rẻ nếu làm ngay ở Sprint 2, đắt nếu làm sau khi đã có dữ liệu. | Giữ nguyên, nhập lặp. | 0,5 | 5.1, 8.1 | ☐ |
| **S-18** | R-27 | **Chuyển bàn đơn giản**: chuyển phiên sang bàn **đang trống**, ghi audit. Không làm ghép bàn. | Giữ Phase 2. Ghi rõ SOP tạm: khách đổi chỗ thì vẫn tính trên bàn cũ. | 1 | 5.2, 10.1 | ☐ |
| **S-19** | R-34, R-36 … R-41 | **Dọn tài liệu**: độ dài sprint; VPS cần trước Sprint 0; đăng nhập bằng SĐT; thống nhất cờ archive; một cơ chế idempotency; bỏ `confirmed_by`; enum REFUND; giảm giá ≤ gross. | — | 0,5 | Nhiều mục | ☐ |

**Tổng effort nếu duyệt hết:** khoảng **17 ngày công**. Trong đó S-04 thực ra **giảm** độ phức tạp so với bản hiện tại (bỏ 3 state của Payment), và phần lớn còn lại là sửa schema trước khi có dữ liệu, rẻ hơn nhiều so với sửa sau.

**Nếu cần cắt, thứ tự ưu tiên tối thiểu:** S-01, S-02, S-03, S-04, S-05, S-06, S-07 (giải quyết toàn bộ P0 và các đường thất thoát tiền). Các mục còn lại có thể ghi rõ là nợ.

---

## 6. Câu hỏi chốt cho chủ quán

BA không tự quyết các câu dưới đây (mục 9 RoleBA).

| # | Câu hỏi | Liên quan | Chặn sprint |
| --- | --- | --- | --- |
| Q1 | Giờ mở cửa sớm nhất và đóng cửa muộn nhất thực tế? Có bao giờ bán qua 00:00 không? (để chốt giờ cutoff, mặc định đề xuất 04:00) | R-04, S-03 | **Sprint 1** (schema) |
| Q2 | Hoàn tiền ghi vào ngày thực hiện hay ngày gốc? Có cần hoàn một phần không? | R-14, S-08 | Sprint 5 |
| Q3 | Doanh thu năm dự kiến có vượt 1 tỷ không? Đã hỏi kế toán về HĐĐT theo quy định hiện hành chưa? | R-07, S-12 | **Trước production**, móc nối ở Sprint 5 |
| Q4 | CK thừa: nhân viên được tự chi trả bằng tiền mặt đến mức bao nhiêu? Khách không lấy lại thì tính là tip hay giữ chờ? | R-15, S-05 | Sprint 5 |
| Q5 | Nhân viên có được giảm giá hoặc chiêu đãi trong hạn mức (ví dụ ≤ 1 món/ca, hoặc ≤ 50.000đ) không, hay chỉ chủ quán? | R-32 | Sprint 5 |
| Q6 | Một ngày có mấy lượt nhân viên? Giao ca có đếm tiền không? | R-29 | Sprint 6 |
| Q7 | Quán có bán mang về tại quầy không, khoảng bao nhiêu phần trăm doanh thu? | R-22, S-14 | Sprint 3 |
| Q8 | Duyệt phiên: luôn thủ công, hay cho phép tự duyệt giờ cao điểm (chấp nhận rủi ro QR chụp lại)? | R-24, S-09 | Sprint 3 |
| Q9 | Tài khoản ngân hàng nhận CK có dùng cho việc khác của chủ quán không? (ảnh hưởng số lượng unmatched mỗi ngày) | R-18, R-20 | Sprint 5 |
| Q10 | Chấp nhận mất tối đa bao nhiêu phút dữ liệu khi VPS hỏng? (15 phút cần WAL archiving, 24 giờ thì backup ngày là đủ) | R-21, S-13 | Sprint 0 |
| Q11 | Tại quầy có mấy thiết bị, iPad hay Android? Màn bar và màn thu ngân có chung một máy không? | R-17, R-25 | Sprint 1, Sprint 4 |
| Q12 | Hủy món **đã pha** (pha hỏng, khách bỏ về): nhân viên tự làm kèm lý do, hay phải chờ chủ quán duyệt? | R-12, S-07 | Sprint 3 |

---

## 7. Việc nên làm tiếp

1. **Chủ quán trả lời Q1, Q3, Q10** (chặn Sprint 0–1). Trong lúc chờ, Sprint 0 hạ tầng vẫn chạy được.
2. **PO duyệt bảng giải pháp mục 5.** Sau khi duyệt, BA ra **SRS v1.3**: cập nhật mục 2, 4, 5, 6, 8, 9; sửa AC-05, AC-07, AC-09, AC-17; thêm AC cho R-01, R-06, R-08, R-12, R-19.
3. **Cập nhật mục 10 của `claude_RoleBA.md`** với các quyết định mới, để các lần review và code sau tôn trọng đúng chốt.

---

## Nguồn tham khảo bên ngoài

- SePay — xác thực webhook: <https://developer.sepay.vn/en/sepay-webhooks/xac-thuc>
- SePay — tích hợp webhook (response `success: true`, chống trùng): <https://developer.sepay.vn/en/sepay-webhooks/tich-hop-webhook>
- SePay — retry tối đa 7 lần: <https://developer.sepay.vn/en/sepay-webhooks>
- HĐĐT hộ kinh doanh từ 01/07/2026: <https://doanhnhan.baophapluat.vn/ap-dung-hoa-don-dien-tu-voi-ho-kinh-doanh-tu-ngay-1-7-2026-phan-dinh-ro-truong-hop-bat-buoc-va-mien-tru.html>
- NĐ 70/2025 hết hiệu lực, thay bằng NĐ 254/2026: <https://thuvienphapluat.vn/ma-so-thue/phap-luat-thue/nghi-dinh-702025ndcp-hoa-don-chinh-thuc-het-hieu-luc-tu-0172026-227602.html>

---

## 8. Nhật ký quyết định

| Ngày | Câu hỏi | Quyết định của chủ quán | Hệ quả lên review | Trạng thái |
| --- | --- | --- | --- | --- |
| 02/12/2026 | Q1 | Mở cửa sớm nhất 06:00. Mốc ngày **cố định 00:00**, không cấu hình. Tự động "kết ca" lúc 00:00. | `business_date` = ngày lịch theo giờ VN. R-04(a) tự hết. S-03 rút còn 0,5 ngày. "Tự kết ca" cần chốt cách hiểu (xem Q1-bis). | Thay bằng dòng dưới |
| 02/12/2026 | Q1-bis | **00:00 hệ thống tự "Khóa bán"**; nhân viên đếm tiền và đóng ca. Quán đóng cửa lúc 23:00, khách về hết. | Gộp S-15 vào S-03 (xem S-03 bản sửa ở mục 9). Bàn chưa trả lúc 00:00 được thu nốt vào ca cũ (BA chọn mặc định, vì gần như không xảy ra). | Đã chốt |
| 02/12/2026 | Q3 | Doanh thu dự kiến **< 1 tỷ/năm** (quán nhỏ, vùng quê). | R-07 đóng, HĐĐT ra khỏi phạm vi. **Bỏ S-12** (thêm cột nullable sau này là migration rẻ). Mốc theo dõi: trung bình khoảng 2,74 triệu/ngày. | Đã chốt |
| 02/12/2026 | Q10 | **VPS + Cloudflare Tunnel.** | S-13 sửa: `pg_dump` 15 phút/lần lên Cloudflare R2, giữ RPO 15 phút (BA giả định chủ quán đồng ý gói này). S-16 thêm heartbeat ≤30 giây vì Cloudflare cắt kết nối im lặng. S-04 kiểm tra IP SePay qua `CF-Connecting-IP`; VPS không mở cổng nào ra internet. | Đã chốt |
| 02/12/2026 | Q2 | **A** — hoàn tiền ghi vào ngày thực hiện, cho hoàn một phần số tiền. | S-08 theo phương án chính. | Đã chốt |
| 02/12/2026 | Q4 | **C** — chỉ OWNER xử lý tiền CK thừa. | STAFF không chi tiền thừa, nên **chuỗi gian lận R-08 bị cắt hẳn**. S-05 nhẹ đi. Hệ quả: khách phải chờ chủ quán hoàn (thường bằng CK), nhân viên ghi lại SĐT/STK của khách trên bản ghi tiền thừa. | Đã chốt |
| 02/12/2026 | Q5 | Bỏ "tặng món" vì không cần và không có ý nghĩa. | Cách hiểu cần xác nhận: X1 ở mục 10. | Chờ X1 |
| 02/12/2026 | Q6 | **A** — không chia lượt, chỉ quan tâm doanh thu một ngày làm việc. | Giữ 1 ca/ngày. Không thêm "đếm giao ca". | Đã chốt |
| 02/12/2026 | Q7 | **A** — có bán mang về. | Làm S-14 (bàn ảo Quầy). | Đã chốt |
| 02/12/2026 | Q8 | **A** — luôn duyệt phiên bằng tay. | Làm S-09. | Đã chốt |
| 02/12/2026 | Q9 | **A** — mở tài khoản ngân hàng riêng cho quán. | Thêm D-11 vào danh sách dữ liệu. | Đã chốt |
| 02/12/2026 | Q11 | **C** — OWNER và STAFF đều dùng **điện thoại riêng**; giao diện khác nhau theo role. | Phát sinh R-42 (thông báo khi tắt màn hình) và thay đổi tiền đề của S-11. Xem X3, X4. | Chờ X3, X4 |
| 02/12/2026 | Q12 | **B** — hủy món đã pha phải có OWNER duyệt. | Nguy cơ làm sống lại chuỗi kẹt I-09. Xem X2. | Chờ X2 |
| 02/12/2026 | 17 gói | **Duyệt toàn bộ** S-01…S-19 (trừ S-12 đã bỏ, S-15 đã gộp). | S-05, S-07, S-11, S-16 điều chỉnh theo Q4, Q11, Q12. | Đã chốt |
| 02/12/2026 | Dữ liệu | Trả lời theo từng sprint, không trả lời sớm. | Danh sách tách thành file `docs/Checklist/Dữ liệu đầu vào theo sprint.md`. | Đã chốt |
| 02/12/2026 | X1 | **Bỏ hẳn giảm giá với mọi role**; giảm giá cho khách thân thiết làm ở v2.0. | SRS v1.3: REQ-PAY-08 thành "không có giảm giá", bill chỉ còn `total_amount`, net sales = gross − hoàn tiền. D-13, D-14 hủy. | Đã chốt |
| 02/12/2026 | X2 | Đồng ý "hủy tạm, OWNER duyệt sau". | REQ-ORD-10, REQ-ORD-11, OrderItem thêm VOID_PENDING / VOID_REJECTED. | Đã chốt |
| 02/12/2026 | X3 | Dùng **màn bar cố định**; ngân sách thiết bị chờ chủ quán duyệt. | Không làm Web Push. Mọi trình duyệt kích hoạt được làm màn bar, nên ngân sách không chặn code. S-16 về lại 1 ngày công. | Chờ ngân sách (trước Sprint 4). PO sẽ đề xuất tablet tầm trung, yêu cầu always-on display; đặc tả ở SRS v1.3 mục 10.6 |
| 02/12/2026 | X4 | Đồng ý thu hồi đăng nhập thay cho S-11. | REQ-ACC-03, `token_version`. | Đã chốt |
| 02/12/2026 | SRS | **Đã phát hành SRS v1.3**: `docs/SRS/Hệ thống quản lý và bán hàng T-Coffee — Thiết kế v1.3.md`. | Review này đóng lại; mọi thay đổi sau đi vào SRS. | Đã chốt |

---

## 9. Phiếu duyệt vòng 2 — toàn bộ phần còn lại

Trả lời theo dạng: `Q2: A · Q4: B · … · S-01 ✅ · S-05 ✏️ (ghi chú) · S-18 ❌`. Không ghi gì thì BA hiểu là **đồng ý phương án khuyến nghị (★)**.

### 9.1. Câu hỏi còn lại cho chủ quán

| # | Câu hỏi | Phương án | Chặn |
| --- | --- | --- | --- |
| Q2 | Hoàn tiền ghi vào ngày nào? | **A★** Ngày thực hiện hoàn, ngày gốc giữ nguyên; cho hoàn một phần số tiền · **B** Ngày gốc (báo cáo quá khứ sẽ thay đổi) · **C** Như A nhưng chỉ hoàn toàn bộ bill | S-08 · Sprint 5 |
| Q4 | Khách CK thừa: ai trả lại tiền mặt? | **A** STAFF chi, không giới hạn · **B★** STAFF chi ≤ 50.000đ khi khách còn ở quán, vượt mức hoặc khách đã về thì chờ OWNER · **C** Chỉ OWNER. Khách không lấy lại: để trong hàng chờ OWNER, **không** tính doanh thu, MVP không có khái niệm tip | S-05 · Sprint 5 |
| Q5 | Nhân viên có được giảm giá / chiêu đãi? | **A** Chỉ OWNER (giữ SRS) · **B★** STAFF được giảm hoặc tặng ≤ 1 món hay ≤ 30.000đ mỗi bill, bắt buộc lý do, hiện trong danh sách S-10 · **C** STAFF tự do kèm lý do | R-32 · Sprint 5 |
| Q6 | Một ngày có mấy lượt nhân viên? | **A** Một lượt / cùng làm cả ngày: giữ 1 ca, không làm gì thêm · **B** Hai lượt có giao ca: thêm "đếm giao ca" (ghi số đếm giữa ngày, không đóng ca, +0,5 ngày công) · **C** Hai lượt, chấp nhận không quy được trách nhiệm khi thiếu quỹ | S-06 · Sprint 6 |
| Q7 | Có bán mang về tại quầy? | **A★** Có: làm S-14 (bàn ảo "Quầy", 0,5 ngày) · **B** Không bán | S-14 · Sprint 3 |
| Q8 | Duyệt phiên khi khách quét QR? | **A★** Luôn duyệt tay, kèm S-09 (khách xem menu và bỏ giỏ trong lúc chờ; thiết bị thứ hai vào bằng mã bàn 4 số) · **B** Tự duyệt, chấp nhận rủi ro người ngoài gọi món bằng QR đã chụp | S-09 · Sprint 3 |
| Q9 | Tài khoản ngân hàng nhận CK có dùng việc khác? | **A★** Mở tài khoản riêng cho quán (đa số ngân hàng miễn phí), hàng chờ unmatched gần như rỗng · **B** Dùng chung tài khoản cá nhân: mọi khoản tiền vào cá nhân đều nằm trong hàng chờ, chủ quán bấm "Không liên quan quán" từng khoản | S-04 · Sprint 5 |
| Q11 | Thiết bị tại quầy? | **A** 1 tablet dùng chung cho thu ngân và bar · **B** 2 máy: 1 màn bar, 1 thu ngân · **C** Nhân viên dùng điện thoại riêng. Nếu chưa mua máy cho màn bar, BA khuyến nghị **tablet Android** (ít bị trình duyệt chặn âm thanh hơn iPad) | S-11, S-16 · Sprint 1, Sprint 4 |
| Q12 | Hủy món **đã pha** (pha hỏng, khách bỏ về)? | **A★** STAFF tự hủy, bắt buộc lý do, món tính vào hao hụt và hiện trong danh sách S-10 · **B** Phải chờ OWNER duyệt từ xa (chủ vắng thì quán kẹt) | S-07 · Sprint 3 |

### 9.2. Dữ liệu vận hành cần chủ quán cung cấp

Đây không phải quyết định, chỉ là dữ liệu đầu vào. Thiếu thì sprint tương ứng không nghiệm thu được.

| Dữ liệu | Cần trước |
| --- | --- |
| Nhà cung cấp VPS và domain; domain phải trỏ nameserver về Cloudflare | Sprint 0 |
| Thực đơn thật: danh mục, món, size, topping, giá. Topping nào dùng chung cho nhiều món (phục vụ S-17) | Sprint 2 |
| Sơ đồ bàn thật: số bàn, khu vực, sức chứa | Sprint 3 |
| Danh sách lý do hủy, **chia hai nhóm**: hủy trước khi pha / hủy sau khi pha (S-07) | Sprint 3 |
| Tài khoản SePay và thông tin sandbox | Sprint 5 |
| Ngưỡng chênh lệch quỹ (mặc định 20.000đ, so sánh ≥) | Sprint 6 |

### 9.3. Giải pháp chờ duyệt — bản đã cập nhật theo quyết định vòng 1

| ID | Tóm tắt | Phụ thuộc | Effort | Khuyến nghị | Duyệt |
| --- | --- | --- | :-: | --- | :-: |
| S-01 | Vòng đời Phiên–Bill: cho tạo bill mới sau khi hủy; phiên chỉ sang CLEANING khi STAFF đóng bill; bill đã mở thì khóa hủy món/giảm giá | — | 1 | Bắt buộc (P0) | ☐ |
| S-02 | Audit log ghi được khách (theo thiết bị) và hệ thống, không chỉ tài khoản | — | 0,5 | Bắt buộc (P0) | ☐ |
| S-03 *(sửa)* | Business date = ngày lịch VN, mốc 00:00 cố định. Shift thêm state **LOCKED** (khóa bán): do hệ thống chuyển lúc 00:00, **hoặc** do STAFF bấm "Bắt đầu kết ca". Khi LOCKED: chặn phiên và đơn mới, vẫn thu tiền bàn đang mở, đóng hàng loạt bàn đang dọn, sau đó blind count rồi CLOSED. Quên đếm thì nhân viên sáng hôm sau đếm xong mới mở được ca mới. Kiểm tra ngày theo từng request, không chỉ dựa vào cron. Đã gộp S-15. | Q1 ✔ | 1 | Bắt buộc (P0) | ☐ |
| S-04 | Khớp tiền CK: tách "Yêu cầu QR" khỏi Payment; khớp theo bill không theo số tiền; tiền về bill đã hủy/đóng thì vào hàng chờ; bỏ qua tiền ra; xác thực đúng chuẩn SePay; IP qua `CF-Connecting-IP` | Q9, Q10 ✔ | 2,5 | Bắt buộc (P0) | ☐ |
| S-05 | Chặn chuỗi gian lận xác nhận thủ công → webhook trễ → chi tiền thừa | Q4 | 1,5 | Bắt buộc (P1) | ☐ |
| S-06 | Tiền mặt chỉ ghi một nơi; lưu tiền khách đưa / tiền thối; STAFF không thấy quỹ kỳ vọng; thêm loại nạp quỹ | Q6 | 0,5 | Bắt buộc (P1) | ☐ |
| S-07 | Cho hủy món đã pha có lý do (hao hụt); khách bỏ về không làm kẹt kết ca | Q12 | 1 | Bắt buộc (P1) | ☐ |
| S-08 | Quy tắc hoàn tiền | Q2 | 1 | Bắt buộc (P1) | ☐ |
| S-09 | Duyệt phiên nhẹ hơn + mã bàn 4 số cho thiết bị thứ hai | Q8 | 1 | Nên làm | ☐ |
| S-10 | 3 danh sách để chủ quán tự xem: món hủy, xác nhận thủ công, CK thừa/unmatched | — | 1 | Nên làm | ☐ |
| S-11 | Chọn tên + PIN cho mỗi thao tác chạm tiền trên máy dùng chung | Q11 | 1,5 | Bắt buộc nếu Q11 = A hoặc B | ☐ |
| ~~S-12~~ | ~~Móc nối hóa đơn điện tử~~ | Q3 ✔ | — | **Đã bỏ** | — |
| S-13 *(sửa)* | `pg_dump` 15 phút/lần lên Cloudflare R2 + backup ngày giữ 30 bản; diễn tập khôi phục mỗi quý | Q10 ✔ | 0,5 | Bắt buộc (P1) | ☐ |
| S-14 | Bàn ảo "Quầy" cho mang về | Q7 | 0,5 | Nên làm | ☐ |
| ~~S-15~~ | ~~Chế độ đang kết ca~~ | — | — | **Đã gộp vào S-03** | — |
| S-16 *(sửa)* | Màn bar chạy ổn trên tablet thật: heartbeat 15 giây (dưới giới hạn của Cloudflare), nút "Bắt đầu" mở khóa âm thanh, giữ màn hình sáng, báo mất kết nối | Q10 ✔, Q11 | 1 | Bắt buộc (vận hành) | ☐ |
| S-17 | Nhóm topping dùng chung nhiều món | — | 0,5 | Nên làm, rẻ nếu làm ngay Sprint 2 | ☐ |
| S-18 | Chuyển phiên sang bàn trống | — | 1 | Nên làm | ☐ |
| S-19 | Dọn các lỗi tài liệu P3 + ghi độ dài sprint | — | 0,5 | Bắt buộc (rẻ) | ☐ |

**Tổng effort:** khoảng **16,5 ngày công** (cộng 0,5 nếu Q6 = B). Nếu chỉ làm nhóm "Bắt buộc": khoảng **13 ngày công**.

---

## 10. Vòng 3 — 4 điểm cần xác nhận trước khi viết SRS v1.3

Các điểm này phát sinh từ chính quyết định vòng 2. Không ghi gì thì BA hiểu là đồng ý phương án ★.

| # | Phát sinh từ | Vấn đề | Phương án |
| --- | --- | --- | --- |
| X1 | Q5 | "Bỏ tặng món" có hai cách hiểu: chỉ bỏ tặng món, hay bỏ luôn quyền giảm giá của STAFF. | **A★** STAFF được giảm giá **theo số tiền** ≤ hạn mức mỗi hóa đơn (D-13), bắt buộc lý do; không có tặng món; OWNER giữ quyền giảm không giới hạn, kể cả hóa đơn 0đ · **B** STAFF không được giảm gì, chỉ OWNER (giữ SRS v1.2) · **C** Như A nhưng bỏ luôn hóa đơn 0đ của OWNER |
| X2 | Q12 | Nếu món đã pha **vẫn tính tiền cho tới khi OWNER duyệt hủy**: (a) khách phải trả cả món pha hỏng lẫn món pha lại; (b) khách bỏ về thì phiên không đóng được, kéo theo khóa bán/kết ca kẹt khi chủ quán chưa phản hồi. Đây chính là chuỗi kẹt I-09. | **A★ "Hủy tạm, OWNER duyệt sau":** STAFF bấm hủy kèm lý do thì món **rời khỏi hóa đơn ngay** và chuyển trạng thái *Chờ duyệt*. Phiên và ca đóng bình thường. OWNER duyệt hoặc từ chối trên điện thoại sau đó. Từ chối thì ghi nhận "thất thoát không chấp nhận lý do" kèm tên nhân viên. Doanh thu không đổi (vì khách không trả). Chủ quán vẫn là người quyết định cuối · **B** Chặn cứng: món tính tiền cho tới khi OWNER duyệt; chấp nhận hai rủi ro (a) và (b) |
| X3 | Q11 → **R-42 (P1 vận hành, mới)** | Khi điện thoại khóa màn hình hoặc nhân viên chuyển sang app khác, **trình duyệt ngắt kết nối real-time (SSE)**. Kết quả: không có chuông khi có đơn mới, khách gọi nhân viên, gọi thanh toán hay phiên chờ duyệt. Nhân viên không thể cầm điện thoại mở app suốt ca. | **A★ Web Push cho STAFF/OWNER:** cài app ra màn hình chính (PWA); thông báo đến cả khi khóa máy. iPhone cần iOS 16.4 trở lên. Dùng chuẩn Web Push, không cần Redis hay dịch vụ trả phí. +1,5 ngày công · **B** Một thiết bị cố định đặt ở quầy pha chế làm màn bar (máy cũ cũng được); điện thoại riêng chỉ để thu tiền · **C** Chấp nhận, nhân viên tự giữ app mở |
| X4 | Q11 → S-11 | S-11 (chọn tên + PIN trên máy dùng chung) không còn cần, vì mỗi người đã có máy và tài khoản riêng. Rủi ro mới: nhân viên nghỉ việc vẫn giữ phiên đăng nhập trên điện thoại riêng tới 8 giờ. | **A★** Đổi S-11 thành: OWNER vô hiệu tài khoản thì **đăng xuất ngay** trên mọi máy (kiểm tra trạng thái tài khoản ở mỗi request); giữ khóa PIN sau 15 phút không thao tác. 0,5 ngày công thay vì 1,5 · **B** Giữ S-11 như cũ |

### Phát hiện mới không cần quyết định (BA tự xử lý trong v1.3)

| ID | Mức | Vị trí | Lỗi | Hướng sửa |
| --- | --- | --- | --- | --- |
| R-43 | P1 vận hành | REQ-NFR-15 ("60 request/phút trên mỗi session token **hoặc IP**") | Toàn bộ khách và nhân viên dùng Wi-Fi quán đi ra internet bằng **cùng một IP công cộng**. Giới hạn theo IP sẽ chặn cả quán giờ cao điểm (100 khách × vài request/phút). Đi qua Cloudflare vẫn vậy. | **S-20:** giới hạn theo session token hoặc thiết bị; theo IP chỉ áp cho đăng nhập (ngưỡng nới) và webhook. 0,5 ngày công |
| — | Ghi nhận | Q4 = C | Tiền CK thừa luôn do OWNER hoàn. Nhân viên nói khách "chủ quán sẽ chuyển lại" và ghi SĐT/STK khách vào bản ghi tiền thừa. Vế "Hoàn CK dư" trong công thức quỹ chỉ phát sinh khi OWNER trả bằng tiền mặt tại quán. | Đưa vào S-05 |

### Effort sau điều chỉnh (giả định X1–X4 theo ★)

| Gói | Trước | Sau | Lý do |
| --- | :-: | :-: | --- |
| S-05 | 1,5 | 1 | STAFF không chi tiền thừa |
| S-07 | 1 | 1,5 | Thêm trạng thái *Chờ duyệt* và màn duyệt cho OWNER |
| S-11 | 1,5 | 0,5 | Đổi nội dung theo X4 |
| S-16 | 1 | 2,5 | Thêm Web Push theo X3; nhắm vào điện thoại thay vì tablet |
| S-20 | — | 0,5 | Mới (R-43) |
| **Tổng** | **16,5** | **≈ 17,5** | |
