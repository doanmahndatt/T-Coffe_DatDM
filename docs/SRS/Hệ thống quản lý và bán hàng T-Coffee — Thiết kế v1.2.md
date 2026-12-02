# T-Coffee — Software Requirements Specification v1.2

Nov 27, 2026 · @Dennis

Tài liệu yêu cầu phần mềm (SRS) đầy đủ cho hệ thống quản lý và bán hàng T-Coffee. Dev đọc tài liệu này và bắt đầu xây dựng mà không cần hỏi thêm BA.

---

## 0. Thông tin tài liệu

| Trường | Giá trị |
| --- | --- |
| Tên tài liệu | T-Coffee Software Requirements Specification |
| Phiên bản | 1.2 |
| Ngày hiệu lực | 27/11/2026 |
| Trạng thái | Approved — sẵn sàng để dev bắt đầu |
| Tác giả | Dennis (Doan Manh Dat) — Product Owner |
| Lịch sử | v0.0 draft 02/11 → v1.0 phân tích lại 02/11 → v1.1 bổ sung 04/11 → v1.2 SRS hoàn chỉnh 27/11 |

### 0.1. Mục đích

Tài liệu này là nguồn sự thật duy nhất cho toàn bộ quá trình xây dựng hệ thống T-Coffee. Dev đọc và bắt đầu code mà không cần hỏi lại BA hay Product Owner, ngoại trừ các mục được đánh dấu "Việc còn mở" ở Phụ lục.

### 0.2. Đối tượng đọc

| Đối tượng | Mục đọc chính |
| --- | --- |
| Frontend developer | Phần 2, 3, 5, 6, 7.5, 7.6, 8 |
| Backend developer | Phần 2, 3, 4, 5, 6, 7, 8 |
| QA / Tester | Phần 4, 5, 6, 9 |
| Product Owner | Toàn bộ |
| DevOps | Phần 7.1 đến 7.4, 7.7 |

### 0.3. Tài liệu liên quan

| Tài liệu | Mô tả |
| --- | --- |
| T-Coffee Design v1.1 | Bản spec nội bộ BA — nguồn gốc của SRS này |
| T-Coffee REQ Addendum v1.2 | Các quyết định bổ sung sau review thị trường |
| T-Coffee Market Review | Phân tích so sánh với Square, Toast, CukCuk, hệ thống open source |

## 1. Giới thiệu hệ thống

T-Coffee là hệ thống bán hàng và quản lý vận hành cho **một quán cà phê đơn lẻ** quy mô nhỏ (≤100 khách đồng thời). Khách quét QR tại bàn để tự gọi món, nhân viên thu tiền sau khi khách dùng xong (post-paid), chủ quán theo dõi doanh thu và đối soát tiền mặt theo ca.

### 1.1. Bốn quyết định kiến trúc không thay đổi

| # | Quyết định | Lựa chọn đã chốt | Hệ quả với dev |
| --- | --- | --- | --- |
| A | Thời điểm thu tiền | **Post-paid** | Đơn hàng ≠ hóa đơn. Thanh toán gắn vào Bill, không gắn vào Order. |
| B | Client phía khách | **PWA web-only** | Không build native app. Khách quét QR mở trình duyệt. Service Worker cache menu. |
| C | Nền tảng | **Next.js 15 + PostgreSQL + TypeScript** | Một codebase cho khách, nhân viên, admin, màn bar. Node.js runtime (không phải Edge). |
| D | Real-time | **Server-Sent Events + 1 VPS** | Không dùng WebSocket/Socket.IO/Redis. EventEmitter trong memory. EventSource API ở client. |

### 1.2. Phạm vi MVP

**Trong phạm vi:** bán tại chỗ (dine-in) qua QR bàn; quản lý thực đơn; bàn và phiên bàn; đơn hàng và màn bar (KDS); hóa đơn, thanh toán tiền mặt và chuyển khoản tự động (SePay/VietQR); ca làm việc và đối soát tiền mặt; tài khoản, phân quyền, nhật ký thao tác; báo cáo doanh thu; dashboard OWNER real-time.

**Ngoài phạm vi MVP:** mang về, đặt trước, kho/BOM, Tcoin, combo/set menu, nhiều chi nhánh, in hóa đơn nhiệt, tách bill, ghép/chuyển bàn, hóa đơn điện tử/thuế, chấm công.

### 1.3. Giả định và ràng buộc

- Quán có **một địa điểm, một tài khoản ngân hàng** nhận chuyển khoản.
- Quán mở cửa **trong ngày, đóng trước nửa đêm**. Nếu bán qua nửa đêm, khái niệm `business_date` đã xử lý sẵn.
- **Mạng Wi-Fi tại quán** có sẵn cho khách. Mất mạng → khách gọi nhân viên đặt hộ (REQ-ORD-12).
- **Múi giờ:** mọi timestamp lưu UTC. Mọi hiển thị và tính `business_date` theo `Asia/Ho_Chi_Minh (UTC+7)`. Config server: `TZ=Asia/Ho_Chi_Minh`.
- **MVP: một trạm pha chế.** Data model để sẵn field `station` trên sản phẩm/danh mục cho Phase 2.
- **Tất cả giá trị tiền tệ là số nguyên VND.** Không dùng float ở bất kỳ tầng nào.
- **Triển khai:** một VPS (2 vCPU, 2–4 GB RAM) + Docker Compose. Không dùng Vercel serverless cho production vì giới hạn thời gian chạy không giữ được SSE.

## 2. Thuật ngữ và định nghĩa

| Thuật ngữ | Định nghĩa kỹ thuật |
| --- | --- |
| **Business date** (Ngày kinh doanh) | Khoảng 06:00 hôm nay → 05:59 hôm sau (UTC+7). Dùng thống nhất cho mọi đơn, bill, ca và báo cáo. Tránh nhầm với `created_at` calendar date. |
| **Shift** (Ca làm việc) | Một record mở/đóng quỹ tiền mặt trong một business date. MVP: đúng 1 shift/business date. Gắn với STAFF mở ca. |
| **TableSession** (Phiên bàn) | Record theo dõi một lượt khách tại một bàn từ khi quét QR đến khi trả tiền xong. Có state machine riêng. |
| **Order** (Đơn hàng) | Một lần gửi món xuống bar trong một phiên bàn. Nguồn gửi: `GUEST` hoặc `STAFF`. Một phiên có nhiều đơn. |
| **OrderItem** (Món trong đơn) | Một dòng trong đơn: sản phẩm + variant + modifiers + qty. Bắt buộc snapshot tên, giá, modifier tại thời điểm gửi (xem INV-02). |
| **Bill** (Hóa đơn) | Tổng hợp các đơn chưa thanh toán của một phiên. Là đối tượng được thanh toán. Có state machine riêng (≠ Payment). |
| **Payment** (Khoản thanh toán) | Một lần nhận tiền cho một bill. Một bill nhận được 1..N payments (mixed payment). |
| **CashMovement** (Biến động tiền mặt) | Tiền vào/ra két ngoài luồng bán hàng: chi mua đá, hoàn tiền khách, rút ca, hoàn CK dư. |
| **Gross sales** (Doanh thu gộp) | Tổng giá trị OrderItem chưa hủy, trước giảm giá. |
| **Net sales** (Doanh thu thuần) | Gross sales − giảm giá − bill đã refund. Dùng trong mọi báo cáo. |
| **Void** (Hủy đơn/món) | Chuyển Order/OrderItem sang `VOIDED`. Bản ghi giữ nguyên, không xóa. Bắt buộc kèm lý do và actor. |
| **Refund** (Hoàn tiền) | Trả lại tiền cho bill đã PAID. Chỉ OWNER thực hiện. |
| **GUEST** | Khách không có tài khoản. Truy cập qua QR token phiên. Không tích điểm ở MVP. |
| **STAFF** | Nhân viên có tài khoản hệ thống. Thao tác vận hành hằng ngày. |
| **OWNER** | Chủ quán. Toàn quyền bao gồm cấu hình, tài khoản, báo cáo, override. |
| **Idempotency Key** | UUID do client sinh và đính kèm mọi request ghi. Server dùng UNIQUE constraint để đảm bảo cùng key chỉ xử lý một lần. |

