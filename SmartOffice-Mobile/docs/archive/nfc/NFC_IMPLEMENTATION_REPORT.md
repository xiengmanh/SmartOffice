# Báo cáo triển khai NFC Check-in

> **LƯU TRỮ — NGOÀI PHẠM VI (27/11/2026).** Nhóm xác nhận Smart Office tập trung vào quản lý phòng và điều khiển thiết bị; NFC/điểm danh thẻ không còn là tính năng chính thức. Mã NFC được giữ dưới cờ tắt `EXPO_PUBLIC_FEATURE_NFC`. Xem [PROJECT_SCOPE_CHANGE.md](../../architecture/PROJECT_SCOPE_CHANGE.md).

Ngày: 23/11/2026 · Owner: Mạnh (Mobile). Phạm vi: Mobile App. Không sửa Backend (Kiệt), Workup SDK (N. Tuấn), firmware ESP32 (Tài). Không có cơ chế mở khóa cửa bằng NFC.

## 1. Tóm tắt trạng thái trung thực

| Hạng mục | Trạng thái |
|---|---|
| Giao diện + luồng NFC Check-in ở **DEMO MODE** (thẻ giả lập) | Hoàn thành, đã test trên web (Chrome) |
| Chạy trong **Expo Go** | Thiết kế để không crash (không nạp thư viện NFC); **NOT VERIFIED** trên Expo Go thật |
| **NFC thật** (Native Adapter) | Mã đã viết, test bằng thư viện giả; cấu hình prebuild + autolinking đã kiểm; **chưa biên dịch APK, chưa chạy trên điện thoại → NOT VERIFIED / BLOCKED** |
| API check-in thật của Kiệt | **BLOCKED** (chưa có contract); đã viết [NFC_CHECKIN_API_DRAFT.md](NFC_CHECKIN_API_DRAFT.md), REAL MODE bị chặn có chủ đích |

## 2. Chức năng đã triển khai

Màn hình **Check-in NFC** ([NfcCheckinScreen.js](../../../src/screens/NfcCheckinScreen.js)), mở từ Dashboard (thẻ "Check-in bằng NFC"), nằm trong root stack, toàn màn hình, có nút Back, **không thêm tab**:

- Kiểm tra thiết bị có NFC; phát hiện NFC bật/tắt; nút "Mở cài đặt NFC"; tự kiểm tra lại khi quay lại app.
- Bắt đầu quét → "Đang chờ thẻ…" (hiệu ứng sóng) → nhận diện vị trí → "Đã đọc thẻ" hiển thị vị trí (tên, loại Phòng họp/Khu vực văn phòng, mã, tài khoản) → **người dùng xác nhận** → kết quả.
- Các trạng thái: đang kiểm tra · không hỗ trợ · NFC thật chưa khả dụng · NFC tắt · sẵn sàng · đang quét · đang nhận diện · đã đọc · đang xác nhận · thành công · bị từ chối · thất bại · chưa xác định kết quả · đã hủy · hết thời gian · thẻ không hợp lệ.
- Hủy quét, timeout (mặc định 30 giây, cấu hình `EXPO_PUBLIC_NFC_SCAN_TIMEOUT_MS`), quét lại, "Check-in khác".
- Thẻ không hợp lệ bị chặn **trước khi** gọi Backend.
- Nút chính ghim ở đáy màn hình (một tay), dùng đúng theme/icon Feather/shared component hiện có.
- Ở DEMO MODE có mục thu gọn **"Mô phỏng NFC"** để chọn thiết bị (sẵn sàng/NFC tắt/không hỗ trợ), thẻ được đưa tới (Aurora, Nexus, khu vực chung, vị trí lạ, thẻ không hợp lệ, không có thẻ) và phản hồi máy chủ (thành công/từ chối/lỗi dịch vụ). Các tình huống "Mất mạng", "Hết phiên" của Công cụ kiểm thử ở Profile cũng áp dụng cho check-in.

## 3. Hai chế độ

