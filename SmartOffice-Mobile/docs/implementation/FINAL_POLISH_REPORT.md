# FINAL_POLISH_REPORT — Hoàn thiện cuối và chuẩn bị bàn giao

Ngày: 28/11/2026 · Phạm vi: Mobile (`SmartOffice-Mobile`). **Backend không cần sửa** (đã hỗ trợ sẵn sửa/hủy lịch của chủ lịch, admin đặt hộ, đổi mật khẩu); vì vậy không tạo patch Backend mới, `smart-office-env/backups/backend-fullstack.patch` giữ nguyên.
Thiết bị trong mọi thử nghiệm là **MQTT mô phỏng**, không phải ESP32; chưa kiểm thử trên điện thoại Android thật.

## 1. Tính năng mới

| # | Tính năng | Cách hoạt động |
|---|---|---|
| 1 | **Admin tạo lịch hộ** | Lịch đặt → Thêm lịch: chọn phòng, người đặt (chỉ tài khoản chưa khóa), tên, ngày/giờ, số người. Mobile kiểm tra phòng/người đặt/giờ/quá khứ/sức chứa; trùng lịch do Backend quyết định (409, thông điệp hiển thị trong form, dữ liệu form được giữ). Sau khi tạo: danh sách và Tổng quan Admin tự làm mới. `POST /bookings` kèm `userId` (chỉ ADMIN được Backend chấp nhận). |
| 2 | **Employee sửa lịch của mình** | Tab Lịch → Sửa lịch (tên, ngày, giờ, số người). Cuộc họp đang diễn ra vẫn sửa được giờ kết thúc. `PATCH /bookings/:id`. |
| 3 | **Employee hủy lịch của mình** | Hủy lịch → hộp thoại xác nhận → `DELETE /bookings/:id` (hủy mềm). Lịch đã hủy nằm ở mục "Đã hủy", không còn nút sửa/hủy. Người khác không sửa/hủy được: Backend trả 404 (đã kiểm chứng bằng API). |
| 4 | **Đổi mật khẩu (Admin và Employee)** | Hồ sơ → Đổi mật khẩu: hiện tại / mới / nhập lại, hiện–ẩn, kiểm tra 8–72 ký tự và khác mật khẩu cũ. Sai mật khẩu hiện tại → thông báo ngay dưới ô (Backend 400 `WRONG_PASSWORD`), phiên giữ nguyên. Thành công → **kết thúc phiên cục bộ và về màn đăng nhập kèm thông báo thành công**. Mật khẩu không được ghi log/lưu/đưa vào thông báo lỗi (có unit test). |
| 5 | **Trạng thái kết nối Backend thật** | Banner đổi theo thực tế: *Đang kết nối / Đã kết nối Backend / Mất kết nối / Đang thử kết nối lại / Dịch vụ không khả dụng*. Dò `GET /` (mọi phản hồi HTTP = Backend chạy) mỗi 20 giây, khi quay lại app và khi một request mạng thất bại; tự thử lại với độ trễ tăng dần. **Không nói gì về MQTT/ESP32**; **không bao giờ tự chuyển sang DEMO**. DEMO giữ banner DEMO. |
| 6 | **Phiên và xác thực** | Thông báo rõ ở màn đăng nhập khi phiên hết hạn/không còn hiệu lực (kể cả tài khoản bị khóa lúc đang dùng, 401), khi quyền thay đổi (đối chiếu `GET /auth/me` sau lỗi 403/khi quay lại app → đăng nhập lại), khi đổi mật khẩu thành công. Đăng nhập tài khoản bị khóa hiện thông điệp Backend ("Tài khoản đã bị khóa…"). Có trạng thái loading khi đăng nhập và "Đang kiểm tra phiên..." khi khôi phục. Token web **vẫn chỉ nằm trong bộ nhớ** (quyết định giữ nguyên). |
| 7 | **Thông báo** | Kiểm tra: phạm vi đã xác nhận (24/11) là quản lý phòng + bật/tắt đèn; **không có yêu cầu thông báo** → không xây push. REAL không có thông báo giả (đã rà `src/`). Không làm thông báo trong-app từ sự kiện thật vì Backend chưa có API sự kiện/danh sách thông báo (cần mở rộng Backend, ngoài phạm vi). |

