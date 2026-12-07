# Báo cáo kiểm thử: giao diện quản trị và phân quyền

Ngày: 28/11/2026 · Windows, Node 24.18.0, Expo 58.0.26 · Playwright + Chrome (web) · Backend đối chiếu `de54948` (chạy cục bộ để kiểm thử REAL rồi xóa).

Phân loại: **PASS** · **FAIL** · **NOT VERIFIED** · **BLOCKED**. Không có mục nào chứng minh Backend thật phân quyền ADMIN (Backend không phân quyền) và **không** có kiểm thử Android/Expo Go/ESP32 thật.

## 1. Tổng hợp
| Kiểm tra | Kết quả |
|---|---|
| ESLint, Typecheck | **PASS** |
| Unit (`npm test`) | **PASS 105/105** (85 trước đó + 20 quản trị mới) |
| Playwright DEMO | **PASS 59** · 15 skipped (bộ NFC bị cờ tắt, không tính PASS) |
| Playwright REAL (web, Backend thật cục bộ) | **PASS 27/27** (18 trước đó + 9 quản trị) |
| Bundle Web (demo + real), Bundle Android (Hermes) | **PASS** |
| `npx expo-doctor` | **FAIL 19/20** — lệch phiên bản `expo`/`expo-dev-client` như đã chấp nhận, không đổi |
| Android Development Build, Expo Go, điện thoại thật | **NOT VERIFIED** |
| ESP32 / Wokwi / xác nhận trạng thái đèn thật | **NOT VERIFIED / BLOCKED** (như báo cáo IoT) |

## 2. Yêu cầu → kết quả
| Yêu cầu | Kết quả | Bằng chứng |
|---|---|---|
| Admin và Employee điều hướng đúng | **PASS** | DEMO: tab quản trị vs `Trang chủ`; không lẫn tab; REAL: tài khoản ADMIN thật → giao diện quản trị, EMPLOYEE thật → giao diện nhân viên |
| Employee không vào được Admin route | **PASS** | Thử `/admin`, `/Admin`, `/AdminMain`, `/AdminUsersTab`, `/AdminProfile`, `/admin/users`, `pushState` — không có màn quản trị; service từ chối mọi lệnh (9 thao tác, 0 lần chạm adapter); Mock Backend cũng trả 403 cho actor không phải admin |
| Không tự nâng quyền ở REAL | **PASS** | Login REAL không có chọn vai trò/DEMO; unit: biến môi trường không đổi kết quả; REAL tampered: phản hồi nói `ADMIN` nhưng token `EMPLOYEE` → "không nhất quán", không vào admin, không lưu phiên; role lạ/thiếu → từ chối |
| Token hết hạn | **PASS** | 401 trên màn quản trị REAL → về Login; DEMO "Hết phiên"; khôi phục phiên so claim role (unit) |
| Đăng xuất và đổi tài khoản | **PASS** | admin → employee → admin (DEMO); REAL logout rồi đăng nhập Employee không còn dấu vết Admin; Redux đổi `appRole` |
| CRUD mô phỏng (DEMO) | **PASS** | Người dùng (tạo/trùng email/sửa/khóa/mở khóa/xóa/hủy bỏ), phòng (tạo/validation/sửa/xóa/ràng buộc), thiết bị (thêm/validation/gán/xóa), lịch (lọc/sửa/hủy) |
| API quản trị được xác minh | **PASS** | Đọc source + gọi thật (ma trận `docs/archive/ADMIN_API_MAPPING.md`); REAL ghi lại request: **không có** `GET /users`, `GET /bookings`, `POST/PATCH/DELETE` tới users/rooms/bookings, `POST /devices`; chỉ `GET /rooms`, `GET /devices`, `PATCH /devices/:id/control` |
| 401 và 403 | **PASS** | REAL 403 → "Bạn không có quyền…", 401 → hết phiên; DEMO kịch bản 403/422 |
| Chống gửi request trùng | **PASS** | Unit (khóa theo thao tác/đối tượng, nhả khóa khi lỗi, không retry); UI DEMO bấm 3 lần tạo người dùng = 1 bản ghi; REAL bấm đúp đèn = 1 PATCH |
| Không dữ liệu giả ở REAL | **PASS** | REAL không có chữ DEMO; mục bị chặn "Chưa khả dụng" (không số giả); offline = "chưa có dữ liệu"; Real Adapter không có hàm ghi quản trị |
| Hồi quy phòng, booking, IoT | **PASS** | Toàn bộ test cũ (DEMO 37 → nay nằm trong 59; REAL 18) vẫn đạt sau khi thay `useResource` và Mock Adapter |
| Validation, xác nhận, lỗi | **PASS** | Unit validation (người dùng, phòng, thiết bị, giờ); UI: lỗi theo ô, hộp xác nhận xóa/khóa/hủy, lỗi server hiển thị |
| Loading / empty / offline / forbidden / validation / server error | **PASS** | Kịch bản DEMO trên màn quản trị (empty, lỗi dịch vụ, mất mạng, 403, 422, hết phiên) |
| Không lộ mật khẩu/băm, không log nhạy cảm | **PASS** | Không trường mật khẩu trong form/model/mock (test); REAL không đọc `/users` |

## 3. Phát hiện trong quá trình kiểm thử
- Chạm tab quá nhanh trước khi danh sách tải xong khiến kiểm tra trùng email bị bỏ qua (chỉ server mới bắt): đã ẩn nút "Thêm" tới khi danh sách tải xong.
- `useResource` làm trống danh sách mỗi khi màn hình lấy lại focus (kể cả khi mở hộp thoại trên web): đã đổi thành làm mới im lặng khi cùng kịch bản/phụ thuộc; kịch bản khác vẫn tải đầy đủ (test hồi quy PASS).
- Nhãn tab "Người dùng" bị cắt ở 360 px → đổi thành "Tài khoản".

## 4. Screenshot (`artifacts/`, gitignore)
- DEMO ở cả 360×800 và 412×915: `artifacts/admin/{size}-01-dashboard … 10-confirm-delete` (tổng quan, tài khoản, chi tiết, phòng, chi tiết phòng, thiết bị, lịch đặt, hồ sơ, form lỗi, xác nhận xóa) + `scenario-*` (403, 422).
- REAL: `artifacts/admin-real/412x915-01…05` và `360x800-01…05` (tổng quan, tài khoản bị chặn, phòng chỉ đọc, thiết bị, lịch bị chặn).

## 5. Chạy lại
```powershell
npm run check
npm run export:web; npm run test:ui
# REAL: Backend thử nghiệm có tài khoản EMPLOYEE và ADMIN (không lưu trong source)
$env:E2E_EMAIL='...'; $env:E2E_PASSWORD='...'; $env:E2E_ADMIN_EMAIL='...'; $env:E2E_ADMIN_PASSWORD='...'
npm run export:web:real; npm run test:real
```
