# Hướng dẫn Development Build cho NFC thật

> **LƯU TRỮ — NGOÀI PHẠM VI (27/11/2026).** Nhóm xác nhận Smart Office tập trung vào quản lý phòng và điều khiển thiết bị; NFC/điểm danh thẻ không còn là tính năng chính thức. Mã NFC được giữ dưới cờ tắt `EXPO_PUBLIC_FEATURE_NFC`. Xem [PROJECT_SCOPE_CHANGE.md](../../architecture/PROJECT_SCOPE_CHANGE.md).

Cập nhật: 23/11/2026 · Áp dụng cho Expo SDK 58.0.26, React Native 0.88.1, `react-native-nfc-manager` 4.3.0.

## 1. Vì sao cần Development Build

`react-native-nfc-manager` có mã native (TurboModule). **Expo Go không chứa mô-đun này**, thư viện còn ném lỗi ngay khi nạp nếu thiếu mô-đun. Vì vậy:

| Môi trường | Hành vi trong app |
|---|---|
| Expo Go / web / iOS | Không nạp thư viện NFC. Ở DEMO MODE dùng **thẻ giả lập** (có nhãn DEMO); ở chế độ real hiện "NFC thật chưa khả dụng" |
| Development Build trên Android có NFC | Dùng **NFC thật** để đọc thẻ NDEF. Mặc định check-in vẫn đi vào Mock Backend (DEMO) cho đến khi Backend thật được xác nhận |

Chế độ NFC chọn bằng `EXPO_PUBLIC_NFC_MODE` (`auto` mặc định | `mock` | `native`); xem [.env.example](../../../.env.example). Thẻ giả **không bao giờ** được dùng khi `EXPO_PUBLIC_APP_MODE` khác `demo`.

## 2. Đã chuẩn bị sẵn trong project (không cần làm lại)

| Hạng mục | Trạng thái |
|---|---|
| `react-native-nfc-manager@4.3.0` | Đã cài bằng `npx expo install`; peer: RN ≥ 0.76 (New Architecture), React ≥ 18.2 |
| `expo-dev-client@~58.0.21` | Đã cài (cần cho Development Build) |
| `expo-constants@~58.0.16` | Đã cài (phát hiện Expo Go) |
| Config plugin trong [app.json](../../../app.json) | `["react-native-nfc-manager", { "nfcPermission": "…" }]`; thêm quyền `android.permission.NFC` và `uses-feature nfc required="false"` (máy không có NFC vẫn cài được app) |
| [eas.json](../../../eas.json) | Profile `development` (`developmentClient: true`, `distribution: internal`); **chỉ là tệp cấu hình** |
| `android.package` | `vn.ltdd2.smartoffice` (đã có từ trước) |

Đã kiểm chứng (xem [NFC_TEST_REPORT.md](NFC_TEST_REPORT.md)): `expo-doctor` 20/20; `npx expo prebuild --platform android` chạy thành công trên bản sao và sinh dự án có `newArchEnabled=true`; autolinking nhận `react-native-nfc-manager`; bundle Android Hermes xuất được. **Chưa** biên dịch APK và **chưa** chạy trên điện thoại.

## 3. Điều kiện thiết bị

- Điện thoại Android **thật có chip NFC** (emulator không quét thẻ thật), Android 7+ (SDK 58 hỗ trợ min Android 7).
- NFC đã bật: Cài đặt → Kết nối → NFC.
- Bật **Tùy chọn nhà phát triển** → **Gỡ lỗi USB** (cho cách A).
- Thẻ NFC NDEF (ví dụ NTAG213/215/216) đã ghi theo mục 6.

## 4. Cách A — Build cục bộ (không cần tài khoản Expo, không chi phí dịch vụ)

Theo tài liệu Expo (docs.expo.dev/guides/local-app-development, workflow/android-studio-emulator):

1. Cần Android SDK (Platform 36, Build-Tools), JDK (Expo ghi JDK 17; máy hiện có JDK 21 — **chưa kiểm chứng** với build này), `ANDROID_HOME`.
2. Cắm điện thoại bằng USB, chấp nhận gỡ lỗi USB, kiểm tra `adb devices` thấy thiết bị.
3. Trong thư mục project:
   ```bash
   npx expo run:android --device
   ```
   Lệnh tự chạy prebuild (tạo `android/`, được gitignore, đừng sửa tay), build APK debug và cài lên điện thoại.
4. Lần sau chỉ cần `npx expo start --dev-client` rồi mở app đã cài.

**Tình trạng trên máy hiện tại: BLOCKED.** Android SDK ở `%LOCALAPPDATA%\Android\Sdk` thiếu `cmdline-tools`, thư mục `system-images` rỗng và không có NDK/CMake (New Architecture cần biên dịch C++). Cần cài thêm thành phần SDK; việc này chưa được thực hiện. Tài liệu Expo không nói rõ yêu cầu NDK/CMake — xác nhận khi build thử.

## 5. Cách B — EAS Build trên Cloud (CẦN BẠN ĐỒNG Ý TRƯỚC)

> Bạn đã chọn hướng này. Hạn mức, danh sách file tải lên, các bước cần phê duyệt và lệnh chính xác: xem [EAS_BUILD_READINESS.md](../../guides/EAS_BUILD_READINESS.md). Lệnh bên dưới chỉ để tham khảo; chỉ chạy đúng profile `development` cho Android.

