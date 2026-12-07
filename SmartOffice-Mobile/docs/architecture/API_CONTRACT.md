# API_CONTRACT — Smart Office Backend 2.0

Phiên bản hợp đồng: `smart-office-api-2.0` (Mobile: [src/config/backendContract.js](../../src/config/backendContract.js)). Backend: bản clone cục bộ `smart-office-backend` (nền `de54948`, đã bổ sung). Swagger (có nút Authorize): `http://<host>:3000/api`.

Quy ước chung

- Gốc: `http://<host>:3000`. JSON UTF-8. Thời gian ISO-8601; Mobile gửi kèm offset `+07:00`, Backend lưu `timestamptz` và trả UTC (`...Z`).
- Xác thực: `Authorization: Bearer <access_token>`. Mặc định **mọi endpoint đều cần JWT**, trừ `POST /auth/login` và `POST /auth/register`.
- Phân quyền do Backend thực thi: vai trò đọc lại từ CSDL ở mỗi request (đổi vai trò/khóa tài khoản có hiệu lực ngay, không chờ token hết hạn).
- Lỗi: `{ "statusCode": 409, "message": "…tiếng Việt cho người dùng…" | ["…"], "error": { "code": "BOOKING_CONFLICT" } }`. Không lộ stack trace.

| Status | Ý nghĩa |
|---|---|
| 400 | Dữ liệu không hợp lệ (validation, thời gian sai, quá khứ, vượt sức chứa…) |
| 401 | Thiếu/sai/hết hạn token, tài khoản đã xóa hoặc bị khóa |
| 403 | Không đủ quyền (không phải ADMIN; Employee điều khiển thiết bị khi không có lịch; tài khoản bị khóa khi đăng nhập; tự đăng ký bị tắt) |
| 404 | Không tồn tại (hoặc là tài nguyên của người khác với Employee) |
| 409 | Xung đột nghiệp vụ (trùng lịch, trùng email/mã/tên, ràng buộc dữ liệu, bảo vệ quản trị viên cuối cùng) |
| 429 | Đăng nhập sai quá nhiều lần |
| 503 | Kênh MQTT không khả dụng khi gửi lệnh |

## Mã lỗi máy đọc được (`error.code`)

`BOOKING_CONFLICT`, `BOOKING_IN_PAST`, `BOOKING_TOO_LONG`, `BOOKING_NOT_ACTIVE`, `OVER_CAPACITY`, `EMAIL_TAKEN`, `SELF_LOCK`, `SELF_DEMOTE`, `SELF_DELETE`, `LAST_ADMIN`, `USER_HAS_BOOKINGS`, `ROOM_NAME_TAKEN`, `ROOM_IN_USE`, `DEVICE_CODE_TAKEN`, `DEVICE_NOT_ALLOWED`, `NOT_CONTROLLABLE`, `COMMAND_ID_REUSED`, `MQTT_UNAVAILABLE`, `ACCOUNT_LOCKED`, `TOO_MANY_ATTEMPTS`, `REGISTRATION_DISABLED`, `WRONG_PASSWORD`, và mã chung `UNAUTHORIZED/FORBIDDEN/NOT_FOUND/BAD_REQUEST/CONFLICT`.