## 3. Actor, Role và Phân quyền

### 3.1. Actor

| Actor | Loại | Xác thực | Ghi chú |
| --- | --- | --- | --- |
| OWNER | Người dùng nội bộ | Email + password (bcrypt/Argon2id) | Mỗi người một tài khoản riêng. Cấm dùng chung. |
| STAFF | Người dùng nội bộ | Số điện thoại + password | Mỗi người một tài khoản riêng. |
| GUEST | Khách vãng lai | QR token + session token (JWT, 4h) | Không tạo tài khoản ở MVP. |
| SePay | Hệ thống ngoài | HMAC signature trên header | Chỉ chấp nhận từ IP whitelist của SePay. |

### 3.2. Ma trận phân quyền (RBAC)

| Chức năng | OWNER | STAFF | GUEST |
| --- | :-: | :-: | :-: |
| Xem thực đơn | ✓ | ✓ | ✓ |
| Thêm / sửa sản phẩm, danh mục, giá | ✓ | — | — |
| Bật/tắt trạng thái còn hàng (sản phẩm, modifier) | ✓ | ✓ | — |
| Archive sản phẩm | ✓ | — | — |
| Mở phiên bàn / gửi đơn | ✓ | ✓ | ✓ (bàn của mình) |
| Duyệt / từ chối phiên bàn | ✓ | ✓ | — |
| Gửi đơn hộ khách trên phiên đang mở | ✓ | ✓ | — |
| Xem đơn trên màn bar, đổi trạng thái món | ✓ | ✓ | — |
| Hủy món / đơn chưa thanh toán (kèm lý do) | ✓ | ✓ | — |
| Áp giảm giá thủ công (≤ bill amount) | ✓ | — | — |
| Mở hóa đơn, nhận thanh toán | ✓ | ✓ | — |
| Xác nhận thanh toán thủ công khi SePay lỗi | ✓ | ✓ | — |
| Hoàn tiền bill đã thanh toán | ✓ | — | — |
| Mở ca, nhập tiền đầu ca | ✓ | ✓ | — |
| Ghi biến động tiền mặt (kèm lý do) | ✓ | ✓ | — |
| Kết ca — blind count, nhập tiền đếm | ✓ | ✓ | — |
| Ép đóng phiên bàn khi kết ca | ✓ | ✓ | — |
| Xem dashboard OWNER real-time | ✓ | — | — |
| Xem báo cáo doanh thu | ✓ | Chỉ ca của mình | — |
| Quản lý tài khoản nhân viên | ✓ | — | — |
| Xem nhật ký thao tác | ✓ | — | — |
| **Xóa đơn / bill / ca / doanh thu** | **—** | **—** | **—** |

Dòng cuối là quy tắc bất biến INV-03, không phải thiếu sót: không một role nào được xóa dữ liệu giao dịch.

### 3.3. Session và bảo mật phiên đăng nhập

- **STAFF / OWNER session:** JWT, hết hạn sau 8 giờ. Sau 15 phút không tương tác → yêu cầu nhập PIN 4 chữ số (không phải full password). PIN được thiết lập khi tạo tài khoản. Nhập sai PIN 5 lần → yêu cầu full password.
- **PIN lock** chỉ áp dụng cho màn POS (thu tiền, mở/kết ca). **Màn KDS (bar) không PIN lock** vì không có thao tác tài chính.
- **GUEST session token:** JWT ngắn hạn, cấp khi STAFF duyệt phiên bàn. Hết hạn khi: (1) phiên bàn đóng, (2) token timeout 4 giờ. Auto-refresh khi có hoạt động.
- **Đăng nhập sai:** 5 lần liên tiếp → khóa 15 phút.

## 4. Quy tắc nghiệp vụ bất biến

8 quy tắc này áp dụng cho **mọi chức năng, mọi phase**. Vi phạm bất kỳ quy tắc nào là lỗi nghiêm trọng. Code review phải từ chối PR vi phạm.

| ID | Quy tắc | Cách implement bắt buộc |
| --- | --- | --- |
| **INV-01** | **Tiền là số nguyên VND.** Không dùng `float`, `double`, hay `Decimal` ở bất kỳ tầng nào. Làm tròn chỉ xảy ra 1 lần tại bước tính giảm giá, theo quy tắc floor. | Column type: `BIGINT` trong PostgreSQL. TypeScript type: `number` (integer only, validate với Zod). |
| **INV-02** | **Snapshot giá khi tạo OrderItem.** Mỗi OrderItem lưu bản sao: `product_name`, `unit_price`, `modifier_name`, `modifier_price_delta` tại thời điểm gửi đơn. Đổi giá menu sau đó không ảnh hưởng đơn cũ. | Columns riêng trong bảng `order_items` và `order_item_modifiers`. Không JOIN sang `products` để lấy giá. |
| **INV-03** | **Không xóa dữ liệu giao dịch.** Order, OrderItem, Bill, Payment, Shift, CashMovement chỉ được INSERT. Không có DELETE, không sửa giá trị tiền sau khi đã ghi. Sai sót → VOID hoặc REFUND kèm lý do + actor. | Không có endpoint DELETE cho các bảng này. Không có quyền xóa trong RBAC. |
| **INV-04** | **Soft delete cho dữ liệu danh mục.** Product, ProductVariant, Modifier, Table, Account dùng cờ `archived_at` hoặc `is_active`. Xóa cứng sẽ làm hỏng FK trong đơn cũ. | Mọi query lọc theo `is_active = true` / `archived_at IS NULL`. |
| **INV-05** | **Doanh thu là dữ liệu dẫn xuất.** Không có bảng doanh thu để sửa tay. Mọi báo cáo tính từ Bill và Payment. | Không có endpoint PUT/PATCH cho doanh thu. Không hiển thị trường doanh thu có thể edit trên UI. |
| **INV-06** | **Mọi thao tác chạm tiền ghi audit log.** Gửi đơn, hủy, giảm giá, nhận thanh toán, xác nhận thủ công, hoàn tiền, mở/kết ca, biến động tiền mặt → sinh 1 bản ghi `audit_logs` gồm: `actor_id`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `created_at`. Log chỉ INSERT, không UPDATE/DELETE. | Viết vào `audit_logs` trong cùng transaction với thao tác chính. Không dùng trigger DB (khó test). |
| **INV-07** | **Idempotency cho webhook ngoài.** Mỗi giao dịch SePay định danh bằng `external_txn_id` (UNIQUE constraint). Nhận trùng → trả về kết quả lần đầu, không ghi thêm. | UNIQUE index trên `payments.external_txn_id`. Xử lý conflict trong code, không phải logic lớp trên. |
| **INV-08** | **Idempotency cho mọi request ghi từ client.** Client sinh UUID (Idempotency Key) và đính vào header `Idempotency-Key`. Server lưu `(key, status, response_body)` trong bảng `idempotency_keys` với TTL 24h. Cùng key lần 2 → trả về cached response ngay, không xử lý lại. | Bảng riêng `idempotency_keys(key TEXT PK, status, response JSONB, expires_at)`. Áp dụng cho: gửi đơn, nhận payment, ghi CashMovement. |

## 5. Yêu cầu chức năng

### 5.1. Module Danh mục và Sản phẩm

