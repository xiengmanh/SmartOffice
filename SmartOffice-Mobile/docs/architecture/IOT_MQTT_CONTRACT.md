# IOT_MQTT_CONTRACT — Hợp đồng MQTT Backend ↔ thiết bị

> **Trạng thái: ĐỀ XUẤT do Backend cục bộ cài đặt. CHƯA được Đức Tài (ESP32/Hardware), Lê Nho Tuấn (Workup SDK) hay Đoàn Tuấn (DevOps) xác nhận.** Không có firmware ESP32 hay Workup SDK nào được dùng để kiểm thử; mọi kiểm thử MQTT trong tài liệu này dùng **thiết bị mô phỏng bằng MQTT client** (`smart-office-env/simulate-esp32.cjs` và test tự động). Mô phỏng chỉ chứng minh Backend xử lý đúng giao thức này, **không chứng minh tương thích firmware thật**.

Tiền tố chủ đề: `MQTT_TOPIC_PREFIX` (mặc định `office`). Broker: `MQTT_URL` (mặc định `mqtt://127.0.0.1:1883`, có thể kèm `MQTT_USERNAME/PASSWORD`). Mọi publish/subscribe dùng QoS 1.

## Giữ tương thích với Backend gốc

Backend gốc (`de54948`) publish `office/devices/{deviceCode}/control` với `{"status":"ON"}` và chỉ log `office/+/telemetry`, xử lý `office/rfid/scan`. Phiên bản này **giữ nguyên chủ đề và trường `status`**, chỉ thêm trường; thiết bị cũ chỉ đọc `status` vẫn hoạt động (nhưng không có phản hồi nên lệnh sẽ `TIMEOUT`).

## Backend → thiết bị: lệnh

- Chủ đề: `{prefix}/devices/{deviceCode}/control`
- Payload: `{ "status": "ON"|"OFF", "desiredState": "ON"|"OFF", "commandId": "<id>", "issuedAt": "<ISO-8601>", "sentAt": "<ISO-8601>" }` (`temperature` cho AC, `speed` cho FAN). Từ 06/12/2026 lệnh được phát qua **Workup SDK** (`IoTConnector.controlDevice`), SDK tự thêm `sentAt`; thiết bị bỏ qua khóa không dùng.
- Backend chỉ coi lệnh là **đã phát** khi broker xác nhận PUBACK trong 5 giây. Không phát được → HTTP 503, lệnh `FAILED`, `desired_state` không đổi.

## Thiết bị → Backend: trạng thái (xác nhận lệnh)

- Chủ đề: `{prefix}/devices/{deviceCode}/state`
- Payload: `{ "state": "ON"|"OFF", "commandId": "<id nhận được>", "online": true, "timestamp": "<ISO-8601>" }`
- Có `commandId` khớp lệnh `PENDING` của thiết bị: `state == desiredState` → `CONFIRMED`; khác → `FAILED` ("thiết bị báo trạng thái khác với lệnh").
- Không có `commandId` (thiết bị tự đổi trạng thái, ví dụ bấm công tắc): chỉ cập nhật `reported_state`, `online`, `last_seen_at`.
- Luôn cập nhật `reported_state`/`last_seen_at` khi nhận tin hợp lệ. Tin sai định dạng, `state` lạ, `deviceCode` lạ bị **bỏ qua và ghi log**, không đổi dữ liệu.
- Phản hồi đến sau khi lệnh đã `TIMEOUT`/`FAILED` chỉ cập nhật trạng thái thiết bị; **không hồi sinh** lệnh.

## Thiết bị → Backend: availability

- Chủ đề: `{prefix}/devices/{deviceCode}/availability`
- Payload: `online` | `offline` (chuỗi) hoặc `{ "online": true|false }`. Khuyến nghị cấu hình Last Will của thiết bị là `offline` (retained).

## Chủ đề cũ (giữ)

| Chủ đề | Xử lý |
|---|---|
| `{prefix}/+/telemetry` | Chỉ ghi log (chưa có định dạng chốt) |
| `{prefix}/rfid/scan` | `{ "rfidCardId", "roomId"? }` → nếu thẻ thuộc người dùng đang có lịch hiệu lực của phòng, tạo lệnh `ON` cho các thiết bị điều khiển được của phòng, **qua cùng cơ chế lệnh/xác nhận**. Tắt bằng `RFID_AUTOMATION_ENABLED=false`. NFC không thuộc phạm vi; luồng RFID chỉ giữ để không phá hành vi cũ |

## Máy trạng thái lệnh

