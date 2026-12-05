# UIUX_Screen-Checklist.md

**Checklist màn hình hệ thống T-Coffee — role OWNER và STAFF**

Phiên bản 1.1 · 02/12/2026 · Dennis (Doan Manh Dat) · cập nhật bởi BA

Tài liệu thứ ba trong bộ: `AI_Role/claude_RoleBA.md` (soát spec) · `AI_Role/claude_RoleQA.md` (kiểm thử) · tài liệu này (thiết kế màn hình). Mọi màn hình neo về **SRS v1.3** (`docs/SRS/`).

> **v1.1 (PO duyệt 02/12/2026, Review SRS 6.8):** đưa toàn bộ checklist từ SRS v1.2 lên v1.3.
>
> - **Bỏ:** giảm giá (REQ-PAY-08); đếm mù khi kết ca; QR trên máy STAFF (QR hiện trên điện thoại khách); STAFF xác nhận CK thủ công (chỉ OWNER, REQ-PAY-17); STAFF mở phiên trực tiếp (REQ-TBL-11 đã bỏ); ngày kinh doanh 06:00–05:59 (v1.3: ngày lịch VN lúc mở ca).
> - **Thêm:** đăng nhập bằng PIN trên máy đã tin cậy, đổi mật khẩu lần đầu; phương thức khách đã chọn; "Đã dọn"; màn ca STAFF không có số tiền tổng; các màn OWNER O-19…O-26.
> - Sửa mã REQ cho khớp v1.3. Chỗ sửa đánh dấu **(v1.3)**.

Đối chiếu thị trường: Toast (KDS, back office), Square for Restaurants (floor plan, dashboard), Lightspeed, Oracle MICROS Simphony (bump bar, KDS states), Microsoft Dynamics 365 Commerce (shift & cash drawer), Tonic POS (back office), Odoo POS (floors & tables), CukCuk và iPOS (thị trường Việt Nam).

---

## 0. Cách dùng tài liệu

| Vai trò | Dùng để |
| --- | --- |
| Designer | Danh sách màn hình phải vẽ, kèm thành phần bắt buộc |
| AI-Dev | Danh sách màn hình phải build, kèm trạng thái phải xử lý |
| QA | Checklist nghiệm thu giao diện, cột "Điểm dễ sai" là nơi soát trước |
| BA | Đối chiếu màn hình với REQ-ID, phát hiện yêu cầu chưa có nơi hiển thị |

Ký hiệu: **S-xx** màn hình STAFF · **O-xx** màn hình OWNER · **G-xx** màn hình khách (ngoài phạm vi tài liệu này, liệt kê để hoàn chỉnh bản đồ).

Màn hình theo sprint (SRS 10.4): Sprint 1 — S-01, S-02, O-08, O-09, O-14 · Sprint 2 — O-02…O-05, S-18 · Sprint 3 — S-03…S-07, S-13, S-15, O-06, O-07, O-18 · Sprint 4 — S-08, O-25 · Sprint 5 — S-09, S-10, O-15, O-16, O-21, O-22, O-26, O-17 · Sprint 6 — S-14, O-01, O-10…O-13, O-19, O-20, O-23, O-24.

---

## 1. Nguyên tắc giao diện chung — áp dụng mọi màn hình

### 1.1. Nguyên tắc nền

| # | Nguyên tắc | Lý do |
| --- | --- | --- |
| UI-01 | **Một màn hình, một việc.** Màn thu tiền không kiêm sửa món. Màn bar không kiêm xem báo cáo. | Môi trường quán đông, thao tác nhầm tốn tiền thật |
| UI-02 | **Thiết kế cho người mới vào làm hôm nay.** Luồng tự dẫn, không cần đào tạo | Nhân viên F&B thay đổi liên tục |
| UI-03 | **Nhất quán tuyệt đối về vị trí.** Nút xác nhận luôn ở cùng chỗ trên mọi màn | Giảm tải nhận thức khi thao tác nhanh |
| UI-04 | **Không bao giờ dùng màu làm tín hiệu duy nhất.** Màu luôn đi kèm nhãn chữ hoặc icon | WCAG 2.1 AA (REQ-NFR-25) và điều kiện ánh sáng quán |
| UI-05 | **Phân quyền ở tầng luồng, không chỉ ẩn nút.** Mỗi role thấy đúng luồng của mình | Ẩn nút không phải phân quyền (`claude_RoleQA.md`) |
| UI-06 | **Mọi hành động không đảo ngược được phải có bước xác nhận** nêu rõ hậu quả bằng số tiền | Hủy bill, hoàn tiền, kết ca |
| UI-07 | **Trạng thái kết nối luôn hiển thị** khi mất mạng hoặc SSE đứt | REQ-NFR-28, REQ-NFR-35 |
| UI-08 | **STAFF không thấy số tiền tổng nào của ca** (doanh thu, tiền mặt kỳ vọng, tổng CK); chỉ thấy số tiền của bill đang thu **(v1.3)** | SRS 3.2, REQ-SHF-06 |

### 1.2. Vùng chạm và kích thước

| Loại phần tử | Kích thước tối thiểu | Ghi chú |
| --- | --- | --- |
| Nút hành động chính (thu tiền, xác nhận, gửi đơn) | **64 × 64 px** | Thao tác nhanh, tay có thể ướt |
| Nút thứ cấp | 48 × 48 px | Ngưỡng Material Design |
| Vùng chạm tối thiểu tuyệt đối | 44 × 44 px | Ngưỡng WCAG 2.1 AA |
| Khoảng cách giữa hai nút khác chức năng | ≥ 8 px | Chống chạm nhầm |
| Nút hủy/xóa đặt cạnh nút xác nhận | **Cấm** | Tách xa hoặc đặt khác hàng |

### 1.3. Hiển thị tiền

| Quy tắc | Ví dụ |
| --- | --- |
| Luôn có dấu phân cách hàng nghìn | `29.000` |
| Không bao giờ hiện phần thập phân | `29.000` chứ không `29.000,00` |
| Đơn vị **`đ`** dùng thống nhất toàn hệ thống **(v1.3: đã chọn `đ`, REQ-NFR-27)** | `29.000 đ` |
| Số âm (chênh lệch thiếu) hiển thị rõ dấu và màu | `−20.000 đ` |
| Số tiền quan trọng dùng cỡ chữ lớn hơn thân bài ≥ 1,5 lần | Tổng bill, tiền thối, chênh lệch ca |

