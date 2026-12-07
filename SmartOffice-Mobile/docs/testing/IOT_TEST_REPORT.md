# Báo cáo kiểm thử: quản lý và điều khiển thiết bị IoT

Ngày: 27/11/2026 · Windows, Node 24.18.0, Expo 58.0.26, RN 0.88.1 · Playwright + Chrome (viewport điện thoại) · Backend đối chiếu `de54948`.

Phân loại: **PASS** (đã chạy và đạt) · **FAIL** · **NOT VERIFIED** (chưa chạy/không chứng minh được) · **BLOCKED** (có chặn bên ngoài).

> **Không có mục nào dưới đây chứng minh đèn vật lý đã bật/tắt.** DEMO dùng Mock Adapter. REAL (web) chứng minh Mobile ↔ Backend thật ↔ phát MQTT; **chưa có ESP32/Wokwi nghe lệnh hay phản hồi**.

## 1. Tự động (máy tính)

| Kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| ESLint | **PASS** | 0 lỗi |
| Typecheck (`tsc` đọc JS/JSX, `checkJs=false`) | **PASS** | Không phải kiểm tra kiểu đầy đủ |
| Unit test (`npm test`) | **PASS** 85/85 | 23 core + 29 NFC (giữ nguyên) + 11 API thật (fixture) + **22 thiết bị mới** |
| Playwright DEMO (`npm run test:ui`) | **PASS** 37 passed · **15 skipped** | 15 skipped = bộ NFC bị cờ tắt (`E2E_NFC` không đặt) — không tính là PASS |
| Playwright REAL (`npm run test:real`) | **PASS** 18/18 | Web, Backend thật chạy cục bộ (Postgres + Mosquitto Docker), tài khoản thử nghiệm tạm |
| `live-api-check.cjs` (phòng/booking) | **PASS** 12/12 | Hồi quy API đã tích hợp |
| `live-device-check.cjs` (thiết bị) | **PASS** 11/11 | Xem mục 3; log: `artifacts/iot/live-device-check.txt` |
| Bundle Web (demo + real) | **PASS** | `expo export` |
| Bundle Android (Hermes) | **PASS** | Chỉ là bundle, không phải APK |
| `npx expo-doctor` | **FAIL** 19/20 | Lệch phiên bản: `expo` 58.0.26 (khuyến nghị ~58.1.0), `expo-dev-client` 58.0.21 (~58.0.22). **Không do thay đổi này**; không nâng vì tránh đổi native/EAS Build. Ghi nhận để nhóm quyết định |

## 2. Phạm vi từng yêu cầu

| Yêu cầu | Kết quả | Bằng chứng |
|---|---|---|
| NFC không xuất hiện trong giao diện chính | **PASS** | `devices.spec.js` (không có chữ NFC/Check-in/điểm danh ở mọi tab và trong công cụ kiểm thử); `real.spec.js`; unit: cờ mặc định tắt |
| Danh sách thiết bị (DEMO) | **PASS** | Chi tiết phòng, màn Thiết bị, Dashboard (4 đèn, nhóm theo phòng, nhãn DEMO) |
| Danh sách thiết bị (REAL, Backend thật) | **PASS** (web) | Chỉ đèn; AC/đầu đọc thẻ bị lọc; thứ tự theo id |
| Bật/tắt thiết bị (DEMO) | **PASS** | Trạng thái chỉ đổi sau phản hồi thiết bị mô phỏng; bật rồi tắt lại |
| Đang chờ phản hồi | **PASS** | "Đang gửi lệnh…/Đang chờ thiết bị phản hồi…"; trong lúc chờ số đèn "Đang bật" không tăng |
| Thiết bị offline | **PASS** | Nexus: không có nút, "Thiết bị offline"; kịch bản offline lúc gửi |
| Timeout | **PASS** | Gửi timeout và không có xác nhận → "Chưa xác định kết quả", chỉ còn "Làm mới trạng thái", trạng thái không đổi |
| Backend từ chối | **PASS** | DEMO và REAL (chặn 403 bằng route) |
| Chống gửi trùng | **PASS** | Unit (1 request, `DUPLICATE_COMMAND`); UI DEMO bấm 3 lần = 1 kết quả; REAL bấm 3 lần = **1 PATCH**; live script: 2 lệnh đồng thời = 1 PATCH |
| Không tự retry | **PASS** | Unit (TIMEOUT/NETWORK/500 gửi đúng 1 lần); REAL 500 → 1 PATCH sau 1,5 giây |
| Phản hồi trạng thái không hợp lệ | **PASS** | 15 biến thể báo cáo sai bị từ chối; UI DEMO "phản hồi sai"; REAL: Backend trả status không khớp lệnh → "Phản hồi trạng thái không hợp lệ" |
| REAL MODE không dùng dữ liệu giả | **PASS** | REAL không có chữ DEMO, không có Mock; contract tắt → 0 request + "Chưa khả dụng" (unit); "Offline = Chưa có dữ liệu" |
| Hồi quy Login, Rooms, Booking | **PASS** | demo/polish/screens (UI) + REAL booking/conflict/500/network/401/403/logout |

