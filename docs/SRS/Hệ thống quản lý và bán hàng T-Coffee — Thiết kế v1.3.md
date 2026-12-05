# T-Coffee — Software Requirements Specification v1.3

02/12/2026 · @Dennis

Tài liệu yêu cầu phần mềm (SRS) cho hệ thống quản lý và bán hàng T-Coffee. Dev đọc tài liệu này và bắt đầu xây dựng mà không cần hỏi thêm BA. Bản này thay thế hoàn toàn v1.2.

---

## 0. Thông tin tài liệu

| Trường | Giá trị |
| --- | --- |
| Tên tài liệu | T-Coffee Software Requirements Specification |
| Phiên bản | 1.3 |
| Ngày hiệu lực | 02/12/2026 |
| Trạng thái | Approved, có bổ sung vòng cuối 02/12. Mọi quyết định đã chốt; còn D-16 (ngân sách tablet) không chặn code, xem mục 10.3 |
| Tác giả | Dennis (Doan Manh Dat) — Product Owner |
| Lịch sử | v0.0 draft 02/11 → v1.0 02/11 → v1.1 04/11 → v1.2 SRS hoàn chỉnh 27/11 → v1.3 sau review BA 02/12 → **v1.3 bổ sung vòng cuối 02/12** (luồng thanh toán của PO, F1–F19, G1–G5; xem mục 0.6) |

### 0.1. Mục đích

Tài liệu này là nguồn sự thật duy nhất cho toàn bộ quá trình xây dựng hệ thống T-Coffee. Dev đọc và bắt đầu code mà không cần hỏi lại BA hay Product Owner, ngoại trừ các mục ở 10.3 "Việc còn mở" và dữ liệu vận hành trong file `Dữ liệu đầu vào theo sprint.md`.

### 0.2. Đối tượng đọc

| Đối tượng | Mục đọc chính |
| --- | --- |
| Frontend developer | Phần 2, 3, 5, 6, 7.5, 7.6, 7.8, 9 |
| Backend developer | Phần 2, 3, 4, 5, 6, 7, 8, 9 |
| QA / Tester | Phần 4, 5, 6, 9 |
| Product Owner | Toàn bộ |
| DevOps | Phần 7.1 đến 7.4, 7.7, 7.9 |

### 0.3. Tài liệu liên quan

| Tài liệu | Mô tả |
| --- | --- |
| `Review SRS v1.2 — BA F&B.md` | Review 6 pass, phát hiện R-01…R-43, giải pháp S-01…S-20, nhật ký quyết định. **Nguồn gốc mọi thay đổi trong v1.3** |
| `Dữ liệu đầu vào theo sprint.md` | Dữ liệu vận hành chủ quán cung cấp đầu mỗi sprint (D-01…D-15) |
| `AI_Role/claude_RoleBA.md` | Quy tắc review và các quyết định đã chốt (mục 10) |

### 0.4. Thay đổi so với v1.2

| Nhóm | Thay đổi | Nguồn |
| --- | --- | --- |
| Business date | Ngày lịch theo giờ VN, mốc cố định 00:00. Ca có trạng thái **LOCKED** (khóa bán) | Q1, S-03 |
| Phiên–Bill | Bill tự tạo khi gọi thanh toán; cho tạo bill mới sau khi hủy; phiên chỉ sang CLEANING khi bill đóng (tự đóng khi đủ tiền, xem 0.6); bỏ state PAID của phiên; bill đã mở thì khóa hủy món | R-01, R-02, R-13, R-33, S-01 |
| Danh tính | Audit log có `actor_type`; mỗi thiết bị khách có `device_id`; màn bar là thiết bị được kích hoạt | R-03, S-02, X3 |
| Thanh toán CK | Tách **Yêu cầu QR** khỏi **Payment**; mọi giao dịch ngân hàng vào bảng `bank_transactions`; khớp theo mã thanh toán (theo phiên, xem 0.6), không theo số tiền; QR hết hạn chỉ ảnh hưởng hiển thị | R-05, R-06, R-18, R-19, R-20, R-23, S-04 |
| Chống gian lận | Webhook trễ được **gắn** vào payment thủ công thay vì tạo payment mới; tiền CK thừa **chỉ OWNER** xử lý | R-08, R-15, Q4, S-05 |
| Tiền mặt | Chỉ ghi trong `payments`; lưu tiền khách đưa và tiền thối; thêm loại nạp quỹ; STAFF không thấy số tiền kỳ vọng | R-09, R-10, R-11, R-29, S-06 |
| Hủy món | Hủy món đã pha: **hủy tạm, OWNER duyệt sau**; khách bỏ về không làm kẹt kết ca | R-12, R-31, Q12, X2, S-07 |
| Hoàn tiền | Ghi vào ngày thực hiện; cho hoàn một phần số tiền; bảng `refunds` riêng | R-14, Q2, S-08 |
| Phiên khách | Khách xem menu và bỏ giỏ khi chờ duyệt; thiết bị thứ hai vào bằng mã bàn 4 số | R-16, R-24, Q8, S-09 |
| Báo cáo | 3 danh sách kiểm soát dạng xem; STAFF không xem báo cáo tiền | R-30, S-10 |
| Tài khoản | Điện thoại riêng cho mọi người; vô hiệu tài khoản là đăng xuất ngay | R-17, Q11, X4, S-11 |
| Hạ tầng | Docker Compose + Cloudflare Tunnel (staging chạy trên máy dev tới Sprint 6, VPS từ Sprint 7); backup 15 phút/lần lên R2 | R-21, Q10, S-13 |
| Phạm vi | Thêm bán tại quầy (bàn ảo), chuyển bàn, nhóm tùy chọn dùng chung. Bỏ HĐĐT. **Bỏ hoàn toàn giảm giá** (mọi role), chuyển sang v2.0 cùng chương trình khách thân thiết | Q3, Q7, X1, S-14, S-17, S-18 |
| Real-time | Heartbeat SSE, màn bar cố định có âm thanh, giữ màn hình sáng | R-25, S-16 |
| Rate limit | Không giới hạn theo IP cho luồng khách (cả quán chung một IP) | R-43, S-20 |
| Dọn tài liệu | Đăng nhập bằng SĐT cho mọi role; thống nhất `archived_at`; một cơ chế idempotency; enum nhất quán | R-34…R-40, S-19 |

### 0.5. Giả định đã chọn khi viết v1.3

| ID | Giả định | Đảo lại nếu sai |
| --- | --- | --- |
| ~~A-01~~ | ~~Giảm giá chỉ bỏ với STAFF~~ — **PO đã chốt bỏ giảm giá với mọi role** (02/12/2026) | — |
| A-02 | Độ dài sprint: **2 tuần**, 1 dev + AI agent | PO điều chỉnh mục 10.4 |
| A-03 | Bàn chưa thanh toán lúc 00:00 được thu nốt vào ca cũ (quán đóng 23:00 nên gần như không xảy ra) | — |
| A-04 | **Chủ quán luôn có mặt tại quán tới cuối ca** (PO xác nhận 02/12/2026). Không xử lý trường hợp chủ quán vắng khi cần kết ca, mở ca sau ca chưa kết, hay xác nhận CK thủ công | Thêm quy trình ủy quyền cho STAFF |

### 0.6. Bổ sung vòng cuối trước Sprint 0 (02/12/2026)

Nguồn: `Review SRS v1.3 — vòng cuối trước Sprint 0.md` và luồng thanh toán PO thiết kế.

| Nhóm | Thay đổi | Nguồn |
| --- | --- | --- |
| Luồng thanh toán | Khách chọn **Tiền mặt** (STAFF ra bàn thu, thối từ két) hoặc **Chuyển khoản** (QR đúng số tiền trên điện thoại khách, 15 phút, tự ẩn khi SePay xác nhận, màn bar báo thành công) | PO, F1, F3 |
| Mã thanh toán | Theo **phiên** thay vì theo bill; giữ nguyên khi hủy bill, chuyển bàn, sinh lại QR | F6, V2, P-A |
| Đóng bill | Bill đủ tiền tự đóng, bàn tự sang "đang dọn" | F17, P-C |
| Chống gian lận CK | Chỉ OWNER xác nhận CK thủ công trên màn quản trị, sau khi STAFF đưa ảnh chụp giao dịch của khách; dòng "Thất thoát CK thủ công" | F3, V3, P-B |
| Hủy bill đã nhận tiền | Một thao tác OWNER "Hủy bill và trả lại khoản đã nhận"; Refund `CANCEL_RETURN` không trừ net sales | F1, F2 |
| Webhook | Lưu và khớp trong một transaction, lỗi trả 5xx; khớp FIFO khi nhiều xác nhận thủ công | F12, F13 |
| Quỹ tiền mặt | Thêm CashMovement `BANK_RETURN` khi trả lại người chuyển nhầm bằng tiền mặt | F5 |
| Business date | Hoàn tiền và mọi giao dịch theo ca chứa giao dịch | F4, F18 |
| Hạ tầng | File trên R2 (bucket riêng tư/công khai); hai stack staging/production | G1, G2, V4 |
| Lộ trình | Mở ca + khóa bán lên Sprint 3; dời AC theo phụ thuộc | F14 |
| Phương thức đã chọn | Bill chỉ có một phương thức tại mỗi thời điểm; **chỉ khách** chọn và đổi bằng nút "Đổi phương thức"; STAFF không đổi được | P-B (PO) |
| Kết ca | **Chỉ OWNER** bấm "Xác nhận kết ca" (đếm két + đối chiếu CK trong một thao tác); bỏ blind count của STAFF; STAFF không thấy số tiền tổng nào | V1 (PO), F10, F16 |
| Dọn bàn | Bàn "đang dọn" nổi bật; STAFF bấm "Đã dọn" thì bàn về trống | P-C (PO) |
| Thêm AC | AC-33…AC-37 | — |
| Bàn Quầy | Bỏ REQ-TBL-11 (STAFF mở phiên trực tiếp). Bàn Quầy có QR dán tại quầy; mọi khách, kể cả mang về, quét QR và gọi món trên điện thoại, phiên vẫn chờ duyệt | Review 6.8 (PO) |
| Đăng nhập | Hai cách: SĐT + mật khẩu (mọi máy) và PIN 4 số tự chọn (chỉ trên **máy đã tin cậy**). Mật khẩu ≥ 8 ký tự; lần đầu đăng nhập phải đổi mật khẩu tạm và tự đặt PIN. "Đăng xuất mọi thiết bị" cho OWNER và chính chủ; chặn vô hiệu/hạ quyền OWNER cuối cùng. Thêm AC-38, AC-39 | Review 6.8 (PO) |
| Lộ trình hạ tầng | Staging chạy trên máy dev + Cloudflare named tunnel tới Sprint 6; thuê VPS cho staging + production từ Sprint 7 (D-01 dời sang Sprint 7); tên miền (D-02) cần chậm nhất trước Sprint 4 | Review 6.7 (PO) |

---

## 1. Giới thiệu hệ thống

T-Coffee là hệ thống bán hàng và quản lý vận hành cho **một quán cà phê đơn lẻ quy mô nhỏ ở vùng quê** (≤100 khách đồng thời, tối đa 40 bàn, doanh thu dưới 1 tỷ/năm). Khách quét QR tại bàn để tự gọi món, nhân viên thu tiền sau khi khách dùng xong (post-paid), chủ quán theo dõi doanh thu theo ngày và đối soát tiền mặt cuối ngày.

### 1.1. Bốn quyết định kiến trúc không thay đổi

| # | Quyết định | Lựa chọn đã chốt | Hệ quả với dev |
| --- | --- | --- | --- |
| A | Thời điểm thu tiền | **Post-paid** | Đơn hàng ≠ hóa đơn. Thanh toán gắn vào Bill, không gắn vào Order |
| B | Client | **PWA web-only** | Không build native app. Khách quét QR mở trình duyệt. OWNER và STAFF dùng **điện thoại riêng**, giao diện theo role. Màn bar là một trình duyệt được kích hoạt |
| C | Nền tảng | **Next.js 15 + PostgreSQL + TypeScript** | Một codebase cho khách, nhân viên, chủ quán, màn bar. Node.js runtime (không dùng Edge) |
| D | Real-time và hạ tầng | **SSE trên 1 VPS + Docker Compose, đi qua Cloudflare Tunnel** | Không WebSocket/Socket.IO/Redis. EventEmitter trong memory. VPS không mở cổng nào ra internet. Không dùng Cloudflare Workers, không dùng Vercel |

### 1.2. Phạm vi MVP

**Trong phạm vi:** bán tại chỗ qua QR bàn; **bán tại quầy và mang về qua bàn ảo "Quầy" (khách quét QR dán tại quầy)**; quản lý thực đơn; bàn, phiên bàn, **chuyển phiên sang bàn trống**; đơn hàng và màn bar (KDS); hóa đơn, thanh toán tiền mặt và chuyển khoản tự động (SePay/VietQR); ca làm việc (một ca/ngày) và đối soát tiền mặt; tài khoản, phân quyền, nhật ký thao tác; báo cáo doanh thu theo ngày/tháng/quý/năm; dashboard OWNER real-time; danh sách kiểm soát cho OWNER.

**Ngoài phạm vi MVP:** đặt trước, giao hàng, kho/BOM, Tcoin, combo/set menu, nhiều chi nhánh, in hóa đơn nhiệt, tách bill, ghép bàn, hóa đơn điện tử, chấm công, chia ca/giao ca, tặng món, **giảm giá dưới mọi hình thức** (để dành cho chương trình khách thân thiết ở v2.0). Hệ quả: không có hóa đơn 0đ chiêu đãi; khách được mời thì vẫn tính tiền bình thường, hoặc hủy món với lý do do chủ quán cấu hình.

**Chủ quán đã loại, không đề xuất lại:** Quick 86 từ màn bar · cảnh báo bàn ngồi lâu · combo/set menu · theo dõi hiệu suất nhân viên · cảnh báo bất thường tự động · ước tính nguyên vật liệu · giữ bàn trước · tặng món · chia lượt/đếm giao ca.

### 1.3. Giả định và ràng buộc

- **Một địa điểm, một tài khoản ngân hàng riêng cho quán** nhận chuyển khoản. Không dùng chung tài khoản cá nhân.
- **Giờ hoạt động:** mở sớm nhất 06:00, đóng cửa 23:00. **Business date là ngày lịch theo giờ Việt Nam, mốc cố định 00:00**, không cấu hình. Lúc 00:00 hệ thống tự khóa bán (REQ-SHF-04).
- **Một ca mỗi ngày**, không chia lượt nhân viên. Chủ quán chỉ quan tâm doanh thu của một ngày làm việc.
- **Mạng Wi-Fi tại quán** có sẵn cho khách. Mất mạng → STAFF gọi món hộ (REQ-ORD-12). Server đặt ngoài quán, nên quán mất điện hoặc mất mạng thì nhân viên vẫn thu tiền được bằng 4G.
- **Múi giờ:** mọi timestamp lưu UTC. Mọi hiển thị và tính `business_date` theo `Asia/Ho_Chi_Minh (UTC+7)`.
- **MVP: một trạm pha chế, một màn bar.** Data model để sẵn field `station` cho Phase 2.
- **Tất cả giá trị tiền tệ là số nguyên VND.**
- **Triển khai:** một VPS (2 vCPU, 4 GB RAM) + Docker Compose gồm `app` (Next.js), `db` (PostgreSQL), `cloudflared`, `backup`. Cloudflare Tunnel là đường vào duy nhất. Sprint 0–6 chưa thuê VPS: stack staging chạy trên máy dev, giới hạn 2 CPU / 4 GB để mô phỏng VPS, đi vào qua Cloudflare **named tunnel** (Quick Tunnel không hỗ trợ SSE). Thuê VPS từ Sprint 7 (PO chốt 02/12/2026).
- **Doanh thu < 1 tỷ/năm:** không thuộc diện bắt buộc hóa đơn điện tử. Xem lại khi doanh thu trung bình vượt khoảng 2,74 triệu/ngày.