Cấu trúc: Category → Product → ProductVariant (size, giá riêng) và Product → OptionGroup → Modifier (giá delta). Giá một dòng món = (variant.price + tổng modifier.price\_delta) × qty, số nguyên VND theo INV-01.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-PRD-01 | CRUD danh mục gồm tên và thứ tự hiển thị. Seed: Cà phê, Trà sữa, Đá xay, Trà hoa quả. | OWNER |
| REQ-PRD-02 | CRUD sản phẩm gồm tên, ảnh, danh mục, mô tả ngắn, is\_active, is\_available, station (để sẵn cho Phase 2). | OWNER |
| REQ-PRD-03 | Mỗi sản phẩm có ít nhất một ProductVariant với giá riêng. Sản phẩm không chia size vẫn có đúng một variant mặc định. | OWNER |
| REQ-PRD-04 | CRUD OptionGroup gồm tên, is\_required, min\_select, max\_select. Các nhóm độc lập nhau ở MVP, không có conditional modifier. | OWNER |
| REQ-PRD-05 | Mỗi Modifier có price\_delta là số nguyên VND, cho phép bằng 0. | OWNER |
| REQ-PRD-06 | STAFF và OWNER bật tắt is\_available của sản phẩm hoặc modifier. Món hết hàng hiển thị mờ và hệ thống từ chối đơn chứa nó, báo rõ tên món. | OWNER, STAFF |
| REQ-PRD-07 | Chỉ OWNER được sửa giá. Mọi thay đổi giá ghi audit log theo INV-06. | OWNER |
| REQ-PRD-08 | Archive sản phẩm ẩn khỏi menu nhưng giữ nguyên hiển thị trên đơn và báo cáo cũ, theo INV-02 và INV-04. | OWNER |
| REQ-PRD-09 | Menu khách hiển thị dạng lưới, nhóm theo danh mục, đúng thứ tự sort. | GUEST |
| REQ-PRD-10 | Nhóm động Bán chạy tính theo số lượng bán của 30 business date đã đóng ca gần nhất; nhóm Nên thử do OWNER gắn nhãn. Dùng bảng product\_sales\_summary cập nhật khi kết ca, không query on-the-fly. | OWNER, System |

### 5.2. Module Bàn, QR và Phiên bàn

QR tĩnh chỉ chứa table\_token. Trạng thái bàn là dữ liệu dẫn xuất từ TableSession đang mở, không có column table\_status.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-TBL-01 | CRUD bàn gồm code, name, area, capacity, qr\_token (URL-safe base64, ≥22 ký tự, entropy ≥128 bit), is\_active. | OWNER |
| REQ-TBL-02 | QR URL theo dạng https://{domain}/t/{qr\_token}. | System |
| REQ-TBL-03 | OWNER reset qr\_token. Token cũ hết hiệu lực ngay, mọi session dùng token cũ bị từ chối. | OWNER |
| REQ-TBL-04 | Trạng thái bàn truy vấn qua JOIN với table\_sessions. Không lưu song song để tránh hai nguồn sự thật lệch nhau. | System |
| REQ-TBL-05 | Quét QR khi ca đang mở thì tạo session PENDING và push SSE kênh floor. Quét khi ca chưa mở thì không tạo session, trả thông báo Quán chưa hoạt động, vui lòng liên hệ nhân viên. | GUEST, System |
| REQ-TBL-06 | STAFF duyệt phiên chuyển PENDING sang OPEN và cấp session JWT. STAFF từ chối thì chuyển sang CLOSED kèm thông báo cho client. | STAFF |
| REQ-TBL-07 | Session JWT hạn 4 giờ, auto-refresh khi có hoạt động. Nhiều thiết bị quét cùng QR thì tham gia đúng session đang mở. STAFF nhập guest\_count (tùy chọn) khi duyệt. | System, STAFF |
| REQ-TBL-08 | Ràng buộc UNIQUE: tối đa một session đang mở trên mỗi bàn tại một thời điểm. | System |
| REQ-TBL-09 | Màn sơ đồ bàn cập nhật real-time qua SSE kênh floor: trạng thái, thời gian mở phiên, tổng tiền tạm tính, guest\_count. | STAFF, OWNER |
| REQ-TBL-10 | STAFF đóng session thủ công khi session không có đơn. Nếu còn thiết bị đang kết nối thì hỏi xác nhận trước; client nhận push Phiên kết thúc. | STAFF |
| REQ-TBL-11 | Sau khi bill PAID thì session chuyển CLEANING. STAFF xác nhận đã dọn thì chuyển CLOSED. | STAFF |
| REQ-TBL-12 | STAFF và OWNER ép đóng toàn bộ session không có đơn khi chuẩn bị kết ca. | STAFF, OWNER |
| REQ-TBL-13 | Session PENDING không được duyệt sau 10 phút thì tự đóng. Client nhận push yêu cầu quét lại QR. | System |

Quy tắc đồng thời nhiều thiết bị: mỗi thiết bị chỉ hủy được đơn do chính nó gửi; khi bất kỳ thiết bị nào gọi thanh toán thì toàn phiên bị khóa gửi đơn mới; INV-08 chống double-submit trên từng thiết bị.

### 5.3. Module Đơn hàng và Màn bar (KDS)

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-ORD-01 | Khách chọn variant, modifiers, số lượng và ghi chú, xem giỏ hàng với tổng tạm tính, rồi gửi đơn kèm header Idempotency-Key. | GUEST |
| REQ-ORD-02 | Tạo Order gắn session\_id, shift\_id, business\_date của ca đang mở (không phải now()), source là GUEST hoặc STAFF, và idempotency\_key. | System |
| REQ-ORD-03 | Mỗi OrderItem snapshot product\_name, variant\_name, unit\_price, danh sách modifier\_name và modifier\_price\_delta theo INV-02. | System |
| REQ-ORD-04 | Một session gửi được nhiều đơn liên tiếp. Đơn sau không ghi đè đơn trước. | GUEST |
| REQ-ORD-05 | Từ chối đơn chứa sản phẩm hoặc modifier có is\_available = false, báo rõ từng món. Các món còn lại vẫn giữ trong giỏ. | System |
| REQ-ORD-06 | Từ chối đơn khi không có ca nào đang mở. | System |
| REQ-ORD-07 | Khách theo dõi trạng thái đơn real-time qua SSE kênh session:{id}: PLACED, PREPARING, READY, SERVED. | GUEST |
| REQ-ORD-08 | STAFF hủy món hoặc đơn chưa thanh toán, bắt buộc chọn lý do từ danh sách do OWNER cấu hình, ghi chú tùy chọn. Ghi audit log theo INV-06. | STAFF |
| REQ-ORD-09 | GUEST tự hủy món trong 60 giây sau khi gửi, chỉ với món do thiết bị đó gửi và chỉ khi món còn ở QUEUED. | GUEST |
| REQ-ORD-10 | Món và đơn ở trạng thái VOIDED không tính vào bill và doanh thu, nhưng bản ghi vẫn giữ theo INV-03. | System |
| REQ-ORD-11 | GUEST bấm Gọi nhân viên thì push SSE kênh floor kèm số bàn, có âm thanh thông báo. | GUEST |
| REQ-ORD-12 | STAFF và OWNER gửi đơn hộ khách từ màn POS trên phiên đang mở, source = STAFF. Luồng KDS, bill và báo cáo không đổi. | STAFF, OWNER |
| REQ-KDS-01 | Màn bar hiển thị các đơn chưa hoàn tất, sắp xếp theo placed\_at tăng dần. Mỗi ticket hiện số bàn, mã đơn, thời gian chờ, danh sách món kèm modifier và ghi chú. | STAFF |
| REQ-KDS-02 | Đơn mới xuất hiện real-time qua SSE kênh kitchen dưới 2 giây, kèm âm thanh thông báo. OWNER bật tắt âm thanh theo từng loại sự kiện. | STAFF |
| REQ-KDS-03 | STAFF đổi trạng thái từng OrderItem: QUEUED sang IN\_PROGRESS sang DONE. | STAFF |
| REQ-KDS-04 | Khi mọi OrderItem chưa hủy đều DONE thì Order tự chuyển READY. STAFF xác nhận đã mang ra bàn thì chuyển SERVED. | System, STAFF |
| REQ-KDS-05 | Ticket chờ quá 10 phút được làm nổi bật trên màn bar. | System |

### 5.4. Module Hóa đơn và Thanh toán

Mô hình: TableSession 1:1 Bill 1:N Payment. Doanh thu thuần tính từ bill.net\_amount chứ không phải tổng Payment, để tránh thổi phồng khi khách chuyển thừa.

