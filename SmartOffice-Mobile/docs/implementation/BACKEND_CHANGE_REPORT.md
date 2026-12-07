# BACKEND_CHANGE_REPORT — Thay đổi Backend (bản clone cục bộ)

Phạm vi: chỉ sửa **bản clone cục bộ** `D:\Study\LTDD2\Code\SmartOffice\smart-office-backend` (nền `de54948`, branch `main`). **Không** sửa repository từ xa của Kiệt, **không** `git add/commit/push`, không đổi branch/remote/author. Mọi thay đổi đang ở dạng chưa stage trong working tree; người dùng tự thực hiện Git.

## 1. Lỗi bảo mật đã khắc phục (đối chiếu `private-handoff/BACKEND_ISSUES_FOR_KIET.md` và `ADMIN_BACKEND_SECURITY_FINDINGS.md`)

| # trong báo cáo cũ | Lỗi gốc | Cách khắc phục | Kiểm chứng |
|---|---|---|---|
| P0-1 | `GET/POST /bookings` không cần đăng nhập | `JwtAuthGuard` **toàn cục** (mặc định từ chối), chỉ `@Public()` cho login/register | test "mọi endpoint bảo vệ trả 401" |
| P0-2 | `userId` do client gửi, giả mạo được | `userId` lấy từ JWT; chỉ ADMIN được đặt hộ | test "bỏ qua userId giả mạo" |
| P0-3 | `POST /users` không token, nhận `role`/`passwordHash` tùy ý → tạo ADMIN | Endpoint chỉ ADMIN, nhận `password` (băm bcrypt phía server), `role` là enum; `register` công khai luôn tạo EMPLOYEE và mặc định tắt | test "Employee không gọi được API quản trị", "tự đăng ký bị tắt" |
| P0-4 | `GET /users` trả `passwordHash` | DTO phản hồi an toàn; `password_hash` và `rfid_card_id` là cột `select:false` | test "danh sách không chứa passwordHash/rfid" |
| P0-5 | Đăng nhập chấp nhận mật khẩu văn bản thường | Chỉ chấp nhận băm bcrypt hợp lệ (`$2a/$2b/$2y`) | test "mật khẩu lưu dạng văn bản thường KHÔNG đăng nhập được" |
| P0-6 | `POST /rooms`, `PATCH /desks/:id/status` không token (decorator đặt sai chỗ) | Guard toàn cục + `@Roles(ADMIN)` cho mọi thao tác ghi | test phân quyền |
| P0-7 | Bí mật trong mã nguồn (JWT `SMART_OFFICE_SECRET_KEY_2026`, DB `password123`), Postgres mở `0.0.0.0` | Mọi cấu hình qua biến môi trường (`src/config/env.ts`); **thiếu/yếu `JWT_SECRET` (<32 ký tự hoặc giá trị cũ) → Backend không khởi động**; `docker-compose.yml` bind `127.0.0.1`, mật khẩu từ `${DB_PASSWORD}`; `.env.example` placeholder | khởi động Backend; đọc `.env.example` |
| P0-8 | `synchronize: true` | Mặc định `false`; schema đổi bằng `migrations/*.sql` | migration test |
| 9.2 | `PATCH control` ghi DB rồi publish; MQTT hỏng vẫn trả 200 | Publish có xác nhận PUBACK; lỗi → HTTP 503, lệnh `FAILED`, `desired_state` không đổi | test broker offline |
| 9.4 | Không validate `status`; id lạ → 200 rỗng; thiếu body → 500 | DTO `ON|OFF`, 404, 400 | test validation lệnh |
| 9.5 | Mọi user điều khiển mọi thiết bị, tạo thiết bị | ADMIN tất cả; EMPLOYEE chỉ phòng đang có lịch hiệu lực; tạo/sửa/xóa thiết bị chỉ ADMIN | test điều khiển |
| 9.6 | Không idempotency | `commandId` do client gửi, trùng thì không phát lại | test idempotent |
| 9.1 | Không nhận phản hồi ESP32 | Subscribe `state`/`availability`, máy trạng thái lệnh, `reported_state` | test MQTT (mô phỏng) |
| 9.3 | Cột `status` trộn ON/OFF với ONLINE/OFFLINE | Tách `desired_state`, `reported_state`, `online`, `last_seen_at`, `updated_at` | migration test |
| 13/16 | Trùng lịch kiểm tra rồi mới ghi (đua) | Ràng buộc `EXCLUDE USING gist` của PostgreSQL + 409 | test 6 request đồng thời → đúng 1 thành công |
| 14 | Mã lỗi 400 cho mọi thứ | 409 trùng, 404, 403, 429, 503 + `error.code` | test |
| 15 | `roomId` không tồn tại / quá khứ / vượt sức chứa vẫn 201 | Kiểm tra đầy đủ | test validation |
| 18 | `timestamp` không múi giờ | `timestamptz` (migration bảo toàn thời điểm thực) | migration test |
| 24 | Đăng nhập quét toàn bảng users | Truy vấn theo email (không phân biệt hoa/thường, có chỉ mục unique) | — |
| 26 | Không giới hạn đăng nhập, CORS mở | Giới hạn 8 lần sai/15 phút/(email+IP) → 429; CORS theo danh sách + mạng nội bộ ở môi trường phát triển; header `nosniff`, `X-Frame-Options`, ẩn `X-Powered-By` | test throttle |
| 23 | Swagger không có Authorize | `.addBearerAuth()` | — |
| 20–22,25 | Không có script chạy; cấu hình cứng | `build/start/migrate/test` trong `package.json`; cổng, DB, MQTT qua môi trường | `npm test` |

