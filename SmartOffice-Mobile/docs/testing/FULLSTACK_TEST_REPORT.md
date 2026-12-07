# FULLSTACK_TEST_REPORT — Kết quả kiểm thử full-stack

Ngày: 28/11/2026 · Môi trường: Windows 11, Node 24.18, PostgreSQL 15 + Mosquitto (Docker, `127.0.0.1`), Backend `:3000`, Metro `:8081`, Chrome.
Nhãn: **PASS** đạt · **FAIL** lỗi · **BLOCKED** bị chặn · **NOT VERIFIED** chưa kiểm chứng.

> **Quan trọng:** mọi bước "thiết bị xác nhận" dùng **thiết bị MQTT mô phỏng** (`simulate-esp32.cjs` và client trong test), **không phải ESP32 thật**, không dùng Workup SDK. Chúng chứng minh Backend + Mobile xử lý đúng giao thức đề xuất ([IOT_MQTT_CONTRACT.md](../architecture/IOT_MQTT_CONTRACT.md)), không chứng minh tương thích firmware.

## 1. Tổng hợp

| Bộ kiểm thử | Kết quả | Ghi chú |
|---|---|---|
| Backend `npm test` (tích hợp, CSDL tạm riêng, MQTT thật + thiết bị mô phỏng) | **63/63 PASS** | không đụng `smart_office_db` |
| Mobile ESLint | **PASS** (0 lỗi, 0 cảnh báo) | |
| Mobile typecheck (`tsc`) | **PASS** | |
| Mobile unit test (`node:test`) | **107/107 PASS** | cập nhật theo hợp đồng mới |
| Playwright DEMO (`test:ui`) | **PASS** | lần chạy đầy đủ 57 đạt / 2 lỗi do đổi chữ "Backend từ chối lệnh" → đã sửa test; `devices.spec.js` chạy lại 18/18 đạt |
| Playwright REAL (`test:real`, Backend thật) | **23/23 PASS** | 412×915 và 360×800 |
| `live:check` (API thật bằng chính adapter Mobile) | **15/15 PASS** | |
| `live:devices` (thiết bị, thiết bị mô phỏng) | **10/10 PASS**, 1 SKIP | SKIP: không có đèn báo offline |
| Web bundle (`export:web`, `export:web:real`) | **PASS** | |
| Android bundle (`export:android`) | **PASS** | chỉ là bundle JS; không chạy trên điện thoại |
| `npx expo-doctor` | **19/20** (như trước) | lệch phiên bản `expo` 58.0.26 / `expo-dev-client` 58.0.21; chưa nâng để tránh build lại |
| Kiểm thử tương tác bằng Claude in Chrome (REAL, không dùng Playwright) | **PASS** (mục 4) | đối chiếu PostgreSQL sau mỗi thao tác |
| Android thật / Expo Go thật / ESP32 thật / Workup SDK | **NOT VERIFIED** | |

Log và ảnh: [artifacts/fullstack/](../../artifacts/fullstack/) (log Playwright/export/doctor), [artifacts/fullstack/interactive/](../../artifacts/fullstack/interactive/) (ảnh Chrome), `artifacts/real/`, `artifacts/admin-real/` (ảnh Playwright). Không chứa mật khẩu/token.

## 2. Backend (63 test, `smart-office-backend/test/`)

