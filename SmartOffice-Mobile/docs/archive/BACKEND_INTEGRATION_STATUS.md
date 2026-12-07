> **BẢN LỊCH SỬ (28/11/2026):** Tài liệu này mô tả tích hợp với Backend gốc commit de54948. Hiện trạng thực tế sau khi hoàn thiện Backend cục bộ: xem [FULLSTACK_IMPLEMENTATION_REPORT.md](../implementation/FULLSTACK_IMPLEMENTATION_REPORT.md), [API_CONTRACT.md](../architecture/API_CONTRACT.md) và [FULLSTACK_TEST_REPORT.md](../testing/FULLSTACK_TEST_REPORT.md).

# Trạng thái tích hợp Backend của Kiệt

## Cập nhật 28/11/2026 — giao diện quản trị (Admin) và phân quyền

**Backend đối chiếu vẫn là commit `de54948`** (không đổi). Role là chuỗi tự do (`EMPLOYEE` mặc định, `ADMIN` theo quy ước), JWT có claim `role`, nhưng **không endpoint nào kiểm tra vai trò**; không có API sửa/khóa/xóa người dùng, sửa/xóa phòng và thiết bị, hủy/sửa booking. Một số API ghi (tạo người dùng, tạo phòng) không yêu cầu xác thực. Vì vậy Mobile **chỉ mở ở REAL MODE** các thao tác đọc phòng/thiết bị và điều khiển đèn (đã mở cho mọi tài khoản); mọi thao tác quản trị còn lại bị chặn kèm lý do và không có hàm gọi trong Real Adapter. Ma trận đầy đủ: [ADMIN_API_MAPPING.md](ADMIN_API_MAPPING.md). Báo cáo: [ADMIN_IMPLEMENTATION_REPORT.md](../implementation/ADMIN_IMPLEMENTATION_REPORT.md), [ADMIN_TEST_REPORT.md](../testing/ADMIN_TEST_REPORT.md). Bằng chứng và đề xuất cho Kiệt: tài liệu riêng trong `private-handoff/` (không nằm trong repository). Kiểm thử REAL với tài khoản ADMIN và EMPLOYEE thật: 27/27 PASS (web, Backend cục bộ).

---

## Cập nhật 27/11/2026 — phạm vi mới (quản lý phòng + điều khiển thiết bị) và API thiết bị

**Commit Backend đối chiếu: `de54948fc79fa2fc365d4b70df898e4589fbdf7a`** (23/11/2026) — vẫn là commit mới nhất trên `main` ngày 27/11 (`git ls-remote`: một nhánh duy nhất). **Không có thay đổi Backend** kể từ lần tích hợp 24/11. Đã clone bản sao tạm, chạy Backend thật (Nest + Postgres + Mosquitto qua Docker), kiểm thử rồi xóa.

Phạm vi đổi: NFC/điểm danh ngoài phạm vi ([PROJECT_SCOPE_CHANGE.md](../architecture/PROJECT_SCOPE_CHANGE.md)); thêm quản lý/điều khiển thiết bị.

### Room / Device / MQTT — đã xác minh

| Mục | Kết quả (source + chạy thật) |
|---|---|
| Room model | `{ id, name, capacity, status='AVAILABLE' }` — **không có** khóa quan hệ tới thiết bị; thiết bị trỏ về phòng bằng `device.roomId` |
| Device model | `{ id:int, deviceCode (unique), name, type (LIGHT/AC/RFID_READER/SENSOR), roomId:int\|null, status }`; **không có** `updatedAt`/`lastSeenAt` |
| Device status | Một cột `status` trộn `ON/OFF` và `ONLINE/OFFLINE`; mặc định `OFF`; không validate |
| `GET /devices` | JWT bắt buộc (401 nếu thiếu). Mảng thiết bị, không lọc theo phòng, **thứ tự không ổn định** sau UPDATE |
| `PATCH /devices/:id/control` | JWT; body `{status}`. Ghi DB rồi publish MQTT; trả thiết bị với status vừa ghi. Chấp nhận mọi chuỗi; MQTT mất kết nối vẫn 200; id lạ → 200 thân rỗng; không body → 500 |
| `POST /devices` | JWT; tạo thiết bị (không kiểm quyền) |
| MQTT publish | `office/devices/{deviceCode}/control` payload `{"status":"ON"}` — **quan sát được** trên Mosquitto cục bộ |
| MQTT subscribe | `office/+/telemetry` (chỉ **log**, không lưu/không đẩy cho Mobile) và `office/rfid/scan` (bật mọi thiết bị trong phòng của booking đang hiệu lực) |
| Broker | `mqtt://localhost:1883` cố định trong code, không xác thực/TLS |
| Nhận trạng thái thực tế từ ESP32 | **Không có.** Không có `reportedState`, `commandId` hay ack |
| Workup SDK | Không thấy trong Backend; **chưa có thông tin** |

