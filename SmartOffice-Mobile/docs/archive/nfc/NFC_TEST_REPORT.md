# Báo cáo kiểm thử NFC Check-in

> **LƯU TRỮ — NGOÀI PHẠM VI (27/11/2026).** Nhóm xác nhận Smart Office tập trung vào quản lý phòng và điều khiển thiết bị; NFC/điểm danh thẻ không còn là tính năng chính thức. Mã NFC được giữ dưới cờ tắt `EXPO_PUBLIC_FEATURE_NFC`. Xem [PROJECT_SCOPE_CHANGE.md](../../architecture/PROJECT_SCOPE_CHANGE.md).

Ngày: 23/11/2026, Asia/Saigon · Windows, Node 24.18.0 · Expo 58.0.26, RN 0.88.1, `react-native-nfc-manager` 4.3.0.
Phân loại: **PASS** (đã chạy và đạt) · **FAIL** · **NOT VERIFIED** (chưa chạy trong môi trường thật) · **BLOCKED** (không thể chạy vì thiếu điều kiện).

> **NFC thật chưa được kiểm thử.** Không có kết quả PASS nào dưới đây chứng minh đọc được thẻ NFC thật. NFC thật chỉ được PASS khi chạy trên điện thoại Android có NFC, Development Build, quét thẻ thật thành công.

## 1. Tóm tắt

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| ESLint, `tsc` (`npm run check`) | PASS | Sạch |
| Unit test | **PASS 52/52** | 23 cũ + **29 mới** cho NFC; không dùng mạng/NFC thật |
| Mutation check (kiểm tra test bắt được lỗi) | PASS | Xem mục 3 |
| Playwright UI | **PASS 34/34** | 15 test NFC + 19 test cũ (Login, Dashboard, Rooms, Booking, My Bookings, Profile, polish, ảnh) |
| `npx expo-doctor` | PASS 20/20 | |
| `npx expo install --check` | PASS | Dependencies are up to date |
| `npm run export:web` | PASS | |
| `npm run export:android` | PASS | Hermes `.hbc` 2.4MB; chỉ là bundle, không phải APK |
| `npx expo prebuild --platform android --no-install` (trên bản sao) | PASS | Sinh dự án Android, `newArchEnabled=true`, config plugin áp dụng thành công; bản sao đã xóa |
| Autolinking Android nhận `react-native-nfc-manager` | PASS | `NfcManagerPackage`, codegen `NativeNfcManagerSpec` |
| Biên dịch native (Gradle/APK) | **BLOCKED** | SDK thiếu `cmdline-tools`, NDK/CMake; chưa build |
| Expo Go thật (Android/iOS) không crash | **NOT VERIFIED** | Chưa mở app trong Expo Go. Cơ sở thiết kế: không import thư viện NFC; Native Adapter nạp lười trong `try/catch`; runtime Expo Go bị loại khỏi lựa chọn native |
| Development Build + quét thẻ thật | **BLOCKED / NOT VERIFIED** | Chưa tạo build, chưa có điện thoại kết nối |
| Check-in với API thật của Kiệt | **BLOCKED** | Chưa có contract; REAL MODE bị chặn có chủ đích |
| `npm audit --omit=dev` | 3 moderate | Chuỗi Expo/minimatch, không đổi; exit 1 nên không ghi PASS |

## 2. Unit test NFC mới (29 test, `tests/nfc.test.js`)