> Tôi **chưa** chạy bất kỳ lệnh nào dưới đây. Chúng cần đăng nhập tài khoản Expo, tạo project EAS, **tải mã nguồn lên dịch vụ Cloud** và có thể bị giới hạn/tính phí theo gói. Tài liệu Expo đã đọc không nêu hạn mức của gói Free; xem expo.dev/pricing trước khi chạy.

```bash
npm install -g eas-cli          # hoặc dùng: npx eas-cli@latest <lệnh>
eas login                       # đăng nhập tài khoản Expo của bạn
eas build:configure             # xác nhận eas.json (đã có profile development)
eas build --platform android --profile development
```
Khi build xong, tải APK/quét QR từ trang build để cài lên điện thoại, rồi chạy `npx expo start --dev-client`. `eas build:configure`/`eas init` có thể ghi `projectId` vào `app.json`; hãy xem lại thay đổi trước khi commit.

## 6. Chuẩn bị thẻ để thử với Mock Backend (DEMO)

Dùng app đọc/ghi NFC (ví dụ NFC Tools) ghi **một bản ghi URI** (loại "URL/URI", giao thức tùy chỉnh) vào thẻ trống:

| Thẻ | Nội dung | Kết quả mong đợi trên App (DEMO Backend) |
|---|---|---|
| Phòng Aurora | `smartoffice://checkin?v=1&type=room&loc=ROOM-301` | Vị trí "Aurora" → xác nhận → "DEMO · Check-in thành công" |
| Phòng Nexus | `smartoffice://checkin?v=1&type=room&loc=ROOM-202` | "Nexus" |
| Khu làm việc chung | `smartoffice://checkin?v=1&type=office&loc=OFFICE-F3` | "Khu làm việc chung" (Khu vực văn phòng) |
| Mã lạ | `smartoffice://checkin?v=1&type=room&loc=ROOM-999` | "Check-in bị từ chối" (không thuộc hệ thống DEMO) |
| Không phải thẻ Smart Office | `https://example.com` hoặc văn bản thường | "Thẻ không hợp lệ" |
| Thẻ trống/không NDEF | (không ghi) | Lỗi đọc thẻ hoặc "Thẻ không hợp lệ" |

Đây là mã của dữ liệu DEMO, không phải mã vị trí thật. Đừng ghi bí mật vào thẻ; thẻ tĩnh có thể bị đọc và sao chép.

## 7. Kiểm tra Development Build hoạt động

Trên điện thoại, mở app → đăng nhập (DEMO) → Dashboard → **Check-in bằng NFC**:
1. Banner phải là **"Đọc thẻ NFC thật · check-in DEMO"** (không phải "Chế độ DEMO · thẻ NFC giả lập"), và **không có** mục "Mô phỏng NFC". Nếu thấy banner "thẻ NFC giả lập" nghĩa là app không nhận ra mô-đun native.
2. Trạng thái "Sẵn sàng quét thẻ" (hoặc "NFC đang tắt" nếu chưa bật NFC).
3. Làm theo danh sách trong mục "Hướng dẫn kiểm thử thủ công" của [NFC_TEST_REPORT.md](NFC_TEST_REPORT.md). Chỉ ghi PASS khi **quét thẻ thật thành công trên Development Build**.

## 8. Xử lý sự cố

| Triệu chứng | Nguyên nhân/cách xử lý |
|---|---|
| "NFC thật chưa khả dụng… Development Build" | Đang chạy Expo Go hoặc bản build không có mô-đun. Cài Development Build (mục 4/5) |
| Lỗi "NfcManager native module is unavailable" trong log | Chưa rebuild native sau khi cài thư viện, hoặc đang ở Expo Go |
| "NFC đang tắt" | Bật NFC trong Cài đặt; quay lại app sẽ tự kiểm tra lại, hoặc bấm "Kiểm tra lại" |
| "Thiết bị không hỗ trợ NFC" | Máy không có chip NFC |
| Quét không nhận | Giữ **mặt sau** (gần camera/anten NFC) sát thẻ, bỏ ốp dày/vỏ kim loại, giữ yên; thử nhiều vị trí |
| "Thẻ không hợp lệ" | Thẻ không đúng định dạng mục 2 của [NFC_CHECKIN_API_DRAFT.md](NFC_CHECKIN_API_DRAFT.md) |
| Sau khi đổi plugin/`app.json` mà không thấy hiệu lực | Metro refresh không đủ: build lại native (`npx expo run:android --device` hoặc EAS build) |
| iOS | NFC thật **chưa hỗ trợ** trong phạm vi này (không có chứng nhận/provisioning NFC để kiểm thử). Plugin vẫn thêm entitlement NFC cho iOS khi prebuild; build iOS sẽ cần App ID có quyền NFC |

## 9. Nguồn đã đọc

docs.expo.dev (development builds, local app development, Android Studio emulator, CNG, using-libraries, eas.json, SDK 58) và tài liệu của `react-native-nfc-manager` (README, `docs/guide/expo.md`, `docs/guide/android.md`, `docs/reference/api.md`, releases) cùng mã nguồn gói đã cài. Trang Expo không có mục riêng về NFC.
