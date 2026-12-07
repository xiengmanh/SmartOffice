> **BẢN LỊCH SỬ (28/11/2026):** Tài liệu này mô tả Backend gốc commit de54948 (chưa có phân quyền). Các thao tác bị chặn ở đây đã được mở khóa sau khi Backend được bổ sung phân quyền ADMIN. Hiện trạng thực tế sau khi hoàn thiện Backend cục bộ: xem [FULLSTACK_IMPLEMENTATION_REPORT.md](../implementation/FULLSTACK_IMPLEMENTATION_REPORT.md), [API_CONTRACT.md](../architecture/API_CONTRACT.md) và [FULLSTACK_TEST_REPORT.md](../testing/FULLSTACK_TEST_REPORT.md).

# Ma trận API và quyền hạn quản trị (Admin)

Ngày: 28/11/2026 · Backend đối chiếu: `tuankietjr011/smart-office-backend`, **commit `de54948`** (vẫn là commit mới nhất trên `main`; không có thay đổi kể từ lần tích hợp trước). Xác minh bằng đọc mã nguồn **và** gọi thử trên Backend chạy thật cục bộ (Postgres + Mosquitto), rồi đã xóa môi trường thử.

> Bằng chứng chi tiết và đề xuất sửa nằm trong tài liệu **riêng** gửi Kiệt (`private-handoff/`, không đưa vào repository). Tài liệu này chỉ nêu mức cần thiết để giải thích vì sao Mobile mở hay chặn từng thao tác.

## 1. Vai trò và xác thực (thực tế)

| Mục | Kết quả |
|---|---|
| Role | Cột `users.role` là **chuỗi tự do**, mặc định `EMPLOYEE`. Không có enum. Giá trị `ADMIN` chỉ là quy ước (dữ liệu mẫu, ví dụ Swagger). Đăng ký (`/auth/register`) luôn gán `EMPLOYEE` |
| Đăng nhập | `POST /auth/login` → `{ access_token, user:{ id, email, fullName, role, rfidCardId } }` |
| JWT claims | `{ sub, email, role, iat, exp }` (hết hạn sau 1 ngày); `role` lấy từ cột `users.role` |
| Kiểm tra role ở API | **Không có.** Không `RolesGuard`, không `@Roles`; `validate()` chỉ trả `{userId,email,role}` rồi không controller nào dùng `role` |
| Hồ sơ `GET /auth/me` | Không tồn tại (404) |

**Ánh xạ trên Mobile:** `ADMIN` → giao diện quản trị; `EMPLOYEE` → giao diện nhân viên; mọi giá trị khác hoặc thiếu → từ chối đăng nhập. Role lấy từ phản hồi đăng nhập **và phải khớp** claim `role` của JWT (khi khôi phục phiên cũng vậy). Không đọc biến môi trường hay lưu trữ cục bộ để cấp quyền. Đây chỉ là lớp bảo vệ giao diện.

## 2. Endpoint thực tế và quyền

Đã gọi thử bằng token EMPLOYEE và không token. "Mọi user" = bất kỳ tài khoản đã đăng nhập, kể cả EMPLOYEE.

| Nhóm | Method + đường dẫn | Có? | Xác thực | Kiểm role ADMIN | DTO / ghi chú |
|---|---|---|---|---|---|
| Người dùng | `GET /users` | Có | JWT | **Không** (mọi user) | Trả dữ liệu không nên lộ (chi tiết gửi riêng) |
| | `POST /users` | Có | **Không cần** | **Không** | Body `{email, passwordHash, fullName, role?, rfidCardId?}`, nhận role tùy ý, không DTO/validation |
| | `GET /users/:id`, `PATCH/PUT /users/:id`, `DELETE /users/:id` | **Không** (404) | — | — | Không có sửa/khóa/xóa; không có cờ khóa tài khoản |
| Phòng | `GET /rooms` | Có | JWT | Không cần (đọc chung) | `{id,name,capacity,status}` |
| | `POST /rooms` | Có | **Không cần** | **Không** | Body `{name,capacity,status?}`; không DTO trong controller |
| | `GET /rooms/:id`, `PATCH/PUT/DELETE /rooms/:id` | **Không** (404) | — | — | |
| Thiết bị | `GET /devices` | Có | JWT | Không cần (đọc chung) | `{id,deviceCode,name,type,roomId,status}` |
| | `POST /devices` | Có | JWT | **Không** (mọi user) | Tạo thiết bị, không validation |
| | `PATCH /devices/:id/control` | Có | JWT | **Không** (mọi user) | `{status}`; ghi DB rồi phát MQTT; không nhận phản hồi ESP32 |
| | `PATCH/PUT/DELETE /devices/:id` | **Không** (404) | — | — | Không sửa/xóa/gán phòng |
| Đặt phòng | `GET /bookings` | Có | **Không cần** | **Không** | Trả **toàn bộ** lịch của mọi người |
| | `POST /bookings` | Có | **Không cần** | Không | `userId` do client gửi |
| | `GET /bookings/:id`, `PATCH/PUT/DELETE /bookings/:id` | **Không** (404) | — | — | Không hủy/sửa; `CANCELLED` chỉ là giá trị cột |
| Bàn làm việc | `/desks…` | Có | một phần | Không | Ngoài phạm vi sản phẩm |