- **Ánh xạ thẻ:** URI/Text hợp lệ, token, bản ghi AAR bị bỏ qua, `type` dạng chuỗi/mảng; **27 mẫu thẻ xấu bị từ chối** (không NDEF, URL lạ, sai phiên bản/kiểu, mã vị trí chèn ký tự/quá dài, tham số lặp/lạ, token sai, mã hóa sai, tiền tố URI lạ, ASCII/UTF-16, quá lớn, quá nhiều bản ghi, hai bản ghi check-in); UID không bao giờ lọt ra kết quả.
- **Chọn adapter:** thẻ giả không bao giờ nối với Backend thật; Expo Go demo → mock; dev build → native.
- **Mock NFC Adapter:** thẻ giả đi qua cùng bộ giải mã như thẻ thật; không hỗ trợ/tắt NFC; hủy; timeout; bật NFC.
- **Native Adapter (thư viện giả):** không nạp thư viện khi tạo; thiếu mô-đun → `unavailable` (không crash); iOS → `unavailable`; không hỗ trợ/tắt/lỗi khởi tạo; `start()` một lần; luôn đóng phiên; không trả `id` thẻ; lỗi đọc → `READ_FAILED`; thẻ không NDEF → không có bản ghi; hủy → `CANCELLED`.
- **Mock Backend:** resolve vị trí; idempotent theo `requestId`; từ chối 403; lỗi 503; vị trí lạ 404; mất mạng/hết phiên dùng chung kịch bản.
- **Real Adapter:** bị chặn 4 kiểu cấu hình sai và **không gọi mạng**; payload tối thiểu, không UID; từ chối phản hồi sai schema/trạng thái ≠ `checked_in`; thông điệp 403/404/409/422 riêng cho check-in.
- **Máy trạng thái (flow):** luồng thành công; **bấm đúp/gọi đồng thời chỉ gửi 1 request**; hủy quét và kết quả đến muộn bị bỏ qua; timeout (cancel adapter, thẻ đến muộn không "sống lại"); thẻ không hợp lệ/vị trí lạ/lỗi đọc; thiết bị không hỗ trợ/tắt/không khả dụng; không quét hai lần; Backend từ chối là cuối cùng; **kết quả không xác định (mạng/timeout/5xx/schema) khóa gửi lại**; 401 → hết phiên; offline chặn mà giữ dữ liệu thẻ; `dispose()`; `requestId` mới cho mỗi lần quét.

## 3. Mutation check (xác minh test thực sự bắt được lỗi)

| Gỡ/ sửa | Kết quả |
|---|---|
| Coi lỗi không xác định là lỗi thường (cho phép gửi lại) | 1 test fail |
| Chấp nhận tham số lạ trên thẻ | 1 test fail |
| Native Adapter trả thêm `id`/UID của thẻ | 1 test fail |
| Gỡ **cả hai** lớp chống bấm đúp (khóa + kiểm tra trạng thái) trên bản sao | 4 test fail (trước khi sửa test, 1 test **treo** thay vì fail; đã làm test không treo được) |
| Chỉ gỡ khóa đồng bộ | Không test nào fail: **có hai lớp bảo vệ độc lập** nên gỡ một lớp thì lớp kia vẫn chặn (không phải lỗ hổng test) |

Một lần chạy mutation bị ngắt giữa chừng và làm `checkinFlow.js` ở trạng thái đã sửa; tôi phát hiện, khôi phục và chạy lại 52/52. Các mutation sau đó chạy trên bản sao trong thư mục tạm.

## 4. Playwright (web, DEMO MODE, Mock NFC) — 15 test NFC

Điều hướng từ Dashboard → NFC (có header Back, **không có tab**, quay lại Dashboard, các tab vẫn dùng được) · luồng thành công (quét → đọc → xác nhận; chạm xác nhận 3 lần liên tiếp chỉ ra **một** kết quả; kết quả gắn nhãn DEMO) · thẻ khu vực văn phòng + "Check-in khác" · **hủy quét** (thẻ giả đến muộn bị bỏ qua) và quét lại · **timeout** · **thẻ không hợp lệ** · vị trí lạ bị từ chối · **thiết bị không hỗ trợ NFC** · **NFC tắt** → mở cài đặt → sẵn sàng · máy chủ **từ chối** rồi quét lại thành công · máy chủ **lỗi** → "Chưa xác định kết quả", không còn nút gửi lại, không có thành công · **mất mạng** chặn nhận diện · **hết phiên** đưa về Login · 2 test ảnh (412×915, 360×800).

Lỗi test tự gây ra và đã sửa (không phải lỗi sản phẩm): `page.goBack()` thoát khỏi app web (phải bấm nút Back của header, là `link` "Main, back"); một assertion khớp nhầm chip mô phỏng nên đua với độ trễ quét. Lỗi sản phẩm tìm thấy qua ảnh: nút "Check-in khác" và "Kiểm tra lại" bị cắt chữ ở 360px → đã sửa tỉ lệ độ rộng.

