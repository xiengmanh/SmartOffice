# FINAL_ACCEPTANCE_TEST_REPORT — Kiểm thử nghiệm thu full-stack (REAL MODE)

> **Cập nhật sau Final Polish (28/11/2026):** các mục từng SKIPPED/hạn chế dưới đây — Admin tạo lịch đặt, Employee sửa/hủy lịch của mình, đổi mật khẩu trên giao diện, banner kết nối tĩnh — **đã được bổ sung và kiểm thử** (xem [FINAL_POLISH_REPORT.md](../implementation/FINAL_POLISH_REPORT.md): unit 122, Playwright REAL 29/29, DEMO 64+3, thao tác trực tiếp trên Chrome). Expo Doctor vẫn 19/20 (lý do và kế hoạch ở báo cáo đó). Nội dung bên dưới giữ nguyên làm ghi nhận tại thời điểm nghiệm thu.

Ngày: 28/11/2026 · Phương thức: **thao tác trực tiếp trên Chrome (Claude in Chrome)**, từng nút, từng ô nhập, từng hộp thoại; không dùng Playwright để thay thao tác giao diện. API/SQL/automated test chỉ dùng để **xác minh kết quả sau khi đã thao tác trên giao diện** (và để dựng/dọn một tài khoản tạm cho tình huống phiên bị khóa, ghi rõ ở mục 5).
Hệ thống: Backend `:3000`, PostgreSQL, Mosquitto, **thiết bị MQTT mô phỏng** (`simulate-esp32.cjs`, **không phải ESP32 thật**), Metro `:8081`. Web: `http://localhost:8081`.

## 1. Kết quả tổng hợp

| Nhóm | Số ca | PASS | FAIL | BLOCKED | SKIPPED | NOT VERIFIED |
|---|---|---|---|---|---|---|
| Thao tác trực tiếp trên Chrome (mục 2–9) | 103 | 96 | 0 | 1 | 2 | 4 |
| Regression tự động (mục 10) | 11 | 10 | 1 (đã biết) | 0 | 0 | 0 |
| **Tổng** | **114** | **106** | **1** | **1** | **2** | **4** |

- **FAIL (đã biết, không đổi so với trước):** `npx expo-doctor` 19/20 — lệch phiên bản `expo` 58.0.26 và `expo-dev-client` 58.0.21; chưa nâng để tránh build lại.
- **BLOCKED:** màn hình thông báo không tồn tại (theo yêu cầu: chỉ ghi nhận, không phát triển thêm).
- **SKIPPED (không hỗ trợ trong giao diện):** Admin tạo lịch đặt (giao diện Admin chỉ xem/sửa giờ/hủy); Employee sửa/hủy lịch của chính mình (Backend cho phép, **giao diện Employee chưa có nút**).
- **NOT VERIFIED:** (1) token JWT hết hạn tự nhiên sau 12 giờ (chỉ kiểm tra phiên bị vô hiệu do khóa/xóa tài khoản); (2) bảo vệ "Admin cuối cùng" qua giao diện (có test Backend tự động, không thể thao tác mà không động tới tài khoản gốc); (3) trạng thái loading/skeleton khi tải danh sách (không dễ chụp); (4) ESP32 thật / Workup SDK.
- Playwright DEMO còn 15 ca **skipped** có chủ đích: toàn bộ `nfc.spec.js` (`test.skip(!process.env.E2E_NFC)`), vì NFC ngoài phạm vi và tắt mặc định.

## 2. Authentication (15)