| | DEMO / Mock | NATIVE NFC |
|---|---|---|
| Adapter | [mockNfcAdapter.js](../../../src/nfc/mockNfcAdapter.js) | [nativeNfcAdapter.js](../../../src/nfc/nativeNfcAdapter.js) |
| Khi nào | Expo Go, web, iOS, hoặc bản build không có mô-đun — **chỉ khi app ở DEMO** | Development Build Android có mô-đun (`EXPO_PUBLIC_NFC_MODE=auto`) hoặc ép `native` |
| Đọc thẻ thật | Không (banner "Chế độ DEMO · thẻ NFC giả lập"; kết quả gắn nhãn DEMO) | Có; nếu app đang DEMO, banner "Đọc thẻ NFC thật · check-in DEMO" (check-in chỉ lưu trong phiên DEMO) |
| Thiếu mô-đun | Không áp dụng | Hiện "NFC thật chưa khả dụng… Development Build", không crash |

Quy tắc chọn ([select.js](../../../src/nfc/select.js), có unit test): thẻ giả **chỉ** dùng khi app ở DEMO, nên không bao giờ gửi thẻ giả tới Backend thật. Phát hiện runtime ([runtime.js](../../../src/nfc/runtime.js)): chỉ Android, không phải Expo Go (`ExecutionEnvironment.StoreClient`), và có `NfcManager` trong TurboModuleRegistry/NativeModules.

**Nạp lười:** import `react-native-nfc-manager` ném lỗi ngay nếu thiếu native module (đã đọc mã nguồn thư viện). Vì vậy `require()` chỉ nằm trong hàm của Native Adapter, bọc `try/catch`, và chỉ chạy khi adapter được dùng. Không có import ở đầu file nào.

## 4. Kiến trúc

```
NfcCheckinScreen (UI)  ←  useNfcCheckin (hook: tạo flow, AppState, online, 401)
        │
 checkinFlow (máy trạng thái thuần JS, không phụ thuộc React)
   ├── nfc adapter  ── mockNfcAdapter | nativeNfcAdapter   (getStatus / scan / cancel / openSettings)
   ├── tagMapping   ── NDEF → { type, code, token } (validation nghiêm ngặt)
   └── checkinService ── adapter backend: mockAdapter (DEMO) | realAdapter (bị chặn tới khi contract được duyệt)
                         resolveLocation()  checkIn()
```

| Lớp | File |
|---|---|
| NFC Screen | [src/screens/NfcCheckinScreen.js](../../../src/screens/NfcCheckinScreen.js), [src/hooks/useNfcCheckin.js](../../../src/hooks/useNfcCheckin.js) |
| NFC Service Interface | Hợp đồng adapter ghi ở đầu [mockNfcAdapter.js](../../../src/nfc/mockNfcAdapter.js): `kind`, `getStatus()`, `scan({timeoutMs})`, `cancel()`, `openSettings()` |
| Native NFC Adapter | [src/nfc/nativeNfcAdapter.js](../../../src/nfc/nativeNfcAdapter.js) |
| Mock NFC Adapter + điều khiển DEMO | [src/nfc/mockNfcAdapter.js](../../../src/nfc/mockNfcAdapter.js), [src/nfc/demoControl.js](../../../src/nfc/demoControl.js) |
| Check-in Service | [src/services/checkinService.js](../../../src/services/checkinService.js) + `resolveLocation/checkIn` trong [mockAdapter.js](../../../src/services/mockAdapter.js), [realAdapter.js](../../../src/services/realAdapter.js) |
| Ánh xạ dữ liệu NFC | [src/nfc/tagMapping.js](../../../src/nfc/tagMapping.js) |
| Validation, lỗi | [src/nfc/errors.js](../../../src/nfc/errors.js), [src/nfc/checkinFlow.js](../../../src/nfc/checkinFlow.js) |

Native Adapter dùng API của `react-native-nfc-manager` v4: `start()`, `isSupported()`, `isEnabled()`, `goToNfcSetting()`, `requestTechnology(NfcTech.Ndef)`, `getTag()`, `cancelTechnologyRequest()` (không dùng API legacy `registerTagEvent`). Hủy do app được nhận biết bằng cờ nội bộ chứ không dựa vào tên lớp lỗi (có thể bị minify). Chỉ trả bản ghi NDEF `{tnf, type, payload}`; **UID/`id` thẻ không được đọc ra hay gửi**.

## 5. Bảo mật và chống gửi lặp

