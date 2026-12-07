# Smart Office Mobile

Ứng dụng di động (React Native + Expo) cho hệ thống **Smart Office** với hai vai trò: **Nhân viên** (xem phòng, đặt phòng, lịch của tôi, bật/tắt đèn trong phòng) và **Quản trị viên** (giao diện quản trị: người dùng, phòng, thiết bị, lịch đặt). Mặc định chạy **DEMO MODE** với dữ liệu minh họa có nhãn rõ; **REAL MODE** (mặc định) kết nối Backend Smart Office (NestJS + PostgreSQL + MQTT) với phân quyền ADMIN/EMPLOYEE thực thi tại Backend.

> **Phạm vi:** theo trao đổi nhóm ngày 24/11/2026, dự án tập trung vào quản lý phòng và điều khiển thiết bị. **NFC/điểm danh bằng thẻ nằm ngoài phạm vi và bị vô hiệu hóa mặc định** (mã được giữ lại). Đây là điều chỉnh của nhóm, chưa phải xác nhận tiêu chí chấm của giảng viên. Xem [PROJECT_SCOPE_CHANGE.md](docs/architecture/PROJECT_SCOPE_CHANGE.md).

## Công nghệ

Expo SDK 58 (`expo` 58.0.26), React Native 0.88.1, React 19.3.0, React Navigation 7, Redux Toolkit 2, `expo-secure-store`, `@react-native-community/datetimepicker`. Mã nguồn JavaScript (TypeScript chỉ dùng làm công cụ kiểm tra). Test: `node:test` (unit) và Playwright (UI web). Phiên bản chính xác nằm trong `package-lock.json`.

## Chức năng chính

| Màn hình | Chức năng |
|---|---|
| Login | Email/mật khẩu, validation, phiên lưu trong SecureStore (REAL) |
| Dashboard | KPI phòng, KPI thiết bị IoT, lối tắt tới phòng và đèn, lịch sắp tới |
| Rooms / Room Detail | Danh sách, tìm kiếm, lọc; chi tiết phòng kèm **Thiết bị trong phòng** |
| Thiết bị | Đèn nhóm theo phòng, bật/tắt; kết quả chỉ "đã xác nhận" khi chính thiết bị báo lại |
| Booking / My Bookings | Đặt phòng (ngày/giờ UTC+07); Lịch của tôi: **sửa tên/giờ/số người** và **hủy** lịch của chính mình (có hộp thoại xác nhận; lịch đã hủy nằm ở mục "Đã hủy") |
| Profile | Thông tin tài khoản, **đổi mật khẩu** (mật khẩu hiện tại / mới / nhập lại, hiện-ẩn; xong thì đăng nhập lại), đăng xuất, công cụ kiểm thử DEMO |
| **Quản trị** (vai trò ADMIN) | Tổng quan hệ thống, Tài khoản (tạo/sửa/khóa/xóa), Phòng, Thiết bị (thêm/sửa/gán phòng/xóa/bật-tắt), Lịch đặt (xem tất cả, **tạo lịch hộ người dùng**, sửa giờ, hủy) — dữ liệu thật từ PostgreSQL |

## Kiến trúc Mobile

```text
src/
├── screens/    màn hình
├── components/ UI dùng chung (Design System Navy–Teal), DeviceCard, DeviceSection
├── hooks/      useResource (tải theo focus, refresh im lặng), useDeviceControl
├── services/   apiClient → realAdapter | mockAdapter → auth/room/booking/device services
├── devices/    model thiết bị, kết quả lệnh, quy tắc hiển thị (hàm thuần, có unit test)
├── navigation/ Auth stack / Main tabs / stack phụ (React Navigation)
├── store/      Redux Toolkit: phiên và trạng thái chia sẻ
├── config/     appConfig (cờ, chế độ), backendContract (hợp đồng API 2.0, xem docs/architecture/API_CONTRACT.md)
├── nfc/        NFC (ngoài phạm vi, tắt bằng cờ)
└── theme/ utils/
```