- **Xác thực (11):** đăng nhập đúng (không có `passwordHash`), email không phân biệt hoa/thường, sai mật khẩu và email lạ cùng thông điệp, mật khẩu văn bản thường **không** đăng nhập được, thiếu trường → 400, tự đăng ký tắt (403, không tạo tài khoản), **mọi endpoint 401 khi không token**, token hết hạn/sai chữ ký → 401, token ký đúng nhưng claim `role=ADMIN` của EMPLOYEE vẫn 403 (role lấy từ DB), `/auth/me`, giới hạn đăng nhập sai → 429.
- **Phân quyền (4):** Employee không gọi được 13 API quản trị (403, dữ liệu không đổi), không tự nâng quyền qua `PATCH /auth/me`, đọc phòng/thiết bị được, hạ vai trò Admin có hiệu lực **ngay** với token cũ và tài khoản đã xóa → 401.
- **Người dùng (8):** danh sách không lộ băm/RFID; tạo (bcrypt), validation (email, mật khẩu ngắn, role lạ, trùng email → 409), sửa, khóa → đăng nhập 403 `ACCOUNT_LOCKED` + token cũ 401 + mở khóa, **tự khóa/tự hạ quyền/tự xóa bị chặn, ADMIN cuối cùng được bảo vệ**, xóa khi còn lịch → 409, đổi mật khẩu.
- **Phòng (4), thiết bị (3):** CRUD, validation (sức chứa 0, tên trùng không phân biệt hoa/thường, trạng thái lạ, mã thiết bị trùng/loại lạ/phòng lạ), **không xóa phòng còn thiết bị/lịch (409, dữ liệu giữ nguyên)**, gán/bỏ gán phòng, id sai → 400/404.
- **Lịch đặt (10):** userId từ JWT (bỏ qua giả mạo), Employee chỉ thấy lịch của mình/Admin thấy tất cả, người khác truy cập/sửa/hủy → 404, Admin đặt hộ, validation (quá khứ, kết thúc ≤ bắt đầu, thời gian lạ, quá dài, vượt sức chứa, thiếu/đủ đối tượng, phòng lạ), **trùng lịch 409 + lịch liền kề hợp lệ**, **6 request đồng thời → đúng 1 thành công (201), 5 × 409**, ràng buộc `EXCLUDE` chặn cả khi chèn thẳng SQL, sửa/hủy mềm/hủy lần hai.
- **Điều khiển thiết bị — thiết bị mô phỏng (11):** Employee không có lịch → 403 `DEVICE_NOT_ALLOWED` và **không có lệnh nào được phát**; có lịch đang diễn ra → `PENDING` → `CONFIRMED` khi thiết bị báo lại, `reported_state` **không đổi chỉ vì gửi lệnh**; thiết bị im lặng → `TIMEOUT` và `reported_state` giữ nguyên; thiết bị báo ngược lệnh → `FAILED`; idempotent theo `commandId` (không phát lại; dùng lại cho lệnh khác → 409); validation lệnh (status lạ, thiếu body, commandId xấu, thiết bị không có → 404, cảm biến → 400); tin MQTT hỏng/thiết bị lạ bị bỏ qua; availability và trạng thái tự báo được lưu; hủy lịch → mất quyền ngay.
- **Broker MQTT offline (2):** `PATCH control` → **503 `MQTT_UNAVAILABLE`**, lệnh `FAILED`, `desired_state`/`reported_state` không đổi; API còn lại vẫn hoạt động.
- **Migration (10)** trên schema cũ của Backend gốc: áp dụng, idempotent, bảo toàn người dùng/phòng/thiết bị/lịch, thời điểm lịch đúng (09:00 VN = 02:00Z), `legacy_status` nguyên văn, mật khẩu văn bản thường không bị ghi đè, ràng buộc mới có hiệu lực, **rollback rồi áp dụng lại**, dữ liệu vi phạm → dừng và không thay đổi gì.

## 3. Mobile

- Unit 107 test: contract, `apiClient` (thông điệp 400/403/409/422/429/503 từ Backend), `realAdapter` (người dùng, phòng, lịch, **payload không có `userId`**, ánh xạ thiết bị `desired/reported/online`, SCHEMA), xác nhận lệnh (PENDING→CONFIRMED, TIMEOUT, FAILED/mismatch, từ chối 403/503, không retry), quản trị REAL (**payload từng thao tác, mỗi thao tác ghi đúng 1 request, chặn tự khóa/xóa ở phía Mobile, 403/409/401 từ Backend**), khóa quản trị bằng contract (`admin=false` → UNSUPPORTED, **0 request**), role/JWT, DEMO không đổi.
- Playwright REAL (23): sai mật khẩu; banner không DEMO và **không còn chữ nội bộ**; phòng; đặt phòng lưu tên cuộc họp + trùng lịch → banner, đổi giờ → banner biến mất; quá khứ/kết thúc trước bắt đầu bị chặn **trước khi gửi request**; 500/mất mạng khi đặt phòng = chưa xác định, khóa gửi lại, không retry; phản hồi sai định dạng bị từ chối, 401 → về đăng nhập, 403 hiện thông điệp Backend; **Employee điều khiển đèn không có lịch bị Backend từ chối (kể cả gọi API trực tiếp)**; Employee gọi API admin → 403 và không có UI admin; NFC không còn; đăng xuất; role bị sửa giữa đường bị từ chối; Admin: mọi mục tải thật, tạo/khóa/xóa người dùng (đối chiếu DB, băm `$2b$`, người bị khóa không đăng nhập được), không tự khóa/xóa mình, tạo/xóa phòng + thiết bị (xóa phòng còn thiết bị bị Backend từ chối), thấy lịch của Employee và hủy (DB `CANCELLED`); 360×800 không tràn ngang.
- Tests đã thay thế: `tests/real/real.spec.js`, `real-admin.spec.js`, `real-360.spec.js` viết lại (bản cũ gắn với dữ liệu "Phong thu A", trạng thái "Backend chặn quản trị" và chữ nội bộ). Các kiểm tra bảo mật cũ (vai trò, deep link, role tamper, không DEMO, không retry, không báo thành công giả, NFC) được **giữ và mở rộng**.

## 4. Kiểm thử tương tác bằng Claude in Chrome (REAL, thao tác trực tiếp)

Mọi bước: giao diện → Backend → **kiểm tra PostgreSQL bằng truy vấn trực tiếp**.

