# Thực đơn ban đầu (D-05, D-06, D-07)

Nạp thực đơn thật của quán **một lần** vào hệ thống. Sau đó OWNER sửa trên web: Danh mục (O-02), Món (O-03, O-04), Nhóm tùy chọn (O-05).

> Repo đang public. `menu-items/` và `pic-items/` **không được đưa lên GitHub** (`.gitignore`). Chỉ `README.md` và thực đơn giả trong `mau/` được commit.

## Thư mục

| Thư mục | Nội dung |
| --- | --- |
| `mau/` | Thực đơn **giả** để xem cách điền. Chép 4 file này sang `menu-items/` rồi sửa |
| `menu-items/` | 4 file CSV thực đơn thật |
| `pic-items/` | Ảnh món thật (`.jpg`, `.jpeg`, `.png`, `.webp`), tên file ghi ở cột `anh` của `mon.csv` |

## Cách điền 4 file CSV

Mở bằng Excel/Google Sheets hoặc VS Code. Khi lưu bằng Excel chọn **"CSV UTF-8 (Comma delimited)"**, không chọn "CSV" thường (mất dấu tiếng Việt). Dấu phân cách `,` hoặc `;` đều được. Dòng đầu là tên cột, giữ nguyên.

**Giá** ghi số nguyên đồng: `29000` hoặc `29.000`. Không ghi `29k`, không có số lẻ. Ô đánh dấu (`nen_thu`, `bat_buoc`) ghi `x` là có, để trống là không.

### `danh-muc.csv`

| Cột | Ý nghĩa |
| --- | --- |
| `ten_danh_muc` | Tên danh mục. **Thứ tự dòng = thứ tự hiển thị** trên menu |

### `mon.csv` — mỗi **size** một dòng

| Cột | Ý nghĩa |
| --- | --- |
| `danh_muc` | Phải trùng một tên trong `danh-muc.csv` |
| `ten_mon` | Tên món. Món có nhiều size thì các dòng cùng tên đặt **liền nhau** |
| `mo_ta` | Mô tả ngắn (tùy chọn, chỉ đọc ở dòng đầu của món) |
| `size` | Tên size (`M`, `L`…). **Món không chia size: để trống** (hệ thống tạo một size mặc định) |
| `gia` | Giá của size đó |
| `anh` | Tên file ảnh trong `pic-items/` (tùy chọn, dòng đầu của món) |
| `nen_thu` | `x` = hiện trong nhóm "Nên thử" (dòng đầu của món) |

### `topping.csv` — mỗi **tùy chọn** một dòng

Một **nhóm** (ví dụ "Mức đường", "Topping") dùng chung cho nhiều món: sửa giá một lần là áp dụng mọi món (REQ-PRD-04).

| Cột | Ý nghĩa |
| --- | --- |
| `nhom` | Tên nhóm. Các dòng cùng nhóm đặt liền nhau |
| `bat_buoc` | `x` = khách bắt buộc chọn (dòng đầu của nhóm) |
| `chon_toi_thieu`, `chon_toi_da` | Số lựa chọn ít nhất / nhiều nhất (dòng đầu của nhóm). Ví dụ "Mức đường": bắt buộc, 1, 1. "Topping": không bắt buộc, 0, 3 |
| `ten` | Tên tùy chọn |
| `gia_cong_them` | Giá cộng thêm, được phép `0` |

### `gan-topping.csv` — món nào dùng nhóm nào

| Cột | Ý nghĩa |
| --- | --- |
| `danh_muc` | Gán nhóm cho **cả danh mục**: điền danh mục, để trống `ten_mon` |
| `ten_mon` | Gán cho **một món**: điền tên món (có thể điền kèm danh mục) |
| `nhom` | Tên nhóm trong `topping.csv`. Thứ tự dòng = thứ tự nhóm hiện trên món |

## Ảnh

Ảnh chụp bằng điện thoại để nguyên cũng được (≤ 10 MB/ảnh); hệ thống tự thu nhỏ còn tối đa 1024 px và đổi sang WebP trước khi lưu lên R2 (REQ-NFR-41). Nên chụp vuông, món ở giữa.

## Nạp vào hệ thống

Chạy từ thư mục gốc repo, trên máy có các file trên. Lệnh đăng nhập bằng tài khoản OWNER (hỏi SĐT, mật khẩu, nhập ẩn) và gọi API như khi OWNER thao tác trên web, nên mọi thứ đều có trong nhật ký.

```powershell
pnpm menu:import --url https://staging.t-coffe.io.vn --dry-run   # chỉ kiểm tra file, báo lỗi theo số dòng, không ghi gì
pnpm menu:import --url https://staging.t-coffe.io.vn             # nạp thật
```

- Chỉ nạp được khi hệ thống **chưa có danh mục nào** (lần đầu). Sau đó sửa trên web.
- Lỗi ở bất kỳ dòng nào thì không nạp gì, sửa file rồi chạy lại.
