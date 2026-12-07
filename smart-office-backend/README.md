# Smart Office Backend

NestJS + TypeORM + PostgreSQL + MQTT. Quản lý phòng họp, lịch đặt, tài khoản và thiết bị IoT (đèn) với phân quyền **ADMIN / EMPLOYEE** thực thi tại Backend.

> Bản này là bản clone cục bộ đã bổ sung phân quyền, quản trị đầy đủ, xác nhận lệnh thiết bị qua MQTT và migration an toàn (nền commit `de54948`). Chưa push lên repository của Kiệt. Chi tiết thay đổi: `../SmartOffice-Mobile/docs/implementation/BACKEND_CHANGE_REPORT.md`, hợp đồng API: `../SmartOffice-Mobile/docs/architecture/API_CONTRACT.md`, MQTT: `../SmartOffice-Mobile/docs/architecture/IOT_MQTT_CONTRACT.md`, migration: `../SmartOffice-Mobile/docs/implementation/DATABASE_MIGRATION_REPORT.md` (các tệp này nằm cùng thư mục với dự án Mobile `SmartOffice-Mobile`).

## Chạy

```bash
npm install --legacy-peer-deps   # typescript/@nestjs/swagger có xung đột peer đã biết
cp .env.example .env             # điền DB_PASSWORD và JWT_SECRET (≥ 32 ký tự ngẫu nhiên)
DB_PASSWORD=<mat-khau> docker compose up -d   # PostgreSQL + Mosquitto, chỉ mở trên 127.0.0.1
npm run build
npm start                        # tự chạy migration chưa áp dụng, rồi lắng nghe cổng 3000
```

- Swagger (có nút Authorize): `http://localhost:3000/api`.
- Thiếu `JWT_SECRET`/`DB_PASSWORD` hoặc secret yếu → Backend **không khởi động**.
- Quản trị viên đầu tiên (CSDL chưa có ADMIN): đặt `BOOTSTRAP_ADMIN_EMAIL` và `BOOTSTRAP_ADMIN_PASSWORD` trong `.env`. Không bao giờ ghi đè tài khoản hiện có. Đăng ký công khai mặc định tắt (`ALLOW_SELF_REGISTRATION=false`) và luôn tạo EMPLOYEE.

## CSDL và migration

- `synchronize` mặc định **tắt**; schema đổi bằng `migrations/*.sql` (mỗi file một transaction, có `*.down.sql` để rollback).
- **Luôn `pg_dump` trước khi nâng cấp CSDL có dữ liệu.** `npm run migrate` chạy tay; `npm run snapshot -- <file.json>` chụp dấu vân tay dữ liệu, `node scripts/snapshot.js --compare a.json b.json` so sánh trước/sau.
- CSDL trống: đặt `DB_SYNCHRONIZE=true` cho lần khởi động đầu rồi tắt lại (xem `../SmartOffice-Mobile/docs/implementation/DATABASE_MIGRATION_REPORT.md`).

## Phân quyền (tóm tắt)

| | EMPLOYEE | ADMIN |
|---|---|---|
| Xem phòng, thiết bị | ✔ | ✔ |
| Quản lý phòng, thiết bị, người dùng | ✘ (403) | ✔ |
| Đặt phòng | ✔ (cho mình) | ✔ (kể cả đặt hộ) |
| Xem/sửa/hủy lịch | chỉ của mình | tất cả |
| Điều khiển đèn | chỉ phòng đang có lịch hiệu lực | tất cả |

Mặc định mọi endpoint cần JWT; vai trò đọc lại từ CSDL mỗi request (khóa/đổi vai trò có hiệu lực ngay).

## IoT / MQTT

Lệnh bật/tắt đi qua `PATCH /devices/:id/control` → publish `…/devices/{code}/control` → thiết bị báo `…/state` kèm `commandId`. Lệnh có trạng thái `PENDING → CONFIRMED | FAILED | TIMEOUT`; `reported_state` chỉ đổi khi thiết bị báo lại. Hợp đồng MQTT là **đề xuất chưa được phần cứng xác nhận**; kiểm thử dùng thiết bị mô phỏng, không phải ESP32 thật.

