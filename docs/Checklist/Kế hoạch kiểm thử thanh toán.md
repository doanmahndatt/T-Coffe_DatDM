# T-Coffee — Kế hoạch kiểm thử thanh toán

02/12/2026 · Áp dụng cho SRS v1.3 (bổ sung vòng cuối), module 5.4 và REQ-NFR-42.

Mục tiêu: trước khi lên production, **mọi đường đi của tiền** đã được chạy thử ít nhất một lần trên staging, gồm cả tiền thật, để khách không gặp lỗi khi thanh toán và chủ quán không mất tiền.

---

## 1. Nguyên tắc

1. **Staging không bao giờ trỏ vào tài khoản ngân hàng của quán.** Staging dùng tài khoản cá nhân A của PO, production dùng tài khoản quán. Hai API key SePay khác nhau, hai webhook URL khác nhau.
2. **Tiền thật chỉ chạy vòng giữa hai tài khoản của PO** (A nhận, B chuyển), số tiền nhỏ 2.000–10.000đ. Cuối đợt test, chuyển trả tổng từ A về B. Tiền không mất, chỉ tốn vài phút.
3. Kiểm thử đi từ rẻ đến đắt: logic thuần → webhook giả → SePay Test mode → tiền thật → chạy thử tại quán. Tầng dưới chưa đạt thì không lên tầng trên.
4. Mọi lỗi tìm thấy ở tầng trên phải được viết thành một test ở tầng dưới (L1 hoặc L2) trước khi sửa, để không tái phát.

## 2. Môi trường

| Thành phần | Staging | Production |
| --- | --- | --- |
| Domain | `staging.{domain}` | `{domain}` |
| Nơi chạy | Máy dev qua named tunnel tới Sprint 6, VPS từ Sprint 7. Docker Compose riêng, DB riêng, tunnel hostname riêng | VPS (từ Sprint 7), Docker Compose riêng |
| Tài khoản nhận tiền | **Tài khoản A** của PO, liên kết SePay (gói miễn phí hoặc gói thấp nhất) | Tài khoản ngân hàng của quán (D-11) |
| Tài khoản chuyển tiền | **Tài khoản B** của PO, khác ngân hàng với A nếu được | Khách thật |
| SePay | Webhook → `https://staging.{domain}/api/webhooks/sepay`, API key riêng | Webhook → production, API key riêng |
| Tiền tố mã thanh toán | `TCF` (cùng tiền tố; khác tài khoản nên không lẫn) | `TCF` |

> Khi staging còn chạy trên máy dev, máy phải bật và stack staging phải chạy suốt buổi kiểm thử L2–L4, vì webhook SePay đi vào qua tunnel tới máy này.

> Nếu SePay chỉ cho một webhook mỗi tài khoản ngân hàng, việc tách tài khoản A/quán đã đủ để hai môi trường không lẫn nhau.

## 3. Các tầng kiểm thử

### L1 — Unit test `lib/domain` (chạy trong CI mỗi lần commit)

Pure function, không đụng DB, viết **trước** khi code (mục 10.5 SRS).

| Nhóm | Ca kiểm thử tối thiểu |
| --- | --- |
| Tách mã | Tìm `TCF[A-Z0-9]{7}` trong `code`, fallback `content`; mã viết thường, có dấu cách, dính chữ trước/sau, hai mã trong một nội dung, nội dung bị ngân hàng cắt ngắn, không có mã |
| Khớp tiền (REQ-PAY-09) | Đủ, thiếu, thừa; bill PAID/CLOSED; phiên không có bill (`NO_PAYABLE_BILL`); phiên CLOSED; 1 và 2 Payment PENDING_BANK (ưu tiên đúng số tiền, rồi FIFO) |
| Tiền mặt | `amount = min(tendered, còn thiếu)`, `change`; tendered < còn thiếu; tendered = 0 bị từ chối |
| Trạng thái | Mọi dòng của bảng 6.4, 6.5, 6.6, 6.8, 6.9; chuyển trạng thái không có trong bảng → lỗi |
| Quỹ tiền mặt | Công thức 5.5 với đủ các loại CashMovement, kể cả `BANK_RETURN` |
| Báo cáo | Net sales trừ `REFUND`, không trừ `CANCEL_RETURN`; Overpayment không vào doanh thu; dòng "Thất thoát CK thủ công" |

