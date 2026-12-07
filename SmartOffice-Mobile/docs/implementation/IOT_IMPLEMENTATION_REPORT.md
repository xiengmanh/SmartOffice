# Báo cáo triển khai: quản lý và điều khiển thiết bị IoT (đèn)

Ngày: 27/11/2026 · Owner: Mạnh · Chỉ thay đổi JavaScript; **không** thêm native dependency, không đổi cấu hình Android/EAS → dùng lại được Development Build hiện có.

## 1. Kiến trúc đã đối chiếu

Kiến trúc dự kiến *Mobile → Backend/Workup → MQTT Broker → ESP32 → phản hồi → Mobile* chỉ đúng một phần ở source thật (Backend commit `de54948`):

```text
Mobile ──PATCH /devices/:id/control {status}──▶ Backend ──(1) ghi DB──▶ Postgres
                                                  └─(2) publish MQTT office/devices/{deviceCode}/control──▶ Broker ──▶ ESP32 (chưa kiểm chứng)
Mobile ◀──────────── 200 + status mới (chính là giá trị vừa ghi) ──── Backend
ESP32 ──office/+/telemetry──▶ Broker ──▶ Backend: chỉ ghi log, KHÔNG lưu, KHÔNG báo lại Mobile   ← thiếu kênh xác nhận
```

Workup SDK: không thấy tích hợp trong Backend và không có thông tin giao diện → **chưa dùng**. Mobile không nói chuyện MQTT trực tiếp.

## 2. Mô hình trạng thái (tách bạch ba thứ)

| Khái niệm | Giá trị | Nguồn |
|---|---|---|
| `power` | `on` / `off` / `unknown` | Cột `status` (`ON`/`OFF`); giá trị lạ → `unknown` |
| `powerSource` | `device` (thiết bị tự báo) / `backend` (chỉ là lệnh gần nhất Backend ghi) | DEMO = `device`; REAL = `backend` |
| `connectivity` | `online` / `offline` / `unknown` | `ONLINE`/`OFFLINE` trong cùng cột `status`; ngoài ra `unknown` |
| Lệnh | `sending → waiting → confirmed \| sent_unconfirmed \| offline \| rejected \| unknown \| invalid \| mismatch \| no_network \| busy \| failed` | `deviceService` + `classifyError` |

Giao diện chỉ hiện **"Đang bật/Đang tắt"** khi `powerSource = device`. Với Backend thật, hiện **"Lệnh gần nhất: bật · chưa xác nhận"** (màu thông tin, không phải xanh thành công). Chỉ `confirmed` mới dùng màu/chữ thành công; `sent_unconfirmed` là cảnh báo vàng.

## 3. Luồng lệnh

1. Người dùng bấm. Nút bị khóa ngay bằng khóa đồng bộ (`useRef`) → bấm đúp không tới được service. Service giữ khóa thứ hai theo thiết bị (`DUPLICATE_COMMAND`) cho trường hợp rời màn hình rồi quay lại.
2. Kiểm tra trước: mạng điện thoại tắt/`scenario=offline` → `no_network` (lệnh **chưa** gửi); thiết bị đã biết `offline` → `DEVICE_OFFLINE`, **không** gửi request.
3. `sending`: gọi adapter. DEMO/REAL khác nhau ở đây:
   - **DEMO**: có kênh xác nhận mô phỏng → `waiting` → nhận báo cáo `{commandId, deviceId, state, online, timestamp}`. `validateReport` từ chối: sai kiểu, `state` không phải ON/OFF, thiếu `online`, sai `commandId`/`deviceId`, `timestamp` sai hoặc lệch quá 30 giây → `invalid`. Báo `online=false` → `offline`; `state` khác lệnh → `mismatch`. Chỉ khi khớp mới `confirmed`.
   - **REAL**: `ack=false` nên dừng ở `sent_unconfirmed` — "Backend đã ghi nhận và phát lệnh; chưa có phản hồi từ ESP32".
4. Timeout/mất mạng/HTTP 5xx lúc gửi hoặc chờ ack → `unknown`: **không tự retry**, ẩn nút bật/tắt, chỉ còn **"Làm mới trạng thái"**; nút này tải lại danh sách và chỉ gỡ khóa khi tải thành công.
5. 400/403/404/422 → `rejected`; 200 nhưng thân rỗng/status không khớp lệnh → `invalid` (không bao giờ thành "thành công giả").
6. Sau lệnh được nhận, danh sách được làm mới **im lặng** (giữ dữ liệu cũ, không nhấp nháy), trạng thái hiển thị lấy từ nguồn dữ liệu chứ không từ thao tác bấm.

## 4. Giao diện