## Kiểm thử

```bash
npm test    # build + 104 test (81 tích hợp + 23 Workup; tạo CSDL tạm riêng, không đụng smart_office_db); cần Postgres và Mosquitto đang chạy
```

Bao gồm: xác thực, phân quyền, CRUD từng module, đặt phòng (trùng, đồng thời, quá khứ), điều khiển + xác nhận MQTT (mô phỏng), timeout, broker offline, migration trên schema cũ + rollback.

## Workup SDK (`src/workup/`)

Thư viện Workup của Lê Nho Tuấn (bàn giao 06/12/2026), chỉnh tối thiểu để chạy trong Backend này. Đánh giá đầy đủ, các sửa đổi và giới hạn: `../SmartOffice-Wokwi/docs/reports/WORKUP_SDK_READINESS.md` mục 5. Bản gốc chưa sửa: `../handoff/Workup-NhoTuan/`.

| Module | Dùng ở đâu trong Backend |
|---|---|
| `WorkupMqttClient` + `loadWorkupConfig` | `MqttService` tạo **một** kết nối mqtt.js rồi cho SDK mượn (`new WorkupMqttClient(config, sharedClient)`); cấu hình lấy từ `MQTT_URL`, `MQTT_USERNAME/PASSWORD`, `MQTT_TOPIC_PREFIX` (không có biến `WORKUP_*` riêng) |
| `IoTConnector.controlDevice` | `MqttService.publishControl` ← `DevicesService` (mọi lệnh `PATCH /devices/:id/control`, RFID). Bọc thêm: phải đang kết nối, broker PUBACK ≤ 5 s, lỗi → 503 |
| `IoTConnector.subscribeTelemetry` / `subscribeRfid` | `DevicesService.onModuleInit` qua `mqtt.withWorkup(...)`: telemetry `{prefix}/devices/{code}/telemetry` → `EnvironmentService`; quét thẻ → `handleRfidScan` |
| `BookingEngine` | `BookingsService.create` (store TypeORM `workupStore()`), `findActiveBookingForUser` |
| `hasRole` | `RolesGuard`, quyền điều khiển thiết bị |
| `WorkspaceManager`, `summarizeActivity`, `checkIn/checkOut` | Chưa dùng (cần phê duyệt schema/API/nghiệp vụ) |

Dùng SDK trong code Backend:

```ts
import { BookingEngine, hasRole, IoTConnector } from '../workup';

// Gửi lệnh tới thiết bị (luôn qua MqttService để có kiểm tra kết nối + PUBACK):
await this.mqtt.publishControl('LIGHT-WOKWI-01', { status: 'ON', desiredState: 'ON', commandId, issuedAt });

// Nhận thêm loại tin từ thiết bị trên cùng kết nối:
this.mqtt.withWorkup((iot: IoTConnector) => iot.subscribeTelemetry((msg, topic) => { /* msg.deviceCode lấy từ chủ đề */ }));

// Kiểm tra vai trò:
if (hasRole({ id: user.userId, role: user.role }, 'ADMIN')) { /* ... */ }
```

Dùng SDK độc lập (ví dụ gateway Node.js, ngoài Backend): `const client = new WorkupMqttClient(loadWorkupConfig()); await client.connect(); const iot = new IoTConnector(client);` với biến `WORKUP_MQTT_URL`, `WORKUP_MQTT_USERNAME`, `WORKUP_MQTT_PASSWORD`, `WORKUP_TOPIC_PREFIX` (tài khoản MQTT phải có ACL phù hợp).

Quy tắc khi mở rộng: không tạo kết nối MQTT thứ hai; không publish thẳng bằng client mqtt.js (bỏ qua bảo vệ PUBACK); không lấy mã thiết bị từ payload khi chủ đề đã có mã; không thay thế ràng buộc `EXCLUDE` bằng kiểm tra trong SDK. Test: `test/workup.unit.test.js`, `test/workup.integration.test.js`.

## Biến môi trường

Xem `.env.example` (tất cả đều có chú thích).