**Đạt khi:** 100% ca trên pass, coverage `lib/domain/payment` ≥ 90%.

### L2 — Webhook giả lập trên staging (script, không tốn tiền)

Một script gửi request giống hệt SePay vào webhook staging (đúng header `Authorization: Apikey`, đúng JSON). Vì staging nằm sau Cloudflare, whitelist IP cần một cờ `ALLOW_TEST_IP` **chỉ bật trên staging**.

| # | Kịch bản | Kết quả mong đợi | AC |
| --- | --- | --- | --- |
| 2.1 | Giao dịch đúng số tiền | Bill CLOSED, phiên CLEANING, QR ẩn trên điện thoại khách, màn bar báo | AC-33 |
| 2.2 | Gửi cùng `id` 3 lần, rồi 3 lần **đồng thời** | Đúng 1 Payment, cả 3 nhận 200 | AC-02 |
| 2.3 | `transferType = out` có mã hợp lệ | OUTGOING, bill không đổi | AC-22 |
| 2.4 | Không có mã / mã không tồn tại | UNMATCHED, không bill nào đổi | AC-06 |
| 2.5 | Thiếu, thừa | PARTIALLY_PAID + QR phần còn thiếu / Overpayment | AC-04, AC-05 |
| 2.6 | Về sau 20 phút | Vẫn khớp | AC-20 |
| 2.7 | Về khi bill vừa hủy, rồi gọi thanh toán lại | UNMATCHED `NO_PAYABLE_BILL`, tự áp vào bill mới | AC-21 |
| 2.8 | Về khi đã có xác nhận thủ công | Gắn vào Payment thủ công, không nhân đôi | AC-17, AC-36 |
| 2.9 | Hai giao dịch cùng bill gửi đồng thời | Không lỗi khóa, tổng đúng, phần dư thành Overpayment | — |
| 2.10 | Sai Apikey / IP ngoài whitelist | 401 / 403, không lưu gì | AC-32 |
| 2.11 | Ép lỗi DB giữa chừng (tắt DB 5 giây) | Trả 5xx, không có giao dịch "đã lưu nhưng chưa khớp"; gửi lại thì khớp đúng | REQ-PAY-07 |
| 2.12 | Webhook về đúng lúc STAFF hủy món / OWNER hủy bill / khách đổi sang Tiền mặt | Theo bảng 6.10 | — |
| 2.13 | 50 giao dịch trong 1 phút | p95 xử lý < 2 giây, không mất giao dịch nào | — |

**Đạt khi:** 13/13 kịch bản đạt, chạy lại được bằng một lệnh.

### L3 — SePay Test mode (không tốn tiền)

Dùng chức năng giả lập giao dịch của SePay trên tài khoản A để kiểm tra **đúng định dạng thật** mà SePay gửi.

- Giả lập các kịch bản 2.1, 2.3, 2.4, 2.5 từ dashboard SePay.
- So sánh JSON SePay gửi với JSON script L2 dùng; lệch thì sửa script L2.
- Dùng nút **Replay** trong nhật ký webhook để kiểm tra chống trùng (2.2).
- Kiểm tra SePay tự gửi lại khi staging trả 5xx (tắt `app` 1 phút rồi bật lại).

**Đạt khi:** mọi giao dịch giả lập có trạng thái đúng; JSON L2 khớp JSON thật.

### L4 — Tiền thật giữa hai tài khoản của PO

Chạy trên staging, trên **điện thoại thật**, mạng Wi-Fi giống quán. Mỗi lần 2.000–10.000đ.

