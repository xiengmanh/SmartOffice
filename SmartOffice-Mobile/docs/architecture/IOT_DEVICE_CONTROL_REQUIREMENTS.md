> **BẢN LỊCH SỬ (28/11/2026):** Các câu hỏi gửi Kiệt/Đức Tài/Lê Nho Tuấn/Đoàn Tuấn còn nguyên giá trị cho phần phần cứng; phần Backend (xác nhận trạng thái, commandId, phân quyền, mã lỗi) đã được cài đặt ở bản Backend cục bộ (xem docs/architecture/IOT_MQTT_CONTRACT.md). Hiện trạng thực tế sau khi hoàn thiện Backend cục bộ: xem [FULLSTACK_IMPLEMENTATION_REPORT.md](../implementation/FULLSTACK_IMPLEMENTATION_REPORT.md), [API_CONTRACT.md](API_CONTRACT.md) và [FULLSTACK_TEST_REPORT.md](../testing/FULLSTACK_TEST_REPORT.md).

# Yêu cầu xác nhận: điều khiển thiết bị IoT (gửi Kiệt, Đức Tài, Lê Nho Tuấn, Đoàn Tuấn)

Ngày: 27/11/2026 · Người gửi: Mạnh (Mobile) · Backend đối chiếu: `tuankietjr011/smart-office-backend`, **commit `de54948`** (mới nhất truy cập được ngày 27/11; `git ls-remote` chỉ có nhánh `main` ở commit này, không có thay đổi kể từ lần tích hợp 24/11).

> Mobile **không tự quyết định** các hợp đồng thuộc trách nhiệm người khác. Mục "Mobile đang dựa vào" chỉ là điều đã **đọc được trong mã nguồn/chạy thử**, không phải hợp đồng được duyệt. Mục "Cần xác nhận" là câu hỏi, không phải đề xuất áp đặt.

## 0. Mobile đã làm được và đang chờ gì

| Việc | Trạng thái |
|---|---|
| Danh sách đèn theo phòng, bật/tắt, trạng thái chờ/offline/timeout/từ chối/không xác định | **Xong ở DEMO** (Mock Adapter, nhãn DEMO) |
| REAL: `GET /devices`, `PATCH /devices/:id/control` | **Đã nối** theo mã Backend (đọc source + chạy thật trên máy). Kết quả lệnh chỉ là **"Backend đã ghi nhận và phát lệnh — chưa xác nhận từ thiết bị"** |
| REAL: xác nhận "đèn đã bật/tắt thật" | **BLOCKED** — Backend không nhận phản hồi trạng thái từ ESP32 (telemetry chỉ được log, không lưu/không phát lại cho Mobile) |
| Mobile ↔ MQTT trực tiếp | **Không làm**; chưa có quyết định về kênh, không có credential Broker trong app |

Chuỗi hiện đo được: Mobile `PATCH /devices/:id/control {status}` → Backend **ghi DB trước** → publish MQTT `office/devices/{deviceCode}/control` `{"status":"ON"}` (quan sát được trên Mosquitto cục bộ) → *(chưa có ESP32 nghe/đáp)*.

## 1. Kiệt — Backend/API/Database

Mobile đang dựa vào (đọc từ source, chạy thật 27/11):

- `GET /devices` (JWT) → mảng `{ id:number, deviceCode, name, type, roomId:number|null, status }`. Chưa có API "thiết bị theo phòng"; Mobile lọc `roomId` ở client.
- `PATCH /devices/:id/control` (JWT), body `{ "status": "ON"|"OFF" }` → trả thiết bị với `status` mới. Mobile chỉ gửi `ON`/`OFF`.
- Cần xác nhận / sửa:
  1. **Hợp đồng chính thức** cho 3 API: danh sách thiết bị theo phòng, gửi lệnh, đọc trạng thái (kể cả đường dẫn, DTO, phân trang nếu có).
  2. **Trạng thái nào là sự thật?** `status` đang trộn `ON/OFF` (lệnh) với `ONLINE/OFFLINE` (kết nối). Đề xuất tách thành hai trường (`power` + `online`) hoặc thêm `lastCommand`, `reportedState`, `lastSeenAt`, `updatedAt`.
  3. **Phản hồi trạng thái từ ESP32**: Backend hiện chỉ `subscribe office/+/telemetry` và *log*. Cần lưu `reportedState`/`online`, và cho Mobile biết lệnh nào đã được xác nhận (ví dụ `commandId` + `GET /devices/:id` hoặc `GET /commands/:id`).
  4. `PATCH control`: cần phản hồi lỗi rõ (400/404/409/503) và validation giá trị `ON|OFF`; hiện có trường hợp trả thành công dù lệnh chưa được phát đi (chi tiết trong tài liệu riêng gửi Kiệt).
  5. **Idempotency**: có `commandId`/`Idempotency-Key` không? (Mobile hiện không tự gửi lại lệnh vì chưa có.)
  6. **Authorization**: ai được điều khiển thiết bị nào (role, phải có booking đang hiệu lực?). Hiện mọi user đã đăng nhập điều khiển được mọi thiết bị và `POST /devices`.
  7. Mã lỗi và cấu trúc lỗi chuẩn cho thiết bị offline, bị từ chối, timeout MQTT.
  8. Thứ tự danh sách ổn định (Postgres đổi thứ tự hàng sau `UPDATE`; Mobile đang tự sắp theo `id`).