## Auth

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/auth/login` | công khai | `{ email, password }` → `{ access_token, user:{ id, email, fullName, role, locked, createdAt } }`. Email không phân biệt hoa/thường. Sai → 401 (cùng thông điệp cho email lạ và sai mật khẩu); khóa → 403 `ACCOUNT_LOCKED`; quá 8 lần sai/15 phút/(email+IP) → 429. Token hết hạn theo `JWT_EXPIRES_IN` (mặc định 12h) |
| POST | `/auth/register` | công khai (mặc định **tắt**) | `{ email, password(≥8), fullName }` → luôn tạo `EMPLOYEE`; `ALLOW_SELF_REGISTRATION=false` → 403. Client không thể chọn vai trò |
| GET | `/auth/me` | đăng nhập | Hồ sơ của chính mình (Mobile dùng để kiểm tra phiên khi mở lại app) |
| PATCH | `/auth/me` | đăng nhập | `{ fullName }` — chỉ đổi tên, không đổi được vai trò/email |
| POST | `/auth/change-password` | đăng nhập | `{ currentPassword, newPassword(≥8) }` → `{ changed: true }`; sai mật khẩu hiện tại → 400 `WRONG_PASSWORD` |

## Users — chỉ ADMIN

Phản hồi: `{ id, email, fullName, role:'ADMIN'|'EMPLOYEE', locked, createdAt }` (không có băm mật khẩu, RFID hay trường nội bộ).

| Method | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/users` | Danh sách |
| GET | `/users/:id` | Chi tiết (404 nếu không có) |
| POST | `/users` | `{ email, password(8–72), fullName, role? }` → 201; trùng email → 409 `EMAIL_TAKEN` |
| PATCH | `/users/:id` | `{ email?, fullName?, role? }`; tự hạ quyền → 409 `SELF_DEMOTE`; hạ quyền ADMIN cuối cùng → 409 `LAST_ADMIN` |
| PATCH | `/users/:id/lock` | `{ locked:boolean }`; tự khóa → 409 `SELF_LOCK`; khóa ADMIN cuối cùng → `LAST_ADMIN`. Khóa có hiệu lực ngay (token cũ → 401) |
| DELETE | `/users/:id` | Tự xóa → `SELF_DELETE`; ADMIN cuối cùng → `LAST_ADMIN`; còn lịch đặt (kể cả đã hủy/qua) → 409 `USER_HAS_BOOKINGS` (nên khóa thay vì xóa) |

## Rooms

Phản hồi: `{ id, name, capacity, status:'AVAILABLE'|'BUSY' }`.

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/rooms`, `/rooms/:id` | đăng nhập | Danh sách đầy đủ (không phân trang) / chi tiết |
| POST | `/rooms` | ADMIN | `{ name(2–100), capacity(1–500), status? }`; trùng tên (không phân biệt hoa/thường) → 409 |
| PATCH | `/rooms/:id` | ADMIN | `{ name?, capacity?, status? }` |
| DELETE | `/rooms/:id` | ADMIN | Còn thiết bị hoặc còn lịch đặt (kể cả lịch cũ) → 409 `ROOM_IN_USE`; dữ liệu giữ nguyên |

## Devices

Phản hồi: `{ id, deviceCode, name, type:'LIGHT'|'AC'|'SENSOR'|'RFID_READER', roomId|null, desiredState, reportedState, online, lastSeenAt, updatedAt, status }`

- `desiredState`: lệnh gần nhất **đã phát thành công** tới broker. **Không phải** trạng thái thiết bị.
- `reportedState`: do **chính thiết bị** báo lại qua MQTT; `null` nếu chưa từng báo. Không bao giờ đổi chỉ vì đã gửi lệnh.
- `online`: `null` = chưa biết; `status` (tương thích client cũ) = `reportedState` hoặc `"UNKNOWN"`.

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/devices?roomId=` | đăng nhập | Danh sách (sắp theo id) |
| GET | `/devices/:id` | đăng nhập | Chi tiết |
| POST | `/devices` | ADMIN | `{ deviceCode(3–50, tự viết hoa), name, type, roomId? }`; trùng mã → 409; loại lạ → 400; phòng không có → 404 |
| PATCH | `/devices/:id` | ADMIN | `{ name?, type?, roomId? }` — `roomId:null` = bỏ gán khỏi phòng |
| DELETE | `/devices/:id` | ADMIN | Xóa thiết bị và lịch sử lệnh của nó |
| PATCH | `/devices/:id/control` | ADMIN, hoặc EMPLOYEE có lịch đặt **đang hiệu lực** của phòng chứa thiết bị | `{ status:'ON'|'OFF', commandId? }` → `{ command, device }`, `command.status = 'PENDING'`. Chỉ `LIGHT`/`AC` điều khiển được (`NOT_CONTROLLABLE`). Không có lịch → 403 `DEVICE_NOT_ALLOWED`. MQTT lỗi → **503** `MQTT_UNAVAILABLE` (lệnh `FAILED`, `desiredState` không đổi). `commandId` trùng → trả lại lệnh cũ, **không phát lại** (idempotent); dùng lại cho lệnh khác → 409 |
| GET | `/devices/:id/commands/:commandId` | người gửi lệnh hoặc ADMIN | `{ commandId, deviceId, desiredState, status, reportedState, error, requestedAt, respondedAt, expiresAt }` |