### Mobile đã tích hợp gì

`GET /devices` và `PATCH /devices/:id/control` được nối ở REAL MODE (`backendContract.js`: `deviceList`, `deviceControl` = true; `deviceAck` = **false**). Kết quả lệnh luôn hiển thị là **"đã gửi/ghi nhận — chưa xác nhận từ thiết bị"**; Mobile không bao giờ báo "đã bật/tắt" ở REAL. `live-device-check.cjs` 11/11 PASS; Playwright REAL 18/18. Chi tiết: [IOT_IMPLEMENTATION_REPORT.md](../implementation/IOT_IMPLEMENTATION_REPORT.md), [IOT_TEST_REPORT.md](../testing/IOT_TEST_REPORT.md). Câu hỏi cho từng thành viên: [IOT_DEVICE_CONTROL_REQUIREMENTS.md](../architecture/IOT_DEVICE_CONTROL_REQUIREMENTS.md). Lỗi/thiếu sót Backend (mục 9) gửi Kiệt: tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository).

Các vấn đề bảo mật Backend đã phát hiện (xem tài liệu riêng gửi Kiệt (`private-handoff/BACKEND_ISSUES_FOR_KIET.md`, **không** nằm trong repository)) **vẫn còn nguyên** ở commit này và vẫn đang được theo dõi.

---


Ngày cập nhật: 24/11/2026. **Đã tích hợp và kiểm thử thật với Backend của Kiệt trên máy tính (PASS); trên điện thoại Android: NOT VERIFIED.**

## Cập nhật 24/11/2026 — tích hợp REAL API

Đã đọc source Backend (`tuankietjr011/smart-office-backend`, commit `de54948`) và chạy Backend thật (Postgres + Mosquitto theo `docker-compose.yml`) để xác minh route/DTO/phản hồi. Mobile đã kết nối: **đăng nhập, danh sách phòng, chi tiết phòng (từ danh sách), tạo booking, booking của tôi, Dashboard**. Kết quả: script gọi Backend thật 12/12, Playwright REAL 10/10, unit 63/63. Chi tiết: [REAL_API_TESTING_GUIDE.md](../guides/REAL_API_TESTING_GUIDE.md).

Chưa tích hợp được vì Backend chưa có: hồ sơ `GET /auth/me`, `GET /rooms/:id`, booking theo người dùng (`/bookings/me`), lưu `title/attendeeCount`, vị trí/tiện ích phòng, API check-in NFC. Đồng thời Backend có các lỗ hổng bảo mật nghiêm trọng (booking/users không cần đăng nhập, lộ mã băm mật khẩu, tạo ADMIN không cần xác thực…). Toàn bộ yêu cầu gửi Kiệt: **tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository)**.

`src/config/backendContract.js` được đặt `confirmed: true` dựa trên **xác minh thực tế trên mã nguồn và server chạy thật**, không phải văn bản contract do Kiệt phê duyệt; cần Kiệt xác nhận chính thức.

---

## Nội dung cũ (23/11/2026, trước khi có source Backend — giữ để tham khảo, đã lỗi thời ở các mục nói "chưa có")

## Những gì đã kiểm tra

Đã đối chiếu tài liệu Lab 1. Không có source Backend Smart Office, OpenAPI/Swagger, Postman Collection, URL hoặc bằng chứng xác nhận contract được bàn giao trong workspace khảo sát. Tên route trong Lab 1 vẫn là dự thảo, không phải endpoint đang hoạt động. Không dò gọi server tùy ý.

## Nhu cầu bàn giao theo nhóm chức năng

| Chức năng | Kiệt cần xác nhận/cung cấp | Mobile hiện có |
|---|---|---|
| Login | Method/path thật, request, token/user response, validation và lỗi | UI + Mock; Real Adapter chờ mapping |
| Profile/phiên | User model, Bearer/cơ chế khác, hết hạn, refresh nếu có, logout/revoke | SecureStore wrapper, xử lý 401, logout local |
| Danh sách phòng | JSON, pagination, filter, nghĩa status, vị trí/sức chứa | List/search DEMO; tìm kiếm real chỉ bật khi được xác nhận |
| Chi tiết phòng | ID, JSON, amenities, 403/404 | UI và adapter chờ mapping |
| Tạo booking | DTO, bắt buộc/tùy chọn, timezone, conflict, trạng thái response, chống trùng/retry | Form + validation + mock conflict/timeout |
| My bookings | Phạm vi theo user, JSON, sort/pagination, chi tiết trả trong list | UI list/expand, không thêm API chi tiết |
| Dashboard | KPI toàn hệ thống hay danh sách đầy đủ; nguồn lịch sắp tới | KPI có nguồn DEMO; real chưa có KPI xác nhận |