- Thẻ chỉ nhận diện vị trí; không dùng UID/chuỗi NDEF làm bằng chứng. Quyền check-in do Backend quyết định theo tài khoản đã đăng nhập. **Chống clone/replay phải do Backend làm** — đã nêu trong [NFC_CHECKIN_API_DRAFT.md](NFC_CHECKIN_API_DRAFT.md).
- `confirm()` chỉ hợp lệ ở trạng thái "Đã đọc thẻ", có khóa đồng bộ; mỗi lần quét có một `requestId` cố định; lần quét mới → `requestId` mới.
- Không tự gửi lại. Mất mạng/timeout/5xx/phản hồi sai khi **ghi** → "Chưa xác định kết quả", khóa gửi lại, yêu cầu báo quản trị viên/quét lại có chủ đích. Offline: chặn gửi nhưng giữ dữ liệu thẻ.
- Kết quả bất đồng bộ đến muộn (đã hủy, hết giờ, rời màn hình) bị bỏ qua bằng bộ đếm thế hệ; `dispose()` hủy phiên quét khi rời màn hình.
- Real Adapter: chặn tới khi `contract.checkIn.confirmed` và có đường dẫn hợp lệ; chỉ coi là thành công khi `status === "checked_in"`; thông điệp 403/404/409/422 riêng cho check-in.

## 6. Phiên bản và cấu hình

| Thành phần | Phiên bản |
|---|---|
| Expo SDK | 58.0.26 |
| React Native / React | 0.88.1 / 19.3.0 |
| `react-native-nfc-manager` | **4.3.0** (TurboModule; yêu cầu RN ≥ 0.76 + New Architecture; RN 0.82+ chỉ New Architecture) |
| `expo-dev-client` | 58.0.21 |
| `expo-constants` | 58.0.16 |
| `@expo/config-plugins` (peer) | 58.0.13 |

Thêm bằng `npx expo install`; không nâng SDK, không đổi kiến trúc RN. Cấu hình: plugin `react-native-nfc-manager` trong `app.json` (quyền Android NFC do manifest thư viện; `uses-feature nfc required=false`), [eas.json](../../../eas.json) (profile development, chỉ là tệp cấu hình), biến `EXPO_PUBLIC_NFC_MODE`, `EXPO_PUBLIC_NFC_SCAN_TIMEOUT_MS` trong [.env.example](../../../.env.example).

## 7. File tạo/sửa

Tạo: `src/nfc/{errors,tagMapping,demoControl,mockNfcAdapter,nativeNfcAdapter,select,runtime,checkinFlow}.js`, `src/services/checkinService.js`, `src/hooks/useNfcCheckin.js`, `src/screens/NfcCheckinScreen.js`, `tests/nfc.test.js`, `tests/ui/nfc.spec.js`, `eas.json`, 4 tài liệu NFC.
Sửa: `src/services/{mockAdapter,realAdapter,ServicesProvider}.js` (thêm check-in, adapter NFC, reset khi đăng xuất), `src/config/{backendContract,appConfig}.js`, `src/navigation/AppNavigator.js` (thêm route `NfcCheckin`), `src/screens/DashboardScreen.js` (thẻ lối vào), `app.json`, `package.json`/lockfile, `.env.example`, `README.md` và các tài liệu Lab 2.
Không sửa: Login, Rooms, Room Detail, Booking, My Bookings, Profile, Redux store, `apiClient`, `useResource`, validation đặt phòng.

## 8. Giới hạn còn lại

1. NFC thật chưa chạy trên điện thoại; hành vi với thẻ không-NDEF/lỗi đọc cụ thể của thư viện trên máy thật chưa kiểm chứng (Native Adapter coi mọi lỗi đọc không do hủy là `READ_FAILED`).
2. `getTag()` trên Android trả NDEF đã cache lúc phát hiện thẻ (đủ cho thẻ tĩnh).
3. iOS chưa hỗ trợ NFC thật (Native Adapter báo "chưa khả dụng"); plugin vẫn thêm entitlement NFC iOS khi prebuild.
4. Backend check-in, thẻ động chống clone/replay, quy tắc nghiệp vụ: chờ Kiệt/Tài.
5. Chưa có "lịch sử check-in" trong app nên với kết quả không xác định người dùng phải hỏi quản trị viên.
6. Hiệu ứng sóng khi quét dùng `Animated` (không tôn trọng "giảm chuyển động" của hệ thống).