## 2. Lỗi tìm thấy khi test trực tiếp và đã sửa
1. **Dashboard Employee hiển thị lịch đã hủy ở "Lịch họp sắp tới"** → lọc bỏ lịch `cancelled`.
2. **Hộp thoại (FormSheet) dài làm nút "Tạo lịch/Lưu" bị đẩy ra khỏi màn hình** ở viền thấp → phần nội dung cuộn, nút luôn nằm trong khung nhìn (kiểm tra 360/390/412).
3. **Lỗi hiển thị trùng** (cảnh báo đỏ lặp lại lỗi ở ô nhập) → chỉ hiện cảnh báo chung khi không có lỗi theo trường (đã sửa thêm một lỗi do chính tôi gây ra: đếm khóa `undefined` làm mất cảnh báo trùng lịch; phát hiện bởi Playwright).
4. **Chữ kỹ thuật lộ ra cho người dùng cuối**: "…theo contract xác nhận", "Chi tiết từ dữ liệu danh sách đã tải; không gọi thêm API", "danh sách đã tải", thẻ "Trạng thái quản trị" (nay chỉ hiện ở DEMO hoặc khi có thao tác bị khóa). Nhãn "Mất kết nối" cũ (lệch với thực tế vì tính theo NetInfo) đổi thành "Thiết bị không có mạng".

## 3. Expo Doctor 19/20 (mục 8)
- Nguyên nhân: `expo` 58.0.26 (kỳ vọng ~58.1.0, lệch minor) và `expo-dev-client` 58.0.21 (kỳ vọng ~58.0.22, lệch patch). Cả hai gói **chứa mã native** (module Expo và dev launcher), nên nâng sẽ lệch với APK Development Build hiện có và cần build lại.
- Quyết định: **không đổi phụ thuộc, không dùng `expo.install.exclude`** (để không che cảnh báo). Không ảnh hưởng chạy; web/Android bundle đều xuất thành công. Tôi chưa chạy thử bản nâng nên **không khẳng định** mức rủi ro thực tế, chỉ dựa trên việc hai gói có mã native.
- Kế hoạch riêng: khi được phép build lại, chạy `npx expo install expo@~58.1.0 expo-dev-client@~58.0.22` (hoặc `npx expo install --fix`), `npx expo-doctor`, `npm run check`, test REAL, rồi `eas build --profile development` và cài APK mới. Không nâng SDK major.

## 4. Kết quả kiểm thử

**Chrome thao tác trực tiếp** (bằng Claude in Chrome; dữ liệu thử riêng: tài khoản `polish.tester@smartoffice.test`, lịch "Lịch thử Polish A/B"). Minh chứng: `artifacts/final-polish/` (13 ảnh + `final_polish_flow.gif`).

| Ca | Kết quả |
|---|---|
| Admin: form Thêm lịch + kiểm tra rỗng (phòng/người đặt/tên/giờ) | PASS |
| Admin: tạo lịch cho Nhân viên → danh sách 17/17, Dashboard 17 và "5 sắp tới" | PASS |
| Admin: tạo người dùng thử, hiện form đổi mật khẩu + validation rỗng | PASS |
| Employee: đặt phòng, nút Sửa/Hủy hiển thị | PASS |
| Employee: sửa với giờ kết thúc sai → lỗi theo ô; sửa đúng → "Đã cập nhật lịch đặt." | PASS |
| Employee: Hủy → hộp thoại xác nhận → mục "Đã hủy" | PASS |
| Đổi mật khẩu: sai mật khẩu hiện tại → "Mật khẩu hiện tại không đúng." (còn phiên) | PASS |
| Đổi mật khẩu đúng → về Login kèm "Đã đổi mật khẩu…"; mật khẩu cũ bị từ chối; mật khẩu mới đăng nhập được | PASS |
| Tắt Backend thật ~30 giây → banner "Mất kết nối", vẫn REAL; bật lại → "Đã kết nối Backend" | PASS |
| Admin khóa tài khoản đang đăng nhập → request kế tiếp: "Phiên đăng nhập kết thúc…" ở Login | PASS |
| Đăng nhập tài khoản bị khóa → 403 "Tài khoản đã bị khóa…" (xác nhận qua API) | PASS |
| Banner "Đang thử kết nối lại"/"Dịch vụ không khả dụng" | **Không quan sát được trực tiếp**; kiểm bằng unit test máy trạng thái |
| Ghi đè `fetch` để giả lập mất mạng | Không có tác dụng (app giữ tham chiếu gốc) → dùng tắt Backend thật |