### 1.4. Hệ màu trạng thái — dùng chung mọi màn hình

Màu phải giống nhau giữa sơ đồ bàn, màn bar và màn hóa đơn. Mỗi màu luôn kèm nhãn chữ.

| Thực thể | Trạng thái | Gợi ý màu | Nhãn hiển thị |
| --- | --- | --- | --- |
| Phiên bàn (SRS 6.1) | trống (không có phiên) | Xám nhạt | Trống |
| | PENDING | Vàng, có hiệu ứng nhấp nháy | Chờ duyệt |
| | OPEN | Xanh dương | Đang phục vụ |
| | PAYMENT_REQUESTED | Cam, kèm phương thức khách chọn | Chờ thu tiền · Tiền mặt / Chuyển khoản / Chưa chọn **(v1.3)** |
| | CLEANING | Tím, nổi bật | Đang dọn **(v1.3: thay "PAID", bill đủ tiền thì phiên sang CLEANING ngay)** |
| Món trên bar (SRS 6.3) | QUEUED | Xám | Chờ pha |
| | IN_PROGRESS | Xanh dương | Đang pha |
| | DONE | Xanh lá | Xong |
| | VOID_PENDING | Gạch ngang + nhãn | Hủy chờ duyệt **(v1.3)** |
| | Quá 10 phút | Viền đỏ + nhấp nháy | Trễ |
| Hóa đơn (SRS 6.4) | OPEN | Xám | Chưa thu |
| | PARTIALLY_PAID | Cam | Thiếu <số tiền> |
| | CLOSED | Xanh lá | Đã thanh toán **(v1.3: PAID tự chuyển CLOSED cùng transaction)** |
| | CANCELLED | Xám gạch ngang | Đã hủy |
| | Có hoàn tiền | Nhãn phụ đỏ nhạt | Đã hoàn <số tiền> **(v1.3: hoàn tiền không đổi trạng thái bill)** |

### 1.5. Bốn trạng thái mọi màn hình phải xử lý

Thiếu bất kỳ trạng thái nào là lỗi giao diện, QA phải bắt.

| Trạng thái | Yêu cầu |
| --- | --- |
| **Trống** | Có minh họa hoặc câu dẫn, kèm hành động tiếp theo. Không để màn trắng |
| **Đang tải** | Skeleton hoặc spinner. Thao tác đang chờ phải khóa nút để chống bấm đúp |
| **Lỗi** | Nêu lỗi bằng tiếng Việt đời thường, kèm nút thử lại. Không hiện mã lỗi kỹ thuật cho STAFF |
| **Mất kết nối** | Banner cố định trên cùng; các nút ghi chuyển sang vô hiệu kèm giải thích |

---

## 2. Bản đồ màn hình

```text
                      ┌────────────────────────────┐
                      │ S-01 Login (mật khẩu / PIN)│
                      └──────┬─────────────────────┘
                   ┌─────────┴─────────┐
              role STAFF           role OWNER
                   │                   │
         ┌─────────▼─────────┐   ┌─────▼──────────┐
         │ S-03 Mở ca        │   │ O-01 Dashboard │
         └─────────┬─────────┘   └─────┬──────────┘
                   │                   │
         ┌─────────▼─────────┐   ┌─────▼──────────────────────────┐
         │ S-04 Sơ đồ bàn    │   │ Quản trị                       │
         │   (màn chính)     │   │  O-02..05 Thực đơn             │
         └──┬────┬────┬──────┘   │  O-06..07 Bàn & QR             │
            │    │    │          │  O-08..09 Tài khoản, O-25 Bar  │
   ┌────────▼┐ ┌─▼──┐ │          │  O-10..13 Báo cáo, O-24 Kiểm soát│
   │S-05 Duyệt│ │S-08│ │          │  O-14 Nhật ký                  │
   │   phiên  │ │ KDS│ │          │  O-15 GD chưa khớp, O-22 CK thừa│
   └──────────┘ └────┘ │          │  O-16 Hoàn tiền, O-26 Hủy bill │
                       │          │  O-21 Xác nhận CK thủ công     │
                       │          │  O-23 Duyệt hủy món            │
                       │          │  O-17..18 Cài đặt              │
                       │          │  O-20 Xác nhận kết ca          │
                       │          └────────────────────────────────┘
            ┌──────────▼──────────┐
            │ S-06 Chi tiết phiên │
            └──┬───────┬──────────┘
               │       │
      ┌────────▼┐   ┌──▼──────────────┐
      │S-07 Gọi │   │ S-09 Hóa đơn    │
      │ đơn hộ  │   └──┬──────────────┘
      └─────────┘      │
              ┌────────▼────────┐
              │ S-10 Thu tiền   │   (chỉ khi khách chọn Tiền mặt)
              │      mặt        │
              └─────────────────┘

   Trong ngày (STAFF): S-15 Màn ca (khóa bán / mở lại, số liệu vận hành) · S-14 Biến động quỹ
   Cuối ngày (OWNER):  O-20 Xác nhận kết ca → O-13 Đối soát ca
```

---

## 3. Màn hình STAFF

### Nhóm A — Phiên làm việc

#### S-01 · Đăng nhập

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-ACC-01, REQ-ACC-04, REQ-ACC-06, SRS 3.3, AC-38 |
| Thành phần | **Cách 1 — mật khẩu:** ô số điện thoại · ô mật khẩu · nút đăng nhập · hiện/ẩn mật khẩu. **Cách 2 — PIN (chỉ trên máy đã tin cậy, v1.3):** danh sách tài khoản đã từng đăng nhập trên máy này (họ tên) · chọn tên → bàn phím số + 4 ô PIN · liên kết "Dùng mật khẩu". **Lần đăng nhập đầu (v1.3):** bắt buộc đổi mật khẩu tạm (≥ 8 ký tự, nhập lại để xác nhận) và tự đặt PIN 4 số (nhập lại để xác nhận) trước khi vào hệ thống |
| Điểm dễ sai | Đếm số lần sai và hiện cảnh báo trước khi khóa (lần 4); sai mật khẩu và sai PIN **cộng chung** · thông báo khóa nêu rõ còn bao nhiêu phút · bàn phím số bật sẵn cho ô điện thoại và PIN · **máy lạ không hiện lựa chọn PIN** · không báo "SĐT không tồn tại" riêng (tránh dò tài khoản), chỉ "SĐT hoặc mật khẩu không đúng" |