Luồng post-paid: gọi thanh toán → mở bill → chọn hình thức → nhận tiền → đóng bill → dọn bàn.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-PAY-01 | GUEST hoặc STAFF gọi thanh toán thì push SSE kênh floor kèm số bàn và tổng tiền. Session chuyển PAYMENT\_REQUESTED. | GUEST, STAFF |
| REQ-PAY-02 | Mở bill khóa session: không gửi đơn mới được cho tới khi bill đóng hoặc hủy. | System |
| REQ-PAY-03 | Bill hiển thị từng OrderItem theo giá snapshot, gross\_amount, discount, net\_amount. Khi đã có payment thì hiện thêm tổng đã nhận và số còn thiếu. | STAFF |
| REQ-PAY-04 | Chỉ OWNER áp giảm giá thủ công, không vượt net\_amount nên bill không âm. Bắt buộc nhập lý do, ghi INV-06. Bill 0 đồng (chiêu đãi) hợp lệ. | OWNER |
| REQ-PAY-05 | Tiền mặt: STAFF nhập số tiền khách đưa, hệ thống tính tiền thối, STAFF xác nhận đã nhận. Tạo Payment CONFIRMED và CashMovement loại IN. Kèm Idempotency-Key. | STAFF |
| REQ-PAY-06 | Chuyển khoản: sinh VietQR động với số tiền còn thiếu và payment\_code = TCF + bill\_id. Mã hết hạn sau 15 phút. STAFF sinh lại mã mới, mã cũ vô hiệu. | STAFF, System |
| REQ-PAY-07 | Webhook POST /api/webhooks/sepay: xác thực HMAC, kiểm tra external\_txn\_id duy nhất theo INV-07, khớp payment\_code ở field code rồi fallback sang content, tạo Payment, cập nhật Bill. Trả HTTP 200 trong 30 giây. | System |
| REQ-PAY-08 | Webhook trùng external\_txn\_id trả HTTP 200 với kết quả lần đầu, không tạo Payment mới (INV-07). | System |
| REQ-PAY-09 | HMAC sai trả HTTP 401 kèm log. IP không nằm trong whitelist SePay trả HTTP 403 kèm log. | System |
| REQ-PAY-10 | payment\_code không khớp ở cả code lẫn content thì đưa giao dịch vào bảng unmatched\_transactions. Không tự khớp theo số tiền. OWNER xử lý tay. | System |
| REQ-PAY-11 | Chuyển khoản thiếu thì Bill chuyển PARTIALLY\_PAID, hiện số còn thiếu, tiếp tục nhận payment bổ sung bằng CK hoặc TM. | System |
| REQ-PAY-12 | Chuyển khoản thừa thì Payment ghi đúng số thực nhận, Bill chuyển PAID, doanh thu thuần lấy từ bill.net\_amount. Phần chênh tạo CashMovement loại CK\_OVERPAY ở trạng thái chờ để STAFF hoàn tiền mặt. | System |
| REQ-PAY-13 | QR hết hạn 15 phút mà chưa nhận tiền thì Payment chuyển EXPIRED. STAFF sinh lại QR mới. | System |
| REQ-PAY-14 | STAFF xác nhận đóng bill ở cả hai hình thức, kể cả khi CK đã tự confirm. Đóng bill mới chuyển session sang CLEANING. | STAFF |
| REQ-PAY-15 | Mixed payment: một bill nhận nhiều Payment khác loại, ví dụ 80k CK và 20k TM. Bill chuyển từ PARTIALLY\_PAID sang PAID khi tổng đủ. | System |
| REQ-PAY-16 | Chỉ OWNER hoàn tiền bill ở PAID, bắt buộc nhập lý do. Hoàn bằng tiền mặt thì tạo CashMovement loại OUT. Trừ vào doanh thu thuần của business date gốc. | OWNER |
| REQ-PAY-17 | Fallback khi SePay downtime: STAFF sinh lại QR; STAFF hoặc OWNER xác nhận thanh toán thủ công kèm ảnh chụp xác nhận từ app ngân hàng, ghi nhật ký nhãn thủ công — SePay lỗi; hoặc chuyển sang tiền mặt. Webhook đến trễ thì INV-07 chặn trùng. OWNER review danh sách xác nhận thủ công hằng ngày. | STAFF, OWNER |
| REQ-PAY-18 | Hủy bill ở OPEN khi chưa nhận khoản thanh toán nào thì session quay lại OPEN. | STAFF, OWNER |
| REQ-PAY-19 | Hủy bill ở PARTIALLY\_PAID chỉ dành cho OWNER, bắt buộc hoàn các khoản đã nhận trước, ghi nhật ký, bill chuyển CANCELLED và session quay lại OPEN. | OWNER |

### 5.5. Module Ca làm việc và Đối soát tiền mặt

Công thức đối soát:

```
Tiền mặt kỳ vọng = Đầu ca + Thu TM - Chi TM - Hoàn TM - Rút ca - Hoàn CK dư
Chênh lệch       = Tiền mặt đếm thực tế - Tiền mặt kỳ vọng
```

Chênh lệch âm là thiếu quỹ, dương là thừa quỹ. Cả hai đều cần giải trình nếu vượt ngưỡng.

| REQ-ID | Yêu cầu | Actor |
| --- | --- | --- |
| REQ-SHF-01 | MVP có đúng một Shift trên mỗi business date. Data model tách Shift khỏi BusinessDay để Phase 2 thêm ca sáng chiều không phải sửa cấu trúc. | System |
| REQ-SHF-02 | Mở ca bằng thao tác tay của STAFF hoặc OWNER, bắt buộc nhập opening\_cash. Hệ thống không tự mở ca. | STAFF, OWNER |
| REQ-SHF-03 | Màn ca cập nhật real-time: số đơn, số món, gross sales, net sales, doanh thu TM, doanh thu CK, tổng biến động tiền mặt, tiền mặt kỳ vọng hiện tại. | STAFF, OWNER |
| REQ-SHF-04 | Ghi CashMovement gồm loại (EXPENSE, REFUND, WITHDRAWAL, CK\_OVERPAY), số tiền và lý do bắt buộc. | STAFF |
| REQ-SHF-05 | Kết ca theo blind count: màn hình chỉ hiện ô nhập counted\_cash, không hiện expected\_cash trước khi submit. Sau khi submit mới hiện chênh lệch. Không cho sửa lại counted\_cash trừ khi OWNER duyệt. | STAFF, OWNER |
| REQ-SHF-06 | Chênh lệch vượt ngưỡng (mặc định 20.000 đồng, OWNER cấu hình) thì bắt buộc nhập lý do trước khi kết ca. | STAFF |
| REQ-SHF-07 | Không kết ca được khi còn session mở hoặc bill chưa thanh toán. Hệ thống liệt kê các bàn còn vướng. | System |
| REQ-SHF-08 | Quên kết ca: tại 06:00 business date kế tiếp, hệ thống chặn mở ca mới và hiện cảnh báo bắt buộc OWNER kết ca cũ trước. | System |
| REQ-SHF-09 | Shift đã CLOSED là bất biến theo INV-03. Điều chỉnh sau đó ghi dưới dạng ghi chú kèm người thực hiện, không sửa số liệu gốc. | System |

### 5.6. Module Tài khoản và Nhật ký thao tác

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-ACC-01 | CRUD tài khoản gồm số điện thoại dùng đăng nhập, password, PIN 4 chữ số, họ tên, role (OWNER hoặc STAFF), is\_active. Chỉ OWNER thao tác. |
| REQ-ACC-02 | Password băm bằng Argon2id (ưu tiên) hoặc bcrypt. Không lưu plain text, không ghi password vào bất kỳ log nào. |
| REQ-ACC-03 | Tài khoản bị vô hiệu không đăng nhập được nhưng vẫn hiển thị đúng trong lịch sử và nhật ký. |
| REQ-ACC-04 | Đăng nhập sai 5 lần liên tiếp thì khóa tài khoản 15 phút. |
| REQ-LOG-01 | Ghi audit\_logs cho: gửi đơn, hủy món, hủy đơn, áp giảm giá, nhận payment, xác nhận thủ công, hoàn tiền, mở ca, kết ca, ghi CashMovement, sửa giá sản phẩm, CRUD tài khoản, ép đóng session, reset QR token. |
| REQ-LOG-02 | Mỗi bản ghi gồm actor\_id, action, entity\_type, entity\_id, before\_json, after\_json, created\_at theo UTC. |
| REQ-LOG-03 | Nhật ký chỉ INSERT. Không có endpoint UPDATE hoặc DELETE cho audit\_logs, kể cả với OWNER. |
| REQ-LOG-04 | OWNER lọc nhật ký theo actor, loại thao tác và khoảng business date. |
| REQ-LOG-05 | Nhật ký lưu tối thiểu 24 tháng. |

