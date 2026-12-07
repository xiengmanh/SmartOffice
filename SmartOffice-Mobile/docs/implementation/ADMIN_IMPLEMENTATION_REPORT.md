# Báo cáo triển khai: giao diện quản trị (Admin) và phân quyền theo vai trò

Ngày: 28/11/2026 · Chỉ JavaScript; không thêm native dependency, không đổi Expo SDK, không EAS Build, không sửa Backend/ESP32/Workup · NFC vẫn ngoài phạm vi (tắt mặc định).

## 1. Tóm tắt
Cùng một ứng dụng, cùng màn hình Login. Sau đăng nhập, vai trò quyết định cây điều hướng: **Employee** → giao diện nhân viên hiện có (không đổi); **Admin** → giao diện quản trị mới. Backend `de54948` **không thực thi phân quyền ADMIN** nên ở REAL MODE Mobile chỉ mở các thao tác đọc/điều khiển vốn đã mở cho mọi tài khoản; mọi thao tác quản trị khác bị chặn kèm lý do. DEMO MODE có đủ CRUD mô phỏng để kiểm thử giao diện và luồng. Ma trận: [ADMIN_API_MAPPING.md](../archive/ADMIN_API_MAPPING.md).

## 2. Phân quyền và điều hướng
- `src/auth/roles.js`: chỉ `ADMIN`/`EMPLOYEE` hợp lệ (không phân biệt hoa thường); giá trị khác/thiếu → `ROLE_INVALID`.
- REAL: role phải **khớp** claim `role` trong JWT ở cả lúc đăng nhập và khi khôi phục phiên từ SecureStore (`ROLE_MISMATCH` nếu lệch); kiểm tra **trước** khi lưu phiên. Không dùng env/localStorage làm bằng chứng cấp quyền. Người dùng không thể chọn vai trò ở REAL.
- Redux `auth.user.appRole` do service gán; `AppNavigator` dựng `Admin` hoặc `Employee` theo `appRole`, navigator có `key = vai trò + id` nên đổi tài khoản luôn dựng lại cây điều hướng. Role không hợp lệ → quay về Login.
- Employee không có route quản trị nào (không đăng ký, không có cấu hình deep link/URL; thử `/admin`, `/AdminMain`… không dẫn tới màn quản trị). Mỗi màn quản trị còn tự kiểm tra `isAdmin`.
- `adminService` kiểm tra vai trò **trước mọi lệnh gọi** (kể cả đọc) → `FORBIDDEN_ROLE` mà không chạm adapter.
- Hết phiên (401) → `services.expire()` → Login. Logout xóa phiên; đổi tài khoản dựng lại giao diện.
- Đây chỉ là lớp bảo vệ **giao diện**. Backend phải thực thi; Mobile không coi việc ẩn là bảo mật.

## 3. Giao diện quản trị (Navy–Teal, Feather, shared components)
5 tab: **Tổng quan · Tài khoản · Phòng · Thiết bị · Lịch đặt**; hồ sơ mở từ avatar (tái dùng Profile, có mục "Trạng thái quản trị").
- **Tổng quan:** trạng thái kết nối hệ thống (từng mục Đã tải/Lỗi/Chưa khả dụng), thẻ số liệu (người dùng, phòng trống/đang dùng, thiết bị, lịch đặt), lối tắt. Mục bị chặn hiển thị "Chưa khả dụng", không có số giả; REAL không đếm online/offline (Backend chưa có xác nhận).
- **Tài khoản:** danh sách, tìm kiếm, lọc vai trò (kèm đếm), chi tiết, tạo/sửa/khóa/mở khóa/xóa có xác nhận. Không có trường hay hiển thị mật khẩu/băm. Chặn tự xóa/khóa/hạ quyền và Admin cuối cùng (client và Mock Backend).
- **Phòng:** danh sách, tìm kiếm, lọc trạng thái, chi tiết kèm đèn thuộc phòng, thêm/sửa/xóa (xóa bị từ chối khi còn thiết bị hoặc lịch hiệu lực).
- **Thiết bị:** đèn nhóm theo phòng, lọc, **điều khiển giữ nguyên cơ chế hiện có** (`DeviceCard`/`useDeviceControl`: chờ, offline, timeout, không xác nhận, chưa xác nhận ở REAL), thêm/sửa/gán phòng/xóa.
- **Lịch đặt:** danh sách toàn hệ thống kèm người đặt, lọc phòng/trạng thái/ngày, sửa giờ (validation + phát hiện trùng), hủy có xác nhận.
- Responsive đã kiểm ở 360×800 và 412×915: không tràn ngang; tab "Tài khoản" ngắn để không bị cắt nhãn ở 360 px.