- **Chi tiết phòng**: khu vực "Thiết bị trong phòng" (sau thẻ thông tin phòng). Mỗi đèn: tên, loại + mã, biểu tượng, pill bật/tắt, pill kết nối, "Cập nhật gần nhất" (hoặc "Backend chưa cung cấp"), thông báo kết quả lệnh (InlineAlert, `aria-live`), nút điều khiển. Tải riêng với thông tin phòng: lỗi thiết bị không làm hỏng phòng/đặt phòng.
- **Màn hình Thiết bị** (root stack, mở từ Dashboard "Quản lý" hoặc lối tắt "Đèn"): đèn nhóm theo phòng, chạm tên phòng để sang chi tiết.
- **Dashboard** (giữ phong cách Navy–Teal): KPI phòng như cũ; thẻ **Thiết bị IoT** (tổng thiết bị, đèn bật, offline) + lối tắt tới từng phòng có đèn; thao tác nhanh thêm "Đèn". REAL: "Offline = Chưa có dữ liệu" (Backend không có heartbeat) và nhãn "Đèn: lệnh bật". Không có số IoT giả ở REAL.
- Nút là **nút hành động** ("Bật đèn"/"Gửi lệnh bật"), không phải công tắc, để không ngụ ý trạng thái. Đã kiểm tra bố cục 360×800 và 412×915, không tràn ngang.
- Chỉ **đèn (LIGHT)** hiển thị và điều khiển; AC, đầu đọc thẻ, cảm biến… bị lọc (nhóm chưa xác nhận phạm vi).

## 5. DEMO MODE

4 đèn mẫu (Aurora 2, Nexus 1 offline, Focus 1), mọi thẻ có nhãn **DEMO**; ModeBanner vẫn hiển thị DEMO. Hồ sơ → Công cụ kiểm thử có thêm 5 tình huống: *Đèn: thiết bị offline*, *Backend từ chối*, *gửi lệnh timeout*, *không có xác nhận*, *phản hồi sai* (cộng thiết bị Nexus vốn offline). Trạng thái mock lưu trong bộ nhớ, reset khi đăng xuất.

## 6. REAL MODE

- `src/config/backendContract.js`: `paths.devices='/devices'`, `paths.deviceControl='/devices/:id/control'`, `capabilities.deviceList=true`, `deviceControl=true`, `deviceAck=false`. Đặt `deviceControl=false` (hoặc xóa path) để khóa điều khiển → giao diện hiện "Chưa khả dụng", **không** gọi mạng và **không** dùng dữ liệu mock.
- `realAdapter.js`: `devices()` (sắp theo `id` vì Backend đổi thứ tự), `sendDeviceCommand()` (PATCH `{status:'ON'|'OFF'}`; không gửi `commandId` vì Backend không có trường đó; không retry), `deviceSupport()`.
- `apiClient.js`: PATCH/POST không nhận được phản hồi → "Chưa xác định yêu cầu đã được xử lý" (trước đây chỉ POST).
- Contract thiết bị `confirmed` dựa trên **đọc source + chạy thật**, chưa có văn bản của Kiệt (như các API khác).

## 7. File

Mới: `src/devices/{deviceModel,commandOutcome,deviceView}.js`, `src/services/deviceService.js`, `src/hooks/useDeviceControl.js`, `src/components/{DeviceCard,DeviceSection}.js`, `src/screens/DevicesScreen.js`, `tests/devices.test.js`, `tests/ui/devices.spec.js`, `tests/real/real-360.spec.js`, `scripts/live-device-check.cjs`.
Sửa: `appConfig.js` (cờ), `backendContract.js`, `realAdapter.js`, `mockAdapter.js`, `apiClient.js`, `ServicesProvider.js`, `AppNavigator.js`, `DashboardScreen.js`, `RoomDetailScreen.js`, `ProfileScreen.js`, `useResource.js` (thêm `refresh` im lặng), tests cũ liên quan NFC/contract.

## 8. Giới hạn đã biết

- REAL không thể xác nhận thiết bị thực thi: cần Kiệt (lưu/đẩy phản hồi) và Đức Tài (ESP32 phát state). Đây là chặn của nhóm, không phải của Mobile.
- Mobile **thấy** `OFFLINE` chỉ khi ai đó ghi `status=OFFLINE` vào DB; chưa có heartbeat nên không được coi là dữ liệu kết nối đã xác nhận (KPI offline ở REAL = "Chưa có dữ liệu").
- Backend ghi DB kể cả khi MQTT mất kết nối; Mobile không phân biệt được trường hợp này với phát lệnh thành công — vì vậy mới luôn nói "chưa xác nhận".
- Chưa kiểm thử trên điện thoại Android và chưa có ESP32/Wokwi (xem [IOT_TEST_REPORT.md](../testing/IOT_TEST_REPORT.md)).
- Máy mất mạng sau khi lệnh PATCH đã tới Backend: người dùng thấy "chưa xác định" và phải làm mới; đúng bản chất nhưng thêm một bước.
