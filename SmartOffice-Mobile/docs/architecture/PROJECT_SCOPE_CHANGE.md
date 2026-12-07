# Điều chỉnh phạm vi dự án: Smart Office Management & IoT Device Control

Ngày: 27/11/2026 · Owner: Mạnh (Mobile) · Căn cứ: trao đổi nhóm ngày 24/11/2026, nhóm trưởng Kiệt xác nhận dự án tập trung vào **quản lý phòng và bật/tắt thiết bị trong phòng**.

> Đây là điều chỉnh theo quyết định của nhóm, **chưa phải xác nhận đầy đủ tiêu chí chấm của giảng viên**. Nếu giảng viên yêu cầu khác, các hạng mục dưới đây có thể đổi lại.

## 1. Trước và sau điều chỉnh

| Hạng mục | Trước (đến 24/11) | Sau (27/11) |
|---|---|---|
| Trọng tâm | Phòng họp + đặt phòng + **NFC check-in** | Phòng họp + đặt phòng + **quản lý/điều khiển thiết bị (đèn)** |
| NFC / điểm danh thẻ | Thẻ Check-in NFC trên Dashboard, màn hình riêng, báo cáo Lab 2/3 | **Ngoài phạm vi.** Ẩn khỏi giao diện; mã giữ nguyên dưới cờ tính năng (mặc định tắt) |
| Dashboard | KPI phòng, lịch sắp tới, thẻ NFC, placeholder môi trường | KPI phòng, **KPI thiết bị IoT**, lối vào nhanh tới phòng/thiết bị, lịch sắp tới |
| Chi tiết phòng | Thông tin phòng, tiện ích | + khu vực **"Thiết bị trong phòng"** với nút bật/tắt đèn |
| Màn hình mới | — | **Thiết bị** (đèn nhóm theo phòng), mở từ Dashboard |
| IoT | Placeholder "Lab 3" | Lớp điều khiển thiết bị hoàn chỉnh ở DEMO; REAL nối API thiết bị đã xác minh của Backend |

## 2. Chức năng được giữ nguyên

Login, Authentication (SecureStore, hết phiên 401), Dashboard, Rooms, Room Detail, Booking, My Bookings, Profile, React Navigation, Redux Toolkit, lớp service/adapter, Design System Navy–Teal, Date/Time Picker và mọi API thật đã tích hợp (đăng nhập, phòng, booking). **Booking và My Bookings không bị xóa** vì nhóm chưa xác nhận bỏ nghiệp vụ đặt phòng. Không redesign toàn bộ ứng dụng.

## 3. Cách NFC được vô hiệu hóa (không xóa)

- **Cờ tính năng** `EXPO_PUBLIC_FEATURE_NFC` (đọc ở `src/config/appConfig.js` → `features.nfcCheckin`). Mặc định **tắt**; chỉ `true` mới bật.
- Khi tắt:
  - Dashboard không có thẻ NFC; không có chữ "NFC", "Check-in" hay "điểm danh" ở bất kỳ tab nào (có test).
  - Màn hình `NfcCheckin` **không được đăng ký** trong navigator → không có route để mở.
  - `ServicesProvider` không dựng adapter NFC nào (`services.nfc = null`); thư viện native không bao giờ được nạp.
  - API check-in vẫn bị chặn (`contract.checkIn.confirmed = false`).
- Khi bật (chỉ để thử nghiệm riêng): hành vi như cũ, nhãn "(thử nghiệm)", thẻ giả chỉ ở DEMO.
- Mã nguồn giữ nguyên: `src/nfc/`, `src/screens/NfcCheckinScreen.js`, `src/hooks/useNfcCheckin.js`, `src/services/checkinService.js`, các nhánh NFC trong mock/real adapter, `tests/nfc.test.js` (29 test logic vẫn chạy và PASS) và `tests/ui/nfc.spec.js` (bị bỏ qua nếu không đặt `E2E_NFC=1` kèm bundle bật cờ).
- Tài liệu NFC (`NFC_*.md`) được giữ làm lưu trữ, đã đánh dấu "ngoài phạm vi".
- Lưu ý: RFID phía Backend (`office/rfid/scan` bật mọi thiết bị trong phòng khi quét thẻ) là chức năng của Backend, Mobile **không** dựa vào nó.

## 4. Chưa gỡ native dependency NFC (phương án dọn sau)

Không đổi `package.json` (dependency), `app.json` (plugin `react-native-nfc-manager`, quyền NFC), `eas.json` hay cấu hình native vì sẽ buộc tạo **EAS Build mới**. APK Development Build hiện có vẫn chạy bản JavaScript mới vì thay đổi lần này **chỉ là JavaScript**. Hệ quả chấp nhận được: APK vẫn khai báo quyền NFC và chứa mô-đun NFC nhưng không có đường nào gọi tới.

Khi nhóm đã chốt hẳn bỏ NFC và cần tạo build mới (ví dụ chuẩn bị bản nộp), làm một lần:
1. Chạy `npm uninstall react-native-nfc-manager`.
2. Xóa plugin `react-native-nfc-manager` trong `app.json` (và `nfcPermission`).
3. Xóa `EXPO_PUBLIC_NFC_*` khỏi `eas.json`/`.env.example`.
4. Xóa `src/nfc/`, màn hình/hook/service NFC, nhánh check-in trong adapter, test NFC và tài liệu `NFC_*.md` (hoặc chuyển vào nhánh lưu trữ git).
5. `npx expo-doctor`, rồi một lần `eas build --profile development` (cần chủ động chạy; lần này **không** chạy).

## 5. Việc không làm trong lần điều chỉnh này

Không sửa repository Backend của Kiệt, Workup SDK hay code ESP32 của Đức Tài; không tạo endpoint thay Backend; không chạy EAS Build; không đổi Application ID `vn.ltdd2.smartoffice`, tên dự án hay Expo project; không nâng Expo SDK; không push GitHub hay deploy. Các vấn đề bảo mật Backend trong tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository) vẫn được theo dõi (thêm mục 9 cho thiết bị IoT).

## 6. Tài liệu liên quan

[IOT_DEVICE_CONTROL_REQUIREMENTS.md](IOT_DEVICE_CONTROL_REQUIREMENTS.md) · [IOT_IMPLEMENTATION_REPORT.md](../implementation/IOT_IMPLEMENTATION_REPORT.md) · [IOT_TEST_REPORT.md](../testing/IOT_TEST_REPORT.md) · [BACKEND_INTEGRATION_STATUS.md](../archive/BACKEND_INTEGRATION_STATUS.md)