### 5.7. Module Báo cáo và Dashboard

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-RPT-01 | Mọi báo cáo gộp theo business\_date. Tháng là tập các business date từ ngày 1 đến ngày cuối tháng. Tổng tháng luôn bằng tổng các business date trong tháng. |
| REQ-RPT-02 | Báo cáo ngày hiển thị gross sales, giảm giá, net sales, refunds, chia theo TM và CK, số đơn, số món, giá trị trung bình mỗi hóa đơn, và revenue per cover khi có guest\_count. |
| REQ-RPT-03 | Báo cáo tháng hiển thị tổng tháng và danh sách từng business date, cho phép drill-down. |
| REQ-RPT-04 | Báo cáo quý và năm gộp từ các tháng theo cùng nguyên tắc. |
| REQ-RPT-05 | Xếp hạng sản phẩm bán chạy theo số lượng và theo net revenue, lọc được theo khoảng business date và theo khoảng giờ trong ngày. |
| REQ-RPT-06 | Báo cáo đối soát ca liệt kê opening\_cash, expected\_cash, counted\_cash, chênh lệch và lý do. |
| REQ-RPT-07 | Mọi báo cáo xuất được ra CSV. |
| REQ-RPT-08 | Báo cáo chỉ đọc, tính trực tiếp từ Bill và Payment theo INV-05. Không có endpoint sửa số liệu. |
| REQ-RPT-09 | Báo cáo lãi lỗ cần giá vốn nên thuộc Phase 2. MVP chỉ báo cáo doanh thu. |
| REQ-RPT-10 | Dashboard OWNER real-time truy cập được từ bất kỳ thiết bị nào: net sales hôm nay, so sánh với cùng ngày tuần trước, số bàn đang mở, số đơn đang chờ trên bar, tiền mặt kỳ vọng. Cập nhật qua SSE. |

## 6. State machine và luật chuyển trạng thái

Sáu state machine chạy song song. Transition của chúng phụ thuộc lẫn nhau, nên **mọi transition phải thực thi trong một database transaction** dùng `SELECT ... FOR UPDATE` trên bản ghi cha, hoặc optimistic locking với cột version. Đặc biệt quan trọng với chuỗi webhook → Payment → Bill → TableSession.

### 6.1. TableSession

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | PENDING | GUEST | Quét QR bàn đang trống, ca đang mở |
| PENDING | OPEN | STAFF, OWNER | Duyệt phiên |
| PENDING | CLOSED | STAFF, OWNER | Từ chối phiên, hoặc khách bỏ đi khi phiên chưa có đơn |
| PENDING | CLOSED | System | Phiên PENDING quá 10 phút không được duyệt |
| OPEN | PAYMENT\_REQUESTED | GUEST, STAFF | Phiên có ít nhất một món chưa hủy |
| OPEN | CLOSED | STAFF, OWNER | Mọi đơn đã hủy, không có gì để thu; hoặc ép đóng khi kết ca |
| PAYMENT\_REQUESTED | OPEN | STAFF, OWNER | Bill ở OPEN hoặc CANCELLED, chưa nhận khoản thanh toán nào |
| PAYMENT\_REQUESTED | PAID | System | Bill chuyển PAID, tức tổng đã nhận ≥ số phải trả |
| PAID | CLEANING | STAFF, OWNER | Xác nhận đóng hóa đơn |
| CLEANING | CLOSED | STAFF, OWNER | Xác nhận đã dọn bàn |

### 6.2. Order

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | PLACED | GUEST, STAFF | Phiên ở OPEN, ca đang mở, mọi món còn hàng |
| PLACED | PREPARING | STAFF | Món đầu tiên chuyển sang đang pha |
| PREPARING | READY | System | Mọi món chưa hủy đã DONE |
| READY | SERVED | STAFF | Xác nhận đã mang ra bàn |
| PLACED, PREPARING | VOIDED | STAFF, OWNER | Bắt buộc có lý do, bill chưa thanh toán |
| PLACED | VOIDED | GUEST | Trong 60 giây, mọi món còn QUEUED, chỉ đơn do thiết bị đó gửi |

### 6.3. OrderItem

| Từ | Sang | Ai |
| --- | --- | --- |
| QUEUED | IN\_PROGRESS | STAFF |
| IN\_PROGRESS | DONE | STAFF |
| QUEUED, IN\_PROGRESS | VOIDED | STAFF, OWNER (kèm lý do) |

Món đã DONE không quay lại được. Pha sai thì hủy món cũ kèm lý do và thêm món mới, để báo cáo hao hụt Phase 2 có dữ liệu.

### 6.4. Bill

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | OPEN | STAFF | Mở hóa đơn cho phiên bàn |
| OPEN | PARTIALLY\_PAID | System | Nhận khoản thanh toán đầu tiên, tổng chưa đủ |
| OPEN | PAID | System | Nhận đủ trong một lần |
| PARTIALLY\_PAID | PARTIALLY\_PAID | System | Nhận thêm khoản thanh toán, tổng vẫn chưa đủ |
| PARTIALLY\_PAID | PAID | System | Tổng đã nhận ≥ số tiền phải trả |
| OPEN | CANCELLED | STAFF, OWNER | Hủy bill chưa nhận khoản thanh toán nào |
| PARTIALLY\_PAID | CANCELLED | OWNER | Bắt buộc hoàn các khoản đã nhận trước, ghi nhật ký (REQ-PAY-19) |
| PAID | REFUNDED | OWNER | Hoàn tiền, bắt buộc có lý do |

### 6.5. Payment

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | INIT | STAFF | Chọn hình thức thanh toán cho khoản này |
| INIT | AWAITING | System | Chỉ với chuyển khoản, sau khi sinh mã VietQR |
| INIT | CONFIRMED | STAFF | Chỉ với tiền mặt, sau khi nhận tiền |
| INIT | CONFIRMED | STAFF, OWNER | Xác nhận thủ công khi SePay lỗi (REQ-PAY-17) |
| AWAITING | CONFIRMED | System | Webhook khớp payment\_code và số tiền |
| AWAITING | EXPIRED | System | Quá 15 phút chưa nhận được tiền |
| CONFIRMED | REFUNDED | OWNER | Bắt buộc có lý do |

Khi một Payment chuyển CONFIRMED, hệ thống cập nhật tổng đã nhận trên Bill và kiểm tra transition của Bill theo 6.4 — trong cùng một transaction.

### 6.6. Shift

| Từ | Sang | Ai | Điều kiện |
| --- | --- | --- | --- |
| (không có) | OPEN | STAFF, OWNER | Không còn ca nào đang mở, đã nhập opening\_cash |
| OPEN | CLOSED | STAFF, OWNER | Không còn phiên bàn mở, không còn bill chưa thanh toán, đã nhập counted\_cash theo blind count, chênh lệch vượt ngưỡng thì đã nhập lý do |

Shift đã CLOSED là trạng thái cuối, không có đường quay lại.

## 7. Yêu cầu phi chức năng

Mỗi yêu cầu có ngưỡng cụ thể và cách đo. QA dùng bảng này làm checklist nghiệm thu.

