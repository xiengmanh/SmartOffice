# Trạng thái triển khai Mobile Lab 2

> ## Cập nhật 28/11/2026: giao diện quản trị (Admin)
> Đã thêm giao diện Admin trong cùng ứng dụng (5 tab: Tổng quan, Tài khoản, Phòng, Thiết bị, Lịch đặt) và điều hướng theo vai trò (Employee giữ nguyên). DEMO có đủ CRUD mô phỏng với hai tài khoản DEMO (`demo@example.com`, `admin.demo@example.com`, chọn ở Login). REAL: Backend chưa phân quyền ADMIN nên chỉ mở đọc phòng/thiết bị và điều khiển đèn; thao tác quản trị khác bị chặn kèm lý do. Chi tiết: [ADMIN_IMPLEMENTATION_REPORT.md](ADMIN_IMPLEMENTATION_REPORT.md), [ADMIN_API_MAPPING.md](../archive/ADMIN_API_MAPPING.md), [ADMIN_TEST_REPORT.md](../testing/ADMIN_TEST_REPORT.md). Kiểm thử: unit 105/105, Playwright DEMO 59 pass (15 bỏ qua do NFC tắt), REAL 27/27; Android/Expo Go/ESP32 chưa kiểm chứng; Expo Doctor 19/20 như cũ.

> ## Cập nhật phạm vi 27/11/2026
> Theo trao đổi nhóm ngày 24/11, dự án tập trung vào **quản lý phòng và điều khiển thiết bị**; **NFC check-in không còn thuộc phạm vi Lab 2/Lab 3** (đây là điều chỉnh của nhóm, chưa phải xác nhận tiêu chí chấm của giảng viên). NFC được ẩn bằng cờ `EXPO_PUBLIC_FEATURE_NFC` (mặc định tắt) và **không xóa**. Đã thêm: thẻ "Thiết bị IoT" trên Dashboard, khu vực "Thiết bị trong phòng" (bật/tắt đèn), màn Thiết bị, lớp `deviceService`, DEMO đầy đủ và REAL nối `GET /devices` + `PATCH /devices/:id/control` (kết quả "chưa xác nhận từ thiết bị"). Mọi chức năng Lab 2 còn lại được giữ. Các mục NFC ở dưới là **lưu trữ**. Chi tiết: [PROJECT_SCOPE_CHANGE.md](../architecture/PROJECT_SCOPE_CHANGE.md), [IOT_IMPLEMENTATION_REPORT.md](IOT_IMPLEMENTATION_REPORT.md).


Cập nhật bàn giao: 23/11/2026, Asia/Saigon. Source triển khai ban đầu ngày 16/11/2026. Owner: Mạnh. Phần còn lại của nhóm giữ nguyên phân công Kiệt/Backend, Tài/IoT, N. Tuấn/Workup, D. Tuấn/DevOps và QA.

## Khảo sát và quyết định triển khai

Đã đọc đủ 7 tài liệu trong `SmartOffice_Lab1_Manh`; nhật ký quyết định chưa có mục kỹ thuật nào được ghi nhận đã duyệt. Không tìm thấy source Backend Smart Office/OpenAPI/Postman hoặc URL bàn giao trong khu vực code được khảo sát. OpenAPI của HiveMQ và project API bài học khác không được sử dụng thay Backend của Kiệt.

Yêu cầu Lab 2 mới của Mạnh cho phép trực tiếp triển khai React Native JavaScript, navigation, Redux và Demo Mode khi Backend chưa có. Đây là cơ sở chọn Expo blank SDK 58 và React Navigation cho Mobile, không chuyển các đề xuất API/MQTT/SDK/hạ tầng thành quyết định nhóm.

Ngày 23/11 đã cập nhật bản vá Expo 58.0.25 → 58.0.26 theo kiểm tra tương thích của Expo; package.json, lockfile và package đã cài đều thống nhất 58.0.26. React Native/React vẫn là 0.88.1/19.3.0.

## Đã triển khai

- 7 màn hình: Login, Dashboard, Rooms, Room Detail, Booking, My Bookings, Profile.
- Auth flow tách khỏi Main tabs; stack chi tiết phòng/booking, reset nhánh đăng nhập khi logout/hết phiên.
- Theme tập trung, shared components, trạng thái loading/error/empty/success/mất mạng, nhãn DEMO toàn app.
- Redux giữ phiên user và trạng thái chia sẻ; form/password/pending nằm local; access token không đặt trong Redux.
- `apiClient`, auth/room/booking services, Mock Adapter và Real Adapter có guard cấu hình.
- Validation ngày lịch thực, giờ kết thúc, tiêu đề, số người và sức chứa; múi giờ trao đổi UTC+07.
- Chặn gửi trùng bằng lock đồng bộ; không tự retry tạo booking; timeout/network/JSON không xác định hoặc lỗi 5xx khóa gửi lại trong form hiện tại.
- KPI DEMO lấy từ toàn bộ bộ phòng mock. Real Mode không suy tổng từ trang dữ liệu nếu contract chưa xác nhận danh sách đầy đủ.
- IoT placeholder, không giả kết nối SDK/Broker/ESP32.

## Cập nhật polish 23/11/2026

