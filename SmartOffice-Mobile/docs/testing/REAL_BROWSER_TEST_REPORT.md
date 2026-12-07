# Báo cáo kiểm thử trình duyệt REAL MODE

Ngày: 28/11/2026 · Expo Web (Metro dev server) ở REAL MODE → Backend `de54948` thật → PostgreSQL và Mosquitto cục bộ. Không dùng Mock/DEMO. Backend và môi trường **vẫn đang chạy** sau khi kiểm thử.

> **Cách kiểm thử (nói rõ):** công cụ điều khiển trình duyệt tích hợp của Claude bị ngắt kết nối giữa chừng, nên tôi **không** tự bấm tay qua công cụ đó. Thay vào đó dùng **Playwright điều khiển Chrome thật** (bấm nút, nhập dữ liệu, điều hướng, đọc Console/Network) kèm đối chiếu PostgreSQL và MQTT, rồi **xem trực tiếp từng screenshot**. Bộ kiểm thử: `tests/browser-real/journey.spec.js`, cấu hình `playwright.browser.config.js`. Không có bước nào do con người bấm tay.

- URL ứng dụng Web: `http://localhost:8081` (hoặc `http://<IPv4-LAN>:8081`, hiện `192.168.2.51`).
- API Base URL: `http://192.168.2.51:3000` · Swagger: `http://192.168.2.51:3000/api`.
- Tài khoản kiểm thử: gửi riêng trong báo cáo cuối; lưu cục bộ ở `smart-office-env\CREDENTIALS.local.txt`, không trong Git.
- Screenshot: `artifacts/browser-real/` (ngoài Git). Không có ảnh nào chứa mật khẩu hay token (ô mật khẩu luôn bị che; không chụp trang chứa token).

## Kết quả: 11/11 bài PASS (chạy 2 lần, sau khi sửa lỗi)
| # | Nội dung | Kết quả |
|---|---|---|
| 0 | Swagger 200; API không token → 401; PostgreSQL có dữ liệu; Mosquitto phản hồi | **PASS** |
| 1 (×4 viewport) | 360×800, 390×844, 412×915, Desktop 1366×768: Login → Employee (Dashboard, Phòng, Chi tiết phòng + thiết bị, Lịch, Hồ sơ, Đăng xuất) → Admin (Tổng quan, Tài khoản, Phòng, Thiết bị, Lịch đặt, Hồ sơ, Đăng xuất). Kiểm tra không tràn ngang, không lỗi JavaScript, không request thất bại, **mọi request tới Backend (trừ login) mang JWT** | **PASS** ×4 |
| 2 | Sai mật khẩu → "Email hoặc mật khẩu không đúng."; chặn kết nối Backend → "Không kết nối được dịch vụ", **không chuyển sang DEMO** | **PASS** |
| 3 | Đặt phòng: bấm đúp = **1 dòng** trong PostgreSQL (đúng người, phòng, trạng thái, ngày); hiện ở Lịch của tôi; đặt trùng → Backend từ chối, DB không thêm dòng | **PASS** |
| 4 | Employee và Admin: gửi lệnh đèn → đúng **1** `PATCH`; DB ghi `ON/OFF`; **Mosquitto nhận đúng 1 message** `office/devices/LIGHT-AUR-01/control {"status":"…"}`; giao diện chỉ hiện "Đã gửi lệnh · chưa xác nhận", **không** "đã bật/tắt" | **PASS** |
| 5 | Admin: tài khoản/lịch toàn hệ thống "Chưa khả dụng"; phòng chỉ đọc; thiết bị không có Thêm/Sửa/Xóa; **không có request** `GET /users`, `GET /bookings`, hay ghi tới users/rooms/bookings/`POST /devices` | **PASS** |
| 6 | Employee thử `/admin`, `/AdminMain`… → không vào được; phản hồi login bị sửa role thành ADMIN → từ chối; Backend không tới được → lỗi, không dữ liệu giả; 401 → về Đăng nhập | **PASS** |

## Kiểm tra UI/UX (đã xem ảnh ở cả 4 viewport)
Responsive đạt, không tràn ngang, tab Admin không cắt nhãn ở 360 px, nút và biểu tượng rõ, trạng thái loading/lỗi/trống/xác nhận nhất quán giữa Admin và Employee, phong cách Navy–Teal giữ nguyên. Desktop: nội dung giới hạn 640 px ở giữa, thanh tab trải toàn chiều rộng (chấp nhận).

## Lỗi phát hiện và đã sửa (thuộc Mobile)
1. Chế độ mặc định là DEMO → đổi sang **REAL** (DEMO phải bật rõ); thêm thông báo khi thiếu API Base URL; script `env:lan` không hard-code IP.
2. Tiêu đề màn Admin "Người dùng" lệch tab "Tài khoản" → thống nhất "Tài khoản".
3. Dữ liệu seed có tên chứa ngoặc làm lời chào Dashboard hiển thị "nghiem)" → đổi tên tài khoản/phòng/đèn thành tiếng Việt có dấu, không ký tự lạ.

## Lỗi/thiếu sót thuộc Backend (gửi Kiệt, không tự sửa)
Không phát hiện lỗi mới. Các vấn đề cũ tiếp tục áp dụng và đã gửi riêng: không phân quyền ADMIN, API quản trị thiếu, không có phản hồi trạng thái ESP32, `PATCH control` trả thành công kể cả khi MQTT mất, secret hard-code (nên môi trường chỉ chạy trong LAN).

## Phân loại
| Hạng mục | Kết quả |
|---|---|
| Luồng Employee và Admin trên Chrome (REAL) | **PASS** |
| Booking lưu PostgreSQL | **PASS** |
| Lệnh đèn tới MQTT Broker | **PASS** |
| Phân quyền giao diện, 401, mất kết nối | **PASS** |
| Thao tác quản trị (ghi) | **BLOCKED** (Backend chưa phân quyền/thiếu API) |
| Đèn thật bật/tắt, phản hồi ESP32/Wokwi | **NOT VERIFIED / BLOCKED** |
| Điện thoại thật, Expo Go thật, Development Build, Firewall từ thiết bị khác | **NOT VERIFIED** |
| Hồi quy: unit 105/105, Playwright DEMO 59 pass (15 bỏ qua do NFC tắt), lint, typecheck | **PASS** |
| Các spec dist-real cũ (`tests/real`) | **Không chạy lại ở DB này**: chúng cần fixture riêng ("Phong thu A", đèn offline, AC); đã PASS 27/27 ở lần trước. Bộ `tests/browser-real` thay thế cho DB demo hiện tại |

## Tiếp tục kiểm thử trên Expo Go
Xem [REAL_SYSTEM_INTEGRATION_REPORT.md](../implementation/REAL_SYSTEM_INTEGRATION_REPORT.md) mục 10. Chạy lại bộ này: đặt `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` rồi `npx playwright test -c playwright.browser.config.js`.