## 2. Thuật ngữ và định nghĩa

| Thuật ngữ | Định nghĩa kỹ thuật |
| --- | --- |
| **Business date** (Ngày kinh doanh) | Ngày lịch theo giờ VN (00:00 → 23:59) của thời điểm **mở ca**. Mọi đơn, bill, payment, hoàn tiền lấy business date **của ca chứa giao dịch đó**, không lấy từ `now()`. Giao dịch phát sinh khi không có ca nào (OWNER hoàn tiền CK ngoài giờ) lấy ngày lịch VN hiện tại |
| **Shift** (Ca) | Một record mở/đóng quỹ tiền mặt. MVP: một ca/business date. Trạng thái OPEN → LOCKED → CLOSED |
| **Khóa bán** (LOCKED) | Ca ngừng nhận phiên và đơn mới, nhưng vẫn thu tiền, đóng bàn, ghi quỹ được. Vào trạng thái này khi STAFF/OWNER bấm "Ngừng nhận khách" hoặc tự động lúc 00:00 |
| **Kết ca** | OWNER bấm **"Xác nhận kết ca"** sau khi tự kiểm tra tiền mặt trong két và tiền CK trong app ngân hàng. STAFF không kết ca và không thấy số tiền nào của ca |
| **TableSession** (Phiên bàn) | Một lượt khách tại một bàn, từ lúc mở đến khi dọn bàn xong |
| **Bàn ảo Quầy** | Bàn có `is_counter = true`, dùng cho khách mua tại quầy hoặc mang về. QR dán tại quầy; khách quét, chờ duyệt và gọi món trên điện thoại như bàn thường (PO chốt 02/12/2026) |
| **Guest device** (Thiết bị khách) | Một trình duyệt của khách đã tham gia phiên. Định danh bằng `device_id` (UUID). Thiết bị đầu tiên là **host** |
| **Join code** (Mã bàn) | Mã 4 chữ số hiển thị trên mọi thiết bị trong phiên. Thiết bị mới muốn tham gia phiên đang mở phải nhập mã này |
| **Bar device** (Màn bar) | Trình duyệt được OWNER kích hoạt làm màn bar. Chỉ xem đơn, đổi trạng thái món và nhận thông báo. Không có thao tác tiền |
| **Order** (Đơn hàng) | Một lần gửi món trong một phiên. Nguồn: `GUEST` hoặc `STAFF` |
| **OrderItem** (Món trong đơn) | Một dòng: sản phẩm + variant + modifiers + qty, có snapshot tên và giá (INV-02) |
| **Billable item** (Món tính tiền) | OrderItem ở trạng thái QUEUED, IN_PROGRESS hoặc DONE |
| **Bill** (Hóa đơn) | Tổng hợp các món tính tiền của một phiên. Một phiên có tối đa **một bill đang hiệu lực** (không phải CANCELLED) |
| **Payment code** (Mã thanh toán) | Mã duy nhất của **phiên bàn**, nằm trong nội dung chuyển khoản, để SePay và hệ thống nhận ra tiền của bàn nào. Không đổi trong suốt phiên |
| **Phương thức đã chọn** | Phương thức thanh toán hiện tại của bill (`preferred_method`): Tiền mặt hoặc Chuyển khoản. Mỗi lúc chỉ một phương thức; đổi bằng nút "Đổi phương thức". Hiển thị cho STAFF và OWNER kèm người chọn |
| **Payment request** (Yêu cầu QR) | Một mã VietQR **đúng số tiền** đã hiển thị cho khách. **Chỉ để hiển thị.** Hết hạn không ảnh hưởng việc ghi nhận tiền |
| **Payment** (Khoản thanh toán) | Tiền **thực sự đã nhận** cho một bill. Không bao giờ sửa, không bao giờ xóa |
| **Bank transaction** (Giao dịch ngân hàng) | Mọi giao dịch SePay báo về, kể cả tiền ra và tiền không khớp. Là nhật ký thô của tài khoản ngân hàng |
| **Overpayment** (Tiền CK thừa) | Phần tiền CK vượt số còn phải trả của bill. **Không phải doanh thu.** Chỉ OWNER xử lý |
| **Refund** (Hoàn tiền) | Trả lại tiền cho khách. Chỉ OWNER. Hai loại: `REFUND` (bill đã đóng, toàn phần hoặc một phần, trừ vào net sales) và `CANCEL_RETURN` (trả lại khoản đã nhận khi hủy bill PARTIALLY_PAID, **không** trừ vào net sales vì bill hủy chưa từng là doanh thu) |
| **CashMovement** (Biến động quỹ) | Tiền vào/ra két **ngoài luồng bán hàng**: chi mua đồ, rút két, nạp tiền lẻ, hoàn tiền mặt, trả tiền CK thừa bằng tiền mặt. Tiền mặt bán hàng **không** nằm ở đây |
| **Gross sales** | Tổng `total_amount` của các bill đã PAID/CLOSED trong business date (= tổng `line_total` các món tính tiền) |
| **Net sales** | Gross sales − Refund loại `REFUND` thực hiện trong ngày. Dùng trong mọi báo cáo. v1.0 không có giảm giá; v2.0 sẽ thêm vế giảm giá |
| **Void** (Hủy món) | Chuyển OrderItem sang trạng thái hủy kèm lý do và người hủy. Bản ghi giữ nguyên |
| **Void pending** (Hủy chờ duyệt) | Món **đã pha** bị STAFF hủy. Món rời khỏi bill ngay, chờ OWNER duyệt hoặc từ chối |
| **Wastage** (Hao hụt) | Món đã pha nhưng không thu tiền được và OWNER đã duyệt hủy |
| **GUEST / STAFF / OWNER** | Khách vãng lai không tài khoản / Nhân viên / Chủ quán |
| **Idempotency Key** | UUID do client sinh cho mỗi request ghi. Server bảo đảm cùng key chỉ xử lý một lần (INV-08) |

## 3. Actor, Role và Phân quyền

### 3.1. Actor

| Actor | Loại | Xác thực | Ghi chú |
| --- | --- | --- | --- |
| OWNER | Người dùng nội bộ | **SĐT** + password, hoặc PIN trên máy đã tin cậy | Điện thoại riêng. Mỗi người một tài khoản |
| STAFF | Người dùng nội bộ | **SĐT** + password, hoặc PIN trên máy đã tin cậy | Điện thoại riêng. Mỗi người một tài khoản |
| BAR | Thiết bị | Token thiết bị do OWNER kích hoạt | Không phải người. Không thao tác tiền |
| GUEST | Khách vãng lai | QR token + device token (JWT 4h) | Không tạo tài khoản |
| SePay | Hệ thống ngoài | Header `Authorization: Apikey <key>` + IP whitelist | IP lấy từ `CF-Connecting-IP` |
| System | Tác vụ nội bộ | — | Tự đóng phiên PENDING, tự khóa bán 00:00, xử lý webhook |

### 3.2. Ma trận phân quyền (RBAC)

| Chức năng | OWNER | STAFF | BAR | GUEST |
| --- | :-: | :-: | :-: | :-: |
| Xem thực đơn | ✓ | ✓ | ✓ | ✓ |
| Thêm / sửa sản phẩm, danh mục, giá, nhóm tùy chọn | ✓ | — | — | — |
| Bật/tắt còn hàng (sản phẩm, size, modifier) | ✓ | — | — | — |
| Archive danh mục | ✓ | — | — | — |
| Duyệt / từ chối phiên bàn | ✓ | ✓ | — | — |
| Gửi đơn | ✓ (hộ) | ✓ (hộ) | — | ✓ (phiên của mình) |
| Chuyển phiên sang bàn trống | ✓ | ✓ | — | — |
| Xem màn bar, đổi trạng thái món, xác nhận đã mang ra | ✓ | ✓ | ✓ | — |
| Hủy món **chưa pha** (kèm lý do) | ✓ | ✓ | — | ✓ (món của mình, 60 giây, còn QUEUED) |
| Hủy món **đã pha** | ✓ (hủy thẳng) | ✓ (hủy tạm, chờ duyệt) | — | — |
| Duyệt / từ chối hủy món đã pha | ✓ | — | — | — |
| Gọi thanh toán | ✓ | ✓ | — | ✓ (phiên của mình) |
| Chọn / đổi phương thức (Tiền mặt / Chuyển khoản) | — | — | — | ✓ (phiên của mình) |
| Nhận tiền mặt tại bàn, thối tiền | ✓ | ✓ | — | — |
| Xác nhận CK thủ công khi SePay lỗi (trên màn quản trị, theo ảnh STAFF đưa) | ✓ | — | — | — |
| Xử lý giao dịch không khớp, tiền CK thừa, đối soát CK thủ công | ✓ | — | — | — |
| Hủy bill đã nhận một phần tiền (kèm trả lại khoản đã nhận) | ✓ | — | — | — |
| Hoàn tiền | ✓ | — | — | — |
| Mở ca, ghi biến động quỹ (chi, rút, nạp) | ✓ | ✓ | — | — |
| Ngừng nhận khách (khóa bán), mở lại trước 00:00 | ✓ | ✓ | — | — |
| **Xác nhận kết ca** (đếm két, đối chiếu CK) | ✓ | — | — | — |
| Xem tiền mặt kỳ vọng, doanh thu theo phương thức | ✓ | — | — | — |
| Xem dashboard, báo cáo doanh thu, danh sách kiểm soát | ✓ | — | — | — |
| Xem số liệu vận hành ca (số đơn, số món, số bàn đang mở) | ✓ | ✓ | — | — |
| Quản lý tài khoản, kích hoạt / thu hồi màn bar | ✓ | — | — | — |
| Đổi mật khẩu, PIN của chính mình; "Đăng xuất mọi thiết bị" của chính mình | ✓ | ✓ | — | — |
| Xem nhật ký thao tác | ✓ | — | — | — |
| **Xóa đơn / bill / payment / ca / doanh thu** | **—** | **—** | **—** | **—** |

Dòng cuối là INV-03, không phải thiếu sót. STAFF **không xem bất kỳ số tiền tổng nào của ca** (doanh thu, tiền mặt kỳ vọng, tổng CK) để bảo mật doanh thu của quán; STAFF chỉ thấy số tiền của từng bill mình đang thu. Kết ca do OWNER làm (REQ-SHF-07).

### 3.3. Phiên đăng nhập và bảo mật

- **Hai cách đăng nhập (PO chốt 02/12/2026):**
  - **SĐT + password:** dùng được trên mọi máy. Password ≥ 8 ký tự.
  - **PIN 4 số do người dùng tự chọn:** chỉ dùng được trên **máy đã tin cậy**, tức máy đã đăng nhập thành công bằng password của chính tài khoản đó. Server cấp cho máy một khóa thiết bị (cookie `httpOnly`, chỉ lưu hash ở server), hạn 30 ngày, tự gia hạn khi dùng. Trên máy tin cậy, màn đăng nhập hiện các tài khoản đã nhớ; chọn tên rồi nhập PIN. Máy lạ không có lựa chọn PIN và API từ chối.
  - Sai password và sai PIN cộng chung vào bộ đếm REQ-ACC-04.
  - Khi `token_version` tăng (vô hiệu, "Đăng xuất mọi thiết bị", OWNER đặt lại mật khẩu), mọi máy tin cậy của tài khoản đó mất hiệu lực, phải đăng nhập lại bằng password.
- **Lần đăng nhập đầu:** OWNER tạo tài khoản với password tạm. Lần đầu đăng nhập, người dùng bắt buộc đổi password và tự đặt PIN trước khi làm việc khác. OWNER "đặt lại PIN" thì PIN cũ bị xóa, người dùng tự đặt PIN mới ở lần đăng nhập password kế tiếp. OWNER không bao giờ biết PIN của người khác.
- **OWNER / STAFF:** JWT hết hạn sau 8 giờ. Mỗi request kiểm tra `accounts.is_active` và `token_version`. OWNER vô hiệu tài khoản hoặc bấm "Đăng xuất mọi thiết bị" thì `token_version` tăng, và **request kế tiếp từ mọi thiết bị cũ bị từ chối 401**.
- **PIN lock:** sau 15 phút không tương tác trên màn thu tiền hoặc ca, yêu cầu PIN 4 số. Sai 5 lần thì yêu cầu password đầy đủ. PIN lock kiểm tra ở server, không chỉ ở giao diện.
- **BAR device:** OWNER đăng nhập trên thiết bị đặt ở quầy pha chế, chọn "Kích hoạt màn bar" và đặt tên (ví dụ "Bar chính"). Hệ thống cấp token thiết bị hạn 30 ngày, tự gia hạn khi đang dùng. Không PIN lock. OWNER thu hồi được bất kỳ lúc nào. Mọi thao tác trên màn bar ghi audit với `actor_type = BAR_DEVICE`.
- **GUEST:** mỗi thiết bị một JWT gắn `device_id` và `session_id`, hạn 4 giờ, tự gia hạn khi có hoạt động. Hết hiệu lực khi phiên CLOSED.
- **Đăng nhập sai** 5 lần liên tiếp thì khóa tài khoản 15 phút.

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

## 5. Yêu cầu chức năng

### 5.1. Module Danh mục và Sản phẩm

Cấu trúc: Category → Product → ProductVariant (size, giá riêng). OptionGroup là **thư viện dùng chung**, gắn vào nhiều Product qua bảng nối. Giá một dòng món = (variant.price + tổng modifier.price_delta) × qty.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-PRD-01 | CRUD danh mục gồm tên và thứ tự hiển thị. Archive thay cho xóa | OWNER |
| REQ-PRD-02 | CRUD sản phẩm gồm tên, ảnh, danh mục, mô tả ngắn, `is_available`, `is_featured` (Nên thử), `station` (để sẵn cho Phase 2) | OWNER |
| REQ-PRD-03 | Mỗi sản phẩm có ít nhất một ProductVariant với giá riêng. Sản phẩm không chia size có đúng một variant mặc định | OWNER |
| REQ-PRD-04 | CRUD OptionGroup **độc lập với sản phẩm**: tên, `is_required`, `min_select`, `max_select`. Gắn một nhóm vào nhiều sản phẩm, có thứ tự hiển thị theo từng sản phẩm. Sửa giá một topping áp dụng cho mọi món dùng nhóm đó | OWNER |
| REQ-PRD-05 | Mỗi Modifier có `price_delta` là số nguyên VND, cho phép bằng 0 | OWNER |
| REQ-PRD-06 | OWNER bật tắt `is_available` của sản phẩm, **từng size**, hoặc modifier ngay trên màn Thực đơn. Món hết hàng hiển thị mờ; hệ thống từ chối đơn chứa nó và báo rõ tên món. STAFF chỉ xem thực đơn, không bật tắt (Review 6.12: chủ quán đứng quầy bar nên nắm nguyên vật liệu, nhân viên chạy bàn thì không) | OWNER |
| REQ-PRD-07 | Chỉ OWNER sửa giá. Mọi thay đổi giá ghi audit log | OWNER |
| REQ-PRD-08 | Archive ẩn khỏi menu nhưng giữ nguyên hiển thị trên đơn và báo cáo cũ | OWNER |
| REQ-PRD-09 | Menu khách dạng lưới, nhóm theo danh mục, đúng thứ tự | GUEST |
| REQ-PRD-10 | Nhóm động **Bán chạy** theo số lượng bán của 30 business date đã đóng ca gần nhất, đọc từ `product_sales_summary` (cập nhật khi kết ca). Nhóm **Nên thử** theo cờ `is_featured` | System, OWNER |