#### S-02 · Khóa PIN

| Mục | Nội dung |
| --- | --- |
| REQ | SRS 3.3 |
| Thành phần | Bàn phím số lớn · 4 ô PIN · tên người đang đăng nhập · nút "Đăng nhập tài khoản khác" |
| Điểm dễ sai | **Chỉ áp cho màn thu tiền và màn ca, không áp cho màn bar (S-08)** · hiện sau 15 phút không thao tác · sai 5 lần chuyển sang yêu cầu mật khẩu đầy đủ · khóa không được làm mất dữ liệu đang nhập dở · **server cũng chặn**, không chỉ che màn hình **(v1.3)** |

#### S-03 · Mở ca

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-SHF-01, REQ-SHF-02, REQ-SHF-10 |
| Thành phần | Ngày kinh doanh (= ngày lịch VN lúc mở ca) · ô nhập tiền đầu ca · bàn phím số · nút mở ca |
| Điểm dễ sai | **Ca hôm trước chưa kết thì STAFF không tự xử lý được:** hiện "Ca ngày X chưa kết, chờ chủ quán" (chỉ OWNER kết ca) **(v1.3)** · không cho bỏ trống tiền đầu ca · hiện rõ ngày kinh doanh để nhân viên không nhầm sau nửa đêm |

### Nhóm B — Vận hành sàn

#### S-04 · Sơ đồ bàn (màn hình chính)

Màn hình STAFF nhìn nhiều nhất trong ngày. Tham chiếu Square floor plan và Odoo floors & tables.

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-TBL-04, REQ-TBL-09, REQ-TBL-10, REQ-TBL-13, REQ-ORD-14, REQ-PAY-01, REQ-PAY-21 |
| Thành phần | Tab khu vực · lưới bàn theo sơ đồ thật (gồm bàn Quầy) · mỗi ô bàn: mã bàn, trạng thái (màu + chữ), thời gian mở phiên, tổng tạm tính, số khách, số thiết bị trong phiên, **phương thức khách đã chọn** **(v1.3)** · badge đếm phiên chờ duyệt · badge đếm yêu cầu gọi nhân viên · **bàn "Đang dọn" có nút "Đã dọn" ngay trên ô** **(v1.3)** · chỉ báo kết nối SSE · nút sang màn bar |
| Điểm dễ sai | Cập nhật real-time không được làm nhảy vị trí bàn · thời gian mở phiên đếm tiến, không hiện giờ tuyệt đối · bàn chờ duyệt và bàn đang dọn phải nổi bật nhất · **vẫn đọc được khi mất mạng** (cache, kèm banner cảnh báo, REQ-NFR-37) |
| Gợi ý | Cho phép chuyển giữa chế độ sơ đồ và chế độ danh sách; sơ đồ tốt cho quen tay, danh sách tốt cho quán đông |

#### S-05 · Hàng chờ duyệt phiên

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-TBL-05, REQ-TBL-06, REQ-TBL-07, REQ-TBL-14 |
| Thành phần | Danh sách phiên PENDING (gồm bàn Quầy) · mỗi dòng: số bàn, thời gian quét, đồng hồ đếm ngược tới mốc 10 phút · ô nhập số khách (tùy chọn) · nút Duyệt · nút Từ chối |
| Điểm dễ sai | Đếm ngược phải hiện rõ để nhân viên biết phiên sắp tự đóng · duyệt xong phải phản hồi tức thì · **số khách là tùy chọn, không được chặn nút duyệt** · có âm thanh khi có phiên mới (REQ-NFR-29) |

#### S-06 · Chi tiết phiên bàn

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-TBL-10, REQ-TBL-12, REQ-TBL-13, REQ-TBL-15, REQ-ORD-08, REQ-ORD-15 |
| Thành phần | Thông tin bàn và thời gian · số khách (sửa được) · join code · danh sách đơn theo thứ tự thời gian, mỗi đơn hiện nguồn (khách hay nhân viên) và trạng thái · tổng tạm tính · nút Gọi đơn hộ · nút Mở hóa đơn · nút Chuyển bàn · nút Đóng phiên (chỉ khi không có món tính tiền) · nút Đã dọn (khi CLEANING) · nút Hủy món |
| Điểm dễ sai | Món đã hủy vẫn hiển thị nhưng gạch ngang và không tính vào tổng · nút Đóng phiên **bị vô hiệu** khi phiên có món tính tiền, kèm giải thích · phân biệt rõ đơn do khách gửi và đơn do nhân viên gửi hộ · **không có nút "Mở phiên" trực tiếp** (REQ-TBL-11 đã bỏ) **(v1.3)** |

#### S-07 · Gọi đơn hộ khách

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-ORD-15, REQ-ORD-01, REQ-ORD-05, REQ-PRD-04 |
| Thành phần | Lưới sản phẩm theo danh mục · thanh tìm kiếm · bảng chọn biến thể và tùy chọn · ô ghi chú · giỏ hàng bên cạnh với tổng tạm tính · nút Gửi xuống bar |
| Điểm dễ sai | Chỉ dùng được trên phiên OPEN · món hết hàng hiện mờ và **không bấm được**, không phải báo lỗi sau khi bấm · nhóm bắt buộc chưa chọn thì khóa nút thêm vào giỏ · giỏ hàng luôn nhìn thấy, không giấu sau icon · nút gửi khóa ngay sau lần bấm đầu (chống bấm đúp, hỗ trợ INV-08) |

#### S-08 · Màn bar (KDS)