Dữ liệu đi qua **adapter**: `mockAdapter` (DEMO) hoặc `realAdapter` (REAL). REAL MODE không bao giờ dùng dữ liệu mock.

## Yêu cầu cài đặt

Node.js 24.x (đã dùng 24.18.0), npm 11, Google Chrome (cho Playwright). Android: điện thoại có **Development Build** Smart Office đã cài (xem `docs/guides/EAS_BUILD_READINESS.md`); không cần Android Studio nếu dùng điện thoại thật.

```powershell
git clone <url-repository> smart-office-mobile
cd smart-office-mobile
npm ci
```

## Chạy DEMO MODE (chỉ phát triển/kiểm thử)

**REAL là chế độ mặc định** (`EXPO_PUBLIC_APP_MODE` không đặt = real); app không bao giờ tự chuyển sang DEMO khi Backend lỗi. DEMO chỉ chạy khi đặt rõ `EXPO_PUBLIC_APP_MODE=demo` (các lệnh `*:demo` bên dưới đã làm việc đó).

```powershell
npm run web:demo     # xem nhanh trên trình duyệt (ép DEMO)
npm run start:demo   # Expo ở DEMO
```

Không cần Backend. Nhập email hợp lệ và mật khẩu bất kỳ không rỗng (đầu vào minh họa). Hồ sơ → Công cụ kiểm thử cho phép mô phỏng lỗi mạng, hết phiên, trùng lịch và các tình huống "Đèn: …" (offline, bị từ chối, timeout, không có xác nhận, phản hồi sai).

## Vai trò và giao diện quản trị

Một màn hình Login chung. Sau đăng nhập: `EMPLOYEE` → giao diện nhân viên; `ADMIN` → giao diện quản trị; role khác/thiếu hoặc không khớp claim JWT → từ chối. Vai trò lấy từ Backend, không thể tự chọn ở REAL; đây chỉ là lớp bảo vệ giao diện, **Backend phải thực thi phân quyền**.

- **DEMO**: ở màn Login chọn "Nhân viên (DEMO)" hoặc "Quản trị viên (DEMO)". Có đủ CRUD mô phỏng (người dùng, phòng, thiết bị, lịch đặt) và các tình huống lỗi (403, 422, offline, hết phiên…).
- **REAL**: Backend thực thi phân quyền: Admin quản lý tài khoản, phòng, thiết bị, lịch đặt; Employee chỉ xem lịch của mình và chỉ điều khiển đèn của phòng đang có lịch hiệu lực. Mobile chỉ ẩn/khóa giao diện; nếu Backend từ chối (403/409…) thông điệp của Backend được hiển thị. Hợp đồng: [API_CONTRACT.md](docs/architecture/API_CONTRACT.md). Khóa toàn bộ thao tác quản trị: đặt `capabilities.admin=false` trong `src/config/backendContract.js`.

## Chạy REAL MODE và kết nối Backend

1. Chạy Backend + PostgreSQL + Mosquitto: `..\smart-office-env\start-system.ps1` (thêm `-Simulator` để chạy thiết bị MQTT **mô phỏng**, `-Metro` để chạy Metro). Hướng dẫn Backend: `..\smart-office-backend\README.md`; báo cáo: [FULLSTACK_IMPLEMENTATION_REPORT.md](docs/implementation/FULLSTACK_IMPLEMENTATION_REPORT.md).
2. `npm run env:lan` tự ghi `.env` (đã gitignore) với IPv4 LAN hiện tại của máy (không hard-code IP vào source), hoặc tạo `.env` từ mẫu rồi đặt:
   ```text
   EXPO_PUBLIC_APP_MODE=real
   EXPO_PUBLIC_API_BASE_URL=http://<IPv4-LAN-của-máy-chạy-Backend>:3000
   ```
   Dùng địa chỉ LAN, **không** dùng `localhost` khi chạy trên điện thoại. Khởi động lại Expo để nạp biến.
3. `EXPO_PUBLIC_*` được đóng gói vào app: chỉ đặt cấu hình công khai, **không** đặt secret hay credential Broker.