```
PENDING --state(commandId khớp, đúng lệnh)--> CONFIRMED
PENDING --state(commandId khớp, sai lệnh)---> FAILED
PENDING --lệnh mới cho cùng thiết bị--------> FAILED ("bị thay thế")
PENDING --quá MQTT_COMMAND_TIMEOUT_MS-------> TIMEOUT  (quét nền mỗi MQTT_SWEEP_INTERVAL_MS)
(tạo lệnh) --publish lỗi--------------------> FAILED (error=MQTT_UNAVAILABLE) + HTTP 503
```

Trường thiết bị: `desired_state` (lệnh gần nhất đã phát), `reported_state` (do thiết bị báo), `online`, `last_seen_at`. Bảng `device_commands` lưu mọi lệnh (id = `commandId`, người gửi, trạng thái, thời điểm).

## Điều cần Đức Tài / Lê Nho Tuấn / Đoàn Tuấn xác nhận

1. Chủ đề và payload ở trên có dùng được cho firmware ESP32 không, hay cần đổi sang `smartoffice/v1/devices/{deviceId}/…` của dự thảo Lab 1? Backend chỉ cần đổi `MQTT_TOPIC_PREFIX` và hằng chủ đề trong `devices.service.ts`.
2. ESP32 có phát lại `commandId` trong `state` không (bắt buộc để xác nhận từng lệnh)? Nếu chỉ phát `state` không kèm `commandId`, Backend sẽ cập nhật `reported_state` nhưng lệnh vẫn `TIMEOUT`; khi đó cần quy tắc thay thế (ví dụ so khớp `state == desired` trong cửa sổ thời gian).
3. Availability/LWT và ngưỡng heartbeat để coi là offline.
4. Workup SDK: **đã trả lời 06/12/2026** — SDK là thư viện Node.js chạy trong Backend, trên chính kết nối MQTT của Backend (lệnh, telemetry, RFID); Mobile **không** kết nối MQTT hay SDK trực tiếp. Chi tiết: `SmartOffice-Wokwi/docs/reports/WORKUP_SDK_READINESS.md` mục 5.
5. Broker dùng chung: host, TLS, tài khoản quyền tối thiểu. Hiện chỉ lắng nghe `127.0.0.1`.
6. Bằng chứng cần để ghi "điều khiển thật PASS": video/ảnh LED + log broker + hàng `device_commands` `CONFIRMED` từ thiết bị thật.

## Kiểm thử bằng mô phỏng (cách chạy)

- Tự động: `npm test` trong `smart-office-backend` (thiết bị mô phỏng chế độ `ack`/`silent`/`wrong`, broker offline).
- Thủ công: `smart-office-env\start-system.ps1 -Simulator` (hoặc `node simulate-esp32.cjs`; `SIM_MODE=silent|wrong` để thử TIMEOUT/FAILED). Tắt mô phỏng thì lệnh sẽ `TIMEOUT` và Mobile báo "thiết bị chưa phản hồi".


## Cập nhật 30/11/2026 — đa thiết bị, cài đặt và cảm biến (đã chạy với ESP32 mô phỏng trên Wokwi)

> Đã kiểm thử với **firmware ESP32 chạy trong Wokwi** (`D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Wokwi`), không chỉ mô phỏng MQTT. Vẫn **chưa** thử trên ESP32 vật lý và vẫn chờ Đức Tài/Lê Nho Tuấn/Đoàn Tuấn xác nhận.

**Loại thiết bị điều khiển:** `LIGHT`, `AC`, `FAN`, `PROJECTOR` (giữ tên `AC` sẵn có). `SENSOR` không nhận lệnh.

**Lệnh** `{prefix}/devices/{deviceCode}/control` thêm trường theo loại:
- AC: `"temperature"` số nguyên 16–30 (°C, mặc định 26, luôn gửi kèm).
- FAN: `"speed"` `LOW` | `MEDIUM` | `HIGH` (mặc định LOW, luôn gửi kèm).
- LIGHT/PROJECTOR: không có cài đặt.

**Trạng thái** `…/state` báo lại cài đặt đang áp dụng: `{"state":"ON","commandId":"…","online":true,"temperature":24}` / `"speed":"HIGH"`.
Lệnh `CONFIRMED` khi `state` **và mọi cài đặt** trong lệnh khớp; sai cài đặt → `FAILED` ("Thiết bị báo cài đặt khác với lệnh"); không báo cài đặt → `FAILED` ("Thiết bị không báo lại cài đặt của lệnh").