Tham chiếu Toast KDS và Oracle MICROS. Màn hình này **không có PIN lock** và nên chạy toàn màn hình trên thiết bị cố định (SRS 10.6).

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-KDS-01..07, REQ-NFR-03, REQ-NFR-29 |
| Thành phần | Lưới ticket sắp theo thời gian gửi tăng dần · mỗi ticket: số bàn, mã đơn, **đồng hồ đếm tiến**, danh sách món kèm tùy chọn và ghi chú · nút trạng thái từng món · nút "Đã mang ra" · bộ đếm tổng số đơn đang chờ · **dải thông báo sự kiện sàn**: phiên chờ duyệt, gọi nhân viên, gọi thanh toán, "Bàn X thanh toán tiền mặt — Y đ", "Bàn X đã chuyển khoản thành công — Y đ", "Bàn X chuyển khoản thiếu" **(v1.3, REQ-KDS-06)** · chỉ báo kết nối |
| Điểm dễ sai | **Ticket quá 10 phút phải đổi màu rõ rệt** chứ không chỉ đổi số · món bị hủy hiển thị gạch ngang và không chặn đơn chuyển READY · đơn mới phải nhấp nháy kèm âm thanh · chữ đủ lớn để đọc cách 1 mét · không bao giờ hiện hộp thoại chặn toàn màn · không có thao tác tiền |
| Gợi ý | Chia cột theo trạng thái (Chờ pha / Đang pha / Xong) giúp dễ đọc hơn một lưới phẳng ở quán nhỏ |

#### S-18 · Thực đơn (xem) **(v1.3, thêm 05/12/2026 theo Review 6.12)**

Màn nhân viên mở để trả lại khách “món này bao nhiêu” và “còn không”. Không sửa được gì.

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-PRD-02, REQ-PRD-06 |
| Thành phần | Nhóm theo danh mục · mỗi món: **ảnh món** (giống O-03 và menu khách), tên, giá từng size, nhãn **Còn hàng / Hết hàng** · danh sách tùy chọn kèm giá cộng thêm và tình trạng · ô tìm theo tên · lọc “chỉ hiện thứ đang hết” |
| Điểm dễ sai | **Chỉ xem**: không có công tắc còn hàng, không sửa giá, không lối vào O-02…O-05 (REQ-PRD-06 sau Review 6.12: chỉ OWNER bật tắt còn hàng) · món đã lưu trữ không hiện · giá phải đọc được trong một lần nhìn, không tràn ngang trên điện thoại |

### Nhóm C — Thanh toán

#### S-09 · Hóa đơn

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-PAY-01, REQ-PAY-02, REQ-PAY-03, REQ-PAY-14, REQ-PAY-21 |
| Thành phần | Danh sách món theo giá snapshot · **số tiền phải trả nổi bật nhất màn hình** · **phương thức khách đã chọn** kèm người chọn và thời điểm **(v1.3)** · danh sách khoản đã nhận · số còn thiếu · nút Thu tiền mặt (chỉ bật khi khách chọn Tiền mặt) · nút Hủy hóa đơn (chỉ khi chưa nhận khoản nào, bắt buộc lý do) |
| Điểm dễ sai | **Không có dòng giảm giá** (REQ-PAY-08) **(v1.3)** · **STAFF không có nút chọn hay đổi phương thức**; khách muốn đổi thì tự bấm "Đổi phương thức" trên điện thoại **(v1.3)** · **không có nút "Đóng hóa đơn"**: bill đủ tiền tự đóng, bàn sang "Đang dọn" **(v1.3)** · mở hóa đơn khóa gửi đơn, giao diện nêu rõ "bàn này không nhận đơn mới" · giá hiển thị là giá snapshot · khi đã có thanh toán một phần, số còn thiếu phải rõ hơn tổng tiền · bill đã nhận một phần thì STAFF không hủy được (chỉ OWNER, O-26) |

#### S-10 · Thu tiền mặt

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-PAY-04, REQ-PAY-16, REQ-PAY-21 |
| Thành phần | Số tiền phải trả · ô nhập tiền khách đưa · **nút mệnh giá nhanh** (50k, 100k, 200k, 500k, vừa đủ) · tiền thối tính tự động, cỡ chữ lớn · nút Xác nhận đã nhận |
| Điểm dễ sai | **Chỉ mở được khi khách đang chọn Tiền mặt** **(v1.3)** · tiền thối cập nhật ngay khi gõ, không chờ bấm · khách đưa thiếu thì ghi nhận một phần thay vì báo lỗi · nút xác nhận khóa ngay sau lần bấm đầu · không cho nhập số thập phân · tiền khách đưa = 0 thì khóa nút |

#### ~~S-11 · Thu chuyển khoản (VietQR)~~ — bỏ ở v1.3

QR **hiện trên điện thoại khách** (REQ-PAY-06, xem G-08). STAFF chỉ thấy trạng thái "Chuyển khoản — chờ nhận tiền" trên S-04/S-09 và nhận thông báo khi tiền về.

#### ~~S-12 · Xác nhận thanh toán thủ công~~ — chuyển sang O-21 ở v1.3

**Chỉ OWNER** xác nhận CK thủ công (REQ-PAY-17). STAFF chụp giao dịch trên điện thoại khách và đưa OWNER xem, ngoài hệ thống; STAFF không có màn hình hay API cho việc này.

#### S-13 · Hủy món

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-ORD-08, REQ-ORD-10, REQ-ORD-13 |
| Thành phần | Tên món bị hủy · giá trị bị hủy · **danh sách lý do dạng nút bấm**, tách hai nhóm "Trước khi pha" / "Sau khi pha" theo trạng thái món **(v1.3)** · ô ghi chú tùy chọn · nút xác nhận |
| Điểm dễ sai | Lý do là bắt buộc, nút xác nhận khóa đến khi chọn · nêu rõ số tiền sẽ bị trừ khỏi hóa đơn · **món DONE vẫn hủy được:** STAFF hủy thì món "Hủy chờ duyệt" (rời bill ngay, OWNER duyệt sau), OWNER hủy thẳng **(v1.3, REQ-ORD-10)** · bill đang OPEN thì phải hủy bill trước; bill đã nhận một phần thì chỉ OWNER hủy món; bill đã đóng thì không hủy món, dùng hoàn tiền (REQ-ORD-13) |