## Bật Real API Mode sau khi có bàn giao

1. Kiệt và Mạnh đối chiếu contract thật với nhu cầu Mobile; ghi version/ngày/người duyệt và khác biệt. Không chỉ bật cờ confirmed dựa trên bản nháp.
2. Điền đường dẫn đã xác nhận trong `src/config/backendContract.js`; không chứa host hoặc credential trong path. `roomDetail` hiện hỗ trợ placeholder nội bộ `:id`; điều chỉnh adapter nếu contract thật khác.
3. Cập nhật `realAdapter.js`: request DTO, wrapper response, model ID/capacity/datetime/status và pagination đúng API thật. Hiện adapter dùng model nội bộ ban đầu để kiểm tra dữ liệu, không bảo đảm khớp Backend.
4. Xác nhận `capabilities.completeRoomsList` chỉ khi response đủ toàn bộ phòng; `clientRoomSearch` chỉ khi tìm kiếm trên danh sách đã tải có ý nghĩa đúng. Nếu cần search/pagination server, phải triển khai theo contract đã duyệt.
5. Cấu hình `.env` từ mẫu bằng URL Kiệt/D. Tuấn bàn giao, đặt `EXPO_PUBLIC_APP_MODE=real`; đặt version và confirmed sau review. Restart Expo để nạp cấu hình.
6. Test login → profile → list/detail phòng → booking → My bookings với tài khoản test; ghi output đã che token và bằng chứng riêng. Kiểm tra 401/403/404/409/422 và lỗi mạng.

Hiện guard yêu cầu cấu hình đủ 6 năng lực API cốt lõi. Nếu Backend bàn giao từng phần thì điều chỉnh guard theo phạm vi được nhóm duyệt, không điền route giả để vượt guard.

## Mạng và bảo mật

- Android Emulator chuẩn truy cập server Windows local qua địa chỉ host phù hợp (thường `10.0.2.2`); URL/port phải do owner xác nhận, không coi đây là URL server đã bàn giao.
- Native app không dùng CORS như browser; khi kiểm thử Expo web, Kiệt cần cấu hình CORS phù hợp cho môi trường đó.
- Ưu tiên HTTPS được cấu hình đúng. HTTP cleartext/certificate trên Android cần kiểm tra theo build thật; không tự tắt bảo mật toàn cục.
- Token thật lưu SecureStore trên Android/iOS, không lưu password. Web chỉ giữ token trong memory; reload cần đăng nhập lại.
- Chưa triển khai refresh/revoke vì chưa có contract. Logout hiện xóa phiên local. Cần kiểm thử restore token và lỗi SecureStore trên thiết bị thật/emulator.
- `EXPO_PUBLIC_*` là cấu hình công khai trong bundle; không đặt private key, broker password hay secret Backend vào đó.

## Quy tắc booking đang chờ

Backend quyết định trùng lịch. Kiệt cần chốt đặt quá khứ/giới hạn thời gian (App hiện chặn client-side giờ bắt đầu trước thời điểm hiện tại, tính theo phút, múi giờ UTC+07 — chỉ là kiểm tra UX tạm thời; nếu Backend cho phép đặt quá khứ hoặc có giờ làm việc/khoảng đặt tối đa thì phải đổi `validateBooking` theo contract), đầu mút hai lịch, quyền đặt, validation số người, ID và idempotency. Form hiện dùng số người bắt buộc theo nhu cầu UI; DTO cuối cùng phải điều chỉnh theo contract thật. Sau timeout hoặc lỗi không xác định, app không tự gửi lại; cần xem lịch trước. Không có endpoint mới nào được tạo để xử lý các điểm chưa chốt.


## NFC check-in (dự thảo, chưa được xác nhận)

Mobile đã có Mock Adapter và Real Adapter **bị chặn** cho hai thao tác `resolveLocation` và `checkIn`. Đường dẫn nằm trong `contract.checkIn` (`confirmed: false`, đường dẫn rỗng) tách riêng khỏi 6 endpoint tối thiểu. Không endpoint check-in nào được tạo hay gọi. Kiệt cần xem [NFC_CHECKIN_API_DRAFT.md](nfc/NFC_CHECKIN_API_DRAFT.md): định dạng thẻ, hai bước resolve/submit, mã lỗi, idempotency theo `requestId`, và **bắt buộc chống clone/replay ở Backend** (thẻ NDEF tĩnh/UID không phải bằng chứng xác thực; không dùng NFC để mở cửa).