## 4. Kiến trúc
`src/admin/{capabilities,validation}.js` (hàm thuần) · `src/services/adminService.js` · `src/services/mockAdmin.js` (Mock Backend, tự kiểm 403) · `src/components/AdminUI.js` (FormSheet, ConfirmDialog, useAdminAction, StatCard…) · `src/navigation/AdminNavigator.js` · `src/screens/admin/*` · `src/auth/roles.js`. Thay đổi nhỏ: `ServicesProvider` (gán `appRole`, khóa đăng nhập khi role sai), `AppNavigator`, `LoginScreen` (chọn tài khoản **chỉ ở DEMO**), `ProfileScreen`, `mockAdapter` (vai trò/tài khoản DEMO, dữ liệu dùng chung), `realAdapter` (chỉ `adminSupport()`), `utils/jwt.js` (`jwtClaim`), `useResource` (quay lại màn hình thì làm mới **im lặng**, không xóa danh sách đang hiển thị).
- Ba lớp ở Mobile: vai trò → ma trận năng lực → khóa chống gửi trùng theo (nhóm, thao tác, đối tượng). Không tự retry; timeout/mất mạng báo "kiểm tra lại danh sách trước khi thử lại".
- **Real Adapter không có hàm ghi quản trị nào** → không thể gọi nhầm API chưa phân quyền.

## 5. DEMO MODE
Hai tài khoản có nhãn DEMO: `demo@example.com` (nhân viên), `admin.demo@example.com` (quản trị); chọn bằng chip ở Login (không tồn tại ở REAL). Dữ liệu: 4 người dùng (1 bị khóa), 3 phòng, 4 đèn, 4 lịch đặt của nhiều người. Tình huống thêm ở Hồ sơ → Công cụ kiểm thử: *Admin: bị từ chối (403)*, *Admin: lỗi validation (422)*; dùng lại dữ liệu trống, lỗi dịch vụ, mất mạng, hết phiên. Dữ liệu DEMO không gửi tới Backend (adapter mock chỉ tồn tại khi `APP_MODE=demo`).

## 6. REAL MODE
| Đã tích hợp (đọc/điều khiển) | Bị chặn |
|---|---|
| Số phòng, danh sách phòng; danh sách đèn; bật/tắt đèn (chưa xác nhận); kết nối hệ thống (suy từ hai lệnh đọc) | Người dùng (đọc/tạo/sửa/khóa/xóa/đổi role), tạo/sửa/xóa phòng, tạo/sửa/xóa/gán thiết bị, danh sách/hủy/sửa lịch đặt |

## 7. Giới hạn và việc cần Kiệt
Backend cần RolesGuard và các API còn thiếu (danh sách ở mục 4 của [ADMIN_API_MAPPING.md](../archive/ADMIN_API_MAPPING.md); chi tiết riêng trong `private-handoff/`). Sau đó mở khóa từng thao tác bằng cách cài hàm ghi trong `realAdapter.js` và cập nhật `realCaps`. Chưa kiểm thử Android/Expo Go thật; chưa có ESP32/Wokwi.