### Nhóm D — Quỹ và ca

#### S-14 · Ghi biến động tiền mặt

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-SHF-03 |
| Thành phần | Chọn loại: **Chi mua đồ (EXPENSE) · Rút két (WITHDRAWAL) · Nạp tiền lẻ (DEPOSIT)** **(v1.3)** · ô số tiền · **ô lý do bắt buộc** · danh sách biến động đã ghi trong ca |
| Điểm dễ sai | Lý do bắt buộc với mọi loại · **STAFF không thấy tiền mặt kỳ vọng** (UI-08) **(v1.3)** · các loại hoàn tiền, trả CK thừa, trả lại người chuyển do hệ thống tự sinh, không có trên màn này · không cho sửa hay xóa bản ghi đã tạo (INV-03) |

#### S-15 · Màn ca của STAFF **(v1.3, thay "Kết ca — đếm mù")**

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-SHF-04, REQ-SHF-05, REQ-SHF-06, REQ-SHF-09 |
| Thành phần | Ngày kinh doanh và trạng thái ca (Đang bán / Ngừng nhận khách) · số liệu vận hành: số đơn, số món, số bàn đang mở, số bàn đang dọn · nút **"Ngừng nhận khách"** · nút **"Mở lại bán"** (chỉ khi chưa qua 00:00) · nút "Đóng tất cả bàn đang dọn" · danh sách bàn còn vướng |
| Điểm dễ sai | **Không có bất kỳ số tiền tổng nào**, cả trên giao diện lẫn trong phản hồi API (REQ-SHF-06) · STAFF **không kết ca**; kết ca là O-20 của OWNER · "Ngừng nhận khách" phải xác nhận vì khách mới quét QR sẽ bị chặn |

#### ~~S-16 · Tổng kết ca~~ — chuyển sang OWNER ở v1.3

Số tiền của ca chỉ OWNER xem (O-20 khi kết ca, O-13 sau đó).

---

## 4. Màn hình OWNER

OWNER dùng được **mọi màn hình STAFF**, cộng thêm các màn dưới đây. Dashboard và báo cáo phải dùng tốt trên điện thoại vì chủ quán xem từ xa.

### Nhóm E — Tổng quan

#### O-01 · Dashboard real-time

| Mục | Nội dung |
| --- | --- |
| REQ | REQ-RPT-10, REQ-SHF-10 |
| Thành phần | Doanh thu thuần hôm nay · so sánh cùng ngày tuần trước (số và phần trăm) · số bàn đang mở trên tổng số bàn · số đơn đang chờ trên bar · tiền mặt kỳ vọng hiện tại · trạng thái ca, kể cả **"Ca ngày X chưa kết"** · **số việc chờ OWNER** (hủy chờ duyệt, CK thủ công chờ đối soát, giao dịch chưa khớp, CK thừa) kèm lối tắt **(v1.3)** · biểu đồ doanh thu theo giờ |
| Điểm dễ sai | **Phải mở được từ thiết bị ngoài mạng quán** · ưu tiên bố cục dọc cho điện thoại · tự cập nhật, kèm nhãn thời điểm cập nhật gần nhất · STAFF gọi vào phải bị từ chối |

### Nhóm F — Thực đơn

#### O-02 · Danh sách danh mục

| REQ | REQ-PRD-01 |
| --- | --- |
| Thành phần | Danh sách kéo thả để đổi thứ tự · số sản phẩm mỗi danh mục · nút thêm |
| Điểm dễ sai | Thứ tự lưu ngay khi thả · không cho lưu trữ danh mục còn sản phẩm đang bán · **không có xóa, chỉ lưu trữ** (INV-04) |

#### O-03 · Danh sách sản phẩm

| REQ | REQ-PRD-02, REQ-PRD-06, REQ-PRD-08 |
| --- | --- |
| Thành phần | Bảng hoặc lưới · lọc theo danh mục và trạng thái · tìm kiếm · **công tắc còn hàng ngay trên dòng** · nhãn đã lưu trữ · nút thêm |
| Điểm dễ sai | Bật tắt còn hàng phải làm được trong một chạm, không phải mở trang con · sản phẩm đã lưu trữ mặc định ẩn, có bộ lọc riêng để xem · đây là **nơi duy nhất** bật tắt còn hàng; chỉ OWNER thấy màn này (Review 6.12) |

#### O-04 · Chi tiết sản phẩm

| REQ | REQ-PRD-02, REQ-PRD-03, REQ-PRD-07 |
| --- | --- |
| Thành phần | Thông tin cơ bản và ảnh · **bảng biến thể**: tên size và giá, thêm/lưu trữ được · **danh sách nhóm tùy chọn** đã gán · nút lưu trữ |
| Điểm dễ sai | Không cho lưu khi chưa có ít nhất một biến thể · **đổi giá phải có bước xác nhận nêu rõ đơn cũ không đổi** (INV-02) · ảnh phải có giới hạn dung lượng và nén trước khi tải lên (lưu trên R2, REQ-NFR-41) · **một nút "Lưu" cho cả màn, đặt song song "Lưu trữ" ở cuối màn hình**: thông tin, ảnh, size và nhóm tùy chọn lưu cùng một lần trong một transaction, không để mất phần đã sửa (Review 6.12) · còn thay đổi chưa lưu thì phải báo trước khi rời trang · không bật tắt còn hàng ở đây (việc đó ở O-03) |

#### O-05 · Nhóm tùy chọn và modifier

| REQ | REQ-PRD-04, REQ-PRD-05 |
| --- | --- |
| Thành phần | Tên nhóm · công tắc bắt buộc · ô min và max select · danh sách modifier với tên và giá cộng thêm · công tắc còn hàng từng modifier |
| Điểm dễ sai | Kiểm tra min ≤ max và max ≤ số modifier · nhóm bắt buộc mà min = 0 là mâu thuẫn, phải cảnh báo · giá cộng thêm cho phép bằng 0 |

### Nhóm G — Bàn và mã QR

#### O-06 · Danh sách bàn

| REQ | REQ-TBL-01 |
| --- | --- |
| Thành phần | Bảng theo khu vực · mã, tên, sức chứa, loại (thường / Quầy), trạng thái hoạt động · nút thêm |
| Điểm dễ sai | Không cho lưu trữ bàn đang có phiên mở |