| ID | Kịch bản (thao tác trên Chrome) | Kết quả |
|---|---|---|
| AUTH-01 | Bấm Đăng nhập khi bỏ trống: hiện "Nhập email hợp lệ." (lỗi mật khẩu "Vui lòng nhập mật khẩu." hiện khi đã có email) | PASS |
| AUTH-02 | Email `khong-phai-email` | PASS |
| AUTH-03 | Email không tồn tại → "Không thể đăng nhập · Email hoặc mật khẩu không đúng." | PASS |
| AUTH-04 | Đúng email, sai mật khẩu → cùng thông báo | PASS |
| AUTH-05 | Nút Hiện/Ẩn mật khẩu | PASS |
| AUTH-06 | Đăng nhập Admin → giao diện quản trị | PASS |
| AUTH-07 | Đăng nhập Employee → giao diện nhân viên | PASS |
| AUTH-08 | Đăng xuất (Admin và Employee) → về màn Đăng nhập | PASS |
| AUTH-09 | Chuyển tài khoản Admin ↔ Employee ↔ tài khoản tạm | PASS |
| AUTH-10 | Phiên đang mở bị Admin khóa phía Backend → thao tác kế tiếp trên giao diện đưa về Đăng nhập | PASS (không có thông báo giải thích, xem mục 11) |
| AUTH-11 | Đăng nhập tài khoản bị khóa → "Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên." | PASS |
| AUTH-12 | Điều hướng theo vai trò; mở deep link `/Admin/AdminMain/AdminUsersTab` rồi đăng nhập Employee → vẫn là giao diện nhân viên, không có tab quản trị | PASS |
| AUTH-13 | Mở khóa rồi đăng nhập lại bằng chính tài khoản đó (giao diện) | PASS |
| AUTH-14 | Tải lại trang → về Đăng nhập (token web chỉ giữ trong bộ nhớ, thiết kế bảo mật) | PASS (theo thiết kế) |
| AUTH-15 | JWT hết hạn tự nhiên | NOT VERIFIED |

## 3. Admin — Dashboard (5)

| ID | Kịch bản | Kết quả |
|---|---|---|
| DASH-01 | Số liệu 2 người dùng / 4 phòng / 5 thiết bị / 11 lịch / "4 sắp tới" khớp PostgreSQL | PASS |
| DASH-02 | Trạng thái kết nối: Phòng/Thiết bị/Người dùng/Lịch đặt đều "Đã tải" | PASS |
| DASH-03 | Bốn nút Truy cập nhanh (Người dùng, Phòng, Thiết bị, Lịch đặt) chuyển đúng tab | PASS |
| DASH-04 | Avatar → Hồ sơ quản trị (vai trò, email, "Trạng thái quản trị" 5/5, 4/4, 6/6, 3/3 thao tác khả dụng, nút Đăng xuất) | PASS |
| DASH-05 | Số liệu đổi theo CRUD (3 người dùng, "1 bị khóa", 5 phòng… rồi quay lại 2/4/5/13) và khớp DB | PASS |

## 4. Admin — Tài khoản (17)

| ID | Kịch bản | Kết quả |
|---|---|---|
| USER-01..04 | Danh sách; tìm kiếm (`nhanvien`, `zzz` → "Chưa có dữ liệu"); lọc Quản trị viên/Nhân viên kèm số đếm; xem chi tiết (không có băm mật khẩu) | PASS |
| USER-05 | Tạo Employee kiểm thử (có mật khẩu ban đầu) → DB có dòng mới, băm `$2b$`, role EMPLOYEE | PASS |
| USER-06 | Validation: form trống; email sai; mật khẩu ngắn; email trùng "Email đã được sử dụng." | PASS |
| USER-07..09 | Sửa tên; sửa email sai bị chặn; đổi vai trò Nhân viên → Quản trị viên → về Nhân viên (DB đổi đúng) | PASS |
| USER-10..11 | Khóa (DB `is_locked=t`, token cũ → 401, đăng nhập → 403) và mở khóa | PASS |
| USER-12 | Xóa tài khoản kiểm thử (DB mất dòng) | PASS |
| USER-13..15 | Admin tự khóa / tự xóa / tự hạ quyền: đều bị chặn, thông báo "Không thể … chính tài khoản đang đăng nhập."; DB của Admin gốc không đổi | PASS |
| USER-16 | Xóa/hạ quyền/khóa Admin cuối cùng qua giao diện | NOT VERIFIED (có test Backend tự động đạt) |
| USER-17 | Không hiển thị băm mật khẩu ở danh sách/chi tiết/phản hồi | PASS |

## 5. Admin — Phòng (9) và Thiết bị (14)