### 7.1. Hiệu năng

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-01 | Menu khách đạt LCP dưới 2,5 giây ở phân vị 75, trên mạng 4G và máy tầm trung | Lighthouse và số liệu người dùng thực |
| REQ-NFR-02 | API đọc dưới 300 ms ở phân vị 95; API ghi dưới 500 ms ở phân vị 95 | Log thời gian phản hồi phía server |
| REQ-NFR-03 | Đơn mới hiện trên màn bar dưới 2 giây ở phân vị 95 kể từ lúc khách bấm gửi | Chênh lệch timestamp giữa hai sự kiện |
| REQ-NFR-04 | Sinh mã VietQR dưới 2 giây | Đo phía server |
| REQ-NFR-05 | Từ lúc ngân hàng ghi nhận giao dịch tới lúc bill chuyển PAID dưới 15 giây ở phân vị 95. Đây là mục tiêu dịch vụ (SLO), không phải yêu cầu cứng, vì phụ thuộc SePay | Đo và báo cáo hằng tháng |

### 7.2. Quy mô

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-06 | Hệ thống phục vụ một quán tối đa 40 bàn |
| REQ-NFR-07 | Chịu được 100 phiên khách đồng thời ở giờ cao điểm |
| REQ-NFR-08 | Chịu được 40 đơn mỗi phút ở giờ cao điểm mà vẫn giữ REQ-NFR-03 |
| REQ-NFR-09 | Dữ liệu giao dịch của 3 năm vẫn cho báo cáo tháng trả về dưới 3 giây |

### 7.3. Bảo mật

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-10 | Toàn bộ lưu lượng qua TLS 1.2 trở lên |
| REQ-NFR-11 | Đạt OWASP ASVS mức 1, kiểm chứng bằng checklist trước khi lên production |
| REQ-NFR-12 | Không tồn tại lỗ hổng OWASP Top 10 ở mức cao hoặc nghiêm trọng khi quét trước phát hành |
| REQ-NFR-13 | Mật khẩu băm bằng Argon2id hoặc bcrypt với tham số khuyến nghị hiện hành |
| REQ-NFR-14 | Hệ thống không lưu bất kỳ thông tin thẻ ngân hàng nào |
| REQ-NFR-15 | Rate limit hai tầng: webhook 100 request/phút từ IP trong whitelist; mọi endpoint còn lại 60 request/phút trên mỗi session token hoặc IP. Đăng nhập riêng 10 lần/phút mỗi IP |
| REQ-NFR-16 | Webhook chỉ nhận từ whitelist IP của SePay và phải qua xác thực chữ ký HMAC |
| REQ-NFR-17 | Xử lý dữ liệu cá nhân tuân thủ Nghị định 13/2023/NĐ-CP. Cần rà văn bản mới nhất trước khi lên production |

### 7.4. Độ tin cậy và sao lưu

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-18 | Khả dụng tối thiểu 99,5% trong giờ mở cửa |
| REQ-NFR-19 | Sao lưu cơ sở dữ liệu tự động hằng ngày, giữ tối thiểu 30 bản |
| REQ-NFR-20 | RPO tối đa 15 phút; RTO tối đa 2 giờ |
| REQ-NFR-21 | Quy trình khôi phục diễn tập ít nhất mỗi quý một lần và có biên bản |

### 7.5. Khả dụng và giao diện

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-22 | Khách hoàn tất một đơn một món trong tối đa 6 thao tác chạm kể từ màn menu | Đếm thao tác trên luồng chuẩn |
| REQ-NFR-23 | Nhân viên thu tiền một hóa đơn trong tối đa 4 thao tác chạm | Đếm thao tác trên luồng chuẩn |
| REQ-NFR-24 | Điểm SUS từ 68 trở lên khi thử với tối thiểu 5 người dùng thực | Khảo sát SUS |
| REQ-NFR-25 | Giao diện đạt WCAG 2.1 mức AA về tương phản màu và kích thước vùng chạm | Công cụ tự động và kiểm tra tay |
| REQ-NFR-26 | Menu khách hoạt động trên Chrome và Safari hai phiên bản gần nhất, màn hình rộng từ 360 px | Kiểm thử trên thiết bị thực |
| REQ-NFR-27 | Toàn bộ giao diện bằng tiếng Việt, định dạng tiền theo kiểu Việt Nam | Kiểm tra tay |

### 7.6. Thời gian thực và thông báo

| REQ-ID | Yêu cầu | Cách đo |
| --- | --- | --- |
| REQ-NFR-28 | Sự kiện real-time dùng **Server-Sent Events** qua một process Node.js trên VPS, không dùng WebSocket/Socket.IO. Các kênh: `kitchen` (đơn mới, đổi trạng thái món), `floor` (phiên bàn, gọi thanh toán, gọi nhân viên), `session:{id}` (trạng thái đơn cho khách). Client dùng EventSource API, tự reconnect. Sau reconnect, client gọi một REST API snapshot để đồng bộ trạng thái — không lưu event history để replay | Kiểm tra end-to-end |
| REQ-NFR-29 | Mọi sự kiện cần STAFF phản hồi (phiên chờ duyệt, đơn mới trên bar, gọi thanh toán, gọi nhân viên, đơn quá 10 phút) phải có thông báo âm thanh. OWNER cấu hình bật tắt từng loại | Kiểm tra tay |

### 7.7. Vận hành và giám sát

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-30 | Ghi structured log dạng JSON cho mọi API request, webhook và lỗi hệ thống. Log kỹ thuật tách biệt với nhật ký nghiệp vụ (REQ-LOG) |
| REQ-NFR-31 | Tích hợp giám sát cảnh báo khi: tỉ lệ lỗi API > 5% trong 5 phút; webhook processing lag > 30 giây; database query latency > 1 giây ở phân vị 95 |
| REQ-NFR-32 | Schema quản lý bằng migration tool (Prisma Migrate hoặc Drizzle). Mọi migration phải backward-compatible vì INV-03 cấm xóa dữ liệu giao dịch |

### 7.8. PWA và chịu lỗi mạng

| REQ-ID | Yêu cầu |
| --- | --- |
| REQ-NFR-33 | PWA có manifest.json với khả năng Add to Home Screen. Service worker cache trang menu và ảnh sản phẩm để khách xem menu khi mạng chập chờn (read-only). Mọi thao tác ghi vẫn yêu cầu online |
| REQ-NFR-34 | Cấu hình Content Security Policy và CORS headers. Chỉ cho phép origin của ứng dụng và domain của cổng thanh toán |
| REQ-NFR-35 | Ứng dụng STAFF cache read-only danh sách đơn đang chờ trên bar và tổng tiền tạm tính của các phiên đang mở, đủ để vận hành thủ công tạm thời khi mất kết nối server dưới 15 phút. Mọi thao tác ghi vẫn yêu cầu online |

## 8. Mô hình dữ liệu tham chiếu

Mô hình logic. Mọi cột tiền là `BIGINT` VND theo INV-01. Mọi timestamp lưu UTC.

### 8.1. Nhóm Danh mục

```
categories(id, name, sort_order, is_active)
products(id, category_id FK, name, image_url, description,
         station, is_active, is_available, archived_at)
product_variants(id, product_id FK, name, price BIGINT, is_active)
option_groups(id, product_id FK, name, is_required,
              min_select, max_select, sort_order)
modifiers(id, option_group_id FK, name, price_delta BIGINT, is_available)
```

### 8.2. Nhóm Bàn và Phiên

```
tables(id, code, name, area, capacity, qr_token UNIQUE, is_active)
table_sessions(id, table_id FK, status, guest_token, guest_count,
               opened_at, approved_at, closed_at, opened_by FK)
   -- UNIQUE partial index: (table_id) WHERE status NOT IN ('CLOSED')
```

### 8.3. Nhóm Đơn hàng

```
orders(id, session_id FK, shift_id FK, business_date DATE,
       order_no, status, source, idempotency_key UNIQUE,
       placed_at, confirmed_by FK, void_reason, voided_by FK)
order_items(id, order_id FK, product_id FK, variant_id FK,
            product_name_snapshot, variant_name_snapshot,
            unit_price_snapshot BIGINT,
            qty, line_total BIGINT, status, note,
            void_reason, voided_by FK)
order_item_modifiers(id, order_item_id FK, modifier_id FK,
                     name_snapshot, price_delta_snapshot BIGINT)
```