| # | Kịch bản | Cách làm | Kiểm tra |
| --- | --- | --- | --- |
| 4.1 | Đúng luồng | Điện thoại khách chọn Chuyển khoản, app ngân hàng B quét QR, chuyển | QR ẩn, khách thấy thành công, màn bar báo; đo thời gian từ lúc bấm chuyển tới lúc QR ẩn |
| 4.2 | Sửa số tiền | Nếu app B cho sửa: chuyển ít hơn, rồi nhiều hơn | Thiếu → QR phần còn lại; thừa → Overpayment |
| 4.3 | Sửa / xóa nội dung | Xóa mã, gõ sai một ký tự, thêm chữ trước/sau mã | Xóa/sai → UNMATCHED; thêm chữ → vẫn khớp |
| 4.4 | Bấm chuyển hai lần | Chuyển xong quét lại ảnh QR đã lưu và chuyển lần nữa | Lần 2 → UNMATCHED `BILL_NOT_PAYABLE`, OWNER trả lại được |
| 4.5 | Sau 15 phút | Chụp QR, chờ hết giờ rồi chuyển | Vẫn khớp |
| 4.6 | Đang hủy bill | Mở QR, OWNER/STAFF hủy bill, khách chuyển theo QR cũ | Theo 2.7 |
| 4.7 | Hai điện thoại cùng bàn | Hai thiết bị cùng mở QR, một bên chuyển | Cả hai điện thoại đều ẩn QR và báo thành công |
| 4.8 | Nhiều ngân hàng | Lặp 4.1 từ các ngân hàng phổ biến ở quê: **Agribank**, Vietcombank, BIDV, MB, Techcombank (mượn tài khoản người thân nếu cần, vẫn chuyển vào A) | Mã nằm nguyên trong `content` ở mọi ngân hàng |
| 4.9 | Tiền ra | Chuyển từ A trả về B | OUTGOING, không bill nào đổi |
| 4.10 | Xác nhận thủ công | Tắt webhook trên SePay, chuyển, OWNER xác nhận bằng app ngân hàng A, bật lại webhook và Replay | AC-17 |
| 4.11 | Mất mạng điện thoại khách | Mở QR, tắt Wi-Fi, chuyển bằng 4G, bật lại Wi-Fi | Điện thoại khách tự cập nhật thành công sau khi kết nối lại |

**Đạt khi:**

- 11/11 kịch bản đạt.
- Thời gian từ lúc bấm chuyển tới lúc QR ẩn: **p95 < 15 giây** trên tối thiểu 20 giao dịch.
- Không có giao dịch UNMATCHED nào không giải thích được.
- Tổng tiền trên app ngân hàng A **bằng đúng** tổng trong `bank_transactions` của staging.

**Dự phòng:** nếu ở 4.8 có ngân hàng làm mất hoặc biến dạng mã trong nội dung, chuyển sang **tài khoản ảo (VA) theo đơn** của SePay cho ngân hàng đó; ghi nhận và báo PO trước khi làm.

### L5 — Chạy thử tại quán (trước ngày mở bán chính thức)

Production, tài khoản quán, 1–2 buổi vắng khách, nhân viên và người quen đóng vai khách.

- Lặp 4.1, 4.4 và một bill tiền mặt có thối tiền.
- Cuối buổi: kết ca, đối chiếu báo cáo ngày với app ngân hàng của quán và tiền trong két.
- Hoàn trả mọi khoản test bằng thao tác hoàn tiền của OWNER (để luồng hoàn tiền cũng được chạy thật).

**Đạt khi:** báo cáo ngày khớp app ngân hàng và két, không lệch đồng nào.

## 4. Tiêu chí lên production

| Điều kiện | Bắt buộc |
| --- | --- |
| L1, L2, L3, L4 đạt | ✓ |
| L5 đạt | ✓ trước ngày mở bán |
| Webhook production trỏ đúng tài khoản quán, API key production khác staging | ✓ |
| Cờ `ALLOW_TEST_IP` **tắt** trên production | ✓ |
| Backup production chạy và khôi phục thử thành công | ✓ |

## 5. Sau khi lên production

- Tuần đầu: mỗi tối OWNER đối chiếu báo cáo ngày với app ngân hàng (danh sách kiểm soát mục (b), (c)).
- Mọi thay đổi code chạm vào `lib/domain/payment`, webhook hoặc module 5.4: chạy lại L1, L2 và các kịch bản 4.1, 4.3 của L4 trên staging trước khi deploy.