### 5.2. Module Bàn, QR và Phiên bàn

QR tĩnh chỉ chứa `qr_token`. Trạng thái bàn là dữ liệu dẫn xuất từ phiên đang mở; không có cột `table_status`.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-TBL-01 | CRUD bàn gồm `code`, `name`, `area`, `capacity`, `is_counter`, `qr_token` (URL-safe base64, ≥ 22 ký tự, entropy ≥ 128 bit). Bàn Quầy (`is_counter = true`) có QR dán tại quầy | OWNER |
| REQ-TBL-02 | QR URL dạng `https://{domain}/t/{qr_token}` | System |
| REQ-TBL-03 | OWNER reset `qr_token`. Token cũ hết hiệu lực ngay | OWNER |
| REQ-TBL-04 | Trạng thái bàn truy vấn qua JOIN với `table_sessions`, không lưu song song | System |
| REQ-TBL-05 | Quét QR bàn trống khi ca **OPEN** thì tạo phiên PENDING, cấp device token host, push SSE kênh `floor`. Ca LOCKED hoặc không có ca: không tạo phiên, hiển thị "Quán hiện chưa nhận khách, vui lòng liên hệ nhân viên", menu không cho thêm vào giỏ | GUEST, System |
| REQ-TBL-06 | Khi phiên PENDING, khách **xem menu và thêm món vào giỏ** được, nút gửi đơn bị khóa với dòng "Đang chờ nhân viên xác nhận bàn" | GUEST |
| REQ-TBL-07 | Khi tạo phiên PENDING, hệ thống sinh `join_code` 4 chữ số và `payment_code` (REQ-PAY-05). STAFF duyệt: PENDING → OPEN, nhập `guest_count` (tùy chọn). Từ chối: → CLOSED, client nhận thông báo | STAFF, OWNER |
| REQ-TBL-08 | Thiết bị khác quét QR của bàn có phiên PENDING, OPEN hoặc PAYMENT_REQUESTED thì phải **nhập join code**. Join code hiển thị trên mọi thiết bị khách trong phiên **và trên màn chi tiết bàn của STAFF** (để phiên do STAFF mở vẫn có người đọc mã cho khách). Sai 5 lần thì khóa thiết bị đó 10 phút. Đúng thì cấp device token mới cho thiết bị | GUEST |
| REQ-TBL-09 | UNIQUE: tối đa một phiên chưa CLOSED trên mỗi bàn | System |
| REQ-TBL-10 | Màn sơ đồ bàn real-time qua SSE kênh `floor`: trạng thái, thời gian mở, tổng tạm tính, `guest_count`, **số thiết bị trong phiên**, **phương thức thanh toán đã chọn** (REQ-PAY-21). Bàn "đang dọn" được làm nổi bật để STAFF ra dọn ngay | STAFF, OWNER |
| ~~REQ-TBL-11~~ | **Đã bỏ (PO 02/12/2026).** Mọi phiên, kể cả bàn Quầy, bắt đầu bằng khách quét QR (REQ-TBL-05). Không có thao tác STAFF mở phiên trực tiếp | — |
| REQ-TBL-12 | STAFF đóng phiên không có món tính tiền (chưa gọi gì, hoặc mọi món đã hủy). Thiết bị khách nhận thông báo "Phiên kết thúc" | STAFF, OWNER |
| REQ-TBL-13 | Bill đủ tiền thì phiên tự chuyển CLEANING ("đang dọn", REQ-PAY-18). STAFF dọn ngay tại bàn rồi bấm **"Đã dọn"** → phiên CLOSED, bàn về **trống**, khách mới quét QR được | System, STAFF, OWNER |
| REQ-TBL-14 | Phiên PENDING quá 10 phút không được duyệt thì tự CLOSED; client nhận thông báo quét lại. Khi ca chuyển LOCKED, mọi phiên PENDING tự CLOSED | System |
| REQ-TBL-15 | **Chuyển bàn:** STAFF chuyển phiên OPEN hoặc PAYMENT_REQUESTED sang một bàn đang trống, cùng loại (thường → thường, Quầy → Quầy). Đơn, bill và thiết bị khách đi theo phiên. Ghi audit log. Không hỗ trợ ghép bàn. `payment_code` của phiên giữ nguyên | STAFF, OWNER |
| REQ-TBL-16 | **Quét QR theo trạng thái bàn:** bàn trống + ca OPEN → tạo phiên PENDING; bàn trống + ca LOCKED hoặc không có ca → "Quán hiện chưa nhận khách"; phiên PENDING, OPEN, PAYMENT_REQUESTED → màn nhập join code; phiên CLEANING → "Bàn đang được dọn, vui lòng chờ hoặc gọi nhân viên", không tạo phiên | GUEST, System |

**Quy tắc nhiều thiết bị:** mỗi thiết bị chỉ tự hủy được món do chính nó gửi (REQ-ORD-09). Khi bất kỳ thiết bị nào gọi thanh toán, cả phiên bị khóa gửi đơn mới.

### 5.3. Module Đơn hàng và Màn bar (KDS)

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-ORD-01 | Khách chọn variant, modifiers, số lượng, ghi chú, xem giỏ hàng với tổng tạm tính, gửi đơn kèm `Idempotency-Key` | GUEST |
| REQ-ORD-02 | Tạo Order gắn `session_id`, `shift_id`, `business_date` **của ca**, `source`, `device_id` (khi GUEST) hoặc `created_by` (khi STAFF) | System |
| REQ-ORD-03 | Mỗi OrderItem snapshot theo INV-02 | System |
| REQ-ORD-04 | Một phiên gửi được nhiều đơn. Đơn sau không ghi đè đơn trước | GUEST |
| REQ-ORD-05 | Từ chối đơn chứa sản phẩm, size hoặc modifier hết hàng, báo rõ từng món. Các món còn lại giữ trong giỏ | System |
| REQ-ORD-06 | Chỉ nhận đơn khi phiên OPEN **và** ca OPEN. Ca LOCKED → từ chối với thông báo như REQ-TBL-05 | System |
| REQ-ORD-07 | Khách theo dõi trạng thái đơn real-time qua SSE kênh `session:{id}` | GUEST |
| REQ-ORD-08 | **Hủy món chưa pha** (QUEUED, IN_PROGRESS): STAFF/OWNER chọn lý do nhóm "Trước khi pha", ghi chú tùy chọn. Món → VOIDED | STAFF, OWNER |
| REQ-ORD-09 | **Khách tự hủy:** trong 60 giây sau khi gửi, chỉ món do thiết bị đó gửi, chỉ khi món còn QUEUED **và phiên còn OPEN** (chưa gọi thanh toán). Lý do tự gán "Khách tự hủy" | GUEST |
| REQ-ORD-10 | **Hủy món đã pha** (DONE): STAFF chọn lý do nhóm "Sau khi pha" (ví dụ pha hỏng, khách bỏ về, khách trả món) → món VOID_PENDING, **rời khỏi bill ngay**. OWNER hủy trực tiếp thì món → VOIDED luôn | STAFF, OWNER |
| REQ-ORD-11 | **OWNER duyệt hủy** trên dashboard: Duyệt → VOIDED (tính vào hao hụt); Từ chối → VOID_REJECTED kèm ghi chú (ghi nhận "thất thoát không chấp nhận lý do" gắn tên STAFF đã hủy). Cả hai trường hợp món **không quay lại bill**. Không giới hạn thời gian duyệt; không chặn bất kỳ luồng nào | OWNER |
| REQ-ORD-12 | Món VOIDED, VOID_PENDING, VOID_REJECTED không tính vào bill và doanh thu. Bản ghi giữ nguyên | System |
| REQ-ORD-13 | **Khóa hủy khi bill đã mở:** phiên có bill OPEN thì muốn hủy món phải hủy bill trước (REQ-PAY-14). Bill PARTIALLY_PAID: chỉ OWNER được hủy món, và tổng mới của bill phải ≥ số đã nhận; tổng mới = số đã nhận thì bill tự PAID. Bill PAID hoặc CLOSED: **không hủy món**; trả tiền cho khách bằng hoàn tiền (REQ-PAY-19) | System |
| REQ-ORD-14 | Khách bấm "Gọi nhân viên" thì push SSE kênh `floor` kèm số bàn, có âm thanh | GUEST |
| REQ-ORD-15 | STAFF và OWNER gửi đơn hộ khách trên phiên OPEN, `source = STAFF` | STAFF, OWNER |
| REQ-KDS-01 | Màn bar hiển thị các đơn chưa SERVED và chưa VOIDED, theo `placed_at` tăng dần. Mỗi ticket: số bàn, mã đơn, thời gian chờ, món kèm modifier và ghi chú | BAR, STAFF, OWNER |
| REQ-KDS-02 | Đơn mới xuất hiện trên màn bar dưới 2 giây qua SSE kênh `kitchen`, kèm âm thanh | System |
| REQ-KDS-03 | Đổi trạng thái từng món: QUEUED → IN_PROGRESS → DONE | BAR, STAFF, OWNER |
| REQ-KDS-04 | Mọi món tính tiền của đơn đều DONE thì đơn tự READY. Bấm "Đã mang ra" thì SERVED | System, BAR, STAFF, OWNER |
| REQ-KDS-05 | Ticket chờ quá 10 phút được làm nổi bật | System |
| REQ-KDS-06 | Màn bar **cũng hiển thị và phát âm thanh** cho sự kiện kênh `floor`: phiên chờ duyệt, gọi nhân viên, gọi thanh toán, **"Bàn X thanh toán tiền mặt — Y đ"** (cần người ra thu), **"Bàn X đã chuyển khoản thành công — Y đ"**, **"Bàn X chuyển khoản thiếu/thừa"**. Mỗi loại có âm thanh riêng. Thao tác xử lý (duyệt, thu tiền) làm trên điện thoại STAFF hoặc OWNER | BAR |
| REQ-KDS-07 | **Trạng thái màn bar:** server ghi `last_seen_at` của màn bar theo heartbeat. Khi ca OPEN mà màn bar mất kết nối quá 60 giây, điện thoại STAFF và dashboard OWNER (khi đang mở app) hiện banner "Màn bar mất kết nối". Đây là trạng thái thiết bị, không phải cảnh báo nghiệp vụ | System |

### 5.4. Module Hóa đơn và Thanh toán

Mô hình: TableSession 1 : 0..N Bill (tối đa một bill không CANCELLED) · Bill 1 : N PaymentRequest · Bill 1 : N Payment · Bill 1 : N Refund. Mọi tiền ngân hàng báo về đi vào `bank_transactions` trước, rồi mới được khớp.

**Luồng chuẩn (PO chốt 02/12/2026):**

1. Khách bấm **"Thanh toán"** trên điện thoại (hoặc STAFF bấm hộ). Hệ thống tạo bill, hiện tổng tiền và hai lựa chọn: **Tiền mặt** · **Chuyển khoản**.
2. **Tiền mặt:** màn bar và điện thoại STAFF báo "Bàn X thanh toán tiền mặt — Y đ". STAFF ra tận bàn thu tiền, thối tiền lẻ lấy từ két (két có tiền lẻ từ `opening_cash` nhập lúc mở ca), xác nhận trên điện thoại. Điện thoại khách hiện "Thanh toán thành công".
3. **Chuyển khoản:** điện thoại khách hiện QR tài khoản quán **đúng số tiền**, nội dung là mã thanh toán, tối đa 15 phút. SePay báo đã nhận đủ tiền thì QR **tự ẩn**, khách thấy "Thanh toán thành công", màn bar báo "Bàn X đã chuyển khoản thành công — Y đ".
4. Bill đủ tiền thì tự đóng, bàn chuyển "đang dọn". STAFF dọn ngay rồi bấm "Đã dọn", bàn về trống.

Mỗi lúc bill chỉ có **một phương thức đã chọn**. **Chỉ khách** chọn và đổi phương thức: màn Tiền mặt và màn QR trên điện thoại khách đều có nút **"Đổi phương thức"**, đổi bao nhiêu lần cũng được cho tới khi trả xong. STAFF không đổi được phương thức của bàn. STAFF và OWNER luôn thấy bàn đang chọn phương thức nào (REQ-PAY-21).