Contract API nằm ở `src/config/backendContract.js` (mô tả: [API_CONTRACT.md](docs/architecture/API_CONTRACT.md)). Đây là Backend bản clone cục bộ đã bổ sung, **chưa** được Kiệt xem xét/hợp nhất. Các tài liệu `docs/archive/BACKEND_INTEGRATION_STATUS.md`, `docs/archive/ADMIN_API_MAPPING.md`, `private-handoff/*` mô tả Backend gốc `de54948` và đã được thay thế bởi báo cáo full-stack.

## Chạy bằng Expo Go

Dùng khi chưa có Development Build (mặc định REAL; DEMO bằng `npm run start:demo`). Mọi module native đang dùng (SecureStore, NetInfo, DateTimePicker, Safe Area, Screens) nằm trong Expo Go; thư viện NFC chỉ nạp khi bật cờ NFC nên **không** chặn Expo Go.

1. Cài Expo Go trên điện thoại. Expo Go phải hỗ trợ **SDK 58**; nếu báo sai SDK, dùng Development Build thay vì hạ/nâng dependency.
2. `npm ci`, `npm run env:lan`, rồi `npx expo start --host lan` (điện thoại và máy tính cùng Wi-Fi; nếu mạng chặn, thêm `--tunnel`; cần mở Firewall cho Node ở cổng 8081 và 3000).
3. Quét QR bằng Expo Go (Android) hoặc nhập `exp://<IPv4-LAN>:8081`. Đăng nhập bằng tài khoản có trong Database của Backend.
4. REAL qua Expo Go: đặt `.env` như mục REAL (địa chỉ LAN, không `localhost`). Backend dùng HTTP nên có thể bị chặn trên một số thiết bị; ưu tiên Development Build cho REAL.

**Chưa kiểm chứng trên Expo Go thật** (chỉ kiểm tra qua bundle Web/Android và rà soát phụ thuộc native).

## Chạy trên Android Development Build

Mã hiện tại chỉ thay đổi JavaScript nên dùng lại APK Development Build đã cài (không cần EAS Build mới).

1. Điện thoại và máy tính cùng Wi-Fi.
2. `npx expo start --dev-client`, mở app Smart Office trên điện thoại và quét QR / nhập URL.
3. DEMO: Phòng → Aurora → "Thiết bị trong phòng" → Bật đèn → "Đang chờ thiết bị phản hồi…" rồi "DEMO · Thiết bị đã xác nhận".
4. REAL: cấu hình `.env` như trên, khởi động lại Expo. Bật/tắt hiển thị "Đang chờ thiết bị phản hồi…", rồi "Thiết bị đã xác nhận" chỉ khi thiết bị (hoặc thiết bị MQTT mô phỏng) báo lại; nếu không → "chưa phản hồi".

**Chưa kiểm chứng trên điện thoại Android thật** trong các báo cáo hiện tại.

## Chạy test

```powershell
npm run check                 # ESLint + typecheck + 107 unit test
npm run export:web; npm run test:ui     # Playwright DEMO (viewport 412×915 và 360×800)
# REAL (cần Backend thử nghiệm và tài khoản thử nghiệm, KHÔNG lưu trong source):
npm run export:web:real       # với EXPO_PUBLIC_APP_MODE=real và EXPO_PUBLIC_API_BASE_URL
$env:E2E_EMAIL='...'; $env:E2E_PASSWORD='...'; $env:E2E_ADMIN_EMAIL='...'; $env:E2E_ADMIN_PASSWORD='...'; npm run test:real   # tài khoản EMPLOYEE và ADMIN (E2E_API mặc định http://localhost:3000)
$env:LIVE_API_URL='http://localhost:3000'; $env:LIVE_EMAIL='...'; $env:LIVE_PASSWORD='...'; npm run live:check; npm run live:devices
npx expo-doctor
```

Playwright chạy bundle web, không phải test trên Android. Bộ test NFC bị bỏ qua trừ khi đặt `E2E_NFC=1` với bundle bật cờ NFC. Kết quả: [IOT_TEST_REPORT.md](docs/testing/IOT_TEST_REPORT.md).