Chưa khắc phục (ngoài phạm vi hoặc cần quyết định của nhóm): TLS cho HTTP/MQTT (cần reverse proxy/broker chung); xác thực nguồn gửi MQTT (broker hiện chỉ lắng nghe `127.0.0.1`, không user/password); refresh token và thu hồi token chủ động (token hết hạn theo `JWT_EXPIRES_IN`, nhưng khóa/xóa/đổi vai trò đã có hiệu lực ngay vì đọc lại DB mỗi request); rate limit chỉ trong bộ nhớ một tiến trình.

## 2. API mới và thay đổi

Chi tiết đầy đủ: [API_CONTRACT.md](../architecture/API_CONTRACT.md). Tóm tắt:

**Mới:** `GET/PATCH /auth/me`, `POST /auth/change-password`; `GET/PATCH/DELETE /users/:id`, `PATCH /users/:id/lock`; `GET/PATCH/DELETE /rooms/:id`; `GET/PATCH/DELETE /devices/:id`, `GET /devices?roomId=`, `GET /devices/:id/commands/:commandId`; `GET /bookings/me`, `GET/PATCH/DELETE /bookings/:id`.

**Thay đổi hành vi (có thể ảnh hưởng client cũ):**

| Endpoint | Trước | Sau |
|---|---|---|
| `POST /auth/login` | trả `rfidCardId`, role chuỗi tự do | trả `{ id,email,fullName,role,locked,createdAt }`; role enum; khóa → 403; sai nhiều → 429 |
| `POST /auth/register` | công khai, nhận `rfidCardId` | mặc định tắt (403); luôn EMPLOYEE |
| `POST /users` | không token, `passwordHash`, `role` tùy ý | ADMIN, `password`, `role` enum |
| `GET /users` | mọi user, kèm hash | ADMIN, DTO an toàn |
| `GET /bookings` | tất cả mọi người, không token | ADMIN tất cả; EMPLOYEE của mình |
| `POST /bookings` | body có `userId`; lỗi 400/500 | `userId` từ JWT; `title`, `attendeeCount`; trùng → **409** |
| `PATCH /devices/:id/control` | trả thiết bị, `status` tự do | `{status:'ON'|'OFF', commandId?}` → `{command, device}`, quyền theo lịch đặt, 503 nếu MQTT lỗi |
| Thiết bị | `status` trộn | `desiredState`, `reportedState`, `online`, `lastSeenAt` (`status` giữ tương thích = trạng thái do thiết bị báo hoặc `UNKNOWN`) |
| Thời gian | `timestamp` | `timestamptz`, trả ISO UTC |

## 3. File Backend đã sửa / thêm / xóa

**Sửa:** `docker-compose.yml`, `package.json`, `src/app.module.ts`, `src/main.ts`, `src/auth/{auth.controller,auth.module,auth.service,jwt.strategy}.ts`, `src/bookings/{booking.entity,bookings.controller,bookings.module,bookings.service}.ts`, `src/desks/desks.module.ts`, `src/devices/{device.entity,devices.controller,devices.module,devices.service}.ts`, `src/rooms/{room.entity,rooms.controller,rooms.module,rooms.service}.ts`, `src/users/{user.entity,users.controller,users.module,users.service}.ts`.

**Thêm:** `.env.example`; `migrations/001_fullstack.sql`, `migrations/001_fullstack.down.sql`; `scripts/{migrate,snapshot}.js`; `src/app.setup.ts`; `src/common/{roles,current-user,guards,http-exception.filter,login-throttle}.ts`; `src/config/{env,config.module}.ts`; `src/database/migrate.ts`; `src/types/pg.d.ts`; `src/devices/{device-command.entity,mqtt.service}.ts`; DTO `src/{users,rooms,devices,bookings}/dto/*.dto.ts`; `test/*.test.js`, `test/helpers.js`, `test/fixtures/legacy-schema.sql`; `README.md`.