**Cảm biến** `{prefix}/devices/{deviceCode}/telemetry`: `{"temperature":28.5,"humidity":62,"timestamp":"…"}`, thiết bị phải là `SENSOR` có `roomId`; nhiệt độ −40…80°C, độ ẩm 0…100% (khoảng đo DHT22), ngoài khoảng/sai kiểu → bỏ qua và ghi log. Firmware gửi mỗi 5 giây; đọc lỗi thì **không gửi**.
Lưu trữ: giá trị mới nhất ghi đè (`devices.last_telemetry`); lịch sử `sensor_readings` tối đa 1 dòng/phút/cảm biến (`ENV_HISTORY_INTERVAL_MS`), xóa sau 7 ngày (`ENV_RETENTION_DAYS`); quá 30 giây không có số mới → `stale` (`ENV_STALE_MS`). Backend **không** giả lập/nội suy số liệu.

**Availability**: firmware mở **một kết nối MQTT cho mỗi thiết bị** (clientId `esp32-{deviceCode}`) để Last Will `offline` (retained) đúng từng thiết bị; heartbeat `online` mỗi 30 giây.

**Xác thực/ACL (Mosquitto cục bộ, `smart-office-env/mqtt/`):** `allow_anonymous false`. Tài khoản: `backend` (readwrite `office/#`), `esp32-wokwi-01` (chỉ read control + write state/availability của 4 thiết bị Wokwi, write telemetry/availability của `SENSOR-WOKWI-01`), `simulator` (mô phỏng cũ, **deny** mọi chủ đề `*-WOKWI-01`), `tester` (`test/#` cho `npm test`), `monitor` (chỉ đọc). Broker chỉ mở `127.0.0.1`; ESP32 Wokwi tới qua gateway của Wokwi for VS Code (`host.wokwi.internal`).

**Kết nối thiết bị đã kiểm chứng (05/12/2026, bản sửa lỗi "Online" cũ):**
| Kết nối (`connectivity` trong API) | Điều kiện (Backend tính tại thời điểm đọc, không đổi dữ liệu) |
|---|---|
| `ONLINE` | Backend đang kết nối broker **và** có bằng chứng trực tiếp (heartbeat/availability `online`, tin `state`, telemetry) nhận được **trong phiên broker hiện tại** và chưa quá `DEVICE_PRESENCE_TTL_MS` (mặc định 150 s) |
| `OFFLINE` | Thiết bị hoặc Last Will đã báo `offline` (kể cả tin retained) |
| `UNKNOWN` | Không có/hết hạn bằng chứng, bằng chứng thuộc phiên broker trước, hoặc **Backend đang mất kết nối broker** |

- Tin **retained** (broker phát lại khi Backend đăng ký) chỉ là giá trị đã lưu: `state` retained cập nhật bật/tắt báo cuối nhưng **không** làm thiết bị ONLINE và **không** xác nhận lệnh; `availability: online` retained không làm mới `lastSeenAt`; `availability: offline` retained → OFFLINE.
- Bật/tắt báo cuối (`reportedState`) **không bao giờ** bị ghi đè khi kết nối đổi sang UNKNOWN/OFFLINE. App/mô hình 3D chỉ nói "Đang bật/tắt" khi ONLINE; ngược lại hiển thị "Báo cuối: bật/tắt" + "Chưa rõ kết nối"/"Offline", không hiệu ứng 3D.
- Thiết bị phải gửi heartbeat `online` ≤ 30 s (firmware Wokwi đã có; mô phỏng MQTT cũ đã thêm). Thiết bị không heartbeat sẽ về UNKNOWN sau 150 s dù vẫn trả lời lệnh (mỗi tin `state` lại làm nó ONLINE).
- Backend cập nhật từng cột (không ghi cả bản ghi) để các tin `state`/`availability`/`telemetry` tới đồng thời không ghi đè nhau.

**Cập nhật 05/12/2026 (đã kiểm chứng trên Wokwi):** keepalive MQTT của firmware **60 giây** (trước: 15 s) để Wokwi chạy chậm hơn thời gian thực không bị broker ngắt nhầm. Hệ quả: nếu thiết bị treo mà socket không đóng, broker phát hiện và phát Last Will `offline` trong ≤ 90 giây; nếu socket đóng (mất mạng, reset) thì Last Will được gửi ngay. Telemetry DHT22 vẫn 5 giây/lần; Backend đánh dấu `stale` sau 30 giây, độc lập với keepalive. ESP32 vật lý: xem `SmartOffice-Wokwi/docs/guides/ESP32_PHYSICAL_GUIDE.md` (broker chỉ mở trong LAN riêng, giữ xác thực + ACL, mỗi bo mạch một tài khoản).