**Mã lỗi/DTO:** NestJS mặc định (`{statusCode,message}`); trùng lịch trả 400 kèm thông điệp tiếng Việt; thân rỗng hoặc id lạ có thể trả 200/500 (xem tài liệu riêng).

## 3. Quyết định của Mobile ở REAL MODE

Quy tắc: chỉ mở thao tác khi **(1) Backend có endpoint** *và* **(2) Backend thực thi phân quyền ADMIN**. Ở `de54948` không endpoint nào thỏa (2), nên:

| Thao tác Admin | REAL MODE | Lý do |
|---|---|---|
| Xem số phòng, danh sách phòng | **Mở** (chỉ đọc) | `GET /rooms` vốn mở cho mọi user đăng nhập; Employee đã dùng; không lộ thêm dữ liệu |
| Xem danh sách đèn, trạng thái | **Mở** (chỉ đọc) | `GET /devices` như trên. Hiển thị là "lệnh gần nhất Backend ghi", không phải trạng thái thật |
| Bật/tắt đèn | **Mở** (cùng cơ chế hiện có) | Kết quả luôn "đã gửi lệnh, chưa xác nhận từ thiết bị"; không báo đèn đã bật/tắt |
| Danh sách / thông tin người dùng | **Chặn** | Backend không phân quyền và trả dữ liệu không nên lộ |
| Tạo người dùng | **Chặn** | Endpoint không yêu cầu xác thực và nhận role tùy ý (chi tiết gửi riêng) |
| Sửa / khóa / xóa người dùng; đổi role | **Chặn** | Không có endpoint |
| Tạo phòng | **Chặn** | Có endpoint nhưng không xác thực, không kiểm role |
| Sửa / xóa phòng | **Chặn** | Không có endpoint |
| Tạo thiết bị | **Chặn** | Có endpoint nhưng mọi user gọi được |
| Sửa / xóa / gán phòng thiết bị | **Chặn** | Không có endpoint |
| Danh sách lịch đặt toàn hệ thống, thông tin người đặt | **Chặn** | Endpoint không xác thực, không phân quyền |
| Hủy / sửa lịch đặt | **Chặn** | Không có endpoint |

Cách chặn: ma trận năng lực `src/admin/capabilities.js` (`realCaps`) + **Real Adapter không có hàm ghi quản trị nào** (không thể gọi nhầm) + dịch vụ `adminService` không gọi mạng khi bị chặn. Giao diện hiển thị "Chưa khả dụng" kèm lý do. Hồ sơ quản trị có mục "Trạng thái quản trị" liệt kê thao tác khả dụng/bị chặn.

## 4. Kiệt cần bổ sung để mở khóa (tóm tắt, chi tiết gửi riêng)

1. Enum role (`ADMIN`/`EMPLOYEE`), `RolesGuard` + `@Roles('ADMIN')` thực thi ở Backend trên mọi endpoint quản trị; guard xác thực ở cấp class.
2. Người dùng: `GET /users` (DTO không có trường băm), tạo (không nhận `passwordHash`/`role` tùy ý), sửa, khóa/mở khóa (cờ `locked`/`isActive` và chặn đăng nhập), xóa; chống tự khóa/hạ quyền/xóa quản trị cuối cùng.
3. Phòng: `POST/PATCH/DELETE /rooms` kèm DTO, ràng buộc khi phòng còn thiết bị/lịch.
4. Thiết bị: `PATCH/DELETE /devices/:id`, gán phòng; phân quyền `POST /devices` và điều khiển; kênh xác nhận từ ESP32.
5. Booking: `GET /bookings` theo quyền (Admin xem tất cả, Employee chỉ của mình), `PATCH/DELETE`/hủy, kèm thông tin người đặt (DTO không lộ dữ liệu thừa).
6. Mã lỗi chuẩn (401/403/404/409/422) và tập giá trị `status` của phòng/booking/thiết bị.

Khi Backend đáp ứng, Mobile chỉ cần: cài hàm ghi trong `realAdapter.js` cho thao tác tương ứng và đổi `realCaps` — giao diện, validation, xác nhận, chống gửi trùng đã có sẵn và đã kiểm thử ở DEMO.