QR đúng số tiền **giảm mạnh** nhưng **không loại bỏ hoàn toàn** việc chuyển sai số tiền: một số app ngân hàng vẫn cho sửa số tiền, khách có thể lưu ảnh QR rồi chuyển lại, hai người cùng bàn có thể cùng quét. Các REQ về CK thiếu, CK thừa, mixed payment bên dưới là **lưới an toàn** cho những trường hợp này. Không xây thêm giao diện cho chúng ngoài thông báo.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-PAY-01 | GUEST hoặc STAFF gọi thanh toán khi phiên có ít nhất một món tính tiền. Trong cùng transaction: phiên → PAYMENT_REQUESTED, **tạo bill OPEN** với `total_amount` = tổng `line_total` các món tính tiền. Màn khách hiện bill và hai nút **Tiền mặt** / **Chuyển khoản**. Push SSE kênh `floor` "Bàn X gọi thanh toán — Y đ". Nếu phiên có giao dịch UNMATCHED mang `payment_code` của phiên (lý do `NO_PAYABLE_BILL`), hệ thống tự áp các giao dịch đó vào bill mới theo REQ-PAY-09 | GUEST, STAFF, System |
| REQ-PAY-02 | Phiên PAYMENT_REQUESTED không nhận đơn mới. Khách cần gọi thêm thì STAFF đưa phiên về OPEN (REQ-PAY-14) | System |
| REQ-PAY-03 | Bill hiển thị từng món theo giá snapshot, tổng tiền, đã nhận, còn thiếu | STAFF, OWNER, GUEST |
| REQ-PAY-04 | **Tiền mặt:** khách chọn "Tiền mặt" → `bills.preferred_method = CASH`, mọi PaymentRequest ACTIVE → SUPERSEDED, push `floor` "Bàn X thanh toán tiền mặt — Y đ" kèm âm thanh. STAFF ra bàn, nhập số tiền khách đưa (`tendered_amount`). Chỉ ghi nhận được tiền mặt khi phương thức đã chọn là Tiền mặt (REQ-PAY-21). Hệ thống tính `amount = min(tendered, còn thiếu)` và `change_amount = tendered − amount`, hiển thị số tiền thối. STAFF xác nhận → Payment CASH. Không tạo CashMovement (INV-10) | GUEST, STAFF |
| REQ-PAY-05 | **Mã thanh toán theo phiên** (PO chốt P-A): `payment_code = "TCF" + mã bàn chuẩn hóa 3 ký tự + 4 ký tự ngẫu nhiên`, ví dụ `TCFB05K7Q2`. Chỉ gồm chữ hoa không dấu và số, **không chứa tên khách hay ngày giờ**. Sinh một lần khi tạo phiên, UNIQUE, giữ nguyên khi hủy bill, sinh lại QR hay chuyển bàn. Cấu hình SePay nhận diện tiền tố `TCF` | System |
| REQ-PAY-06 | **Chuyển khoản trên điện thoại khách:** khách chọn "Chuyển khoản" → `preferred_method = TRANSFER`, tạo PaymentRequest với số tiền = còn thiếu. QR theo chuẩn VietQR: tài khoản quán (D-11), **số tiền cố định**, nội dung = `payment_code`. Hiện đồng hồ đếm ngược 15 phút; hết giờ QR ẩn, hiện nút "Tạo lại mã QR" (cùng mã thanh toán). Màn QR luôn có nút "Đổi phương thức" (REQ-PAY-21). **Hết hạn không ảnh hưởng việc ghi nhận tiền**: tiền về lúc nào cũng được khớp theo REQ-PAY-09 | GUEST, STAFF, System |
| REQ-PAY-07 | **Webhook** `POST /api/webhooks/sepay`: (1) xác thực `Authorization: Apikey`, so sánh constant-time, sai → 401; IP từ `CF-Connecting-IP` không thuộc whitelist SePay → 403. (2) Mở **một transaction duy nhất**: INSERT `bank_transactions` với `external_txn_id` = field `id` của SePay (trùng → rollback, trả thành công, không xử lý lại); `transferType = out` → OUTGOING; tìm mã `TCF[A-Z0-9]{7}` ở field `code`, rồi fallback sang `content`, không thấy → UNMATCHED; thấy → khớp theo REQ-PAY-09. (3) Commit xong mới trả HTTP 200 `{"success": true}`, trong vòng 30 giây. Lỗi bất kỳ ở bước (2) → rollback và trả HTTP 5xx để SePay gửi lại; không bao giờ có giao dịch đã lưu mà chưa được xử lý | System |
| REQ-PAY-08 | **Không có giảm giá ở v1.0**, với mọi role. Không có tặng món, không có hóa đơn 0đ. Số tiền bill chỉ thay đổi khi hủy món (REQ-ORD-13). Giảm giá sẽ được thiết kế lại ở v2.0 cùng chương trình khách thân thiết | — |
| REQ-PAY-09 | **Khớp tiền CK** (tìm phiên theo `payment_code`, khóa bill đang hiệu lực của phiên `FOR UPDATE`): (a) bill có Payment CK thủ công `PENDING_BANK` → **gắn** giao dịch vào Payment đó, nhiều cái thì ưu tiên cái có số tiền bằng đúng giao dịch, sau đó theo thứ tự tạo (FIFO); không tạo Payment mới; (b) bill OPEN hoặc PARTIALLY_PAID → tạo Payment TRANSFER với `amount = min(số nhận, còn thiếu)`, phần dư tạo Overpayment; (c) phiên chưa có bill nhận tiền được (đã hủy bill, chưa gọi thanh toán lại) → UNMATCHED lý do `NO_PAYABLE_BILL`, gắn `session_id`, tự áp vào bill kế tiếp của phiên (REQ-PAY-01); (d) bill PAID hoặc CLOSED, hoặc phiên đã CLOSED → UNMATCHED lý do `BILL_NOT_PAYABLE`. **Không bao giờ khớp theo số tiền** | System |
| REQ-PAY-10 | **CK thiếu:** bill PARTIALLY_PAID. Điện thoại khách hiện "Đã nhận X đ, còn thiếu Y đ" kèm **QR mới cho đúng phần còn thiếu**, hoặc khách chọn Tiền mặt cho phần còn lại. Màn bar báo "Bàn X chuyển khoản thiếu" | System |
| REQ-PAY-11 | **CK thừa:** bill PAID; Payment ghi đúng phần áp vào bill; phần dư thành Overpayment PENDING. **STAFF không có thao tác chi tiền thừa.** Điện thoại khách hiện "Thanh toán thành công. Quán sẽ hoàn lại X đ chuyển thừa" và ô để khách để lại SĐT hoặc STK (không bắt buộc). Màn STAFF hiện thông báo tương tự | System, GUEST, STAFF |
| REQ-PAY-12 | **OWNER xử lý Overpayment:** hoàn bằng CK (ghi nhận, chủ quán tự chuyển bằng app ngân hàng), hoàn tiền mặt tại quán (tạo CashMovement OVERPAY_REFUND trong ca đang mở hoặc khóa bán), hoặc đánh dấu "Khách không nhận lại" kèm ghi chú. Overpayment **không bao giờ là doanh thu** | OWNER |
| REQ-PAY-13 | **OWNER xử lý UNMATCHED:** "Gán vào bill" (bill phải OPEN, PARTIALLY_PAID, hoặc có Payment thủ công PENDING_BANK), áp dụng REQ-PAY-09; "Không liên quan quán" (IGNORED); hoặc "Đã trả lại người chuyển" (RETURNED), ghi phương thức trả: CK (chỉ ghi nhận) hoặc tiền mặt (sinh CashMovement `BANK_RETURN` trong ca đang mở hoặc khóa bán). Bắt buộc ghi chú | OWNER |
| REQ-PAY-14 | **Hủy bill OPEN** chưa nhận khoản nào: STAFF/OWNER, bắt buộc lý do. Bill → CANCELLED, phiên → OPEN, mọi PaymentRequest ACTIVE → SUPERSEDED, điện thoại khách hiện lại menu. Sau đó phiên gọi thêm món và gọi thanh toán lại thì hệ thống **tạo bill mới**, cùng `payment_code` | STAFF, OWNER |
| REQ-PAY-15 | **Hủy bill PARTIALLY_PAID:** chỉ OWNER, một thao tác duy nhất **"Hủy bill và trả lại khoản đã nhận"**: chọn cách trả cho từng khoản (tiền mặt hoặc CK), hệ thống tạo Refund loại `CANCEL_RETURN` (tiền mặt thì kèm CashMovement REFUND), bill → CANCELLED, phiên → OPEN, tất cả trong **một transaction**. Refund `CANCEL_RETURN` không trừ vào net sales | OWNER |
| REQ-PAY-16 | **Mixed payment (ngoại lệ):** một bill nhận nhiều Payment khác phương thức, xảy ra khi CK thiếu rồi trả nốt bằng tiền mặt. Bill PAID khi tổng `amount` ≥ `total_amount` | System |
| REQ-PAY-17 | **Xác nhận CK thủ công** (PO chốt P-B): **chỉ OWNER**, chỉ trên bill có phương thức đã chọn là Chuyển khoản, khi SePay lỗi hoặc khách báo đã chuyển nhưng QR chưa ẩn. Quy trình: (1) STAFF **chụp màn hình giao dịch CK trên điện thoại khách** bằng điện thoại của mình và đưa cho OWNER xem (ngoài hệ thống; STAFF không có thao tác nào trong app). (2) OWNER mở **màn quản trị**, chọn bàn đó, đối chiếu ảnh với app ngân hàng của quán (khuyến nghị: ảnh có thể bị làm giả, app ngân hàng thì không), nhập số tiền, đính kèm ảnh nếu muốn, bấm xác nhận → Payment `TRANSFER_MANUAL`, `reconcile_status = PENDING_BANK`. Webhook về sau đó gắn vào theo REQ-PAY-09a → RECONCILED. Ngân hàng về nhiều hơn số thủ công → Overpayment phần chênh. Về ít hơn, hoặc OWNER đánh dấu NOT_RECEIVED → dòng **"Thất thoát CK thủ công"** trong báo cáo ngày, gắn tên người xác nhận; doanh thu giữ nguyên. STAFF không có thao tác này; khi SePay lỗi mà OWNER vắng, khách trả tiền mặt | OWNER |
| REQ-PAY-18 | **Tự đóng bill** (PO chốt P-C): bill vừa PAID thì trong cùng transaction: bill → CLOSED, phiên → CLEANING, PaymentRequest ACTIVE → COMPLETED. Push `session:{id}` để điện thoại khách **ẩn QR** và hiện "Thanh toán thành công"; push `floor` "Bàn X đã thanh toán [tiền mặt/chuyển khoản] — Y đ" kèm âm thanh trên màn bar | System |
| REQ-PAY-19 | **Hoàn tiền (Refund loại `REFUND`):** chỉ OWNER, trên bill CLOSED, số tiền ≤ đã nhận − đã hoàn, bắt buộc lý do. Phương thức CASH: cần ca OPEN hoặc LOCKED, tạo CashMovement REFUND trong ca đó. Phương thức TRANSFER: chỉ ghi nhận (chủ quán tự chuyển). `business_date` = business date của ca chứa giao dịch hoàn (INV-09), hoặc ngày lịch VN nếu không có ca. **Không thay đổi báo cáo của ngày gốc** | OWNER |
| REQ-PAY-21 | **Phương thức đã chọn và "Đổi phương thức"** (PO chốt P-B 02/12/2026): (1) Bill có `preferred_method` = CASH hoặc TRANSFER, rỗng cho tới khi chọn lần đầu; mỗi lúc chỉ một phương thức. (2) **Chỉ thiết bị khách của phiên** chọn và đổi phương thức. Màn Tiền mặt ("Nhân viên sẽ đến bàn thu tiền") và màn QR đều có nút **"Đổi phương thức"** quay về màn chọn; QR ACTIVE → SUPERSEDED. Đổi không giới hạn số lần cho tới khi bill PAID. (3) **STAFF và OWNER không có API chọn hay đổi phương thức**, không có ngoại lệ: mọi phiên đều gọi món và thanh toán qua điện thoại khách (PO chốt 02/12/2026). (4) Mỗi lần chọn hoặc đổi lưu người thực hiện và thời điểm, push `floor` để sơ đồ bàn và màn bar cập nhật. STAFF và OWNER thấy phương thức đã chọn trên sơ đồ bàn, bill và dashboard. (5) STAFF chỉ nhập được Payment CASH khi phương thức đã chọn là Tiền mặt; khách đang chọn CK mà muốn trả tiền mặt thì khách tự bấm "Đổi phương thức". (6) Tiền CK về qua webhook **luôn được ghi nhận** dù phương thức đã chọn là gì, vì tiền đã vào tài khoản quán | GUEST, System |
| REQ-PAY-20 | Mọi thay đổi số tiền của bill (hủy món khi PARTIALLY_PAID) chuyển mọi PaymentRequest ACTIVE → SUPERSEDED. Điện thoại khách đang hiện QR tự đổi sang QR mới với số tiền mới (cùng mã thanh toán) và báo "Số tiền đã thay đổi" | System |

### 5.5. Module Ca làm việc và Đối soát tiền mặt

```text
Tiền mặt kỳ vọng = Đầu ca
                 + Σ payments.amount (method = CASH)
                 + Σ DEPOSIT
                 − Σ EXPENSE − Σ WITHDRAWAL − Σ REFUND − Σ OVERPAY_REFUND − Σ BANK_RETURN
Chênh lệch       = Tiền mặt đếm thực tế − Tiền mặt kỳ vọng
```

Chênh lệch âm là thiếu quỹ, dương là thừa quỹ.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-SHF-01 | MVP có một ca mỗi business date. Data model tách Shift khỏi BusinessDay. Ngoại lệ: OWNER được mở thêm ca trong cùng business date nếu ca trước đã CLOSED (ví dụ kết ca nhầm giữa ngày) | System, OWNER |
| REQ-SHF-02 | Mở ca bằng tay, bắt buộc nhập `opening_cash`. Không mở được khi còn ca OPEN hoặc LOCKED. `business_date` = ngày lịch VN của thời điểm mở | STAFF, OWNER |
| REQ-SHF-03 | Ghi CashMovement: loại EXPENSE (chi mua đồ), WITHDRAWAL (rút két), DEPOSIT (nạp tiền lẻ), số tiền, lý do bắt buộc. REFUND, OVERPAY_REFUND và BANK_RETURN chỉ được hệ thống sinh từ REQ-PAY-15/19, REQ-PAY-12 và REQ-PAY-13 | STAFF, OWNER |
| REQ-SHF-04 | **Khóa bán:** STAFF/OWNER bấm "Ngừng nhận khách", **hoặc** System tự khóa lúc 00:00 giờ VN → ca LOCKED. System kiểm tra theo ba cách để không bỏ sót: cron 00:00, kiểm tra khi server khởi động, và **kiểm tra ở mỗi request tạo phiên hoặc tạo đơn** (ca có business date < ngày hiện tại thì khóa ngay). Khi LOCKED: không tạo phiên, không nhận đơn; vẫn thu tiền (bill tự đóng), hủy món, đóng phiên, ghi quỹ; phiên PENDING tự CLOSED | STAFF, OWNER, System |
| REQ-SHF-05 | **Mở lại bán:** ca LOCKED do bấm nhầm được đưa về OPEN nếu chưa qua 00:00 của business date đó | STAFF, OWNER |
| REQ-SHF-06 | Màn ca của STAFF hiển thị số liệu vận hành: số đơn, số món, số bàn đang mở, số bàn đang dọn. **Không hiển thị bất kỳ số tiền tổng nào** (doanh thu, tiền mặt kỳ vọng, tổng CK). API trả dữ liệu cho STAFF cũng không chứa các số này | STAFF |
| REQ-SHF-07 | **Xác nhận kết ca (chỉ OWNER, PO chốt V1):** màn kết ca của OWNER hiện tiền mặt kỳ vọng theo từng vế của công thức, tổng CK tự động và CK thủ công trong ca, danh sách bàn còn vướng (REQ-SHF-09). OWNER đếm tiền trong két, đối chiếu tổng CK với app ngân hàng của quán, nhập `counted_cash` rồi bấm **"Xác nhận kết ca"**. Nhập số đếm và đóng ca là **một thao tác, một transaction**: không có bước nộp số đếm riêng, không sửa số đếm sau đó (sai thì ghi chú theo REQ-SHF-11). STAFF không có thao tác này | OWNER |
| REQ-SHF-08 | Chênh lệch có giá trị tuyệt đối **≥ ngưỡng** (mặc định 20.000đ, OWNER cấu hình) thì bắt buộc nhập lý do | OWNER |
| REQ-SHF-09 | Điều kiện đóng ca: ca LOCKED; không còn phiên PENDING, OPEN hoặc PAYMENT_REQUESTED; không còn bill OPEN hoặc PARTIALLY_PAID. Hệ thống liệt kê các bàn còn vướng. Màn kết ca có nút **"Đóng tất cả bàn đang dọn"** (CLEANING → CLOSED hàng loạt) và **"Đóng các phiên không có món tính tiền"** | System, STAFF, OWNER |
| REQ-SHF-10 | **Quên kết ca:** ca hôm trước vẫn LOCKED thì sáng hôm sau **OWNER** phải xác nhận kết ca cũ trước khi mở ca mới. Màn mở ca của STAFF hiện "Ca ngày X chưa kết, chờ chủ quán". Dashboard OWNER hiện "Ca ngày X chưa kết" | System, OWNER |
| REQ-SHF-11 | Ca CLOSED là bất biến. Điều chỉnh sau đó chỉ ghi dưới dạng ghi chú kèm người thực hiện | System |
| REQ-SHF-12 | Khi ca CLOSED: tính và lưu `expected_cash`, `variance`; cập nhật `product_sales_summary` cho business date đó | System |