Vòng đời lệnh: `PENDING` → `CONFIRMED` (thiết bị báo đúng trạng thái, kèm `commandId`) | `FAILED` (thiết bị báo trạng thái khác lệnh, hoặc publish lỗi, hoặc bị lệnh mới thay thế) | `TIMEOUT` (quá `MQTT_COMMAND_TIMEOUT_MS`, mặc định 15 giây). Chi tiết MQTT: [IOT_MQTT_CONTRACT.md](IOT_MQTT_CONTRACT.md).

## Bookings

Phản hồi: `{ id, userId, userName, roomId, deskId, roomName, title, attendeeCount, startTime, endTime, status:'CONFIRMED'|'CANCELLED'|'COMPLETED', createdAt }`. Lịch `CONFIRMED` đã kết thúc hiển thị `COMPLETED` (suy ra từ thời gian).

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/bookings?userId=&roomId=` | ADMIN: tất cả; EMPLOYEE: **chỉ của mình** (tham số lọc bị bỏ qua) | Mới nhất trước |
| GET | `/bookings/me` | đăng nhập | Lịch của chính mình (kể cả ADMIN) |
| GET | `/bookings/:id` | chủ lịch hoặc ADMIN | Người khác → 404 |
| POST | `/bookings` | đăng nhập | `{ roomId \| deskId (đúng một), startTime, endTime, title?, attendeeCount?, userId? }`. **`userId` lấy từ JWT**; chỉ ADMIN mới đặt hộ được. 400: quá khứ (`BOOKING_IN_PAST`, dung sai 60 giây), kết thúc ≤ bắt đầu, >12 giờ, vượt sức chứa; 404: phòng/người dùng không có; **409 `BOOKING_CONFLICT`**: trùng khung giờ (lịch liền kề `[start,end)` được phép). Chống đua: ràng buộc `EXCLUDE` của PostgreSQL |
| PATCH | `/bookings/:id` | chủ lịch hoặc ADMIN | `{ startTime?, endTime?, title?, attendeeCount? }` — chỉ lịch đang hiệu lực; trùng → 409 |
| DELETE | `/bookings/:id` | chủ lịch hoặc ADMIN | Hủy mềm (`CANCELLED`, giữ lịch sử); lịch không còn hiệu lực → 409 `BOOKING_NOT_ACTIVE` |

**Mobile dùng các endpoint này như sau (Final Polish):** Admin tạo lịch hộ = `POST /bookings` kèm `userId`; Employee sửa/hủy = `PATCH`/`DELETE /bookings/:id` (người khác → 404, không lộ sự tồn tại); lịch đã hủy/đã kết thúc → 409 `BOOKING_NOT_ACTIVE`; vượt sức chứa → 400 `OVER_CAPACITY`.

## Phiên đăng nhập sau đổi mật khẩu và tài khoản bị khóa

- `POST /auth/change-password` **không thu hồi JWT đã cấp** (Backend không lưu danh sách token; JWT hết hạn sau 12 giờ). Mobile vì vậy tự xóa phiên cục bộ và yêu cầu đăng nhập lại bằng mật khẩu mới. Token cũ đã sao chép ở nơi khác vẫn dùng được đến khi hết hạn — giới hạn đã biết, cần refresh-token/danh sách thu hồi nếu muốn chặn hoàn toàn.
- Khóa tài khoản và đổi vai trò có hiệu lực **ngay** (Backend đọc lại người dùng từ DB ở mỗi request): khóa → request kế tiếp trả 401 `Phiên đăng nhập không còn hiệu lực.`; đăng nhập lại → 403 `ACCOUNT_LOCKED`.
- Kiểm tra kết nối của Mobile: `GET /` (không cần đăng nhập; 404 là bình thường, nghĩa là máy chủ đang chạy). Backend chưa có endpoint `/health`; thêm một endpoint công khai trả `{status}` sẽ cho phép phân biệt "Backend sống nhưng DB lỗi".

## Desks (ngoài phạm vi sản phẩm, giữ tương thích)

`GET /desks` (đăng nhập); `POST /desks`, `PATCH /desks/:id/status` chỉ ADMIN.

## Ma trận quyền tóm tắt

| Chức năng | EMPLOYEE | ADMIN |
|---|---|---|
| Xem phòng, thiết bị | có | có |
| Tạo/sửa/xóa phòng, thiết bị | không (403) | có |
| Quản lý người dùng | không (403) | có (có bảo vệ tự khóa/xóa, ADMIN cuối cùng) |
| Đặt phòng | có (cho chính mình) | có (kể cả đặt hộ) |
| Xem / sửa / hủy lịch | chỉ của mình | tất cả |
| Điều khiển đèn | chỉ phòng đang có lịch hiệu lực | tất cả |

## Mobile ánh xạ thế nào

[src/services/realAdapter.js](../../src/services/realAdapter.js) chuyển `startTime/endTime` → `startAt/endAt`, `role` → `admin|employee` (đối chiếu với claim JWT), `desiredState/reportedState/online` → `power/connectivity/powerSource`. Lệnh điều khiển: Mobile gửi `commandId`, rồi dò `GET …/commands/:commandId` tới khi `CONFIRMED/FAILED/TIMEOUT`; chỉ hiển thị "thiết bị đã xác nhận" khi `CONFIRMED`.


## Cập nhật 30/11/2026 — đa thiết bị và môi trường phòng

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST/PATCH | `/devices`, `/devices/:id` | ADMIN | `type` nhận thêm `FAN`, `PROJECTOR` (ngoài `LIGHT`, `AC`, `SENSOR`, `RFID_READER`) |
| PATCH | `/devices/:id/control` | như cũ (ADMIN; EMPLOYEE có lịch hiệu lực) | Thêm `temperature` (chỉ AC, số nguyên 16–30) và `speed` (chỉ FAN, `LOW`/`MEDIUM`/`HIGH`). Sai khoảng → 400; gửi cho loại không hỗ trợ → 400 `SETTING_NOT_SUPPORTED`. Thiếu → giữ cài đặt hiện tại (AC mặc định 26, FAN mặc định LOW) |
| GET | `/devices`, `/devices/:id` | đăng nhập | Thêm `desiredSettings`, `reportedSettings` (`{temperature}` / `{speed}`), `telemetry` (cảm biến: `{temperature, humidity, recordedAt}`) |
| GET | `/devices/:id/commands/:commandId` | như cũ | Thêm `desiredSettings`, `reportedSettings` |
| GET | `/environment` | đăng nhập | Giá trị mới nhất mỗi phòng có cảm biến: `[{ roomId, deviceId, deviceCode, temperature, humidity, recordedAt, stale }]` |
| GET | `/environment/rooms/:roomId?hours=1..168` | đăng nhập | `{ roomId, hours, bucketMinutes, latest, points:[{ at, temperature, humidity, samples }] }` — trung bình theo khoảng 5/15/60 phút; phòng không có → 404 |

Mã lỗi mới: `SETTING_NOT_SUPPORTED`. Migration: `002_device_settings.sql`, `003_sensor_readings.sql` (chỉ thêm; có `.down.sql`).

**Kiểm chứng 05/12/2026 với Wokwi:** `PATCH /devices/:id/control` cho 4 loại thiết bị → `CONFIRMED` (~0,35 s); GPIO lệch → `FAILED` ("Thiết bị báo trạng thái khác với lệnh."); Wokwi dừng → `TIMEOUT` (~15 s); `GET /environment` trả số DHT22 mới (33/43) và `stale: true` khi > 30 s không có số mới. Không đổi hợp đồng API trong đợt này. Ghi chú: `GET /` (không token) được app dùng làm phép thử kết nối Backend.

**Bổ sung 05/12/2026 (không phá tương thích):** mọi `DeviceView` có thêm `connectivity: "ONLINE" | "OFFLINE" | "UNKNOWN"` — kết nối đã kiểm chứng tại thời điểm đọc (quy tắc: `docs/architecture/IOT_MQTT_CONTRACT.md`). `online` nay **suy ra** từ `connectivity` (true/false/null); trước đây là cờ lưu mãi trong DB nên có thể "Online" từ nhiều ngày trước. `reportedState`/`status` giữ nguyên nghĩa "bật/tắt do thiết bị báo cuối". Biến môi trường mới: `DEVICE_PRESENCE_TTL_MS` (mặc định 150000). Không đổi schema DB.