Ba cột `*_snapshot` là bắt buộc theo INV-02. Không JOIN sang `products` để lấy giá khi hiển thị đơn cũ.

### 8.4. Nhóm Hóa đơn và Thanh toán

```
bills(id, session_id FK UNIQUE, status,
      gross_amount BIGINT, discount_amount BIGINT, net_amount BIGINT,
      paid_amount BIGINT, discount_reason, discounted_by FK,
      opened_at, closed_at, closed_by FK)
payments(id, bill_id FK, shift_id FK, method, amount BIGINT, status,
         payment_code, external_txn_id UNIQUE,
         idempotency_key UNIQUE, is_manual_confirm,
         manual_proof_url, received_at, confirmed_by FK)
unmatched_transactions(id, external_txn_id UNIQUE, amount BIGINT,
                       raw_content, received_at, resolved_at, resolved_by FK)
```

`payments.external_txn_id UNIQUE` là cơ chế thực thi INV-07 ở tầng DB.

### 8.5. Nhóm Ca làm việc

```
business_days(id, business_date DATE UNIQUE)
shifts(id, business_day_id FK, status,
       opening_cash BIGINT, expected_cash BIGINT,
       counted_cash BIGINT, variance BIGINT, variance_reason,
       opened_at, closed_at, opened_by FK, closed_by FK)
cash_movements(id, shift_id FK, type, amount BIGINT, reason,
               status, created_at, created_by FK, idempotency_key UNIQUE)
   -- type: IN | EXPENSE | REFUND | WITHDRAWAL | CK_OVERPAY
```

### 8.6. Nhóm Hệ thống

```
accounts(id, phone UNIQUE, password_hash, pin_hash, full_name,
         role, is_active, failed_login_count, locked_until)
audit_logs(id, actor_id FK, action, entity_type, entity_id,
           before_json JSONB, after_json JSONB, created_at)
idempotency_keys(key TEXT PK, status, response JSONB, expires_at)
product_sales_summary(product_id FK, business_date DATE,
                      qty_sold, net_revenue BIGINT)
void_reasons(id, label, is_active, sort_order)
settings(key TEXT PK, value JSONB)
   -- cash_variance_threshold, sound_notification_config, ...
```

### 8.7. Quan hệ chính

| Quan hệ | Loại | Ghi chú |
| --- | --- | --- |
| Category → Product | 1:N |  |
| Product → ProductVariant | 1:N | Tối thiểu 1 variant |
| Product → OptionGroup → Modifier | 1:N:N |  |
| Table → TableSession | 1:0..N | Tối đa 1 session đang mở |
| TableSession → Order → OrderItem | 1:N:N |  |
| TableSession → Bill | 1:0..1 |  |
| Bill → Payment | 1:N | Hỗ trợ mixed payment |
| Shift → Order, Payment, CashMovement | 1:N |  |
| BusinessDay → Shift | 1:N | MVP: 1:1 |
| Account → AuditLog | 1:N |  |

## 9. Tiêu chí chấp nhận

Mỗi AC là một ca kiểm thử. QA dùng trực tiếp làm test case; dev dùng làm định nghĩa hoàn thành.

**AC-01 — REQ-PRD-08, sản phẩm archive không làm hỏng đơn cũ** Cho một đơn đã thanh toán chứa Cà phê sữa size M giá 29.000. Khi OWNER đổi giá thành 35.000 rồi archive sản phẩm. Thì đơn cũ vẫn hiển thị 29.000, báo cáo business date cũ không đổi, và món biến mất khỏi menu khách.

**AC-02 — REQ-PAY-08, webhook gửi trùng** Cho bill B-001 phải trả 100.000, đã sinh VietQR. Khi SePay gửi cùng một giao dịch có cùng `external_txn_id` ba lần liên tiếp. Thì hệ thống ghi đúng một Payment 100.000, bill chuyển PAID đúng một lần, doanh thu ca tăng đúng 100.000, và hai lần sau trả HTTP 200 với cùng kết quả mà không ghi thêm.

**AC-03 — INV-08, double-submit gửi đơn** Cho khách bấm nút gửi đơn ba lần liên tiếp do mạng chậm, cùng một `Idempotency-Key`. Thì hệ thống tạo đúng một Order, màn bar hiện đúng một ticket, và hai request sau trả về kết quả của lần đầu.

**AC-04 — REQ-PAY-11, khách chuyển thiếu** Cho bill phải trả 100.000. Khi nhận giao dịch 80.000 khớp `payment_code`. Thì bill chuyển PARTIALLY\_PAID, hiển thị còn thiếu 20.000, bàn chưa chuyển CLEANING, và STAFF thu nốt được bằng tiền mặt.

**AC-05 — REQ-PAY-12, khách chuyển thừa** Cho bill phải trả 100.000. Khi nhận giao dịch 120.000 khớp `payment_code`. Thì bill chuyển PAID, net sales của ngày tăng đúng 100.000 chứ không phải 120.000, và hệ thống tạo một CashMovement loại CK\_OVERPAY 20.000 ở trạng thái chờ.

**AC-06 — REQ-PAY-10, chuyển khoản không khớp mã** Cho một giao dịch tiền vào có nội dung không chứa `payment_code` nào. Khi hệ thống xử lý webhook. Thì giao dịch vào bảng `unmatched_transactions`, không bill nào tự chuyển PAID, kể cả khi số tiền trùng khớp với một bill đang chờ.

**AC-07 — REQ-PAY-15, mixed payment** Cho bill phải trả 100.000. Khi khách chuyển khoản 80.000 rồi trả tiền mặt 20.000. Thì bill nhận hai Payment record, chuyển PARTIALLY\_PAID rồi PAID, và báo cáo ca ghi 80.000 ở cột CK và 20.000 ở cột TM.

**AC-08 — REQ-SHF-05, blind count** Cho ca đang mở với expected\_cash đã tính được. Khi STAFF mở màn kết ca. Thì màn hình không hiển thị expected\_cash ở bất kỳ đâu, chỉ có ô nhập counted\_cash; sau khi submit mới hiện expected và chênh lệch.

**AC-09 — REQ-SHF-06, chênh lệch tiền mặt** Cho ca có opening\_cash 500.000, thu tiền mặt 2.000.000, chi mua đá 150.000, hoàn tiền mặt 50.000. Khi STAFF kết ca và nhập counted\_cash 2.280.000. Thì expected\_cash hiển thị 2.300.000, variance hiển thị −20.000, và hệ thống bắt buộc nhập lý do trước khi cho kết ca.

**AC-10 — REQ-SHF-07, kết ca khi còn bàn chưa thanh toán** Cho một phiên bàn đang ở PAYMENT\_REQUESTED. Khi STAFF bấm kết ca. Thì hệ thống từ chối, liệt kê bàn còn vướng, và ca vẫn ở trạng thái OPEN.

**AC-11 — REQ-ORD-05, món hết hàng** Cho món Trà đào đã bị đánh dấu hết hàng sau khi khách thêm vào giỏ. Khi khách bấm gửi đơn. Thì đơn bị từ chối, hệ thống nêu rõ món Trà đào đã hết, và các món còn lại vẫn giữ trong giỏ.

**AC-12 — REQ-TBL-05, quét QR khi ca chưa mở** Cho không có ca nào đang mở. Khi khách quét QR bàn. Thì không tạo TableSession nào, khách thấy thông báo quán chưa hoạt động, và menu không cho thêm món vào giỏ.

**AC-13 — REQ-TBL-07, token phiên hết hạn** Cho một phiên bàn đã đóng sau khi thanh toán. Khi thiết bị khách dùng lại session token cũ để gửi đơn. Thì request bị từ chối với HTTP 401 và khách được yêu cầu quét lại mã QR.