### 5.6. Module Tài khoản, Thiết bị và Nhật ký

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-ACC-01 | Tạo, sửa, vô hiệu tài khoản (không xóa, INV-04): SĐT đăng nhập, password tạm, họ tên, role (OWNER, STAFF), `is_active`. Chỉ OWNER thao tác. Password ≥ 8 ký tự; PIN đúng 4 số do chính người dùng đặt, không chặn PIN dễ đoán. Tài khoản OWNER đầu tiên tạo bằng lệnh chạy trên máy chủ, không có API |
| REQ-ACC-02 | Password và PIN băm bằng Argon2id (ưu tiên) hoặc bcrypt. Không ghi password hay PIN vào bất kỳ log nào |
| REQ-ACC-03 | Tài khoản bị vô hiệu không đăng nhập được, **mọi phiên đăng nhập hiện có bị thu hồi ngay** (`token_version` tăng), nhưng vẫn hiển thị đúng trong lịch sử và nhật ký. "Đăng xuất mọi thiết bị": OWNER làm được cho mọi tài khoản, mỗi người làm được cho chính mình |
| REQ-ACC-04 | Đăng nhập sai 5 lần liên tiếp thì khóa tài khoản 15 phút |
| REQ-ACC-05 | OWNER kích hoạt, đặt tên và thu hồi màn bar (REQ-KDS). Danh sách màn bar hiển thị lần hoạt động cuối |
| REQ-ACC-06 | Đăng nhập bằng PIN chỉ trên máy đã tin cậy, lần đầu đăng nhập bắt buộc đổi password tạm và tự đặt PIN (mục 3.3) |
| REQ-ACC-07 | Không cho vô hiệu hoặc đổi role của **OWNER cuối cùng đang hoạt động**, kể cả khi chính OWNER đó thao tác |
| REQ-LOG-01 | Ghi `audit_logs` cho **mọi thao tác thay đổi dữ liệu theo INV-06**; danh sách sau chỉ là ví dụ, không phải giới hạn: gửi đơn, đổi trạng thái món, sinh QR, chọn phương thức thanh toán, hủy món (mọi loại), duyệt/từ chối hủy, tạo/hủy/đóng bill, nhận payment, xác nhận thủ công, đối soát, xử lý unmatched, xử lý overpayment, hoàn tiền, mở/khóa/mở lại/kết ca, ghi CashMovement, sửa giá, bật/tắt còn hàng, CRUD tài khoản, kích hoạt/thu hồi màn bar, duyệt/từ chối/đóng phiên, chuyển bàn, reset QR token |
| REQ-LOG-02 | Mỗi bản ghi gồm `actor_type`, `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at` (UTC) |
| REQ-LOG-03 | Nhật ký chỉ INSERT. Không có endpoint UPDATE hoặc DELETE, kể cả với OWNER |
| REQ-LOG-04 | OWNER lọc nhật ký theo người/thiết bị, loại thao tác và khoảng business date |
| REQ-LOG-05 | Nhật ký lưu tối thiểu 24 tháng |

### 5.7. Module Báo cáo và Dashboard

Chỉ OWNER xem các báo cáo trong module này.

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-RPT-01 | Mọi báo cáo gộp theo `business_date`. Tháng là tập các business date từ ngày 1 đến cuối tháng. Tổng tháng luôn bằng tổng các ngày trong tháng |
| REQ-RPT-02 | **Báo cáo ngày:** gross sales, hoàn tiền (thực hiện trong ngày), net sales; thu theo phương thức (TM, CK tự động, CK thủ công) tính theo `payments.amount` **của bill PAID/CLOSED**; dòng "Thu – trả lại do hủy bill" (Refund `CANCEL_RETURN`, không trừ net sales); dòng **"Thất thoát CK thủ công"** (Payment `TRANSFER_MANUAL` NOT_RECEIVED hoặc ngân hàng về ít hơn, kèm người xác nhận); tiền CK thừa (dòng riêng, không cộng vào doanh thu); số bill, số món, giá trị trung bình mỗi bill, revenue per cover khi có `guest_count`; hao hụt (số món và giá trị theo giá snapshot) |
| REQ-RPT-03 | Báo cáo tháng: tổng tháng và danh sách từng business date, cho drill-down |
| REQ-RPT-04 | Báo cáo quý và năm gộp từ các tháng |
| REQ-RPT-05 | Xếp hạng sản phẩm theo số lượng và theo doanh thu (tổng `line_total`), lọc theo khoảng business date và khung giờ |
| REQ-RPT-06 | Báo cáo đối soát ca: `opening_cash`, từng vế của công thức, `expected_cash`, `counted_cash`, chênh lệch, lý do |
| REQ-RPT-07 | Mọi báo cáo xuất CSV |
| REQ-RPT-08 | Báo cáo chỉ đọc, tính từ dữ liệu giao dịch (INV-05) |
| REQ-RPT-09 | Báo cáo lãi lỗ cần giá vốn, thuộc Phase 2 |
| REQ-RPT-10 | **Dashboard OWNER real-time** trên điện thoại: net sales hôm nay, so với cùng ngày tuần trước, số bàn đang mở, số đơn đang chờ trên bar, tiền mặt kỳ vọng hiện tại, trạng thái ca (kể cả "Ca ngày X chưa kết"), **số việc chờ OWNER** (hủy chờ duyệt, CK thủ công chờ đối soát, unmatched, overpayment). Cập nhật qua SSE |
| REQ-RPT-11 | **Danh sách kiểm soát** (chỉ xem, không push, không chấm điểm): (a) món hủy theo lý do và người hủy, tách "trước khi pha" / "sau khi pha", trạng thái duyệt; (b) CK thủ công (người xác nhận, số thủ công, số ngân hàng về) và trạng thái đối soát, PENDING_BANK quá 24 giờ đưa lên đầu; (c) giao dịch UNMATCHED và Overpayment chưa xử lý. OWNER thao tác duyệt/xử lý ngay trên danh sách |

## 6. State machine và luật chuyển trạng thái

Mọi transition thực thi trong **một database transaction**, khóa bản ghi cha bằng `SELECT ... FOR UPDATE` (Shift → Session → Bill). Sau khi khóa, **kiểm tra lại điều kiện**; điều kiện không còn đúng thì trả lỗi nghiệp vụ, không thực hiện.

### 6.1. TableSession

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | PENDING | GUEST | Quét QR bàn trống, ca OPEN |
| PENDING | OPEN | STAFF, OWNER | Duyệt phiên |
| PENDING | CLOSED | STAFF, OWNER | Từ chối |
| PENDING | CLOSED | System | Quá 10 phút, hoặc ca chuyển LOCKED |
| OPEN | PAYMENT_REQUESTED | GUEST, STAFF, OWNER | Có ≥ 1 món tính tiền. Tạo bill OPEN cùng transaction |
| OPEN | CLOSED | STAFF, OWNER | Không có món tính tiền |
| PAYMENT_REQUESTED | OPEN | STAFF, OWNER | Bill đang hiệu lực ở OPEN và chưa nhận khoản nào. Bill → CANCELLED cùng transaction (REQ-PAY-14) |
| PAYMENT_REQUESTED | OPEN | OWNER | Bill PARTIALLY_PAID, thao tác "Hủy bill và trả lại khoản đã nhận" (REQ-PAY-15) |
| PAYMENT_REQUESTED | CLEANING | System | Bill PAID. Bill → CLOSED cùng transaction (REQ-PAY-18) |
| CLEANING | CLOSED | STAFF, OWNER | Xác nhận đã dọn, đơn lẻ hoặc hàng loạt khi kết ca |

Chuyển bàn (REQ-TBL-15) đổi `table_id`, không đổi trạng thái.

### 6.2. Order

Trạng thái đơn chủ yếu **dẫn xuất từ món**; chỉ SERVED do người bấm.

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | PLACED | GUEST, STAFF, OWNER | Phiên OPEN, ca OPEN, mọi món còn hàng |
| PLACED | PREPARING | System | Có món đầu tiên IN_PROGRESS |
| PLACED, PREPARING | READY | System | Mọi món tính tiền đã DONE, còn ít nhất một món tính tiền |
| READY | SERVED | BAR, STAFF, OWNER | Bấm "Đã mang ra" |
| Bất kỳ | VOIDED | System | Không còn món tính tiền nào (kể cả đơn đã SERVED mà khách bỏ về) |

### 6.3. OrderItem

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| QUEUED | IN_PROGRESS | BAR, STAFF, OWNER | |
| IN_PROGRESS | DONE | BAR, STAFF, OWNER | |
| QUEUED | VOIDED | GUEST | Món của thiết bị đó, ≤ 60 giây từ lúc gửi, phiên còn OPEN |
| QUEUED, IN_PROGRESS | VOIDED | STAFF, OWNER | Lý do nhóm "Trước khi pha"; thỏa REQ-ORD-13 |
| DONE | VOID_PENDING | STAFF | Lý do nhóm "Sau khi pha"; thỏa REQ-ORD-13 |
| DONE | VOIDED | OWNER | Lý do nhóm "Sau khi pha"; thỏa REQ-ORD-13 |
| VOID_PENDING | VOIDED | OWNER | Duyệt |
| VOID_PENDING | VOID_REJECTED | OWNER | Từ chối, bắt buộc ghi chú |

DONE không quay lại IN_PROGRESS. Pha hỏng thì hủy món cũ (sau khi pha) và gửi món mới. Bill đã PAID hoặc CLOSED thì không hủy món nữa, dùng hoàn tiền.

### 6.4. Bill

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | OPEN | System | Phiên → PAYMENT_REQUESTED |
| OPEN | PARTIALLY_PAID | System | Nhận khoản đầu tiên, tổng đã nhận < `total_amount` |
| OPEN, PARTIALLY_PAID | PAID | System | Tổng đã nhận ≥ `total_amount` |
| OPEN | CANCELLED | STAFF, OWNER | Chưa nhận khoản nào, có lý do |
| PARTIALLY_PAID | CANCELLED | OWNER | Thao tác "Hủy bill và trả lại khoản đã nhận" (REQ-PAY-15): Refund `CANCEL_RETURN` bằng tổng đã nhận, có lý do, cùng transaction |
| PAID | CLOSED | System | Ngay khi PAID, cùng transaction (REQ-PAY-18) |

CLOSED là trạng thái cuối. Hoàn tiền không đổi trạng thái bill; số đã hoàn đọc từ bảng `refunds`.

### 6.5. Payment

Payment **không có state machine**: được tạo khi tiền đã nhận và không bao giờ đổi `amount`. Riêng Payment `TRANSFER_MANUAL` có trường đối soát:

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (tạo mới) | PENDING_BANK | OWNER | Xác nhận thủ công sau khi kiểm tra app ngân hàng của quán (REQ-PAY-17) |
| PENDING_BANK | RECONCILED | System, OWNER | Webhook khớp bill, hoặc OWNER gán giao dịch UNMATCHED |
| PENDING_BANK | NOT_RECEIVED | OWNER | Tiền không về; ghi vào dòng "Thất thoát CK thủ công" của báo cáo ngày |

### 6.6. PaymentRequest (QR)

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | ACTIVE | GUEST | Chọn "Chuyển khoản" hoặc "Tạo lại mã QR"; mọi PaymentRequest ACTIVE khác của bill → SUPERSEDED |
| ACTIVE | EXPIRED | System | Quá 15 phút (chỉ ảnh hưởng giao diện) |
| ACTIVE | SUPERSEDED | System | Sinh QR mới, đổi sang Tiền mặt, số tiền bill thay đổi, có khoản CK thiếu về, hoặc bill CANCELLED |
| ACTIVE | COMPLETED | System | Bill PAID (cùng transaction với REQ-PAY-18) |

### 6.7. Shift

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | OPEN | STAFF, OWNER | Không còn ca OPEN/LOCKED; nhập `opening_cash`. Ca thứ hai trong cùng business date chỉ OWNER |
| OPEN | LOCKED | STAFF, OWNER | Bấm "Ngừng nhận khách" |
| OPEN | LOCKED | System | Qua 00:00 của business date |
| LOCKED | OPEN | STAFF, OWNER | Chưa qua 00:00 của business date |
| LOCKED | CLOSED | OWNER | Bấm "Xác nhận kết ca": thỏa REQ-SHF-09, nhập `counted_cash` trong cùng thao tác, có lý do nếu chênh lệch ≥ ngưỡng |

### 6.8. BankTransaction

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | OUTGOING | System | `transferType = out` |
| (không có) | MATCHED | System | Khớp bill theo REQ-PAY-09 (a) hoặc (b) |
| (không có) | UNMATCHED | System | Không có mã, mã không tồn tại, phiên chưa có bill nhận tiền được (`NO_PAYABLE_BILL`), hoặc bill/phiên đã đóng (`BILL_NOT_PAYABLE`) |
| UNMATCHED | MATCHED | System | Lý do `NO_PAYABLE_BILL`, phiên tạo bill mới (REQ-PAY-01) |
| UNMATCHED | MATCHED | OWNER | Gán vào bill |
| UNMATCHED | IGNORED | OWNER | Không liên quan quán |
| UNMATCHED | RETURNED | OWNER | Đã trả lại người chuyển; ghi `return_method`. Tiền mặt → CashMovement `BANK_RETURN` |

### 6.9. Overpayment

| Từ | Sang | Ai |
| --- | --- | --- |
| (không có) | PENDING | System |
| PENDING | REFUNDED_TRANSFER | OWNER |
| PENDING | REFUNDED_CASH | OWNER (tạo CashMovement OVERPAY_REFUND) |
| PENDING | UNCLAIMED | OWNER (bắt buộc ghi chú) |

### 6.10. Luật cho các thao tác chạy song song