| ID | Kịch bản | Kết quả |
|---|---|---|
| ROOM-01..02 | Danh sách, tìm kiếm (`aurora`, `zzzz`), lọc Đang trống/Đang dùng, chi tiết kèm thiết bị thuộc phòng | PASS |
| ROOM-03..04 | Tạo phòng; validation (tên rỗng, sức chứa 0 và chữ, tên trùng → "Tên phòng đã tồn tại.") | PASS |
| ROOM-05..06 | Sửa tên + sức chứa (6→9), đổi trạng thái sang "Đang dùng" → DB `BUSY`; đồng bộ sang màn Employee ("Đang dùng 1") | PASS |
| ROOM-07 | Xóa "Phòng họp Aurora" (còn thiết bị và lịch) bị Backend từ chối, hiển thị lý do; phòng và thiết bị còn nguyên | PASS |
| ROOM-08..09 | Xóa phòng kiểm thử khi hết ràng buộc; đối chiếu DB | PASS |
| DEV-01 | Danh sách, tìm kiếm theo mã (`NEX`, `khong-co`), lọc theo phòng/Chưa gán | PASS |
| DEV-02..03 | Validation (rỗng; mã `x!`; mã trùng "Mã thiết bị đã tồn tại.") rồi tạo đèn LIGHT gán vào phòng kiểm thử | PASS |
| DEV-04..05 | Sửa tên; Gán phòng chuyển sang Phòng Studio (DB `room_id` đổi) | PASS |
| DEV-06 | Bật đèn: "Đang chờ thiết bị phản hồi…" (PENDING) → "Thiết bị đã xác nhận: đèn đã bật" (CONFIRMED, **thiết bị mô phỏng**); DB `device_commands` CONFIRMED, `reported_state=ON`, `online=t` | PASS |
| DEV-07 | Tắt đèn tương tự | PASS |
| DEV-08 | Mô phỏng im lặng: giao diện "Chưa xác định kết quả… Làm mới trạng thái" sau ~10 giây; DB `TIMEOUT`, `reported_state` giữ nguyên | PASS |
| DEV-09 | Mô phỏng báo ngược lệnh: "Thiết bị báo trạng thái khác lệnh"; DB `FAILED`, `reported_state=OFF` | PASS |
| DEV-10 | 5 tin MQTT hỏng/thiết bị lạ gửi vào `state`: bị bỏ qua, ghi log, DB không đổi | PASS |
| DEV-11 | Dừng Mosquitto rồi bật đèn: "Lệnh bị từ chối — kênh MQTT không khả dụng. Lệnh chưa được thực hiện."; DB `FAILED/MQTT_UNAVAILABLE`, `desired_state` không đổi | PASS |
| DEV-12 | Bật lại Mosquitto: Backend tự kết nối lại, lệnh kế tiếp CONFIRMED | PASS |
| DEV-13 | Xóa thiết bị kiểm thử (lịch sử lệnh của nó bị xóa theo, thiết kế `ON DELETE CASCADE`) | PASS |
| DEV-14 | Điều khiển bằng ESP32 thật | NOT VERIFIED |

## 6. Admin — Lịch đặt (9)

