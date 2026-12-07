> **BẢN LỊCH SỬ (28/11/2026):** Báo cáo kiểm thử tương tác trên Backend gốc (trước khi bổ sung phân quyền), giữ làm lịch sử. Hiện trạng thực tế sau khi hoàn thiện Backend cục bộ: xem [FULLSTACK_IMPLEMENTATION_REPORT.md](../implementation/FULLSTACK_IMPLEMENTATION_REPORT.md), [API_CONTRACT.md](../architecture/API_CONTRACT.md) và [FULLSTACK_TEST_REPORT.md](../testing/FULLSTACK_TEST_REPORT.md).

# Báo cáo kiểm thử tương tác E2E (REAL mode)

- Ngày: 28/11/2026 · Trình duyệt: Chrome (Claude in Chrome), thao tác trực tiếp bằng chuột/bàn phím, **không dùng Playwright**.
- Ứng dụng: `http://192.168.2.51:8081` (Expo Metro, web) · Backend: `http://192.168.2.51:3000` (không sửa).
- Tài khoản: Employee và Admin thử nghiệm cục bộ (mật khẩu không ghi trong báo cáo/minh chứng).
- Viewport thử: ~1568×772 (đợt 1) và 657×861 dạng điện thoại (đợt 2).
- Không commit, không push, không deploy, không chạy EAS Build.

## Kết quả

| # | Kịch bản | Kết quả | Ghi chú |
|---|----------|---------|---------|
| 1 | Đăng nhập Employee | PASS | Vào Trang chủ. |
| 2 | Đăng nhập Admin | PASS | Vào Tổng quan hệ thống. |
| 3 | Đăng nhập sai mật khẩu | PASS | "Không thể đăng nhập · Email hoặc mật khẩu không đúng." |
| 4 | Đăng xuất và chuyển Employee ↔ Admin | PASS | Quay về Login, đăng nhập tài khoản khác bình thường. |
| 5 | Dashboard Employee: tổng quan phòng, lịch sắp tới, IoT, thao tác nhanh | PASS | Số liệu khớp Backend (4 phòng trống, 5 thiết bị). Cảm biến nhiệt độ/độ ẩm hiển thị "Chưa kết nối", không có số giả. |
| 6 | Dashboard → thẻ lịch họp → "Lịch của tôi" | PASS | |
| 7 | Dashboard → "Quản lý" IoT | PASS | Hiện đèn theo phòng. |
| 8 | Employee: danh sách phòng, tìm kiếm | PASS | Tìm "nexus" ra 1 phòng; "zzzz" ra màn "Chưa có dữ liệu" kèm nút tải lại. |
| 9 | Employee: bộ lọc "Đang dùng" | PASS | Rỗng đúng (0 phòng đang dùng). |
| 10 | Chi tiết phòng (Focus, Nexus) | PASS | Sức chứa, thiết bị, ghi chú giới hạn Backend. |
| 11 | Gửi lệnh bật đèn (Employee, Focus) | PASS | "Đã gửi lệnh bật · chưa xác nhận", không khẳng định đèn bật thật. |
| 12 | Đặt phòng hợp lệ (Focus, 29/11 14:00–15:00) | PASS | Backend trả mã lịch 6, trạng thái "Đã xác nhận". |
| 13 | Đặt phòng trùng lịch (Nexus 30/11 15:00–16:00) | PASS | "Khung giờ đã có lịch" (Backend từ chối). |
| 14 | Đặt phòng trong quá khứ (27/11) | PASS | "Ngày đã qua. Chọn hôm nay hoặc ngày sau." |
| 15 | Giờ kết thúc trước giờ bắt đầu | PASS | "Giờ kết thúc phải sau giờ bắt đầu." |
| 16 | Tên cuộc họp trống | PASS | "Nhập tên cuộc họp." |
| 17 | Lịch đặt mã 6 được giữ lại | PASS | Không hủy. Vẫn hiện trong "Lịch của tôi" sau khi tải lại trang, đăng nhập lại và khởi động lại Metro. |
| 18 | Admin: Tổng quan | PASS | Phòng và Thiết bị "Đã tải"; Người dùng và Lịch đặt "Chưa khả dụng" kèm lý do. |
| 19 | Admin: Tài khoản | PASS | Hiển thị thông báo giới hạn Backend, không lộ dữ liệu. |
| 20 | Admin: Phòng (danh sách, tìm "aurora", chi tiết) | PASS | Nút "Chỉnh sửa phòng" và "Xóa phòng" bị vô hiệu, bấm không gọi API. |
| 21 | Admin: Thiết bị (tìm theo mã, lọc theo phòng, gửi lệnh tắt) | PASS | Tìm "NEX" ra đèn Nexus; từ khóa lạ ra "Chưa có dữ liệu". Nút Sửa/Gán phòng/Xóa bị vô hiệu kèm giải thích. |
| 22 | Admin: Lịch đặt | PASS | "Chưa khả dụng" kèm lý do; Hủy/Sửa lịch bị vô hiệu. |
| 23 | Admin: Hồ sơ quản trị | PASS | Hiện vai trò, email, trạng thái quyền quản trị. |
| 24 | Đồng bộ Employee ↔ Admin (đèn) | PASS | Lệnh bật của Employee hiện ở Admin; lệnh tắt của Admin hiện ở Dashboard Employee ("Đèn: lệnh bật 0") và giữ nguyên sau khi đăng nhập lại. |
| 25 | Console trình duyệt | PASS | Không có lỗi. |
| 26 | Network | PASS | Chỉ gọi `GET /rooms`, `GET /bookings` (200), cùng preflight OPTIONS 204. Không gọi API quản trị chưa an toàn. |
| 27 | Tải lại trang giữ phiên đăng nhập | FAIL (theo thiết kế) | Tải lại trên web quay về Login. `src/services/sessionStorage.js` chủ ý chỉ giữ token trong bộ nhớ ở web. Bản native dùng SecureStore. Không sửa vì là quyết định bảo mật. |
| 28 | Duy trì phiên trên native (SecureStore) | NOT VERIFIED | Cần Dev Build trên thiết bị. |
| 29 | Màn hình thông báo | BLOCKED | Ứng dụng chưa có màn hình này. Chỉ ghi nhận, không phát triển thêm. |
| 30 | Danh sách người dùng, lịch đặt toàn hệ thống, thêm/sửa/xóa phòng-thiết bị-lịch | BLOCKED | Backend chưa phân quyền ADMIN hoặc chưa có API; app chặn và giải thích. Không thử vượt giới hạn. |
| 31 | Nút Đặt phòng thành công lần 2 (16:00–17:00 Nexus) | NOT VERIFIED | Chủ động không gửi để không tạo thêm dữ liệu. Đã kiểm tra banner lỗi biến mất khi đổi giờ. |
| 32 | Employee vào route Admin | NOT VERIFIED | Không thử vì mỗi lần tải URL trực tiếp làm mất phiên web; đã có test tự động trong `tests/browser-real/journey.spec.js`. |
| 33 | Mất mạng / hết phiên (401) | NOT VERIFIED | Không ngắt Backend trong đợt này. |