| Cặp chạy song song | Luật |
| --- | --- |
| Webhook CK ↔ OWNER xác nhận thủ công cùng bill | Ai khóa bill sau thì thấy trạng thái mới: webhook gặp Payment PENDING_BANK thì gắn vào (REQ-PAY-09a); xác nhận thủ công gặp bill PAID thì bị từ chối "Bill đã thanh toán" |
| Webhook CK ↔ hủy bill | Hủy trước → phiên không có bill nhận tiền được → UNMATCHED `NO_PAYABLE_BILL`, tự áp vào bill kế tiếp của phiên. Webhook trước → bill PARTIALLY_PAID → chỉ OWNER hủy được qua REQ-PAY-15; bill PAID → không hủy được |
| Hủy món ↔ khách đang CK theo QR | Mã thanh toán theo phiên nên không đổi. QR cũ SUPERSEDED, điện thoại khách tự đổi sang QR số tiền mới. Tiền theo QR cũ về vẫn khớp bill; thiếu thì PARTIALLY_PAID, thừa thì Overpayment |
| Khách chọn Tiền mặt ↔ CK đang về | Webhook vẫn khớp bill. STAFF tới bàn thấy số "còn thiếu" đã cập nhật qua SSE; bill đủ thì tự đóng, STAFF không thu thêm |
| Hai người cùng bàn quét cùng QR | Người đầu đủ tiền → bill PAID/CLOSED. Giao dịch thứ hai về → UNMATCHED `BILL_NOT_PAYABLE` → OWNER trả lại (REQ-PAY-13) |
| System tự đóng phiên PENDING ↔ STAFF duyệt | Kiểm tra lại trạng thái sau khi khóa; đã CLOSED thì báo "Phiên đã hết hạn" |
| Khóa bán 00:00 ↔ khách đang gửi đơn | Khóa ca trước khi tạo đơn; ca LOCKED thì từ chối đơn |
| Khách tự hủy ↔ bar chuyển IN_PROGRESS | Khóa theo OrderItem; ai sau thì thấy trạng thái mới |

## 7. Yêu cầu phi chức năng

### 7.1. Hiệu năng

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-01 | Menu khách đạt LCP < 2,5 giây ở p75 trên 4G, máy tầm trung | Lighthouse, số liệu người dùng thực |
| REQ-NFR-02 | API đọc < 300 ms ở p95; API ghi < 500 ms ở p95 | Log thời gian phản hồi phía server |
| REQ-NFR-03 | Đơn mới hiện trên màn bar < 2 giây ở p95 kể từ lúc khách bấm gửi | Chênh lệch timestamp |
| REQ-NFR-04 | Sinh mã VietQR < 2 giây | Đo phía server |
| REQ-NFR-05 | Từ lúc ngân hàng ghi nhận tới lúc bill PAID < 15 giây ở p95 (SLO, phụ thuộc SePay) | Báo cáo hằng tháng |

### 7.2. Quy mô

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-06 | Tối đa 40 bàn (gồm bàn Quầy) |
| REQ-NFR-07 | 100 phiên khách đồng thời giờ cao điểm |
| REQ-NFR-08 | 40 đơn/phút giờ cao điểm mà vẫn giữ REQ-NFR-03 |
| REQ-NFR-09 | Dữ liệu 3 năm vẫn cho báo cáo tháng < 3 giây |

### 7.3. Bảo mật

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-10 | Toàn bộ lưu lượng qua TLS 1.2+ (Cloudflare đầu cuối, Tunnel đến VPS) |
| REQ-NFR-11 | Đạt OWASP ASVS mức 1 trước production |
| REQ-NFR-12 | Không có lỗ hổng OWASP Top 10 mức cao/nghiêm trọng khi quét trước phát hành |
| REQ-NFR-13 | Password và PIN băm Argon2id hoặc bcrypt với tham số khuyến nghị hiện hành |
| REQ-NFR-14 | Không lưu thông tin thẻ ngân hàng |
| REQ-NFR-15 | **Rate limit không dựa trên IP cho luồng khách và nhân viên**, vì cả quán đi ra internet bằng một IP. Theo device token khách: 60 request ghi/phút. Theo tài khoản: 120 request/phút. Endpoint chưa xác thực (quét QR, tải menu): 600 request/phút/IP. Đăng nhập: 10 lần/phút/tài khoản và 60 lần/phút/IP. Webhook: 100 request/phút |
| REQ-NFR-16 | Webhook xác thực bằng header `Authorization: Apikey <key>` (so sánh constant-time) **và** IP từ `CF-Connecting-IP` thuộc whitelist SePay. VPS không mở cổng nào, chỉ nhận request qua Tunnel, nên header này không giả mạo được |
| REQ-NFR-17 | Xử lý dữ liệu cá nhân (SĐT nhân viên, SĐT/STK khách trong Overpayment) theo Nghị định 13/2023/NĐ-CP; rà văn bản mới nhất trước production |

### 7.4. Độ tin cậy và sao lưu

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-18 | Khả dụng tối thiểu 99,5% trong giờ mở cửa (06:00–23:00) |
| REQ-NFR-19 | `pg_dump` **15 phút/lần**, mã hóa, đẩy lên Cloudflare R2. Giữ bản 15 phút trong 48 giờ và một bản mỗi ngày trong 30 ngày |
| REQ-NFR-20 | RPO ≤ 15 phút; RTO ≤ 2 giờ |
| REQ-NFR-21 | Diễn tập khôi phục từ R2 sang một VPS trống ít nhất mỗi quý, có biên bản |

### 7.5. Khả dụng và giao diện

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-22 | Khách hoàn tất đơn một món trong ≤ 6 chạm từ màn menu | Đếm thao tác |
| REQ-NFR-23 | Nhân viên thu tiền một bill trong ≤ 4 chạm trên điện thoại | Đếm thao tác |
| REQ-NFR-24 | SUS ≥ 68 với ≥ 5 người dùng thực | Khảo sát SUS |
| REQ-NFR-25 | WCAG 2.1 AA về tương phản và vùng chạm | Công cụ tự động + kiểm tra tay |
| REQ-NFR-26 | Chrome và Safari hai phiên bản gần nhất, màn hình từ 360 px. Giao diện STAFF và OWNER **thiết kế cho điện thoại trước** | Thiết bị thực |
| REQ-NFR-27 | Toàn bộ tiếng Việt, tiền định dạng Việt Nam | Kiểm tra tay |

### 7.6. Thời gian thực và thông báo

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-28 | SSE qua một process Node.js. Kênh: `kitchen`, `floor`, `session:{id}`, `owner`. Response có `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`. Server gửi heartbeat **mỗi 15 giây** (Cloudflare cắt kết nối im lặng sau 100–125 giây). Client dùng EventSource, tự reconnect; sau reconnect gọi REST snapshot để đồng bộ, không replay event | Kiểm tra end-to-end qua Cloudflare |
| REQ-NFR-29 | Màn bar phát âm thanh cho: đơn mới, phiên chờ duyệt, gọi nhân viên, gọi thanh toán, đơn quá 10 phút. OWNER bật tắt từng loại | Kiểm tra tay |
| REQ-NFR-30 | **Màn bar luôn sáng (always-on display) trong giờ mở cửa.** Có nút **"Bắt đầu"** khi mở để mở khóa âm thanh của trình duyệt. Dùng Screen Wake Lock và **tự xin lại** mỗi khi màn bar quay lại foreground (trình duyệt tự nhả wake lock khi tab bị ẩn). Chạy toàn màn hình dưới dạng PWA đã cài. Hiện banner đỏ kèm âm báo khi mất kết nối quá 10 giây. Thiết bị được thiết lập theo mục 10.6 | Tablet để yên **8 giờ liên tục** (không ai chạm) vẫn sáng màn hình và nhận đơn có âm thanh |
| REQ-NFR-31 | Điện thoại STAFF nhận cập nhật real-time **khi app đang mở**. MVP không có push notification khi khóa máy; màn bar là kênh báo hiệu chính | — |

### 7.7. Vận hành và giám sát

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-32 | Structured log JSON cho mọi request, webhook, lỗi. Log kỹ thuật tách khỏi nhật ký nghiệp vụ |
| REQ-NFR-33 | Cảnh báo kỹ thuật (gửi dev, không phải chủ quán) khi: lỗi API > 5% trong 5 phút; webhook lỗi liên tiếp; backup 15 phút thất bại 2 lần liên tiếp; DB query p95 > 1 giây |
| REQ-NFR-34 | Schema quản lý bằng migration tool (Prisma Migrate hoặc Drizzle). Migration phải backward-compatible |

### 7.8. PWA và chịu lỗi mạng

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-35 | PWA có manifest, cài ra màn hình chính được. Service worker cache menu và ảnh (read-only). Mọi thao tác ghi yêu cầu online |
| REQ-NFR-36 | CSP và CORS chỉ cho origin của ứng dụng và domain cổng thanh toán |
| REQ-NFR-37 | Ứng dụng STAFF cache read-only danh sách đơn đang chờ và tổng tạm tính các phiên, đủ vận hành thủ công khi mất kết nối < 15 phút |

### 7.9. Hạ tầng

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-38 | Docker Compose gồm `app`, `db`, `cloudflared`, `backup`. Chỉ `cloudflared` có kết nối ra internet để nhận request; firewall VPS chặn mọi cổng vào trừ SSH (giới hạn IP hoặc dùng Cloudflare Access) |
| REQ-NFR-39 | Domain dùng nameserver Cloudflare. Bật HTTP/2. Không bật cache cho `/api/*` và đường dẫn SSE |
| REQ-NFR-40 | Server đặt `TZ=UTC`; mọi tính toán ngày dùng thư viện múi giờ với `Asia/Ho_Chi_Minh` |
| REQ-NFR-41 | **Lưu file trên Cloudflare R2**, không lưu trên đĩa VPS: bucket **riêng tư** cho ảnh xác nhận CK thủ công (chỉ truy cập qua link tạm có hạn ≤ 10 phút, chỉ OWNER), bucket **công khai** cho ảnh menu. DB chỉ lưu khóa object |
| REQ-NFR-42 | **Hai môi trường** (PO chốt V4): `staging` và `production` là hai stack Docker Compose tách biệt dùng chung một file Compose (DB, tunnel hostname, bucket R2, API key SePay, tài khoản ngân hàng riêng). Sprint 0–6: staging chạy trên máy dev qua named tunnel `staging.{domain}`, chưa có production. Từ Sprint 7: cả hai stack chạy trên cùng VPS. Staging không bao giờ trỏ vào tài khoản ngân hàng của quán. Mọi thay đổi chạm vào thanh toán phải qua kế hoạch kiểm thử thanh toán (`docs/Checklist/Kế hoạch kiểm thử thanh toán.md`) trên staging trước khi lên production |

## 8. Mô hình dữ liệu tham chiếu

Mô hình logic. Mọi cột tiền `BIGINT` VND. Mọi timestamp UTC (`timestamptz`). Mọi bảng có `id` (UUID hoặc BIGSERIAL) và `created_at`.

### 8.1. Nhóm Danh mục

```text
categories(id, name, sort_order, archived_at)
products(id, category_id FK, name, image_url, description, station,
         is_available, is_featured, archived_at)
product_variants(id, product_id FK, name, price BIGINT, is_available,
                 sort_order, archived_at)
option_groups(id, name, is_required, min_select, max_select, archived_at)
product_option_groups(product_id FK, option_group_id FK, sort_order)
   -- PK (product_id, option_group_id)
modifiers(id, option_group_id FK, name, price_delta BIGINT,
          is_available, sort_order, archived_at)
```

### 8.2. Nhóm Bàn và Phiên

```text
tables(id, code UNIQUE, name, area, capacity, is_counter BOOLEAN,
       qr_token UNIQUE, archived_at)
table_sessions(id, table_id FK, shift_id FK, status, guest_count, join_code,
               payment_code UNIQUE,
               opened_at, opened_by_type, opened_by,
               approved_at, approved_by FK, closed_at, closed_by_type, closed_by,
               close_reason)
   -- UNIQUE partial index: (table_id) WHERE status <> 'CLOSED'
guest_devices(id UUID, session_id FK, is_host, joined_at, last_seen_at,
              failed_join_attempts, blocked_until, user_agent)
bar_devices(id, label, token_hash, activated_by FK, activated_at,
            revoked_at, revoked_by FK, last_seen_at)
```

### 8.3. Nhóm Đơn hàng

```text
orders(id, session_id FK, shift_id FK, business_date DATE, order_no,
       status, source, device_id FK NULL, created_by FK NULL,
       placed_at, served_at, served_by_type, served_by)
order_items(id, order_id FK, product_id FK, variant_id FK,
            product_name_snapshot, variant_name_snapshot,
            unit_price_snapshot BIGINT, qty, line_total BIGINT,
            status, note,
            void_reason_id FK NULL, void_note,
            voided_by_type, voided_by, voided_at,
            void_reviewed_by FK NULL, void_reviewed_at, void_review_note)
order_item_modifiers(id, order_item_id FK, modifier_id FK,
                     name_snapshot, price_delta_snapshot BIGINT)
void_reasons(id, label, stage, sort_order, archived_at)
   -- stage: BEFORE_MADE | AFTER_MADE
```

`line_total = (unit_price_snapshot + Σ price_delta_snapshot) × qty`.

### 8.4. Nhóm Hóa đơn và Thanh toán

```text
bills(id, session_id FK, shift_id FK, business_date DATE, status,
      total_amount BIGINT, paid_amount BIGINT, preferred_method NULL,
      method_set_by_type NULL, method_set_by NULL, method_set_at NULL,
      -- preferred_method: CASH | TRANSFER (REQ-PAY-21); lịch sử đổi đọc từ audit_logs
      opened_at, paid_at, closed_at, closed_by FK NULL,
      cancelled_at, cancelled_by FK NULL, cancel_reason)
   -- UNIQUE partial index: (session_id) WHERE status <> 'CANCELLED'
payment_requests(id, bill_id FK, amount BIGINT, payment_code, status,
                 expires_at, created_by_type, created_by, created_at)
   -- payment_code sao từ table_sessions.payment_code
payments(id, bill_id FK, shift_id FK, method, amount BIGINT,
         tendered_amount BIGINT NULL, change_amount BIGINT NULL,
         bank_transaction_id FK UNIQUE NULL,
         manual_proof_url NULL, reconcile_status NULL,
         reconciled_at, reconciled_by_type, reconciled_by,
         received_at, created_by_type, created_by)
   -- method: CASH | TRANSFER | TRANSFER_MANUAL
   -- reconcile_status: PENDING_BANK | RECONCILED | NOT_RECEIVED (chỉ TRANSFER_MANUAL)
bank_transactions(id, external_txn_id UNIQUE, direction, amount BIGINT,
                  content, code, reference_code, transaction_at, raw JSONB,
                  status, unmatched_reason, session_id FK NULL, bill_id FK NULL,
                  return_method NULL,
                  resolved_by FK NULL, resolved_at, resolution_note, received_at)
   -- unmatched_reason: NO_CODE | UNKNOWN_CODE | NO_PAYABLE_BILL | BILL_NOT_PAYABLE
   -- return_method: CASH | TRANSFER (chỉ khi RETURNED)
overpayments(id, bill_id FK, bank_transaction_id FK, business_date DATE,
             amount BIGINT, status,
             customer_contact, resolved_by FK NULL, resolved_at, resolution_note)
refunds(id, bill_id FK, shift_id FK NULL, business_date DATE, kind, amount BIGINT,
        method, reason, created_by FK, created_at)
   -- kind: REFUND (trừ net sales) | CANCEL_RETURN (hủy bill, không trừ net sales)
   -- method: CASH | TRANSFER
```

`payments.bank_transaction_id UNIQUE` bảo đảm một giao dịch ngân hàng chỉ thành một Payment. `bank_transactions.external_txn_id UNIQUE` thực thi INV-07.

### 8.5. Nhóm Ca làm việc