## Trạng thái điều khiển thiết bị

- Chỉ **đèn (LIGHT)** hiển thị và điều khiển.
- **DEMO**: thiết bị mô phỏng; trạng thái đổi sau phản hồi mô phỏng hợp lệ.
- **REAL**: `PATCH /devices/:id/control` (kèm `commandId`) → Backend phát lệnh MQTT → Mobile dò `GET /devices/:id/commands/:commandId`. Kết quả: **"Thiết bị đã xác nhận"** chỉ khi thiết bị báo đúng trạng thái; **"chưa phản hồi"** khi quá hạn; "bị từ chối" khi Backend từ chối (403 không có lịch hiệu lực, 503 MQTT lỗi); *gửi lệnh ≠ thiết bị đã bật/tắt*.
- Không tự retry; timeout/mất mạng/lỗi 5xx là "chưa xác định"; chặn bấm đúp; không hard-code topic hay credential MQTT; Mobile không kết nối MQTT trực tiếp.
- **Chưa kiểm chứng:** ESP32/LED thật, điện thoại Android. Workup SDK đã tích hợp ở Backend từ 06/12/2026 (Mobile không đổi, không gọi SDK trực tiếp). Mọi xác nhận hiện có đến từ **thiết bị MQTT mô phỏng** (`smart-office-env/simulate-esp32.cjs`), không phải phần cứng thật. Hợp đồng MQTT: [IOT_MQTT_CONTRACT.md](docs/architecture/IOT_MQTT_CONTRACT.md) (đề xuất, chưa được phần cứng xác nhận).

## Trạng thái kết nối và phiên đăng nhập (REAL)

Thanh trên cùng hiển thị trạng thái **Backend** thật, không phải nhãn cố định: *Đang kết nối* → *Đã kết nối Backend* → *Mất kết nối* → *Đang thử kết nối lại* (tự thử lại tăng dần) → hoặc *Dịch vụ không khả dụng* (Backend trả lỗi 5xx). Cơ chế: gọi nhẹ `GET /` tới Backend mỗi 20 giây và khi quay lại ứng dụng; mọi phản hồi HTTP (kể cả 401/404) nghĩa là Backend đang chạy. **"Đã kết nối Backend" KHÔNG có nghĩa MQTT broker hay ESP32 đang online**: trạng thái thiết bị luôn hiển thị riêng ở màn Thiết bị. Mất kết nối **không bao giờ tự chuyển sang DEMO**. DEMO hiển thị banner DEMO cố định, không dò kết nối.

Phiên kết thúc có thông báo rõ ở màn đăng nhập: hết hạn/bị vô hiệu (HTTP 401, gồm tài khoản bị khóa lúc đang dùng), quyền thay đổi (đối chiếu `GET /auth/me` khi quay lại app hoặc sau lỗi 403), đổi mật khẩu thành công. Đăng nhập tài khoản bị khóa hiện thông điệp của Backend. Token web vẫn **chỉ giữ trong bộ nhớ** (không lưu lâu dài).

## Giới hạn hiện tại

Chưa có: màn hình thông báo (không có trong yêu cầu đã xác nhận; REAL không hiển thị thông báo giả), mô tả/vị trí/tiện ích của phòng, API lịch trống theo khung giờ, refresh token, TLS, MQTT trực tiếp từ app, ESP32 thật. Phiên trên web chỉ giữ trong bộ nhớ (tải lại trang phải đăng nhập lại); bản native lưu trong SecureStore. Cảm biến nhiệt độ/độ ẩm là placeholder "chưa kết nối". `npx expo-doctor` báo 19/20: `expo` 58.0.26 (khuyến nghị ~58.1.0) và `expo-dev-client` 58.0.21 (~58.0.22) lệch phiên bản; chưa nâng để tránh đổi native và phải build lại.

## NFC: ngoài phạm vi, vô hiệu hóa mặc định