- Validation booking chặn ngày/giờ bắt đầu trong quá khứ (UTC+07, theo phút), lỗi hiện tại từng ô; nhận đồng hồ truyền vào để test cố định. Mock Adapter/Backend vẫn là nơi xác nhận cuối cùng.
- Form Booking: khung giờ gợi ý luôn ở tương lai; Android dùng hộp thoại chọn ngày/giờ native (`@react-native-community/datetimepicker`, **NOT VERIFIED** trên Android thật), web/iOS giữ ô nhập YYYY-MM-DD / HH:mm.
- Meeting Rooms: chip lọc dùng wrap. Profile: vai trò hiển thị tiếng Việt; mô phỏng tình huống DEMO chuyển vào mục "Công cụ kiểm thử" thu gọn.
- Chi tiết: [UI_REDESIGN_REPORT.md](UI_REDESIGN_REPORT.md), [LAB2_TEST_REPORT.md](../testing/LAB2_TEST_REPORT.md).

## Cập nhật NFC check-in 23/11/2026

- Thêm màn hình **Check-in NFC** (mở từ Dashboard, root stack, không thêm tab) với kiến trúc tách lớp: UI → máy trạng thái → adapter NFC (Mock/Native) + ánh xạ NDEF + dịch vụ check-in. 7 màn hình cũ không bị redesign.
- DEMO MODE hoạt động với thẻ giả lập và Mock Backend; NFC thật dùng `react-native-nfc-manager` 4.3.0 chỉ trong Development Build Android: **NOT VERIFIED** (chưa build, chưa quét thẻ thật). Real Backend check-in **BLOCKED** chờ Kiệt.
- Chi tiết: [NFC_IMPLEMENTATION_REPORT.md](../archive/nfc/NFC_IMPLEMENTATION_REPORT.md), [NFC_TEST_REPORT.md](../archive/nfc/NFC_TEST_REPORT.md), [NFC_CHECKIN_API_DRAFT.md](../archive/nfc/NFC_CHECKIN_API_DRAFT.md), [NFC_DEVELOPMENT_BUILD_GUIDE.md](../archive/nfc/NFC_DEVELOPMENT_BUILD_GUIDE.md).

## Cập nhật tích hợp Backend 24/11/2026

- Real Adapter viết lại theo phản hồi **thật** của Backend (`access_token`, mảng phòng/booking, trùng lịch là HTTP 400); Backend chưa có `GET /rooms/:id`, hồ sơ, booking theo người dùng nên Mobile lấy chi tiết phòng từ danh sách, lưu `user` cùng token để khôi phục phiên và lọc booking theo `userId` phía client.
- Đã kết nối thật: Login, danh sách/chi tiết phòng, tạo booking, Lịch của tôi, Dashboard. NFC check-in vẫn Mock/BLOCKED (chưa có API). DEMO MODE giữ nguyên.
- Kiểm thử: unit 63/63, live API 12/12, Playwright REAL 10/10, Playwright DEMO 34/34, `expo-doctor` 20/20.

## Phần chưa hoàn tất

| Hạng mục | Trạng thái | Điều kiện còn thiếu |
|---|---|---|
| UI và luồng DEMO trên web | PASS kiểm thử được liệt kê trong báo cáo | QA Android vẫn phải thực hiện riêng |
| Android bundle | PASS xuất bundle | Không chứng minh APK/native runtime hoạt động |
| Android Emulator | BLOCKED | Chưa có AVD/system image hoàn chỉnh |
| API thật (Backend của Kiệt) | PASS trên máy tính (24/11); NOT VERIFIED trên điện thoại | Xem [REAL_API_TESTING_GUIDE.md](../guides/REAL_API_TESTING_GUIDE.md); phần Backend còn thiếu/lỗi: tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository) |
| SecureStore/restore phiên trên Android | NOT VERIFIED runtime | Chưa có emulator/API thật |
| Workup/MQTT/ESP32 | Chờ Lab 3 | Contract, SDK, hạ tầng và phần cứng nhóm |
| NFC thật (Development Build) | NOT VERIFIED / BLOCKED | Cần điện thoại Android có NFC + Development Build; SDK máy hiện thiếu NDK/CMake để build cục bộ; EAS Cloud cần bạn cho phép |
| API check-in NFC | BLOCKED | Kiệt xác nhận contract ([NFC_CHECKIN_API_DRAFT.md](../archive/nfc/NFC_CHECKIN_API_DRAFT.md)) |

## Phạm vi file

Project mới nằm tại `D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile`. File template được chỉnh: `App.js`, `app.json`, `package.json`, `.gitignore`; có lockfile và source trong `src/`, unit/UI test trong `tests/`, static QA helper trong `scripts/`. Năm tài liệu Markdown bàn giao đã được bổ sung. `index.js` và assets template được giữ làm nền tảng.

Không viết Backend/database/Broker/firmware/SDK; không sửa các project cũ; không tạo remote hoặc push GitHub. Chưa có endpoint/topic kết nối thật mới được xác lập.

## Mức độ hoàn thành

Đã hoàn thành phần UI và nền tảng Mobile có thể làm độc lập trong Demo Mode. (Cập nhật 24/11: đăng nhập/xem phòng/đặt phòng bằng Backend thật đã PASS trên máy tính, còn cần kiểm thử trên điện thoại.) Mục tiêu Lab 2 đăng nhập/xem phòng/đặt phòng bằng Backend thật và chạy Android Emulator trước đây chưa hoàn tất; không quy đổi thành phần trăm hoàn thành hoặc tuyên bố tích hợp thành công.