#### O-07 · Chi tiết bàn và mã QR

| REQ | REQ-TBL-02, REQ-TBL-03 |
| --- | --- |
| Thành phần | Thông tin bàn · **xem trước mã QR** · nút tải ảnh QR · nút in · nút tạo lại token |
| Điểm dễ sai | Tạo lại token phải cảnh báo rõ "mã đã in sẽ không dùng được nữa" và yêu cầu xác nhận · bản in nên kèm số bàn dạng chữ để khách đối chiếu · **bàn Quầy cũng có QR để dán tại quầy** **(v1.3)** |

### Nhóm H — Tài khoản, thiết bị và nhật ký

#### O-08 · Danh sách tài khoản

| REQ | REQ-ACC-01, REQ-ACC-03, REQ-ACC-07 |
| --- | --- |
| Thành phần | Họ tên, số điện thoại, vai trò, trạng thái, lần đăng nhập gần nhất · nút thêm (họ tên, SĐT, vai trò, mật khẩu tạm) |
| Điểm dễ sai | **Không cho vô hiệu hoặc đổi vai trò OWNER cuối cùng đang hoạt động** (AC-39) · tài khoản vô hiệu vẫn hiện trong danh sách, chỉ đổi nhãn · không có nút xóa (INV-04) |

#### O-09 · Chi tiết tài khoản

| REQ | REQ-ACC-01, REQ-ACC-02, REQ-ACC-03, REQ-ACC-06 |
| --- | --- |
| Thành phần | Thông tin · chọn vai trò · **đặt lại mật khẩu** (OWNER nhập mật khẩu tạm; người dùng phải đổi ở lần đăng nhập sau) · **đặt lại PIN** (xóa PIN cũ; người dùng tự đặt PIN mới) · **"Đăng xuất mọi thiết bị"** · công tắc hoạt động **(v1.3)** |
| Điểm dễ sai | Không bao giờ hiển thị mật khẩu hay PIN · đổi vai trò phải xác nhận vì ảnh hưởng quyền chạm tiền · đặt lại mật khẩu, vô hiệu, đăng xuất mọi thiết bị đều làm máy đó **mất đăng nhập ngay và mất quyền đăng nhập PIN** · **nút "Lưu" đặt song song "Vô hiệu" ở cuối màn hình** để chủ quán không tưởng đã lưu khi chưa lưu (Review 6.12) |

#### O-14 · Nhật ký thao tác

| REQ | REQ-LOG-01…05 |
| --- | --- |
| Thành phần | Bảng: thời điểm, người hoặc thiết bị thực hiện (tài khoản, thiết bị khách, màn bar, hệ thống), loại thao tác, đối tượng · bộ lọc theo người/thiết bị, loại, khoảng ngày kinh doanh · xem chi tiết giá trị trước và sau |
| Điểm dễ sai | **Không có nút sửa hay xóa ở bất kỳ đâu** · giá trị trước và sau hiển thị dạng so sánh dễ đọc, không phải JSON thô · phân trang vì dữ liệu lớn · tên người của tài khoản đã vô hiệu vẫn hiện đúng |

#### O-25 · Màn bar đã kích hoạt **(v1.3)**

| REQ | REQ-ACC-05, REQ-KDS-07 |
| --- | --- |
| Thành phần | Nút "Kích hoạt máy này làm màn bar" + đặt tên · danh sách màn bar: tên, lần hoạt động cuối, trạng thái kết nối · nút thu hồi |
| Điểm dễ sai | Thu hồi có hiệu lực ngay · màn bar mất kết nối quá 60 giây khi ca đang mở phải hiện cảnh báo |

### Nhóm I — Báo cáo

#### O-10 · Báo cáo ngày kinh doanh

| REQ | REQ-RPT-01, REQ-RPT-02, REQ-RPT-07 |
| --- | --- |
| Thành phần | Chọn ngày kinh doanh · doanh thu gộp, hoàn tiền, doanh thu thuần · chia tiền mặt, CK tự động, CK thủ công · dòng "Thu – trả lại do hủy bill" · dòng **"Thất thoát CK thủ công"** **(v1.3)** · số đơn, số món, giá trị trung bình hóa đơn, doanh thu trên mỗi khách · nút xuất CSV |
| Điểm dễ sai | **Nhãn phải ghi rõ "ngày kinh doanh" = ngày lịch của lúc mở ca** (không còn mốc 06:00–05:59) **(v1.3)** · **không có dòng giảm giá** **(v1.3)** · phân biệt rõ gộp và thuần · doanh thu trên mỗi khách ẩn đi khi thiếu dữ liệu số khách, không hiện số 0 |

#### O-11 · Báo cáo tháng, quý, năm

| REQ | REQ-RPT-03, REQ-RPT-04 |
| --- | --- |
| Thành phần | Chọn kỳ · tổng kỳ · biểu đồ theo ngày · bảng từng ngày kinh doanh, bấm vào mở báo cáo ngày |
| Điểm dễ sai | Tổng kỳ phải bằng tổng các dòng, hiển thị dòng tổng để người dùng tự kiểm |

#### O-12 · Xếp hạng sản phẩm

| REQ | REQ-RPT-05 |
| --- | --- |
| Thành phần | Chọn khoảng ngày kinh doanh · **chọn khoảng giờ trong ngày** · bảng xếp theo số lượng hoặc theo doanh thu · nút xuất CSV |
| Điểm dễ sai | Bộ lọc khoảng giờ là yêu cầu riêng của T-Coffee phục vụ ước tính nguyên liệu, không được bỏ sót |

#### O-13 · Đối soát ca

| REQ | REQ-RPT-06 |
| --- | --- |
| Thành phần | Danh sách ca theo khoảng ngày · mỗi dòng: ngày kinh doanh, người mở, người kết, tiền đầu ca, từng vế công thức quỹ, kỳ vọng, đếm thực tế, **chênh lệch**, lý do |
| Điểm dễ sai | Chênh lệch khác 0 phải nổi bật · cho phép lọc riêng các ca có chênh lệch · đây là báo cáo chủ quán xem thường xuyên nhất, ưu tiên bố cục điện thoại · ca đã đóng chỉ xem, điều chỉnh chỉ bằng ghi chú (REQ-SHF-11) |