## Lỗi Mobile đã sửa

**Banner "Khung giờ đã có lịch" còn sót sau khi đổi giờ** ([BookingScreen.js](../../src/screens/BookingScreen.js)).
Sau lần đặt bị trùng, banner vẫn hiện dù người dùng đã đổi ngày hoặc giờ sang khung khác. Nay lỗi trùng lịch (HTTP 409 / `BOOKING_CONFLICT`) bị xóa ngay khi đổi ngày, giờ bắt đầu hoặc giờ kết thúc. Các lỗi khác không bị ảnh hưởng.
Kiểm thử lại trực tiếp: đặt trùng → banner hiện; đổi sang 16:00–17:00 → banner biến mất. PASS.

## Vấn đề môi trường

- Metro (cổng 8081) không nhận thay đổi file nên bundle cũ. Đã khởi động lại bằng cùng lệnh của `start-system.ps1` (`npx expo start --host lan --port 8081 --clear`). Metro hiện chạy lại bình thường.
- Mỗi lần tải lại trang web phải đăng nhập lại (xem mục 27).

## Quan sát (không sửa)

- Lời chào "Chào buổi trưa, nghiệm" lấy từ tên "Nhân viên Thử nghiệm" của tài khoản thử, hiển thị từ cuối chữ thường.
- "Lịch họp sắp tới" ở Trang chủ chỉ hiện 1 lịch gần nhất (3 lịch có trong tab Lịch).

## Kiểm tra tự động sau khi sửa

- `npm run lint`: không có lỗi.
- `npm run typecheck`: không có lỗi.
- `npm test`: 105/105 đạt.

## Minh chứng

- Screenshot: [artifacts/interactive-e2e/screenshots/](../../artifacts/interactive-e2e/screenshots/) (48 ảnh, không chứa mật khẩu hay token; ô mật khẩu được che).
- GIF: đã quay 2 đoạn (`smartoffice_real_e2e.gif`, `smartoffice_interactive_e2e_round2.gif`, mỗi đoạn 50 khung) và Chrome báo tải xuống thành công, nhưng **không có tệp nào trên đĩa** (đã tìm ở `E:\Downloads` và thư mục Downloads của người dùng), nên chưa lưu được vào `artifacts/`. Trạng thái: NOT VERIFIED về việc lưu GIF.