```text
business_days(id, business_date DATE UNIQUE)
shifts(id, business_day_id FK, status,
       opening_cash BIGINT, expected_cash BIGINT NULL,
       counted_cash BIGINT NULL, variance BIGINT NULL, variance_reason,
       opened_at, opened_by FK, locked_at, locked_by_type, locked_by,
       closed_at, closed_by FK)
   -- UNIQUE partial index: ((true)) WHERE status IN ('OPEN','LOCKED')
cash_movements(id, shift_id FK, type, amount BIGINT, reason,
               refund_id FK NULL, overpayment_id FK NULL,
               bank_transaction_id FK NULL,
               created_by FK, created_at)
   -- type: EXPENSE | WITHDRAWAL | DEPOSIT | REFUND | OVERPAY_REFUND | BANK_RETURN
```

### 8.6. Nhóm Hệ thống

```text
accounts(id, phone UNIQUE, password_hash, pin_hash, full_name, role,
         is_active, token_version INT, failed_login_count, locked_until,
         must_change_password BOOLEAN, last_login_at)
   -- role: OWNER | STAFF. pin_hash NULL khi chưa đặt PIN
trusted_devices(id, account_id FK, token_hash UNIQUE, token_version INT,
                label, created_at, last_used_at, expires_at, revoked_at)
   -- máy đã tin cậy cho đăng nhập PIN (REQ-ACC-06); hết hiệu lực khi
   -- token_version của tài khoản khác giá trị đã lưu
audit_logs(id, actor_type, actor_id NULL, action, entity_type, entity_id,
           before_json JSONB, after_json JSONB, created_at)
   -- actor_type: ACCOUNT | GUEST_DEVICE | BAR_DEVICE | SYSTEM
   -- actor_id là tham chiếu đa hình (không FK)
idempotency_keys(actor_scope, key, endpoint, request_hash, status,
                 response JSONB, created_at, expires_at)
   -- PK (actor_scope, key)
product_sales_summary(product_id FK, business_date DATE,
                      qty_sold, gross_revenue BIGINT)
   -- PK (product_id, business_date)
settings(key TEXT PK, value JSONB)
   -- cash_variance_threshold, sound_config, pending_session_timeout_min,
   -- qr_display_ttl_min, guest_void_window_sec
```

### 8.7. Quan hệ chính

| Quan hệ | Loại | Ghi chú |
| --- | --- | --- |
| Category → Product | 1:N | |
| Product → ProductVariant | 1:N | Tối thiểu 1 |
| Product ↔ OptionGroup | N:M | Qua `product_option_groups` |
| OptionGroup → Modifier | 1:N | |
| Table → TableSession | 1:0..N | Tối đa 1 phiên chưa CLOSED |
| TableSession → GuestDevice | 1:N | |
| TableSession → Order → OrderItem | 1:N:N | |
| TableSession → Bill | 1:0..N | Tối đa 1 bill không CANCELLED. Mọi bill của phiên dùng chung `payment_code` |
| TableSession → BankTransaction | 1:0..N | Qua `payment_code`, kể cả giao dịch UNMATCHED `NO_PAYABLE_BILL` |
| Bill → PaymentRequest / Payment / Refund / Overpayment | 1:N | |
| BankTransaction → Payment | 1:0..1 | |
| BusinessDay → Shift | 1:N | MVP thường 1:1 |
| Shift → TableSession, Order, Bill, Payment, CashMovement | 1:N | |

## 9. Tiêu chí chấp nhận

Mỗi AC là một ca kiểm thử. QA dùng trực tiếp làm test case; dev dùng làm định nghĩa hoàn thành.

**AC-01 — REQ-PRD-08, archive không làm hỏng đơn cũ.** Cho một đơn đã thanh toán chứa Cà phê sữa size M giá 29.000. Khi OWNER đổi giá thành 35.000 rồi archive sản phẩm. Thì đơn cũ vẫn hiển thị 29.000, báo cáo ngày cũ không đổi, món biến mất khỏi menu khách.

**AC-02 — INV-07, webhook trùng.** Cho bill B phải trả 100.000 đã hiện QR. Khi SePay gửi cùng giao dịch (cùng `id`) ba lần. Thì có đúng một `bank_transactions`, đúng một Payment 100.000, bill PAID đúng một lần, cả ba lần đều nhận HTTP 200 với `{"success": true}`.

**AC-03 — INV-08, double-submit.** Cho khách bấm gửi đơn ba lần cùng `Idempotency-Key`. Thì có đúng một Order, màn bar một ticket, hai request sau trả kết quả lần đầu.

**AC-04 — REQ-PAY-10, CK thiếu.** Cho bill 100.000. Khi nhận giao dịch 80.000 có mã thanh toán của phiên. Thì bill PARTIALLY_PAID, còn thiếu 20.000, phiên vẫn PAYMENT_REQUESTED; điện thoại khách hiện "Đã nhận 80.000 đ, còn thiếu 20.000 đ" kèm QR mới 20.000 (cùng mã); STAFF thu nốt bằng tiền mặt được.

**AC-05 — REQ-PAY-11, CK thừa.** Cho bill 100.000. Khi nhận giao dịch 120.000 có mã thanh toán của phiên. Thì Payment TRANSFER 100.000, bill PAID rồi tự CLOSED, Overpayment 20.000 PENDING, net sales tăng đúng 100.000, cột CK báo cáo ngày ghi 100.000, dòng "CK thừa" ghi 20.000; điện thoại khách báo quán sẽ hoàn 20.000 và có ô để lại SĐT/STK; màn STAFF không có nút chi tiền thừa.

**AC-06 — REQ-PAY-09, không khớp mã.** Cho giao dịch tiền vào không chứa mã `TCF` hợp lệ, số tiền trùng với một bill đang chờ. Thì giao dịch UNMATCHED, không bill nào thay đổi.

**AC-07 — REQ-PAY-16, mixed payment.** Cho bill 100.000. Khi khách CK 80.000, rồi đưa 50.000 tiền mặt. Thì Payment CASH có `amount` 20.000, `tendered` 50.000, `change` 30.000; bill PAID; báo cáo ngày CK 80.000, TM 20.000; tiền mặt kỳ vọng tăng 20.000.

**AC-08 — REQ-SHF-06, REQ-SHF-07, chỉ OWNER kết ca.** Cho ca đang mở có doanh thu tiền mặt và CK. Khi STAFF mở màn ca. Thì không có số tiền tổng nào hiển thị, response API cũng không chứa. Khi STAFF gọi thẳng API kết ca. Thì HTTP 403. Khi OWNER mở màn kết ca. Thì thấy tiền mặt kỳ vọng theo từng vế và tổng CK.

**AC-09 — REQ-SHF-08, ngưỡng chênh lệch.** Cho `opening_cash` 500.000, thu TM 2.000.000, EXPENSE 150.000, REFUND 50.000, ngưỡng 20.000. Khi OWNER nhập `counted_cash` 2.280.000 và bấm "Xác nhận kết ca". Thì kỳ vọng 2.300.000, chênh lệch −20.000, hệ thống bắt buộc nhập lý do (vì |−20.000| ≥ 20.000).

**AC-10 — REQ-SHF-09, còn bàn chưa thanh toán.** Cho ca LOCKED và một phiên PAYMENT_REQUESTED. Khi OWNER bấm "Xác nhận kết ca". Thì bị từ chối, bàn đó được liệt kê, ca vẫn LOCKED.

**AC-11 — REQ-ORD-05, hết hàng.** Cho Trà đào size L bị tắt sau khi khách đã thêm vào giỏ. Khi khách gửi đơn. Thì đơn bị từ chối, nêu rõ Trà đào size L, các món còn lại giữ trong giỏ.

**AC-12 — REQ-TBL-05, quán chưa nhận khách.** Cho không có ca, hoặc ca đang LOCKED. Khi khách quét QR. Thì không tạo phiên, khách thấy thông báo, không thêm được món vào giỏ.

**AC-13 — token phiên hết hiệu lực.** Cho phiên đã CLOSED. Khi thiết bị khách dùng token cũ gửi đơn. Thì HTTP 401, khách được yêu cầu quét lại QR.

**AC-14 — REQ-ORD-09, REQ-TBL-08, nhiều thiết bị.** Cho thiết bị A và B cùng phiên, mỗi thiết bị gửi một đơn. Khi A thử hủy món của B trong 60 giây. Thì bị từ chối. Khi thiết bị C quét QR bàn đó. Thì C phải nhập join code; nhập sai 5 lần thì bị khóa 10 phút.

**AC-15 — INV-06, truy vết người.** Cho STAFF A và B đăng nhập trên điện thoại riêng. Khi A hủy một món, B thu tiền một bill, màn bar đổi trạng thái một món. Thì `audit_logs` ghi đúng A, B và `BAR_DEVICE` với tên thiết bị; OWNER lọc được theo từng người.

**AC-16 — INV-09, REQ-SHF-04, khóa bán 00:00.** Cho ca mở 06:10 ngày 30/11. Khi có đơn lúc 22:50 ngày 30/11, không ai bấm kết ca, và lúc 00:05 ngày 01/12 có khách quét QR. Thì đơn 22:50 thuộc business date 30/11; ca tự LOCKED; khách 00:05 thấy thông báo quán chưa nhận khách. Khi STAFF đến lúc 06:00 ngày 01/12. Thì không mở được ca mới, màn hiện "Ca ngày 30/11 chưa kết, chờ chủ quán". Khi OWNER xác nhận kết ca 30/11. Thì STAFF mở được ca mới có business date 01/12. Tổng tháng 11 bằng tổng các ngày tháng 11.

**AC-17 — REQ-PAY-17, webhook trễ sau xác nhận thủ công.** Cho bill 100.000, SePay chậm, OWNER thấy tiền trong app ngân hàng của quán và xác nhận thủ công, bill PAID và tự CLOSED. Khi 20 phút sau webhook 100.000 có mã thanh toán của phiên về. Thì giao dịch được gắn vào Payment thủ công (RECONCILED), **không** tạo Payment thứ hai, **không** tạo Overpayment, net sales chỉ tăng 100.000 một lần. Khi STAFF đăng nhập và mở bill bất kỳ. Thì không có nút xác nhận CK thủ công.

**AC-18 — REQ-NFR-28, SSE reconnect.** Cho màn bar đang kết nối qua Cloudflare, mạng ngắt 30 giây, trong lúc đó có hai đơn mới. Khi mạng phục hồi. Thì EventSource tự reconnect, client gọi snapshot, màn bar hiển thị đủ hai đơn.

**AC-19 — REQ-PAY-14, tạo bill mới sau khi hủy.** Cho phiên PAYMENT_REQUESTED với bill OPEN chưa nhận tiền. Khi STAFF hủy bill, khách gọi thêm một món rồi gọi thanh toán lại. Thì bill thứ hai được tạo với `total_amount` gồm cả món mới; bill thứ nhất vẫn tồn tại ở CANCELLED.

**AC-20 — REQ-PAY-06, QR hết hạn nhưng tiền vẫn về.** Cho QR hiện lúc 10:00. Khi giao dịch có mã thanh toán của phiên về lúc 10:20. Thì bill vẫn được ghi nhận tiền.

**AC-21 — REQ-PAY-09c, REQ-PAY-01, tiền về khi bill vừa bị hủy.** Cho bill 100.000 bị hủy lúc 10:00, phiên về OPEN. Khi giao dịch 100.000 có mã thanh toán của phiên về lúc 10:01. Thì giao dịch UNMATCHED lý do `NO_PAYABLE_BILL`, gắn `session_id`, không có Payment. Khi khách gọi thanh toán lại lúc 10:05 với bill mới 100.000. Thì giao dịch tự áp vào bill mới, bill PAID rồi tự CLOSED. Khi một giao dịch khác có mã của một phiên đã CLOSED về. Thì UNMATCHED lý do `BILL_NOT_PAYABLE`, xuất hiện trong danh sách kiểm soát.

**AC-22 — REQ-PAY-07, tiền ra.** Khi SePay gửi giao dịch `transferType = out` có nội dung chứa mã thanh toán của một phiên đang chờ. Thì giao dịch OUTGOING, bill không đổi.

**AC-23 — REQ-ORD-10, REQ-ORD-11, khách bỏ về.** Cho phiên có 2 món DONE chưa thanh toán và khách đã bỏ về. Khi STAFF hủy hai món với lý do "Khách bỏ về". Thì hai món VOID_PENDING, phiên đóng được, ca kết được. Khi OWNER duyệt một món, từ chối một món. Thì báo cáo hao hụt có một món; danh sách kiểm soát có một món "không chấp nhận lý do" gắn tên STAFF; net sales không đổi.

**AC-24 — REQ-ORD-13, REQ-PAY-20, khóa hủy khi bill đã mở.** Cho bill OPEN 100.000 đã hiện QR. Khi STAFF hủy một món 30.000. Thì bị từ chối "Hãy hủy bill trước". Khi STAFF hủy bill, hủy món, gọi thanh toán lại. Thì bill mới 70.000 với **cùng mã thanh toán**; QR cũ SUPERSEDED; thiết bị khách thấy "Số tiền đã thay đổi" và QR mới 70.000.

**AC-25 — REQ-PAY-19, hoàn tiền một phần.** Cho bill CLOSED ngày 30/11 trị giá 100.000. Khi OWNER hoàn tiền mặt 30.000 ngày 02/12. Thì net sales ngày 30/11 không đổi; net sales ngày 02/12 giảm 30.000; ca 02/12 có CashMovement REFUND 30.000; tiền mặt kỳ vọng ca 02/12 giảm 30.000. Hoàn thêm 80.000 thì bị từ chối (vượt số còn hoàn được).

**AC-26 — REQ-SHF-04, REQ-SHF-05, khóa bán thủ công.** Cho STAFF bấm "Ngừng nhận khách" lúc 22:45 khi còn một bàn PAYMENT_REQUESTED. Thì khách mới quét QR bị chặn; bàn còn lại vẫn thu tiền được, bill tự đóng. Khi STAFF bấm "Mở lại bán" lúc 22:50. Thì ca về OPEN.

**AC-27 — REQ-ACC-03, thu hồi đăng nhập.** Cho STAFF A đang đăng nhập trên điện thoại. Khi OWNER vô hiệu tài khoản A. Thì request kế tiếp từ điện thoại A nhận HTTP 401.

**AC-28 — REQ-NFR-15, rate limit.** Cho 100 thiết bị khách dùng chung một IP công cộng, tổng 40 đơn/phút. Thì không request hợp lệ nào bị chặn bởi rate limit.

**AC-29 — REQ-TBL-15, chuyển bàn.** Cho phiên ở B05 có 2 đơn, bàn B07 trống. Khi STAFF chuyển phiên sang B07. Thì B07 có phiên với đủ 2 đơn; B05 trống; thiết bị khách vẫn gọi món được; audit log có thao tác chuyển bàn.

**AC-30 — REQ-TBL-05, REQ-PAY-18, bán tại quầy.** Khi khách mang về quét QR dán tại quầy (Quầy-01), STAFF duyệt phiên, khách gọi món và chọn "Tiền mặt" trên điện thoại, STAFF xác nhận thu đủ. Thì đơn lên màn bar; bill tự CLOSED, không có bước "Đóng bill"; doanh thu ghi vào ca hiện tại. Khi STAFF gọi API mở phiên trực tiếp. Thì không có endpoint đó.