#### O-24 · Danh sách kiểm soát **(v1.3)**

| REQ | REQ-RPT-11 |
| --- | --- |
| Thành phần | Ba nhóm: (a) món hủy theo lý do và người hủy, tách trước/sau khi pha, trạng thái duyệt · (b) CK thủ công: người xác nhận, số thủ công, số ngân hàng về, trạng thái đối soát · (c) các nhóm còn lại theo REQ-RPT-11 |
| Điểm dễ sai | Chỉ xem, không chấm điểm · **CK thủ công PENDING_BANK quá 24 giờ lên đầu** |

### Nhóm J — Thanh toán, ngoại lệ và cài đặt

#### O-15 · Giao dịch chưa khớp

| REQ | REQ-PAY-13 |
| --- | --- |
| Thành phần | Danh sách giao dịch vào không khớp mã · số tiền, thời điểm, nội dung chuyển khoản thô · ô tìm hóa đơn để gán tay · nút "Không liên quan quán" · nút "Đã trả lại người chuyển" (CK hoặc tiền mặt) · ô ghi chú bắt buộc |
| Điểm dễ sai | **Không được gợi ý tự động khớp theo số tiền** · phải ghi nhật ký khi gán tay · hiện badge đếm trên dashboard khi có giao dịch chờ xử lý · trả lại bằng tiền mặt cần ca đang mở hoặc khóa bán |

#### O-16 · Hoàn tiền

| REQ | REQ-PAY-19 |
| --- | --- |
| Thành phần | Thông tin hóa đơn gốc (đã đóng) · số tiền hoàn (≤ đã nhận − đã hoàn) · chọn hình thức hoàn (tiền mặt / CK) · **ô lý do bắt buộc** · cảnh báo nêu rõ ngày kinh doanh bị ảnh hưởng |
| Điểm dễ sai | **Doanh thu bị trừ vào ngày kinh doanh của ca đang thực hiện hoàn**, không phải ngày của bill gốc **(v1.3, INV-09)** · hoàn tiền mặt tự sinh biến động quỹ, cần ca đang mở hoặc khóa bán · chỉ OWNER, STAFF không thấy nút này |

#### O-17 · Cài đặt hệ thống

| REQ | REQ-SHF-08, REQ-NFR-29 |
| --- | --- |
| Thành phần | Ngưỡng chênh lệch quỹ bắt buộc giải trình (mặc định 20.000 đ) · bật tắt âm thanh theo từng loại sự kiện · thông tin quán hiển thị trên trang khách · cấu hình tài khoản nhận chuyển khoản |
| Điểm dễ sai | Đổi cài đặt phải ghi nhật ký · mỗi loại âm thanh có nút nghe thử |

#### O-18 · Cấu hình lý do hủy

| REQ | REQ-ORD-08, REQ-ORD-10 |
| --- | --- |
| Thành phần | Hai danh sách lý do: "Trước khi pha" và "Sau khi pha" · thêm, sửa, lưu trữ, đổi thứ tự |
| Điểm dễ sai | Không cho xóa lý do đã dùng, chỉ lưu trữ (INV-04) |

#### O-20 · Xác nhận kết ca **(v1.3, thay S-15/S-16 cũ)**

| REQ | REQ-SHF-07, REQ-SHF-08, REQ-SHF-09, REQ-SHF-10, REQ-SHF-12 |
| --- | --- |
| Thành phần | Tiền mặt kỳ vọng theo **từng vế** công thức quỹ · tổng CK tự động và CK thủ công trong ca · danh sách bàn còn vướng kèm nút nhảy tới bàn · nút "Đóng tất cả bàn đang dọn" · nút "Đóng các phiên không có món tính tiền" · ô nhập tiền đếm thực tế · chênh lệch · ô lý do khi vượt ngưỡng · nút **"Xác nhận kết ca"** |
| Điểm dễ sai | Chỉ OWNER · ca phải đang khóa bán · nhập số đếm và đóng ca là **một thao tác** · chênh lệch ≥ ngưỡng thì bắt buộc lý do · xác nhận nêu rõ ca đóng rồi không sửa được |

#### O-21 · Xác nhận CK thủ công **(v1.3, thay S-12)**

| REQ | REQ-PAY-17 |
| --- | --- |
| Thành phần | Chọn bàn đang chọn Chuyển khoản · số tiền còn thiếu · cảnh báo "đối chiếu với app ngân hàng của quán, ảnh có thể bị làm giả" · ô số tiền · đính kèm ảnh (tùy chọn) · nút xác nhận |
| Điểm dễ sai | Chỉ OWNER, STAFF gọi API → 403 · chỉ trên bill khách đang chọn Chuyển khoản · tạo khoản chờ đối soát, không phải tiền chắc chắn đã về · ảnh lưu bucket riêng tư, xem qua link tạm ≤ 10 phút |

#### O-22 · Xử lý CK thừa **(v1.3)**

| REQ | REQ-PAY-11, REQ-PAY-12 |
| --- | --- |
| Thành phần | Danh sách khoản thừa: bàn, số tiền thừa, SĐT/STK khách để lại · ba thao tác: hoàn bằng CK (ghi nhận) · hoàn tiền mặt tại quán · "Khách không nhận lại" kèm ghi chú |
| Điểm dễ sai | Tiền thừa **không bao giờ là doanh thu** · hoàn tiền mặt cần ca đang mở hoặc khóa bán · SĐT/STK là dữ liệu cá nhân (REQ-NFR-17) |

#### O-23 · Duyệt hủy món đã pha **(v1.3)**

| REQ | REQ-ORD-11 |
| --- | --- |
| Thành phần | Danh sách món "Hủy chờ duyệt": bàn, món, giá trị, lý do, người hủy, thời điểm · nút Duyệt (tính hao hụt) · nút Từ chối (bắt buộc ghi chú) |
| Điểm dễ sai | Không chặn kết ca · từ chối ghi nhận tên STAFF, không cộng lại vào bill |