NFC check-in không còn là tính năng của sản phẩm. Cờ `EXPO_PUBLIC_FEATURE_NFC` mặc định `false`: không có thẻ trên Dashboard, không có route, không dựng adapter NFC. Mã (`src/nfc/`, màn hình, test) được giữ để lưu trữ. Dependency native `react-native-nfc-manager` chưa gỡ vì sẽ buộc build lại; phương án dọn nằm trong [PROJECT_SCOPE_CHANGE.md](docs/architecture/PROJECT_SCOPE_CHANGE.md). Tài liệu NFC cũ nằm trong [docs/archive/nfc/](docs/archive/nfc/) (lưu trữ).

## Tài liệu

Cấp gốc chỉ giữ `README.md`, `AGENTS.md` và [PROJECT_STATUS.md](PROJECT_STATUS.md). Mọi tài liệu khác nằm trong `docs/`; báo cáo mới phải lưu đúng thư mục bên dưới (quy tắc trong `AGENTS.md`).

| Thư mục | Nội dung | Tài liệu |
|---|---|---|
| `docs/architecture/` | Hợp đồng, yêu cầu, thiết kế, quyết định phạm vi | [API_CONTRACT](docs/architecture/API_CONTRACT.md) · [IOT_MQTT_CONTRACT](docs/architecture/IOT_MQTT_CONTRACT.md) · [IOT_DEVICE_CONTROL_REQUIREMENTS](docs/architecture/IOT_DEVICE_CONTROL_REQUIREMENTS.md) · [UI_DESIGN_SYSTEM](docs/architecture/UI_DESIGN_SYSTEM.md) · [PROJECT_SCOPE_CHANGE](docs/architecture/PROJECT_SCOPE_CHANGE.md) |
| `docs/guides/` | Hướng dẫn chạy, kiểm thử thủ công, build | [QUICK_START](docs/guides/QUICK_START.md) · [REAL_API_TESTING_GUIDE](docs/guides/REAL_API_TESTING_GUIDE.md) · [ANDROID_TEST_CHECKLIST](docs/guides/ANDROID_TEST_CHECKLIST.md) · [EAS_BUILD_READINESS](docs/guides/EAS_BUILD_READINESS.md) |
| `docs/implementation/` | Báo cáo triển khai và tích hợp | [FULLSTACK_IMPLEMENTATION_REPORT](docs/implementation/FULLSTACK_IMPLEMENTATION_REPORT.md) · [BACKEND_CHANGE_REPORT](docs/implementation/BACKEND_CHANGE_REPORT.md) · [DATABASE_MIGRATION_REPORT](docs/implementation/DATABASE_MIGRATION_REPORT.md) · [ADMIN_IMPLEMENTATION_REPORT](docs/implementation/ADMIN_IMPLEMENTATION_REPORT.md) · [IOT_IMPLEMENTATION_REPORT](docs/implementation/IOT_IMPLEMENTATION_REPORT.md) · [OFFICE_VISUALIZATION_REPORT](docs/implementation/OFFICE_VISUALIZATION_REPORT.md) · [UI_REDESIGN_REPORT](docs/implementation/UI_REDESIGN_REPORT.md) · [FINAL_POLISH_REPORT](docs/implementation/FINAL_POLISH_REPORT.md) · [FINAL_INTEGRATION_REPORT](docs/implementation/FINAL_INTEGRATION_REPORT.md) · [REAL_SYSTEM_INTEGRATION_REPORT](docs/implementation/REAL_SYSTEM_INTEGRATION_REPORT.md) · [LAB2_IMPLEMENTATION_STATUS](docs/implementation/LAB2_IMPLEMENTATION_STATUS.md) |
| `docs/testing/` | Báo cáo kiểm thử | [FINAL_ACCEPTANCE_TEST_REPORT](docs/testing/FINAL_ACCEPTANCE_TEST_REPORT.md) · [FULLSTACK_TEST_REPORT](docs/testing/FULLSTACK_TEST_REPORT.md) · [ADMIN_TEST_REPORT](docs/testing/ADMIN_TEST_REPORT.md) · [IOT_TEST_REPORT](docs/testing/IOT_TEST_REPORT.md) · [LAB2_TEST_REPORT](docs/testing/LAB2_TEST_REPORT.md) · [REAL_BROWSER_TEST_REPORT](docs/testing/REAL_BROWSER_TEST_REPORT.md) |
| `docs/handoff/` | Bàn giao (MOBILE_HANDOFF có phần về Backend gốc là bản cũ) | [TEAM_HANDOFF](docs/handoff/TEAM_HANDOFF.md) · [MOBILE_HANDOFF](docs/handoff/MOBILE_HANDOFF.md) · [LAB2_HANDOFF](docs/handoff/LAB2_HANDOFF.md) |
| `docs/archive/` | Bản lịch sử (Backend gốc `de54948`) và NFC ngoài phạm vi | [INTERACTIVE_E2E_TEST_REPORT](docs/archive/INTERACTIVE_E2E_TEST_REPORT.md) · [ADMIN_API_MAPPING](docs/archive/ADMIN_API_MAPPING.md) · [BACKEND_INTEGRATION_STATUS](docs/archive/BACKEND_INTEGRATION_STATUS.md) · [nfc/](docs/archive/nfc/) |