| ID | Kịch bản | Kết quả |
|---|---|---|
| BOOK-01..03 | Xem toàn bộ lịch (13 lịch, có tên người đặt, phòng, trạng thái); lọc theo phòng (Focus: 2), trạng thái (Đã xác nhận 4, Đã hủy 7), ngày (29/11: 3) khớp DB | PASS |
| BOOK-04 | Tạo lịch trong giao diện Admin | SKIPPED (không hỗ trợ) |
| BOOK-05..06 | Sửa giờ lịch kiểm thử (đã lưu); sửa vào khung giờ trùng bị từ chối "Khung giờ này đã có người đặt trước!" | PASS |
| BOOK-07..08 | Hủy lịch kiểm thử (#14, #15) → DB `CANCELLED` + `cancelled_at`, hiện "Đã hủy" | PASS |
| BOOK-09 | Lịch #1, #2, #3, #6 vẫn `CONFIRMED`, không bị động tới | PASS |

## 7. Employee (15)

| ID | Kịch bản | Kết quả |
|---|---|---|
| EMP-01..02 | Dashboard (phòng 4/5, lịch sắp tới, KPI IoT); các nút Thao tác nhanh (Tìm phòng, Phòng trống, Đèn, Lịch của tôi), Xem tất cả, Quản lý | PASS |
| EMP-03..04 | Danh sách phòng, tìm kiếm, lọc; chi tiết phòng kèm thiết bị (kể cả thiết bị mới gán) | PASS |
| EMP-05 | Form đặt phòng: ngày quá khứ, kết thúc ≤ bắt đầu, tên trống, 9 người > sức chứa 6: đều báo lỗi **trước khi gửi** | PASS |
| EMP-06 | Đặt phòng thành công (Studio hôm nay, mã lịch 14; tên cuộc họp được Backend lưu) | PASS |
| EMP-07 | Đặt trùng khung giờ → banner "Khung giờ đã có lịch" | PASS |
| EMP-08 | Bấm "Xác nhận" 3 lần liên tiếp trong tích tắc → đúng **1** lịch được tạo (mã 15) | PASS |
| EMP-09 | "Lịch của tôi" chỉ có lịch của chính mình; sau khi sửa lỗi, lịch đã hủy nằm mục riêng "Đã hủy" thay vì "Sắp tới" | PASS |
| EMP-10 | Sửa/hủy lịch của chính mình trong giao diện Employee | SKIPPED (không hỗ trợ) |
| EMP-11 | Bật đèn khi có lịch hiệu lực → xác nhận bởi thiết bị mô phỏng; DB `requested_by=2` | PASS |
| EMP-12 | Bật đèn khi không có lịch → "Lệnh bị từ chối: Bạn chỉ điều khiển được thiết bị của phòng mà bạn đang có lịch đặt hiệu lực." (Backend) | PASS |
| EMP-13..14 | Hồ sơ (tên, vai trò, email); đăng xuất | PASS |
| EMP-15 | Tài khoản mới chưa có dữ liệu: "Chưa có cuộc họp sắp tới", "Chưa có dữ liệu" ở Lịch của tôi | PASS |

## 8. Phân quyền, bảo mật, lỗi, UI (19)

| ID | Kịch bản | Kết quả |
|---|---|---|
| SEC-01 | Không token → `/bookings`, `/users` trả 401 | PASS |
| SEC-02 | Employee gọi API Admin (`GET/POST /users`, `PATCH /users/2`, `POST /rooms`, `DELETE /devices/1`) → 403 | PASS |
| SEC-03 | Employee không tự nâng quyền (PATCH `/auth/me` kèm role bị bỏ qua; DB vẫn EMPLOYEE); đăng ký công khai kèm role ADMIN → 403 | PASS |
| SEC-04 | Employee xem lịch người khác → 404; danh sách chỉ có lịch của mình (12 so với Admin 13) | PASS |
| SEC-05 | Token cũ của tài khoản vừa bị khóa → 401 | PASS |
| SEC-06 | Quét phản hồi `/users`, `/rooms`, `/devices`, `/bookings`, `/auth/me`: không có hash/mật khẩu/secret | PASS |
| SEC-07 | Console trình duyệt: không có lỗi (chỉ thông báo React DevTools) | PASS |
| SEC-08 | Network: chỉ GET `/rooms /devices /users /bookings` trả 200, URL không chứa token | PASS |
| SEC-09 | Backend thực thi phân quyền thật (không phụ thuộc nút giao diện): mọi 403/401 ở trên đến từ Backend | PASS |
| ERR-01 | Dừng Backend: tab Phòng hiện "Không kết nối được dịch vụ · Thử tải lại" | PASS |
| ERR-02 | Khởi động lại Backend rồi "Thử tải lại" → dữ liệu hiện lại | PASS |
| ERR-03 | Trạng thái loading/skeleton | NOT VERIFIED |
| UI-01 | Employee: 4 tab ở 360/390/412 px không tràn ngang | PASS |
| UI-02 | Admin: 5 tab ở 360/390/412 px không tràn ngang | PASS |
| UI-03 | Desktop 1264×649: bố cục cột giữa, 5 tab không tràn | PASS |
| UI-04 | Nhìn trực quan màn dày (Thiết bị, Lịch đặt) ở 360 px: không cắt chữ | PASS |
| UI-05 | Tiếng Việt nhất quán, không còn chữ nội bộ, giữ Design System Navy–Teal | PASS |
| UI-06 | Hộp thoại/biểu mẫu ở 360×800 và 412×915 (Playwright REAL/DEMO) | PASS |
| NOTIF-01 | Màn hình thông báo | BLOCKED |

Lưu ý phương pháp UI: cửa sổ Chrome không thu nhỏ dưới 500 px nên 360/390/412 px được mô phỏng bằng **iframe cùng origin** (đo `scrollWidth`, đo phần tử vượt viewport, chụp ảnh); 412×915 cũng được Playwright kiểm tra.

## 9. Đối chiếu PostgreSQL và MQTT Simulator

| Mốc | users | rooms | devices | bookings | Ghi chú |
|---|---|---|---|---|---|
| Trước (`snapshot_before.json`) | 2 | 4 | 5 | 11 | #1,#2,#3,#6 CONFIRMED; còn lại CANCELLED (dữ liệu thử cũ) |
| Sau thao tác Chrome (`snapshot_after.json`) | 2 | 4 | 5 | 13 | mới: #14, #15 (đã hủy) — **không mất, không đổi dòng nào** |
| Sau regression (`snapshot_final.json`) | 2 | 4 | 5 | 16 | mới: #14–#18 (đều CANCELLED) |

`scripts/snapshot.js --compare`: **OK cả 5 bảng, mã thoát 0** (hash từng dòng của cột gốc không đổi: ID, email, băm mật khẩu, tên, vai trò, phòng, thiết bị, lịch). Trạng thái cuối: 2 tài khoản gốc (không khóa), 4 phòng, 5 đèn, lịch #1/#2/#3/#6 `CONFIRMED`, các đèn tắt (`desired_state=OFF`). Đèn Aurora-01 và Studio có `reported_state=OFF`, `online=true` do **thiết bị mô phỏng** đã phản hồi; ba đèn còn lại chưa từng được thiết bị báo.

MQTT Simulator (**KHÔNG phải ESP32 thật**): chế độ `ack` cho CONFIRMED; chế độ `silent` → TIMEOUT; chế độ `wrong` → FAILED; thông điệp hỏng được bỏ qua; Mosquitto dừng → 503. Đã khôi phục: Mosquitto chạy, Backend tự kết nối lại, mô phỏng ở chế độ `ack`.

**Dữ liệu kiểm thử đã tạo và đã dọn (qua giao diện):** người dùng `at.tester@…`, phòng "Phòng AT", đèn `LIGHT-AT-01` (xóa cả lịch sử lệnh của đèn này, nên các dòng `device_commands` TIMEOUT/FAILED của đợt này không còn trong DB; bằng chứng nằm ở ảnh chụp và các truy vấn lúc thực hiện). Tài khoản tạm `sess.tester@…` được tạo bằng API (dựng điều kiện) rồi xóa. Lịch #14, #15 được hủy qua giao diện (giữ lại ở dạng `CANCELLED`).

## 10. Regression tự động (chạy lại sau khi sửa lỗi)

| Bộ kiểm thử | Kết quả | Ghi chú |
|---|---|---|
| Backend `npm test` (63 test: xác thực, phân quyền, CRUD, đặt phòng đồng thời, MQTT mô phỏng, broker offline, migration + rollback) | **PASS 63/63** | |
| Mobile unit | **PASS 107/107** | |
| ESLint / Typecheck | **PASS** | 0 vấn đề |
| Playwright DEMO (toàn bộ bộ test) | **PASS 59, 0 lỗi, 15 skipped** | 15 skipped = `nfc.spec.js` (NFC tắt theo cờ, `E2E_NFC` không đặt) |
| Playwright REAL (Backend thật) | **PASS 23/23** | |
| `live:check` | **PASS 15/15** | |
| `live:devices` | **PASS 10/10**, 1 SKIP | SKIP: không có đèn báo offline để thử chặn phía Mobile |
| Web bundle (DEMO + REAL) | **PASS** | |
| Android JS bundle | **PASS** | chỉ bundle JS, chưa chạy trên điện thoại |
| `npx expo-doctor` | **FAIL đã biết (19/20)** | không đổi |

Log: `artifacts/final-acceptance/*.log`, tóm tắt `regression-summary.log`.

## 11. Lỗi phát hiện, nguyên nhân, cách sửa

| # | Phát hiện | Nguyên nhân | Xử lý |
|---|---|---|---|
| 1 | **Lịch đã hủy hiện trong mục "Sắp tới"** của Employee ("Sắp tới 10 lịch" gồm 7 lịch đã hủy) | `MyBookingsScreen` chỉ lọc theo giờ kết thúc, không xét trạng thái | Sửa [MyBookingsScreen.js](../../src/screens/MyBookingsScreen.js): lịch hủy thành mục riêng "Đã hủy"; "Sắp tới" chỉ gồm lịch chưa hủy. Đã khởi động lại luồng và kiểm tra lại trên Chrome ("Sắp tới 5 lịch", "Đã hủy 7 lịch"); regression đạt |
| 2 | **Sự cố do chính tôi gây ra:** lệnh `curl PATCH /auth/me` (thử tự nâng quyền) gửi chữ tiếng Việt qua Git Bash làm tên Employee bị ghi thành "Nh?n vi?n Th? nghi?m" | Encoding của Git Bash; Backend hợp lệ nên chấp nhận | Phát hiện qua lời chào "nghi?m", **khôi phục đúng từng byte** bằng SQL từ file UTF-8 (xác minh hex trùng); `snapshot --compare` sau đó OK. Bài học: không gửi tiếng Việt qua Bash; dùng file/Write |
| 3 | Báo cáo trước ghi "GIF không có trên đĩa" | GIF nằm ở `D:\Downloads` (tôi đã tìm nhầm ổ) | Đã sao chép 3 GIF vào `artifacts/` |

Quan sát **chưa sửa** (không phải lỗi chức năng, ghi để cân nhắc): (a) form Đăng nhập trống chỉ hiện lỗi email trước, lỗi mật khẩu hiện sau; (b) dải "Đã kết nối hệ thống" ở đầu màn hình là nhãn tĩnh, vẫn hiện khi Backend tắt (nội dung bên dưới báo lỗi đúng); (c) khi phiên bị vô hiệu, ứng dụng về Đăng nhập **không có thông báo giải thích**; (d) nút Back của trình duyệt trên web thoát khỏi ứng dụng và mất phiên (điều hướng nội bộ không dùng history); (e) lời chào lấy từ cuối của họ tên viết thường ("nghiệm"); (f) danh sách lịch của Admin sắp theo giờ bắt đầu giảm dần nên lịch đã hủy ở năm xa hiện trước lịch sắp tới; (g) Employee chưa có nút sửa/hủy lịch của mình dù Backend cho phép.

## 12. Minh chứng

- Ảnh: [artifacts/final-acceptance/screenshots/](../../artifacts/final-acceptance/screenshots/) — **106 ảnh** đã xác minh tồn tại trên đĩa. Ô mật khẩu được công cụ che; không có JWT/secret trong ảnh.
- GIF: [artifacts/final-acceptance/gifs/final_acceptance_admin_flow.gif](../../artifacts/final-acceptance/gifs/final_acceptance_admin_flow.gif) (6 khung: đăng nhập Admin → các tab; 365 KB, tồn tại trên đĩa). Hai GIF của đợt trước nằm ở `artifacts/interactive-e2e/gifs/`. GIF này ngắn; các luồng dài được lưu bằng ảnh.
- Dữ liệu: `snapshot_before/after/final.json`; log regression trong cùng thư mục.

## 13. Giới hạn còn tồn tại và mức sẵn sàng bàn giao

- **Chưa kiểm chứng:** ESP32 thật, Workup SDK, điện thoại Android thật/Expo Go thật, bền phiên trên native, JWT hết hạn tự nhiên, bảo vệ Admin cuối cùng qua giao diện. Không tuyên bố các mục này PASS.
- Hợp đồng MQTT là **đề xuất**, chưa được Đức Tài/Lê Nho Tuấn/Đoàn Tuấn xác nhận ([IOT_MQTT_CONTRACT.md](../architecture/IOT_MQTT_CONTRACT.md)).
- Chưa có thông báo (đổi mật khẩu trên giao diện đã bổ sung ở Final Polish), TLS, refresh token, xác thực nguồn MQTT; Backend là bản clone cục bộ, chưa được Kiệt xem xét.

**Mức sẵn sàng:** đủ để **trình diễn cho giảng viên ở REAL MODE trên máy này** (Admin quản lý đủ 4 nhóm, Employee đặt phòng và điều khiển đèn có phân quyền, dữ liệu lưu PostgreSQL, thiết bị xác nhận bằng mô phỏng — cần nói rõ đó là mô phỏng). **Chưa sẵn sàng** để tuyên bố tích hợp phần cứng/Android thật hoặc để triển khai ngoài máy cục bộ cho tới khi hoàn tất các mục "chưa kiểm chứng" ở trên và Kiệt xem xét Backend.

## 14. Trạng thái hệ thống sau kiểm thử

Backend `:3000`, Metro `:8081`, PostgreSQL, Mosquitto và thiết bị mô phỏng (chế độ `ack`) đang chạy. Không `git add/commit/push`, không đổi branch/remote, không EAS Build, không xóa Database.

## 15. Cập nhật 07/12/2026 — Nghiệm thu thủ công Android thật và Chrome

### 15.1 Nghiệm thu thủ công trên Android thật (Expo Go + Wokwi + Office 3D) — do chủ dự án thực hiện, 07/12/2026
33 ca: **32 PASS, 1 FAIL, 0 NOT TESTED** (96,97 %). A Authentication 4/4 · B Admin 4/4 · C Booking & phân quyền 4/4 · D Điều khiển IoT 10/10 · E Môi trường 3/3 · F Office 3D 5/5 · G Kết nối & phục hồi 2/3 (G02, G03 PASS). Đây là kết quả kiểm thử của chủ dự án trên máy hiện tại; không phải kiểm thử độc lập trên máy khác, và không phải ESP32 vật lý (Wokwi mô phỏng).

**G01 (dừng Wokwi, chờ hết thời gian phát hiện mất kết nối) — FAIL, đã sửa phía Mobile, CHƯA kiểm thử lại.**
- *Bằng chứng log broker:* Wokwi Stop không đóng socket TCP; Mosquitto phát hiện sau `1,5 × keepalive 60 s = 90 s` kể từ gói cuối (`disconnected: exceeded timeout`), rồi phát Last Will `offline`. Bốn thiết bị điều khiển bị ngắt lúc 13:14:22–13:14:34 (60–90 s sau khi dừng, tùy thời điểm heartbeat 30 s cuối); cảm biến DHT22 (gửi mỗi 5 s) bị ngắt muộn nhất, đúng 90 s sau khi dừng, tức là **gần như đúng lúc Wokwi được khởi động lại (13:14:36, "session taken over")** nên cảm biến chưa kịp OFFLINE.
- *Kiểm chứng Backend độc lập (không cần Wokwi):* client MQTT có Last Will, keepalive 10 s, bị câm (socket mở, không gửi gói) → broker ngắt sau 15 s → Backend (đã tích hợp Workup) báo `connectivity=OFFLINE` sau 15,6 s. Chuỗi broker → Last Will → Backend → API đúng thiết kế; TTL bằng chứng online 150 s không tham gia khi có Last Will. Workup SDK không nằm trên đường availability/state (vẫn qua dispatcher của `MqttService`), không ảnh hưởng.
- *Nguyên nhân phía giao diện (đọc mã):* mô hình 3D tự làm mới 2 s, nhưng các màn hình Mobile hiển thị danh sách thiết bị (Thiết bị, Chi tiết phòng, Tổng quan nhân viên, Quản trị → Thiết bị) chỉ tải lại khi vào/focus màn hình, **không làm mới định kỳ** (chỉ phần Môi trường có polling). Màn hình đang mở vì vậy giữ "Online" cũ cho tới khi người dùng chuyển màn hình/kéo làm mới.
- *Sửa:* thêm `useAutoRefresh` (`src/hooks/useResource.js`, làm mới im lặng mỗi 8 s chỉ khi màn hình đang focus, không chồng yêu cầu) và gắn vào 4 danh sách thiết bị trên. Không đổi Backend, MQTT, firmware hay giao diện. Lint và typecheck sạch.
- *Giới hạn thời gian phát hiện (đúng thiết kế, không phải lỗi):* sau khi dừng Wokwi, thiết bị điều khiển OFFLINE sau 60–90 s, cảm biến sau ≈ 90 s, cộng ≤ 8 s làm mới giao diện (3D ≤ 2 s). Cần chờ **≥ 100 s** mới kết luận.
- *Chưa có bằng chứng kiểm thử lại trên Wokwi thật nên G01 vẫn ghi FAIL cho tới khi chủ dự án chạy lại:* mở app (Admin → Thiết bị → Phòng Studio), Stop Wokwi, chờ 100 s, kỳ vọng cả 5 thiết bị `*-WOKWI-01` "Offline" mà không cần chuyển màn hình; Start lại, kỳ vọng Online trong ≤ 15 s.

### 15.2 Kiểm thử Google Chrome thật (Playwright, REAL MODE) — 07/12/2026, máy phát triển
Hệ thống thật: Expo Web, NestJS đã tích hợp Workup, PostgreSQL, Mosquitto (xác thực + ACL), Wokwi ESP32 đang chạy, Office 3D; không dùng API/MQTT giả. Chạy `playwright.browser.config.js` (3 file spec): **14 ca — 13 PASS, 0 FAIL, 1 SKIP (ca 5 lỗi thời đã ghi nhận), 0 BLOCKED**; ca đã chạy đạt 13/13 (100 %). Phạm vi: Backend/Swagger/DB/MQTT sẵn sàng; đăng nhập và bố cục 4 viewport (360×800, 390×844, 412×915, desktop); sai mật khẩu và Backend không phản hồi; Employee đặt phòng lưu thật vào PostgreSQL, trùng lịch bị từ chối; điều khiển bị từ chối khi không có lịch; Admin điều khiển đèn/điều hòa (+ nhiệt độ)/quạt (3 mức)/máy chiếu Wokwi, trạng thái app = PostgreSQL; phân quyền Admin/Employee, hết phiên, mất kết nối; Employee xem Phòng Studio, môi trường DHT22; Office 3D điều khiển 4 thiết bị Wokwi qua Backend. Lỗi JS Console/request thất bại/request không JWT: 0 (các ca tự kiểm tra). Đây **không phải** 33 ca Android thật và không thay thế chúng; chưa duyệt từng nút của mọi màn hình ngoài các luồng trên.

Ảnh chụp cho PowerPoint (Chrome thật, không có mật khẩu/token): `SmartOffice-Mobile/artifacts/presentation/` — 01-login, 02-admin-dashboard, 03-employee-dashboard, 04-user-management, 05-room-management, 06-booking-management, 07-device-management, 08/08b-device-control (lệnh xác nhận từ Wokwi), 09-environment-monitoring (DHT22), 11-office-3d, 12-swagger-api. **Thiếu ảnh Wokwi Simulation** (cửa sổ Wokwi trong VS Code cần chủ dự án chụp thủ công).

### 15.3 Kiểm thử lại G01 — thành công (07/12/2026, chủ dự án)
- Lần kiểm thử đầu (mục 15.1): 32/33, G01 FAIL. **Giữ nguyên làm lịch sử.**
- Kiểm thử lại sau khi sửa phía Mobile (`useAutoRefresh`): **G01 PASS**. Wokwi chuyển Offline đúng khi dừng và Online khi khởi động lại.
- Hạn chế được chấp nhận: thời gian phát hiện Offline khá lâu do MQTT keepalive 60 giây (broker phát hiện sau ~90 giây). Không thay đổi cấu hình keepalive trước buổi bảo vệ.
- **Kết quả cuối cùng (manual Android thật + Wokwi + Office 3D): 33 ca — 33 PASS, 0 FAIL, 0 NOT TESTED, 100 %.**
- Kiểm thử này do chủ dự án thực hiện trên máy hiện tại, không phải kiểm thử độc lập trên máy khác, và không phải ESP32 vật lý.