#### O-26 · Hủy bill và trả lại khoản đã nhận **(v1.3)**

| REQ | REQ-PAY-15 |
| --- | --- |
| Thành phần | Bill đã nhận một phần · danh sách khoản đã nhận · chọn cách trả từng khoản (tiền mặt / CK) · ô lý do bắt buộc · nút xác nhận nêu rõ tổng tiền trả lại |
| Điểm dễ sai | Chỉ OWNER · một thao tác duy nhất, không làm từng bước · khoản trả lại không trừ doanh thu thuần |

---

## 5. Màn hình khách — liệt kê để hoàn chỉnh bản đồ

Ngoài phạm vi checklist này nhưng cần có để luồng khép kín. Khách **không đăng nhập** ở v1.0 (tài khoản khách và tích điểm thuộc v2.0).

| ID | Màn hình | REQ |
| --- | --- | --- |
| G-01 | Trang chờ duyệt phiên sau khi quét QR (xem menu, bỏ giỏ được) / nhập mã bàn khi bàn đã có phiên | REQ-TBL-05, REQ-TBL-06, REQ-TBL-08, REQ-TBL-16 |
| G-02 | Thực đơn | REQ-PRD-09 |
| G-03 | Chi tiết món và chọn tùy chọn | REQ-ORD-01 |
| G-04 | Giỏ hàng | REQ-ORD-01 |
| G-05 | Theo dõi trạng thái đơn, tự hủy món trong 60 giây | REQ-ORD-07, REQ-ORD-09 |
| G-06 | Hóa đơn, gọi thanh toán, **chọn Tiền mặt / Chuyển khoản** | REQ-PAY-01, REQ-PAY-21 |
| G-07 | Gọi nhân viên | REQ-ORD-14 |
| G-08 | **QR chuyển khoản đúng số tiền**, đếm ngược 15 phút, "Đổi phương thức" **(v1.3)** | REQ-PAY-06, REQ-PAY-10, REQ-PAY-20 |
| G-09 | **Chờ thu tiền mặt** ("Nhân viên sẽ đến bàn thu tiền"), "Đổi phương thức" **(v1.3)** | REQ-PAY-04, REQ-PAY-21 |
| G-10 | **Thanh toán thành công**; nếu CK thừa thì ô để lại SĐT/STK **(v1.3)** | REQ-PAY-11, REQ-PAY-18 |

---

## 6. Khoảng trống phát hiện khi dựng checklist

| # | Khoảng trống | Trạng thái v1.3 |
| --- | --- | --- |
| 1 | **Không có màn tra cứu đơn hàng lịch sử.** Khách khiếu nại "chiều qua tôi ngồi bàn B05, tính sai tiền" thì không tra được | **Còn mở.** Mã REQ-RPT-11 nay đã dùng cho danh sách kiểm soát; nếu PO duyệt thì thêm REQ-RPT-12 và màn **O-19 Tra cứu đơn hàng** (lọc theo ngày kinh doanh, bàn, khoảng giờ, số tiền; mở được hóa đơn đã đóng). Cần chốt trước Sprint 6 |
| 2 | REQ-SHF-05 (v1.2) nói OWNER duyệt khi sửa `counted_cash` nhưng không có màn hình | **Đã hết.** v1.3: chỉ OWNER nhập số đếm khi kết ca (O-20); ca đã đóng chỉ thêm ghi chú (REQ-SHF-11) |

---

## 7. Checklist nghiệm thu giao diện — dùng mỗi sprint

Chạy cho **mọi** màn hình mới trước khi đóng sprint.

- [ ] Bốn trạng thái đều xử lý: trống, đang tải, lỗi, mất kết nối
- [ ] Nút hành động chính ≥ 64 px, nút thứ cấp ≥ 48 px
- [ ] Nút hủy không đặt sát nút xác nhận
- [ ] Mọi nút ghi khóa lại ngay sau lần bấm đầu
- [ ] Tiền hiển thị đúng định dạng `29.000 đ`, không có phần thập phân
- [ ] Màu trạng thái khớp bảng mục 1.4 và luôn kèm nhãn chữ
- [ ] Hành động không đảo ngược được có bước xác nhận nêu rõ hậu quả
- [ ] Trường bắt buộc chặn nút gửi, không phải báo lỗi sau khi gửi
- [ ] Thông báo lỗi viết bằng tiếng Việt đời thường, không lộ mã kỹ thuật cho STAFF
- [ ] Thao tác ngoài quyền bị chặn ở **API**, không chỉ ẩn nút
- [ ] STAFF không thấy số tiền tổng nào của ca, cả trên giao diện lẫn trong API (UI-08)
- [ ] Màn hình real-time có chỉ báo kết nối và thời điểm cập nhật gần nhất
- [ ] Dùng được trên màn hình rộng từ 360 px (REQ-NFR-26)
- [ ] Tương phản màu đạt WCAG 2.1 AA (REQ-NFR-25)
- [ ] Đếm đủ số thao tác chạm: khách ≤ 6, thu tiền ≤ 4 (REQ-NFR-22, 23)

---

## Nguồn tham khảo

- [Toast — Kitchen display system overview](https://doc.toasttab.com/doc/platformguide/platformKDSOverview.html)
- [Oracle MICROS — Using the KDS and Bump Bar](https://docs.oracle.com/cd/E76065_01/doc.29/e69878/t_kds_display_and_bump_bar.htm)
- [Microsoft Dynamics 365 Commerce — Shift and cash drawer management](https://learn.microsoft.com/en-us/dynamics365/commerce/shift-drawer-management)
- [Dev.Pro — Ten UX tactics that improve POS usability](https://dev.pro/insights/designing-a-pos-system-ten-user-experience-tactics-that-improve-usability/)
- [Tonic POS — Back office guide](https://tonicpos.com/back-office-guide/)
- [Square — Building your floor plan](https://squareup.com/help/article/6427-building-your-floor-plan)
- [Odoo — Floors and tables](https://www.odoo.com/documentation/18.0/applications/sales/point_of_sale/restaurant/floors_tables.html)
- [Toast — Shift review overview](https://support.toasttab.com/en/article/Shift-Review-Overview?lang=en_US)