Tài liệu của các project khác: ESP32/Wokwi tại [../SmartOffice-Wokwi/README.md](../SmartOffice-Wokwi/README.md); Backend tại [../smart-office-backend/README.md](../smart-office-backend/README.md). `private-handoff/` là bàn giao riêng, bị `.gitignore`, không đưa lên repository.

## Đa thiết bị, môi trường phòng và mô hình 3D (30/11/2026)

- **Thiết bị điều khiển:** Đèn, Điều hòa (bật/tắt + nhiệt độ cài đặt 16–30°C, mặc định 26), Quạt (bật/tắt + 3 mức), Máy chiếu. Admin tạo/sửa/gán phòng có chọn loại. Chỉ hiển thị "đã xác nhận" khi thiết bị báo lại đúng cả trạng thái và cài đặt (Backend có thể trả `FAILED` vì sai cài đặt).
- **Môi trường phòng:** nhiệt độ/độ ẩm do cảm biến DHT22 đo (khác nhiệt độ cài đặt của điều hòa), hiển thị ở Dashboard Admin/Employee và Chi tiết phòng kèm biểu đồ 6 giờ/24 giờ; quá 30 giây không có số mới → "Dữ liệu cũ". Không có cảm biến → "chưa có dữ liệu", không số giả.
- **ESP32 mô phỏng (Wokwi):** `D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Wokwi` (firmware, sơ đồ mạch, hướng dẫn, kịch bản demo).
- **Mô hình văn phòng 3D:** `npm run visualization` → http://127.0.0.1:8090 (đăng nhập tài khoản Backend; điều khiển qua Backend; hiệu ứng theo trạng thái đã xác nhận). Xem [OFFICE_VISUALIZATION_REPORT.md](docs/implementation/OFFICE_VISUALIZATION_REPORT.md).
- Hợp đồng: [IOT_MQTT_CONTRACT.md](docs/architecture/IOT_MQTT_CONTRACT.md), [API_CONTRACT.md](docs/architecture/API_CONTRACT.md) (mục cập nhật 30/11/2026).

## Bàn giao cuối (05/12/2026)
- Khởi động nhanh: [QUICK_START.md](docs/guides/QUICK_START.md) · Trạng thái: [PROJECT_STATUS.md](PROJECT_STATUS.md) · Báo cáo tích hợp: [FINAL_INTEGRATION_REPORT.md](docs/implementation/FINAL_INTEGRATION_REPORT.md)
- Bàn giao nhóm (Backend cho Kiệt, firmware cho Đức Tài, Workup): [TEAM_HANDOFF.md](docs/handoff/TEAM_HANDOFF.md) · Android thật: [ANDROID_TEST_CHECKLIST.md](docs/guides/ANDROID_TEST_CHECKLIST.md)
- Slide và kịch bản thuyết trình: `presentation/`