Hồi quy: các màn hình/chức năng cũ (Login validation, Dashboard, Rooms + bộ lọc, Room Detail, Booking với validation thời gian, My Bookings, Profile + Công cụ kiểm thử, các kịch bản DEMO) vẫn **34/34 PASS** trong cùng lần chạy.

## 5. Screenshot (web, `artifacts/nfc/`, gitignore)

Mỗi kích thước `412x915-*` và `360x800-*` (24 ảnh): `01-dashboard`, `01b-dashboard-nfc-card`, `02-ready`, `03-scanning`, `04-read`, `05-success`, `06-rejected`, `07-invalid-card`, `08-unsupported`, `09-disabled`, `09b-demo-panel`, `10-uncertain`. Đây là render web ở DEMO MODE, **không phải ảnh Android hay NFC thật**.

## 6. Hướng dẫn kiểm thử thủ công

### 6.1 Expo Go (xác nhận không crash, mock hoạt động) — chưa thực hiện
1. `npx expo start`, mở bằng Expo Go (SDK 58) trên điện thoại.
2. Đăng nhập → Dashboard hiển thị thẻ **Check-in bằng NFC** → mở.
3. Phải thấy banner **"Chế độ DEMO · thẻ NFC giả lập"** và mục "Mô phỏng NFC". Không có crash/màn hình đỏ.
4. Chạy lại các tình huống ở mục 4 bằng bảng Mô phỏng NFC. Ghi PASS/FAIL từng mục.
5. Thử Back, xoay/khóa màn hình, chuyển ứng dụng khi đang quét rồi quay lại.

### 6.2 NFC thật trên Development Build — chưa thực hiện (cần build theo [NFC_DEVELOPMENT_BUILD_GUIDE.md](NFC_DEVELOPMENT_BUILD_GUIDE.md))
Chuẩn bị 3 thẻ theo mục 6 của guide (Aurora, Nexus, khu vực chung) + 1 thẻ sai định dạng + 1 thẻ trống.

| # | Bước | Kết quả mong đợi | Ghi PASS/FAIL |
|---|---|---|---|
| 1 | Mở màn hình NFC khi NFC **tắt** | "NFC đang tắt"; "Mở cài đặt NFC" mở Cài đặt; bật rồi quay lại → tự thành "Sẵn sàng" | |
| 2 | Banner | "Đọc thẻ NFC thật · check-in DEMO"; **không** có "Mô phỏng NFC" | |
| 3 | Quét thẻ Aurora | "Đang chờ thẻ…" → "Đã đọc thẻ" với tên Aurora, mã ROOM-301, loại Phòng họp | |
| 4 | Xác nhận | "DEMO · Check-in thành công" (DEMO vì Backend là mock); chạm 2 lần nhanh vẫn một kết quả | |
| 5 | Thẻ Nexus, thẻ khu vực chung | Đúng tên/loại | |
| 6 | Thẻ sai định dạng | "Thẻ không hợp lệ", không có nút xác nhận | |
| 7 | Thẻ trống/không NDEF | Báo lỗi đọc hoặc "Thẻ không hợp lệ" (ghi lại thông điệp thật) | |
| 8 | Không đưa thẻ trong 30 giây | "Hết thời gian chờ thẻ" | |
| 9 | Bấm "Hủy quét" khi đang chờ | "Đã hủy quét"; sau đó quét lại được | |
| 10 | Đưa thẻ rồi rút ra giữa chừng | Báo lỗi đọc, quét lại được | |
| 11 | Quét xong, khóa màn hình/chuyển app rồi quay lại | Không treo; trạng thái hợp lý | |
| 12 | Rời màn hình khi đang quét | Phiên quét được hủy, không crash, không vẫn chờ thẻ | |
| 13 | Máy không có NFC (nếu có) | "Thiết bị không hỗ trợ NFC" | |
| 14 | Chạy lại luồng Login → Dashboard → Rooms → Booking → Profile | Không bị ảnh hưởng | |

Ghi kèm model máy, phiên bản Android, ảnh chụp màn hình. Chỉ khi mục 3–4 đạt trên máy thật mới được ghi **"NFC thật PASS"**.