| # | Thao tác trên giao diện | Kết quả trên PostgreSQL | |
|---|---|---|---|
| 1 | Admin đăng nhập; Tổng quan hiện Người dùng 2, Phòng 4, Thiết bị 5, Lịch đặt 4, cả 4 mục "Đã tải" | khớp số bản ghi | PASS |
| 2 | Tài khoản: danh sách người dùng thật | `users` 2 dòng | PASS |
| 3 | Thêm người dùng (có mật khẩu ban đầu) | dòng mới, `role=EMPLOYEE`, hash `$2b$` | PASS |
| 4 | Khóa tài khoản (hộp xác nhận) | `is_locked=t`; đăng nhập API → 403 "Tài khoản đã bị khóa" | PASS |
| 5 | Xóa tài khoản | dòng biến mất | PASS |
| 6 | Phòng: thêm "Phòng E2E Tạm" (5 người), sửa sức chứa thành 7 | `capacity` 5 → 7 | PASS |
| 7 | Thiết bị: thêm đèn gán vào phòng mới | dòng mới, `room_id` đúng, `desired/reported` rỗng | PASS |
| 8 | Admin gửi lệnh bật: "Đang chờ thiết bị phản hồi…" → **"Thiết bị đã xác nhận: đèn đã bật. Trạng thái do chính thiết bị báo lại."** (thiết bị mô phỏng) | `device_commands` `CONFIRMED`, `requested_by=1`; `reported_state=ON`, `online=t` | PASS |
| 9 | Xóa thiết bị, xóa phòng | thiết bị/phòng và lịch sử lệnh của nó mất; số liệu quay về 4 phòng/5 đèn | PASS |
| 10 | Admin: tab Lịch đặt hiện lịch của mọi người | 4 lịch gồm cả #6 (giữ nguyên) | PASS |
| 11 | Employee: tìm kiếm/lọc phòng, chi tiết phòng | — | PASS |
| 12 | Employee bật đèn **không có lịch** | Backend 403: "Bạn chỉ điều khiển được thiết bị của phòng mà bạn đang có lịch đặt hiệu lực." hiển thị là "Lệnh bị từ chối"; không có lệnh nào ghi | PASS |
| 13 | Employee đặt Phòng Studio (kèm tên cuộc họp) | lịch #7 `CONFIRMED`, `title` lưu | PASS |
| 14 | Employee bật đèn Studio khi đang có lịch hiệu lực | lệnh `CONFIRMED`, `requested_by=2`; sau đó tắt lại cũng `CONFIRMED` | PASS |
| 15 | Admin sửa giờ lịch #7 (kết thúc 14:32), rồi hủy | `end_time` đổi; `status=CANCELLED`, `cancelled_at` có giá trị | PASS |
| 16 | Đồng bộ Admin ↔ Employee: trạng thái đèn và lịch hiển thị khớp giữa hai vai trò | — | PASS |

Phát hiện và sửa trong lúc kiểm thử: lời nhắc xác nhận xóa phòng lặp chữ "Phòng Phòng …"; còn ba dòng chữ nội bộ (banner thiết bị, chú thích Tổng quan, "Backend từ chối lệnh"); caption Tổng quan chứa đúng cụm "Chưa khả dụng" gây nhầm khi kiểm thử; Metro phục vụ bundle cũ (khởi động lại với `--clear`). Đã sửa và kiểm thử lại.

## 5. Dữ liệu sau kiểm thử

2 người dùng, 4 phòng, 5 thiết bị, lịch #1, #2, #3, #6 vẫn `CONFIRMED` (nguyên vẹn); các lịch thử (#7–#13…) ở dạng `CANCELLED` (lịch sử). Đèn Aurora-01 và Studio có `reported_state=OFF`, `online=true` do **thiết bị mô phỏng** phản hồi; các đèn còn lại chưa từng được thiết bị báo (`reported_state` rỗng). So sánh toàn vẹn trước/sau migration: [DATABASE_MIGRATION_REPORT.md](../implementation/DATABASE_MIGRATION_REPORT.md).

## 6. Chưa kiểm chứng / hạn chế

- **ESP32 thật, Workup SDK, Wokwi:** NOT VERIFIED.
- **Android thật / Expo Go thật:** NOT VERIFIED (chỉ có bundle Web và Android JS).
- **Bền phiên trên native (SecureStore):** NOT VERIFIED. Web không giữ phiên qua tải lại (thiết kế).
- **Màn hình thông báo:** không tồn tại, không phát triển thêm (BLOCKED theo phạm vi).
- Chưa kiểm thử tải/đồng thời lớn ngoài kịch bản 6 request, chưa kiểm thử TLS, chưa pentest ngoài các kịch bản trên; rate limit chỉ trong bộ nhớ một tiến trình.
- Playwright chạy bằng Chrome headless trên web, **không thay thế** kiểm thử thiết bị thật.
- `expo-doctor` 19/20 như trước.