**AC-31 — REQ-PAY-04, tiền thối.** Cho bill 85.000. Khi khách đưa 500.000. Thì Payment CASH `amount` 85.000, `tendered` 500.000, `change` 415.000; tiền mặt kỳ vọng tăng đúng 85.000.

**AC-32 — REQ-NFR-16, xác thực webhook.** Khi webhook có Apikey sai. Thì HTTP 401 và ghi log. Khi `CF-Connecting-IP` không thuộc whitelist. Thì HTTP 403 và ghi log. Không có `bank_transactions` nào được tạo trong cả hai trường hợp.

**AC-33 — REQ-PAY-06, REQ-PAY-18, chuyển khoản đúng luồng.** Cho bàn B05 gọi thanh toán bill 85.000. Khi khách chọn "Chuyển khoản". Thì điện thoại khách hiện QR tài khoản quán, số tiền 85.000 cố định, nội dung là mã thanh toán của phiên, đồng hồ 15:00 đếm ngược. Khi khách quét và chuyển đúng. Thì trong **≤ 15 giây** kể từ lúc SePay gửi webhook: QR trên điện thoại khách tự ẩn và hiện "Thanh toán thành công"; màn bar phát âm thanh và hiện "Bàn B05 đã chuyển khoản thành công — 85.000 đ"; bill CLOSED; bàn B05 sang "đang dọn".

**AC-34 — REQ-PAY-04, tiền mặt đúng luồng.** Cho bàn B05 gọi thanh toán bill 85.000. Khi khách chọn "Tiền mặt". Thì màn bar và điện thoại STAFF báo "Bàn B05 thanh toán tiền mặt — 85.000 đ"; điện thoại khách hiện "Nhân viên sẽ đến bàn thu tiền". Khi STAFF nhập 100.000 khách đưa. Thì màn STAFF hiện tiền thối 15.000; xác nhận xong bill CLOSED, điện thoại khách báo thành công.

**AC-35 — REQ-PAY-15, hủy bill đã nhận một phần.** Cho bill 100.000 đã nhận CK 60.000. Khi OWNER chọn "Hủy bill và trả lại khoản đã nhận", chọn trả tiền mặt. Thì trong một transaction: Refund `CANCEL_RETURN` 60.000, CashMovement REFUND 60.000, bill CANCELLED, phiên OPEN. Net sales không đổi; báo cáo có dòng "Thu – trả lại do hủy bill" 60.000; tiền mặt kỳ vọng giảm 60.000. STAFF không thấy thao tác này.

**AC-37 — REQ-PAY-21, đổi phương thức.** Cho bàn B05 gọi thanh toán bill 85.000, khách chọn "Chuyển khoản", QR đang hiện. Khi khách bấm "Đổi phương thức" rồi chọn "Tiền mặt". Thì QR SUPERSEDED, sơ đồ bàn và màn bar hiện "B05 — Tiền mặt (khách chọn)". Khi STAFF thử ghi nhận tiền mặt cho một bàn khác đang chọn Chuyển khoản. Thì bị từ chối. Khi STAFF gọi thẳng API đổi phương thức của bàn đó. Thì HTTP 403. Khi STAFF gọi API xác nhận CK thủ công. Thì HTTP 403; OWNER xác nhận được trên màn quản trị. Khi một giao dịch CK có mã của B05 về trong lúc B05 đang chọn Tiền mặt. Thì tiền vẫn được ghi nhận vào bill.

**AC-38 — REQ-ACC-06, đăng nhập PIN.** Cho STAFF A đã đăng nhập bằng password trên điện thoại P. Khi A đăng xuất rồi chọn tên mình trên P và nhập đúng PIN. Thì đăng nhập thành công. Khi gọi API đăng nhập PIN của A từ máy Q chưa từng đăng nhập password. Thì bị từ chối. Khi OWNER bấm "Đăng xuất mọi thiết bị" cho A. Thì request kế tiếp từ P nhận 401 và P không đăng nhập bằng PIN được nữa, phải nhập password.

**AC-39 — REQ-ACC-07, OWNER cuối cùng.** Cho quán chỉ có một OWNER đang hoạt động. Khi OWNER đó tự vô hiệu tài khoản mình hoặc đổi role thành STAFF. Thì bị từ chối kèm thông báo, không có gì thay đổi.

**AC-36 — REQ-PAY-09a, hai xác nhận thủ công.** Cho bill 150.000 có hai Payment `TRANSFER_MANUAL` PENDING_BANK: 50.000 (tạo trước) và 100.000. Khi webhook 100.000 về. Thì gắn vào Payment 100.000 (khớp đúng số tiền), Payment 50.000 vẫn PENDING_BANK. Khi OWNER đánh dấu Payment 50.000 NOT_RECEIVED. Thì báo cáo ngày có dòng "Thất thoát CK thủ công" 50.000 kèm tên OWNER.

## 10. Phụ lục

### 10.1. Phạm vi theo phase

| Nhóm chức năng | Phase | Lý do |
| --- | --- | --- |
| Danh mục, sản phẩm, variant, nhóm tùy chọn dùng chung | MVP | Không có thì không bán được |
| Bàn, QR, phiên, join code, chuyển bàn, bàn Quầy | MVP | Lối vào của mọi luồng khách |
| Đơn hàng, màn bar, hủy món có duyệt | MVP | Thiếu màn bar thì đơn không ai pha |
| Bill, tiền mặt, CK tự động, xác nhận thủ công, đối soát ngân hàng | MVP | Mục tiêu chính |
| Ca, khóa bán, đối soát tiền mặt | MVP | Cơ chế chống thất thoát |
| Tài khoản, phân quyền, màn bar, nhật ký | MVP | Điều kiện để mọi thứ trên đáng tin |
| Báo cáo doanh thu, dashboard, danh sách kiểm soát | MVP | Yêu cầu gốc của chủ quán |
| Offline cache cho STAFF | MVP | Vận hành tạm khi mất kết nối |
| Push notification trên điện thoại khi khóa máy | Phase 2 | Màn bar đã là kênh báo hiệu chính |
| Kho và định lượng | Phase 2 | Cần để tính giá vốn |
| Tcoin, voucher, tài khoản thành viên | Phase 2 | Cần tài khoản khách. PO 02/12/2026: v2.0 cho khách tự tạo tài khoản và tích điểm; v1.0 khách không đăng nhập |
| Đặt trước, giao hàng | Phase 2 | Không chặn MVP |
| Combo / set menu | Đã loại | Chủ quán từ chối |
| In hóa đơn giấy, tách bill, ghép bàn | Phase 2 | Không chặn mở bán |
| Nhiều trạm pha chế | Phase 2 | Field `station` đã có |
| Nhiều chi nhánh | Phase 3 | Cần Postgres LISTEN/NOTIFY cho SSE |
| Hóa đơn điện tử | Ngoài phạm vi | Doanh thu < 1 tỷ/năm; xem lại khi vượt ngưỡng |
| Chấm công, tính lương, chia ca | Không làm | Chủ quán không cần |

### 10.2. Nợ kỹ thuật chấp nhận ở MVP

- Một ca mỗi business date. Model đã tách Shift khỏi BusinessDay.
- Một trạm pha chế, một màn bar.
- Không có giảm giá. v2.0 thêm cột giảm giá vào `bills` bằng migration bổ sung (không phá dữ liệu cũ).
- Luồng khách cần mạng. Mất mạng thì STAFF gọi hộ.
- Tiền CK thừa hoàn thủ công bởi OWNER.
- Hoàn tiền theo số tiền, chưa theo từng món.
- Điện thoại STAFF không nhận thông báo khi khóa máy.
- Một instance, không scale ngang.

### 10.3. Việc còn mở

| Việc | Cần trước | Người quyết | Ghi chú |
| --- | --- | --- | --- |
| Ngân sách **tablet Android tầm trung** làm màn bar always-on (đặc tả tối thiểu ở mục 10.6) | Sprint 4 | Chủ quán (PO đang thuyết phục) | **Không chặn code.** Bất kỳ trình duyệt nào cũng kích hoạt được làm màn bar. Không có ngân sách thì dùng tạm một điện thoại cũ đặt cố định ở quầy |
| **Nhiều khách mang về cùng lúc ở quầy.** Mỗi bàn chỉ có một phiên đang mở, nên khách thứ hai quét cùng QR Quầy sẽ rơi vào phiên của khách đầu (phải nhập mã bàn) | Sprint 3 | PO | Đã chốt QR dán tại quầy (Review 6.8). BA đề xuất: D-09 đặt 3–5 bàn Quầy, **mỗi bàn một QR riêng** dán cạnh nhau, khách chọn QR đang trống. Không đổi mô hình dữ liệu |
| Dữ liệu vận hành D-01…D-16 | Theo từng sprint | Chủ quán | Xem `Dữ liệu đầu vào theo sprint.md`. Chỉ hỏi khi bắt đầu đúng sprint |
| Danh sách màn hình theo role | Trước khi code UI (phase UI/UX) | PO | PO tra cứu các hệ thống tương tự rồi quyết định. BA hỏi lại khi tới phase này |

### 10.4. Lộ trình phát triển

Giả định A-02: một sprint = 2 tuần, 1 dev + AI agent.

| Sprint | Nội dung | Tiêu chí hoàn thành | Dữ liệu cần |
| --- | --- | --- | --- |
| 0 | **Stack staging trên máy dev** (REQ-NFR-42, giới hạn 2 CPU / 4 GB), Cloudflare named tunnel `staging.{domain}`, backup 15 phút lên R2, **bucket R2 riêng tư/công khai** (REQ-NFR-41), git init, `CLAUDE.md` chứa 10 INV, CI, migration tool, skeleton Next.js | Trang trắng chạy trên `staging.{domain}` qua named tunnel; backup đầu tiên có trên R2; khôi phục thử thành công | D-02, D-03 |
| 1 | Auth (SĐT + password, PIN trên máy tin cậy, `token_version`), RBAC, audit log đa actor, idempotency, settings, rate limit; màn S-01, S-02, O-08, O-09, O-14 | STAFF đăng nhập trên điện thoại; mọi mutation có log; AC-27, AC-38, AC-39 pass | D-04 |
| 2 | Catalog: category, product, variant, option group dùng chung, modifier, còn hàng theo size; màn O-02…O-05 và **S-18 Thực đơn (xem) cho STAFF** (Review 6.12) | Menu đúng, giá cộng modifier đúng (unit test `lib/domain`) | D-05, D-06, D-07 |
| 3 | **Mở ca + khóa bán** (REQ-SHF-01…05), bàn, QR, phiên, join code, `payment_code`, bàn Quầy, chuyển bàn, Order, hủy món (kể cả chờ duyệt) | AC-01 (phần snapshot), AC-03, AC-11, AC-12, AC-13, AC-14, AC-23 (phần hủy), AC-26, AC-29 pass | D-08, D-09, D-10 |
| 4 | Màn bar, kích hoạt thiết bị, SSE qua Cloudflare, âm thanh, wake lock, trạng thái màn bar | AC-18 pass; đơn lên bar < 2 giây; checklist 10.6 đạt trên thiết bị thật | D-16 |
| 5 | Bill, chọn TM/CK trên điện thoại khách, PaymentRequest, Payment, webhook SePay, bank_transactions, overpayment, unmatched, xác nhận thủ công, hủy bill, hoàn tiền | AC-02, AC-04…AC-07, AC-15, AC-17, AC-19…AC-22, AC-24, AC-25, AC-30…AC-37 pass (phần ghi nhận); **kế hoạch kiểm thử thanh toán L1–L4 đạt** trên staging | D-11, D-12 |
| 6 | Xác nhận kết ca (OWNER), báo cáo, dashboard, danh sách kiểm soát, duyệt hủy | AC-08, AC-09, AC-10, AC-16, AC-23 pass; phần báo cáo của AC-01, AC-05, AC-07, AC-25, AC-31, AC-35, AC-36 pass | D-15 |
| 7 | **Thuê VPS, dựng stack staging + production trên VPS** (REQ-NFR-38, 42), PWA, offline cache, hardening bảo mật, load test trên VPS, diễn tập khôi phục sang VPS, chạy thử tại quán (L5) | `staging.{domain}` và `{domain}` chạy trên VPS, VPS không mở cổng; AC-28 pass; toàn bộ NFR mục 7 đạt ngưỡng; L5 đạt | D-01 |

### 10.5. Nguyên tắc làm việc với AI agent

- Tạo `CLAUDE.md` ở gốc repo chứa nguyên văn **10 quy tắc INV** ở mục 4. AI đọc mỗi lần và không vi phạm.
- Prompt theo module, kèm đúng REQ-ID và AC liên quan.
- Tách logic thuần (tính tiền, chuyển trạng thái, khớp giao dịch ngân hàng, công thức quỹ, tính business date) vào `lib/domain` dưới dạng pure function không đụng DB. Đây là nơi AI dễ sai nhất và test rẻ nhất.
- Bắt AI viết test trước cho `lib/domain`, lấy trực tiếp từ mục 9 và các bảng state machine ở mục 6.

### 10.6. Thiết bị màn bar — đặc tả tối thiểu và cách thiết lập

Phần mềm chỉ giữ được màn hình sáng **khi trình duyệt cho phép**. Phần còn lại phụ thuộc thiết bị và cách cài đặt. Đây là checklist nghiệm thu thiết bị ở Sprint 4.

| Hạng mục | Yêu cầu |
| --- | --- |
| Thiết bị | Tablet **Android 10 trở lên**, màn hình 8–10 inch, RAM ≥ 3 GB, có Chrome bản mới. Tablet Android ít bị trình duyệt chặn âm thanh và wake lock hơn iPad |
| Nguồn điện | **Cắm sạc liên tục** tại quầy pha chế. Bật chế độ bảo vệ pin (giới hạn sạc khoảng 80–85%) nếu máy có, để pin không phồng khi cắm 24/7 |
| Màn hình | Bật "Không tắt màn hình khi đang sạc" (Stay awake, trong tùy chọn nhà phát triển). Thời gian tắt màn hình đặt lâu nhất có thể. Tắt chế độ tiết kiệm pin cho Chrome |
| Âm thanh | Âm lượng media ở mức cao, tắt chế độ Không làm phiền. Mỗi đầu ngày bấm "Bắt đầu" trên màn bar (REQ-NFR-30) |
| Ứng dụng | Cài màn bar thành PWA ra màn hình chính, mở toàn màn hình. Bật **ghim màn hình** (Screen pinning) để màn bar không bị thoát nhầm |
| Mạng | Wi-Fi quán; vị trí đặt tablet phải có sóng ổn định. Mất mạng thì banner đỏ và âm báo theo REQ-NFR-30 |
| Ngoài giờ | Nhân viên tắt màn hình khi đóng cửa. Sáng hôm sau mở lại và bấm "Bắt đầu" |
| Nghiệm thu | Để yên 8 giờ không chạm: màn hình vẫn sáng, đơn mới vẫn có âm thanh; rút Wi-Fi 30 giây: có banner và âm báo, cắm lại thì tự đồng bộ (AC-18) |