- Chi tiết kỹ thuật và bằng chứng: tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository) mục 9.

## 2. Đức Tài — IoT/ESP32/Hardware

Mobile **chưa biết** gì chắc chắn về phần cứng. Source lab tham khảo (`MQTT-IoT-Lab/esp32-mqtt`) chỉ là cảm biến DHT22 trên Wokwi, không có LED. Cần xác nhận:

1. Danh sách thiết bị phần cứng thật: loại (LED?), `deviceCode`, GPIO, số lượng, phòng gán.
2. **MQTT topic và payload** cho lệnh, trạng thái, availability/LWT. Backend đang publish `office/devices/{deviceCode}/control` + `{"status":"ON"}` và nghe `office/+/telemetry`; dự thảo Lab 1 dùng `smartoffice/v1/devices/{deviceId}/…`. Hai bên **chưa khớp**: cần chốt một bộ topic và Mobile **không hard-code**.
3. ESP32 nhận lệnh thế nào, **có phát lại trạng thái** (kèm `commandId`, timestamp, `online`) sau khi thực hiện không? "State" là trạng thái GPIO hay có cảm biến phản hồi?
4. Cách báo lỗi/từ chối lệnh và khi nào coi là offline (heartbeat/LWT, ngưỡng).
5. **Kiểm thử bằng LED thật hay Wokwi?** Wokwi chạy trên cloud nên không tới được Broker `localhost`; cần phương án mạng/tunnel. Báo cáo kiểm thử sẽ ghi rõ hai môi trường.

## 3. Lê Nho Tuấn — Workup Library & SDK

Mobile **chưa tích hợp** SDK vì chưa có thông tin. Cần xác nhận:

1. Vai trò của Workup SDK: relay MQTT, quản lý lệnh/ack, hay lớp truy cập thiết bị?
2. Giao diện tích hợp (hàm/sự kiện: gửi lệnh, nhận state, availability, lỗi, hủy đăng ký), mô hình lỗi và timeout.
3. SDK chạy được trong **React Native/Hermes** hay chỉ Node.js? Nếu chỉ Node.js thì Mobile gọi qua Backend (cần Kiệt nhận phạm vi).
4. **Mobile kết nối trực tiếp SDK hay thông qua Backend?** Hiện Mobile đi qua Backend vì đó là đường duy nhất tồn tại.

## 4. Đoàn Tuấn — DevOps & QA

1. Môi trường triển khai chung: URL Backend, tài khoản thử nghiệm, dữ liệu mẫu (phòng + đèn).
2. **MQTT Broker**: host/port, TLS, tài khoản quyền tối thiểu cho Backend/ESP32 (Mobile không cần credential nếu đi qua Backend). Hiện Backend hard-code `mqtt://localhost:1883`.
3. Kiểm thử tích hợp end-to-end và **minh chứng thiết bị thực hiện lệnh** (video/ảnh LED + log broker) — điều kiện duy nhất để Mobile ghi "điều khiển thật PASS".
4. Cấu hình Postgres/Mosquitto của `docker-compose.yml` (cổng mở ra mạng) — chi tiết trong tài liệu riêng gửi Kiệt.

## 5. Quy tắc Mobile áp dụng cho tới khi có xác nhận

- Không báo đèn đã bật/tắt chỉ vì người dùng bấm hoặc Backend trả 200. DEMO: chỉ sau "phản hồi thiết bị" hợp lệ. REAL: luôn hiển thị "chưa xác nhận từ thiết bị".
- Không tự retry; timeout/mất mạng/5xx = **chưa xác định**, khóa lệnh mới tới khi người dùng làm mới trạng thái.
- Chặn bấm đúp (khóa đồng bộ ở UI và service). Không hard-code topic/credential. Không tự tạo endpoint.
- Nếu một trong các điều trên được nhóm quyết định khác, Mobile chỉ cần đổi `src/config/backendContract.js` (`deviceAck`, đường dẫn) và `realAdapter.js`.