**AC-14 — REQ-ORD-09, quyền hủy theo thiết bị** Cho thiết bị A và thiết bị B cùng tham gia một phiên bàn, mỗi thiết bị đã gửi một đơn. Khi thiết bị A thử hủy đơn của thiết bị B trong vòng 60 giây. Thì hệ thống từ chối, và chỉ STAFF mới hủy được đơn đó.

**AC-15 — INV-06, truy vết người thực hiện** Cho nhân viên A và nhân viên B cùng làm trong một ca. Khi A hủy một món và B thu tiền một hóa đơn. Thì `audit_logs` ghi đúng tên từng người cho từng thao tác, và OWNER lọc được nhật ký theo từng người.

**AC-16 — REQ-RPT-01, business date** Cho một đơn tạo lúc 01:30 ngày 01 tháng 12 trong ca mở từ 06:00 ngày 30 tháng 11. Khi xem báo cáo. Thì đơn thuộc business date 30 tháng 11, nằm trong tổng tháng 11, và tổng tháng 11 bằng đúng tổng các business date của tháng 11.

**AC-17 — REQ-PAY-17, fallback khi SePay lỗi** Cho SePay không gửi webhook quá 15 phút và OWNER không có mặt tại quán. Khi STAFF xác nhận thanh toán thủ công kèm ảnh chụp. Thì bill chuyển PAID, Payment được đánh dấu `is_manual_confirm = true`, nhật ký ghi rõ người xác nhận, và nếu webhook đến trễ sau đó thì INV-07 chặn tạo Payment trùng.

**AC-18 — REQ-NFR-28, SSE reconnect** Cho màn bar đang kết nối SSE và mạng bị ngắt 30 giây, trong thời gian đó có hai đơn mới. Khi mạng phục hồi. Thì EventSource tự reconnect, client gọi API snapshot, và màn bar hiển thị đủ cả hai đơn bị lỡ.

## 10. Phụ lục

### 10.1. Phạm vi theo phase

| Nhóm chức năng | Phase | Lý do |
| --- | --- | --- |
| Danh mục, sản phẩm, variant, modifier | MVP | Không có thì không bán được |
| Bàn, QR, phiên bàn | MVP | Lối vào của toàn bộ luồng khách |
| Đơn hàng và màn bar | MVP | Thiếu màn bar thì đơn xác nhận xong không ai pha |
| Hóa đơn, tiền mặt, chuyển khoản tự động | MVP | Mục tiêu chính của hệ thống |
| Ca làm việc và đối soát tiền mặt | MVP | Cơ chế chống thất thoát |
| Tài khoản, phân quyền, nhật ký | MVP | Điều kiện để mọi thứ trên đáng tin |
| Báo cáo doanh thu | MVP | Yêu cầu gốc của chủ quán |
| Dashboard OWNER real-time (REQ-RPT-10) | MVP | Chủ quán giám sát từ xa, không phải có mặt tại quán |
| STAFF gọi đơn hộ (REQ-ORD-12) | MVP | Safety net khi khách mất mạng |
| Fallback thanh toán thủ công (REQ-PAY-17) | MVP | Không thể chặn kinh doanh khi SePay lỗi |
| Offline cache cho STAFF (REQ-NFR-35) | MVP | Vận hành tạm thời khi mất kết nối server |
| Kho và định lượng nguyên vật liệu | Phase 2 | Cần để tính giá vốn và lãi lỗ |
| Tcoin, voucher, tài khoản thành viên | Phase 2 | Cần hệ thống tài khoản khách hoàn chỉnh |
| Mang về và đặt trước | Phase 2 | Không chặn MVP |
| Combo / set menu | Phase 2 | Phức tạp, chưa cần ở quy mô hiện tại |
| Đánh giá sản phẩm | Phase 2 | Chưa có quy tắc kiểm duyệt |
| In hóa đơn giấy, tách bill, ghép/chuyển bàn | Phase 2 | Nghiệp vụ thường gặp, không chặn mở bán |
| Routing đơn theo nhiều trạm pha chế | Phase 2 | MVP một trạm; data model đã có field `station` |
| Nhiều chi nhánh | Phase 3 | Cần thêm Postgres LISTEN/NOTIFY cho SSE đa instance |
| Hóa đơn điện tử và nghĩa vụ thuế | Phase 3 | Phụ thuộc quy định cho hộ kinh doanh |
| Chấm công và tính lương | Không làm | Dùng công cụ riêng |

### 10.2. Nợ kỹ thuật chấp nhận ở MVP

- Một ca mỗi business date. Model đã tách Shift khỏi BusinessDay nên thêm ca sau này không phải sửa cấu trúc.
- Một trạm pha chế. Field `station` đã có sẵn trên `products`.
- Giảm giá chỉ nhập tay bởi OWNER, chưa có quy tắc khuyến mãi tự động.
- Luồng khách yêu cầu có mạng. Mất mạng thì chuyển sang REQ-ORD-12 (STAFF gọi đơn hộ).
- Chênh lệch chuyển khoản thừa xử lý tay qua hàng chờ, chưa tự động hoàn tiền.
- Kiến trúc một instance, không scale ngang được. Không phải vấn đề ở quy mô một quán.

### 10.3. Việc còn mở — cần chủ quán quyết trước sprint tương ứng

| Việc | Cần trước sprint | Người quyết |
| --- | --- | --- |
| Đăng ký tài khoản SePay và lấy sandbox credentials | Sprint 5 (thanh toán) | Chủ quán |
| Sơ đồ bàn thật: số bàn, phân khu, sức chứa | Sprint 3 (bàn/QR) | Chủ quán |
| Danh sách lý do hủy món và hủy đơn | Sprint 3 (đơn hàng) | Chủ quán |
| Ngưỡng chênh lệch tiền mặt (mặc định 20.000đ) | Sprint 6 (ca làm việc) | Chủ quán |
| Menu thật: danh mục, sản phẩm, size, topping, giá | Sprint 2 (catalog) | Chủ quán |
| Nhà cung cấp VPS và domain | Sprint 1 | Chủ quán |
| Rà quy định hóa đơn điện tử cho hộ kinh doanh | Trước production | Cần tra cứu văn bản hiện hành |

### 10.4. Lộ trình phát triển đề xuất

| Sprint | Nội dung | Tiêu chí hoàn thành |
| --- | --- | --- |
| 0 | Dựng VPS, Docker Compose, CI, migration tool, skeleton Next.js | Deploy được trang trắng lên domain thật |
| 1 | Auth, RBAC, audit log, settings | STAFF login được, mọi mutation có log |
| 2 | Catalog: category, product, variant, option group, modifier | Menu hiển thị đúng, giá cộng modifier đúng |
| 3 | Table, QR, TableSession, Order, idempotency | Quét QR order được, AC-03 và AC-11 pass |
| 4 | KDS + SSE infrastructure | AC-18 pass, đơn lên màn bar dưới 2 giây |
| 5 | Bill, Payment, SePay webhook (sandbox) | AC-02, AC-04, AC-05, AC-06, AC-07, AC-17 pass |
| 6 | Shift, cash reconciliation, báo cáo, dashboard OWNER | AC-08, AC-09, AC-10, AC-16 pass |
| 7 | PWA, offline cache, hardening bảo mật, load test | Toàn bộ NFR mục 7 đạt ngưỡng |

### 10.5. Nguyên tắc làm việc với AI agent

Dùng SRS này làm nguồn ngữ cảnh cho AI khi sinh code:

- Tạo file `CLAUDE.md` ở gốc repo chứa nguyên văn 8 quy tắc INV ở mục 4. AI đọc mỗi lần và không vi phạm.
- Prompt theo module, kèm đúng các REQ-ID của module đó và các AC liên quan, thay vì prompt theo tầng kỹ thuật.
- Tách logic thuần (tính tiền, chuyển trạng thái, đối soát ca) vào `lib/domain` dưới dạng pure function không đụng DB. Đây là nơi AI dễ sai nhất và cũng là nơi test rẻ nhất.
- Bắt AI viết test trước cho `lib/domain`, lấy trực tiếp từ mục 9.