**Xóa (thay bằng DTO/code mới, vẫn còn trong Git):** `src/bookings/dto/create-booking.dto.ts`, `src/desks/{desks.controller,desks.service}.ts` (gộp vào `desks.module.ts`), `src/desks/dto/create-desk.dto.ts`, `src/devices/dto/create-device.dto.ts`, `src/rooms/dto/create-room.dto.ts`, `src/users/dto/create-user.dto.ts`.

Thư mục `dist/` (đã nằm trong `.gitignore`) là kết quả `npm run build`.

## 4. Kiến trúc

Giữ NestJS + TypeORM + PostgreSQL + MQTT và cấu trúc module cũ (`auth, users, rooms, devices, bookings, desks`). Thêm lớp dùng chung `common` (guard, decorator, filter), `config` (môi trường), `database` (migration). Thêm bảng `device_commands`. Không đổi tên bảng/cột hiện có (cột `devices.status` được đổi tên `legacy_status` chứ không xóa).

## 5. Phương án bàn giao cho Kiệt (không push)

1. Người dùng (Mạnh) xem lại thay đổi bằng `git diff` / `git status` trong `smart-office-backend`.
2. Có thể tạo patch đọc-chỉ: `smart-office-env\backups\backend-fullstack.patch` (đã sinh bằng `git diff` và `git diff --no-index` cho file mới, không stage gì). Kiệt áp dụng: `git apply backend-fullstack.patch` trên nhánh mới từ `de54948`.
3. Đề xuất Mạnh tạo **nhánh riêng** (ví dụ `feature/fullstack-rbac`) và mở Pull Request để Kiệt review, thay vì commit thẳng vào `main`.
4. Trước khi merge: Kiệt chạy `npm install`, copy `.env.example` → `.env`, **pg_dump** CSDL dùng chung, rồi khởi động (tự migrate) hoặc `npm run migrate`. Rollback: [DATABASE_MIGRATION_REPORT.md](DATABASE_MIGRATION_REPORT.md).
5. Cần Kiệt/Đức Tài/Lê Nho Tuấn/Đoàn Tuấn xác nhận hợp đồng MQTT ([IOT_MQTT_CONTRACT.md](../architecture/IOT_MQTT_CONTRACT.md)) trước khi gọi là tích hợp thiết bị thật.

## 6. Phương án tích hợp Workup SDK và ESP32 (chưa thực hiện, chưa có bằng chứng tương thích)

- ESP32: nghe `{prefix}/devices/{deviceCode}/control`; thực hiện; phát `…/state` kèm `commandId` (bắt buộc để xác nhận từng lệnh) và `…/availability` (LWT `offline`). Nếu firmware dùng chủ đề khác, đổi `MQTT_TOPIC_PREFIX`/hằng chủ đề trong `devices.service.ts` (một chỗ).
- Workup SDK: nếu là lớp relay/truy cập thiết bị chạy trong Node.js, tích hợp **ở Backend** thay `MqttService.publish/onMessage` (giao diện nhỏ, đã tách riêng); Mobile không đổi. Nếu SDK chỉ chạy trên mobile/Hermes thì cần quyết định kiến trúc mới (hiện **không** làm).
- Điều kiện ghi "PASS thật": log broker + video/ảnh thiết bị + hàng `device_commands` `CONFIRMED` từ thiết bị thật.

## 7. Tích hợp Workup SDK (06/12/2026)

SDK của Lê Nho Tuấn chép vào `src/workup/` (sửa tối thiểu). `MqttService` vẫn là kết nối MQTT duy nhất; SDK mượn kết nối đó: `IoTConnector` phát mọi lệnh điều khiển (bọc kiểm tra kết nối + PUBACK 5 s) và nhận telemetry/RFID; `state`/`availability` vẫn qua dispatcher có cờ retained. `BookingsService.create` dùng `BookingEngine` (store TypeORM, ánh xạ lỗi sang mã hiện có, `EXCLUDE` giữ nguyên); RFID dùng `findActiveForUser`; `RolesGuard` và quyền điều khiển thiết bị dùng `hasRole`. API REST và schema không đổi; payload lệnh MQTT thêm `sentAt`. Test: 104/104 (thêm 23 test Workup). Đánh giá, giới hạn và việc còn lại: `SmartOffice-Wokwi/docs/reports/WORKUP_SDK_READINESS.md` mục 5.