## 3. Kiểm thử trên Backend thật (cục bộ) — `live-device-check.cjs` 11/11

Token không có → 401 · `GET /devices` ánh xạ đúng model · lọc đèn · lọc theo phòng · 2 lệnh đồng thời = 1 PATCH · kết quả **`sent_unconfirmed`, không phải `confirmed`** · danh sách sau lệnh có `powerSource=backend` · thiết bị `OFFLINE` bị chặn không gửi request · id không tồn tại (200 + thân rỗng) bị coi là phản hồi sai · không có phiên hết hạn bất thường.

Quan sát MQTT (Mosquitto cục bộ, `artifacts/iot/mqtt-observed-local-broker.txt`): `office/devices/LIGHT-E2E-01/control {"status":"OFF"}` — **Backend có phát lệnh**. Không có subscriber ESP32 nên không có phản hồi.

Hành vi Backend tái hiện thêm (ví dụ lệnh vẫn trả thành công khi MQTT mất kết nối) được ghi trong tài liệu riêng gửi Kiệt, không đưa vào repository.

## 4. Điều khiển thực tế

| Hạng mục | Trạng thái |
|---|---|
| Mobile → Backend → publish MQTT (Mosquitto cục bộ) | **PASS** (quan sát được message) |
| ESP32 thật nhận lệnh và bật/tắt LED | **NOT VERIFIED** (chưa có firmware/thiết bị) |
| Wokwi | **NOT VERIFIED** (chưa có sketch LED; Wokwi cloud không tới Broker `localhost`) |
| Phản hồi trạng thái từ ESP32 → Backend → Mobile | **BLOCKED** (Backend không có kênh; chờ Kiệt + Đức Tài) |
| **Điều khiển thực tế (đèn vật lý) = PASS?** | **KHÔNG.** Chưa được ghi PASS. Điều kiện: lệnh được thực hiện và trạng thái xác nhận từ ESP32 thật hoặc môi trường Wokwi đã thống nhất; báo cáo sẽ ghi rõ môi trường nào |

## 5. Android

| Hạng mục | Trạng thái |
|---|---|
| Chạy trên Development Build đã cài trên điện thoại | **NOT VERIFIED** (không truy cập được điện thoại trong phiên này) |
| Layout thật 360 dp / 412 dp trên máy | **NOT VERIFIED** (đã kiểm bằng viewport web 360×800 và 412×915) |
| SecureStore, DateTimePicker native, TalkBack | **NOT VERIFIED** |
Hướng dẫn kiểm thử trên điện thoại: [README.md](../../README.md) mục "Kiểm thử trên Development Build hiện có".

## 6. Screenshot (`artifacts/`, gitignore; cả 360×800 và 412×915)

- DEMO `artifacts/iot/{360x800,412x915}-`: `01-dashboard`, `01b-dashboard-bottom`, `02-room-detail-devices`, `03-pending`, `04-confirmed`, `05-offline`, `06-devices-screen`; kịch bản lỗi: `*-Backend-t-ch-i.png`, `*-g-i-l-nh-timeout.png`, `*-kh-ng-c-x-c-nh-n.png`, `*-ph-n-h-i-sai.png`, `*-thi-t-b-offline.png` (viewport 412).
- REAL `artifacts/real/`: `10-dashboard-devices-real`, `11-room-devices-real`, `12-command-unconfirmed-real`, `13-command-500-unknown-real` (412×915); `360x800-20…23` (360×800).

## 7. Cách chạy lại

```powershell
npm run check                       # lint + typecheck + 85 unit test
npm run export:web; npm run test:ui # DEMO, 37 pass + 15 skip
# REAL (cần Backend thử nghiệm có phòng "Phong thu A" gắn 3 đèn LIGHT + 1 AC):
$env:EXPO_PUBLIC_APP_MODE='real'; $env:EXPO_PUBLIC_API_BASE_URL='http://localhost:3000'; npm run export:web:real
$env:E2E_EMAIL='...'; $env:E2E_PASSWORD='...'; npm run test:real
$env:LIVE_API_URL='http://localhost:3000'; $env:LIVE_EMAIL='...'; $env:LIVE_PASSWORD='...'; npm run live:devices
```

Môi trường REAL của lần chạy này (Backend clone tạm + Docker Postgres/Mosquitto + dữ liệu thử nghiệm) **đã được xóa** sau khi kiểm thử; mật khẩu thử nghiệm không lưu trong source.