**Regression tự động** (log trong `artifacts/final-polish/`):

| Bộ kiểm thử | Kết quả |
|---|---|
| Backend `npm test` | 63/63 PASS |
| Mobile ESLint + Typecheck + unit | PASS · unit **122/122** (+15 mới) |
| Playwright DEMO (toàn bộ) | 64 pass, 15 skipped (NFC tắt có chủ đích); sau đó thêm 3 ca viewport → spec mới 8/8 |
| Playwright REAL | **29/29** (+6 mới: banner, admin tạo lịch, nhân viên sửa/hủy, 404 lịch người khác, đổi mật khẩu, khóa tài khoản) |
| `live:check` / `live:devices` | 15/15 · 10/10 |
| Web bundle, Android JS bundle | OK |
| `npx expo-doctor` | 19/20 (xem mục 3) |

Chưa kiểm chứng: JWT hết hạn tự nhiên (12 giờ), điện thoại Android thật, ESP32 thật, Workup SDK, banner "Dịch vụ không khả dụng" với Backend thật.

## 5. Dữ liệu và bảo toàn
Không reset/xóa DB hay volume; không đổi mật khẩu hai tài khoản chính. Trước/sau: 4 phòng, 5 đèn, lịch #1,#2,#3,#6 vẫn `CONFIRMED`. **Thay đổi so với nền cũ:** thêm **1 người dùng thử đang bị khóa** (`polish.tester@smartoffice.test`; Backend từ chối xóa vì còn lịch — đúng quy tắc `USER_HAS_BOOKINGS`) → 3 người dùng; thêm các lịch thử đã hủy (tổng 30 dòng). Đèn đã trả về OFF. Mật khẩu của tài khoản thử lưu trong `smart-office-env/CREDENTIALS.local.txt` (không thuộc repo). Test REAL đổi mật khẩu tài khoản thử rồi trả lại như cũ.

## 6. Giới hạn còn lại
- Token cũ vẫn dùng được đến khi hết hạn sau đổi mật khẩu (Backend không thu hồi) — xem `docs/architecture/API_CONTRACT.md`.
- Kiểm tra kết nối dùng `GET /`; chưa có `/health` nên chưa phân biệt "Backend sống nhưng DB lỗi".
- Danh sách "Người đặt" trong form Admin hiển thị dạng chip, sẽ dài khi có nhiều nhân viên (nên thêm ô tìm khi quy mô lớn).
- Chưa có thông báo; chưa có refresh token/TLS; MQTT contract vẫn là đề xuất.

## 7. Sẵn sàng bàn giao
Đủ để trình diễn REAL trên máy này (đủ vòng đời lịch đặt cho cả hai vai trò, đổi mật khẩu, trạng thái kết nối/phiên). Còn phụ thuộc: Kiệt xem xét Backend clone, Đức Tài xác nhận MQTT/ESP32, thử trên Android, kế hoạch Expo Doctor ở mục 3.

## 8. Tệp đã thay đổi (Mobile; Backend không đổi)
Mới: `src/services/connectivity.js`, `src/components/ChangePasswordCard.js`, `tests/polish.test.js`, `tests/ui/booking-account.spec.js`, `tests/real/real-polish.spec.js`, `docs/implementation/FINAL_POLISH_REPORT.md`, `artifacts/final-polish/`.
Sửa: `src/services/{realAdapter,mockAdapter,mockAdmin,adminService,bookingService,apiClient,ServicesProvider}.js`, `src/admin/{validation,capabilities}.js`, `src/utils/validation.js`, `src/store/index.js`, `src/hooks/useResource.js`, `src/components/{UI,AdminUI}.js`, `src/screens/{MyBookingsScreen,ProfileScreen,LoginScreen,DashboardScreen,RoomsScreen}.js`, `src/screens/admin/{AdminBookingsScreen,AdminDashboardScreen}.js`, `tests/real/real.spec.js`, `package.json` (thêm `tests/polish.test.js` vào `npm test`), `README.md`, `docs/handoff/MOBILE_HANDOFF.md`, `docs/architecture/API_CONTRACT.md`, `docs/testing/FINAL_ACCEPTANCE_TEST_REPORT.md`.
