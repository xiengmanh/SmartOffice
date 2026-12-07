# Báo cáo tích hợp cuối — Smart Office (05/12/2026)

Phạm vi phiên: khôi phục hệ thống, nghiệm thu Wokwi (sơ đồ mới), rà Mobile/3D, tài liệu ESP32 thật/Workup, slide, bàn giao. Không git add/commit/push, không reset DB, không đổi mật khẩu, không EAS Build, không dịch vụ trả phí.

## 1. Luồng đã kiểm chứng đầu-cuối
```
Mobile (Expo Web) / Mô hình 3D ──REST+JWT──▶ Backend NestJS (RBAC) ──▶ PostgreSQL
                                                │ MQTT (xác thực + ACL, 127.0.0.1)
                                                ▼
                                   Mosquitto ◀──▶ ESP32 (Wokwi): 4 LED + DHT22 + OLED
```
- Lệnh: app → `PATCH /devices/:id/control` → MQTT `control` → ESP32 ghi GPIO, đọc lại chân → MQTT `state` (đúng `commandId` + cài đặt) → Backend `CONFIRMED` → app/3D đổi hiệu ứng.
- Cảm biến: DHT22 → MQTT `telemetry` mỗi 5 s → `devices.last_telemetry` + `sensor_readings` (≤ 1 dòng/phút) → `GET /environment` → Dashboard, Chi tiết phòng, mô hình 3D, OLED.

## 2. Kết quả kiểm thử mới (chạy ngày 05/12/2026)
> Cập nhật sau bản sửa kết nối thiết bị (mục 6): Backend **81/81**, Mobile **132/132**, Playwright browser-real **13 PASS · 1 bỏ qua · 0 FAIL** (test 4 đã PASS). Bảng dưới là lượt chạy trước bản sửa.

| Bộ | Kết quả |
|---|---|
| Backend `npm test` | **74/74 PASS** |
| Mobile `npm test` | **129/129 PASS**; lint sạch; typecheck sạch |
| Firmware `python -m platformio run` | **SUCCESS** (RAM 15.7%, Flash 75.2%) |
| Wokwi đợt 2 | **16/16 PASS** — chi tiết `SmartOffice-Wokwi/docs/reports/WOKWI_TEST_REPORT.md` |
| Playwright `visualization.spec.js` (3D + 4 thiết bị Wokwi) | **PASS** |
| Playwright `multidevice-app.spec.js` (app + Wokwi, RBAC 403) | **PASS** (2/2) |
| Playwright `journey.spec.js` (REAL mode, 360/390/412/desktop) | test 0–3 PASS (bố cục 4 kích thước, Admin, đặt phòng/trùng lịch); test 6 (phân quyền, phiên, mất kết nối) PASS; **test 4 FAIL** (xem 4.1); test 5 **bỏ qua** (lỗi thời, xem 3) |

## 3. Lỗi phát hiện và đã sửa
| # | Lỗi | Sửa | File |
|---|---|---|---|
| 1 | Thiết bị Wokwi chập chờn offline khi mô phỏng chạy chậm (broker `exceeded timeout`) | keepalive 15 → 60 s | `SmartOffice-Wokwi/src/main.cpp` |
| 2 | Log Serial lệch bậc thang trong terminal Wokwi | `\n` → `\r\n` | `main.cpp` |
| 3 | Dây OLED đè lên màn hình trong sơ đồ | đổi đường dây | `SmartOffice-Wokwi/diagram.json` |
| 4 | Nút lồng trong nút (HTML không hợp lệ, cảnh báo React) ở thẻ "Lịch của tôi" khi mở rộng | tách vùng bấm mở rộng khỏi nút Sửa/Hủy | `src/screens/MyBookingsScreen.js` |
| 5 | Admin Dashboard ghi "N đèn bật" nhưng đếm mọi thiết bị | "N thiết bị bật" | `src/screens/admin/AdminDashboardScreen.js` |
| 6 | Nhãn phòng 3D nổi cao ở tường sau → trông như thuộc phòng phía sau | hạ và đặt trong phòng | `visualization/app.js` |
| 7 | `start-system.ps1 -Visualization` sai đường dẫn (`scriptsserve-…`) | sửa đường dẫn | `smart-office-env/start-system.ps1` |
| 8 | Test REAL dùng MQTT ẩn danh (broker đã bắt buộc xác thực) | dùng tài khoản chỉ đọc `monitor` | `tests/browser-real/journey.spec.js` |
| 9 | Test coi phép thử kết nối `GET /` (không token, có chủ đích) là request thiếu xác thực | thêm ngoại lệ riêng cho `GET /` | `journey.spec.js` |
| 11 | Màn Admin Thiết bị: khung "Trạng thái đèn"; tiêu đề "10 thiết bị" lệch với Dashboard (11, gồm cảm biến) | "Trạng thái thiết bị"; "N thiết bị điều khiển" | `src/screens/admin/AdminDevicesScreen.js` |
| 10 | Test 5 khẳng định Admin "chưa khả dụng" (từ giai đoạn chỉ đọc) | `test.skip` kèm lý do; chức năng Admin đã có test riêng | `journey.spec.js` |

Bổ sung: `wokwi.toml` thêm `rfc2217ServerPort = 4000` (chỉ localhost); công cụ `tools/control.cjs`, `tools/serial-console.cjs`.

## 4. Vấn đề còn tồn tại
1. ~~**Trạng thái cũ của thiết bị mô phỏng**~~ — **ĐÃ SỬA**, xem mục 6. Mô tả ban đầu: **Trạng thái cũ của thiết bị mô phỏng (có từ trước):** hai đèn Aurora (`LIGHT-AUR-01/02`) vẫn "Online · Đang bật" từ lần mô phỏng MQTT ngày 30/11. Broker dừng nên Last Will không được gửi, và mô phỏng cũ không có heartbeat. Hệ quả: app hiện trạng thái báo cuối cùng; bấm điều khiển sẽ ra `TIMEOUT` (không có xác nhận giả). Đây là nguyên nhân test 4 FAIL.
   - Đề xuất sửa (chưa làm để tránh rủi ro trước demo): khi Backend kết nối lại MQTT, đặt `online = null` cho thiết bị trước khi subscribe, rồi để availability retained/heartbeat cập nhật lại; hoặc thêm heartbeat vào mô phỏng cũ.
2. Offline của ESP32 khi Wokwi bị dừng mà socket không đóng: phát hiện trong ≤ 90 s (đánh đổi của keepalive 60 s).
3. Android thật, ESP32 vật lý, Workup: **NOT VERIFIED**.
4. Dữ liệu: người dùng/phòng/thiết bị giữ nguyên (4/5/11). Bảng `bookings` 33 → 36 do test Playwright tạo lịch thử ở năm 2032–2037 (đúng thiết kế test, không xóa). `device_commands` và `sensor_readings` tăng theo kiểm thử.

## 5. Minh chứng
- Wokwi: `SmartOffice-Wokwi/artifacts/wokwi-integration/v2/` (ảnh 01–12 bốn LED + OLED, `20-dht22-…png`, `30-3d-…jpg`, `31-3d-…jpg`, `control-sequence.jsonl`, `mqtt-monitor.log`, `serial-gpio-mismatch.log`, `serial-mqtt-reconnect.log`).
- 3D: `artifacts/visualization/05-label-fix-studio-2026-12-05.jpg`.
- Playwright: `artifacts/browser-real/` (ảnh do test tạo, không chứa mật khẩu/token).
- Patch Backend: `smart-office-env/backups/backend-handoff-2026-12-05.patch` (tạo lại sau bản sửa kết nối: 68 file).

## 6. Sửa lỗi tính nhất quán trạng thái kết nối thiết bị (05/12/2026, phiên chiều)
**Nguyên nhân gốc** (hai đèn Aurora "Online · Đang bật" từ 30/11):
1. `devices.online` là cờ lưu vĩnh viễn trong DB và được trả thẳng ra API như sự thật hiện tại — không có hạn, không gắn với phiên broker.
2. Mô phỏng MQTT cũ chỉ phát `availability: online` một lần, **không heartbeat, không Last Will**; khi bị dừng (và broker Docker dừng, `persistence false`) không có tin `offline` nào → DB giữ `online = true` mãi.
3. Backend không xét chính kết nối broker của nó: mất broker vẫn trả "online".
4. Tin retained được coi như bằng chứng sống mới (làm mới `lastSeenAt`).
5. Phát hiện thêm khi viết test: các handler MQTT `save()` **cả bản ghi**, nên tin `state` và `availability` tới đồng thời (vd. retained khi kết nối lại) ghi đè nhau — `reported_state` có thể bị trả về giá trị cũ.

**Giải pháp** (không đổi schema, không đổi ACL/RBAC/xác nhận lệnh):
- Backend tính `connectivity` = `ONLINE | OFFLINE | UNKNOWN` khi đọc (`devicePresence`): ONLINE chỉ khi có bằng chứng trực tiếp trong **phiên broker hiện tại** và chưa quá `DEVICE_PRESENCE_TTL_MS` (150 s); OFFLINE khi có tin offline/Last Will; UNKNOWN khi bằng chứng cũ/hết hạn hoặc Backend mất broker. `online` suy ra từ đó. `reportedState` không bao giờ bị ghi đè.
- Tin retained: cập nhật bật/tắt báo cuối nhưng không làm ONLINE và không xác nhận lệnh.
- Handler cập nhật đúng cột (`update`) thay vì `save()` cả bản ghi.
- Mobile: chỉ hiện "Đang bật/tắt" khi ONLINE; ngược lại "Báo cuối: bật/tắt" + "Chưa rõ kết nối"/"Offline"; Dashboard chỉ đếm thiết bị bật có kết nối đã xác minh. Mô hình 3D: hiệu ứng chỉ khi ONLINE; nhãn "Chưa rõ kết nối · báo cuối BẬT".
- Mô phỏng MQTT cũ: thêm heartbeat 30 s; loại trừ mọi thiết bị `-WOKWI-`.

**Kiểm chứng trên hệ thống thật** (`SmartOffice-Wokwi/tools/presence.cjs`): sau khi khởi động lại Backend, 6 đèn mô phỏng cũ = UNKNOWN (giữ `reported_state`); 4 thiết bị Wokwi UNKNOWN → ONLINE ngay khi heartbeat tới (~15 s); cảm biến ONLINE nhờ telemetry. Mô hình 3D: Phòng Aurora không còn sáng, hiện "Chưa rõ kết nối · Báo cuối: bật" (`artifacts/visualization/06-aurora-unknown-connectivity-2026-12-05.jpg`).

**Kiểm thử:** Backend 81/81 (thêm 7 test `test/connectivity.test.js`: hàm thuần, bằng chứng phiên trước, retained, heartbeat → hết hạn, Last Will, Backend mất broker); Mobile 132/132 (thêm 3 test; cập nhật 2 kỳ vọng cũ mã hóa hành vi đã thay đổi); Playwright 13 PASS / 1 bỏ qua.

**Test 5 (bỏ qua) — đã xác minh lại:** test khẳng định Admin "Danh sách người dùng chưa khả dụng", không có "Thêm người dùng"/"Thêm phòng"/"Thêm thiết bị", lịch đặt toàn hệ thống "chưa khả dụng". Ứng dụng hiện có đủ các chức năng này (nút "Thêm" ở Tài khoản/Phòng/Thiết bị, danh sách lịch toàn hệ thống) và đã có test riêng → khẳng định của test 5 trái phạm vi hiện tại; giữ trạng thái bỏ qua, không khôi phục.

**ĐÃ DỌN (checkpoint cuối, được bạn phê duyệt):** booking 36–39 đã xác minh là dữ liệu thử Playwright (Employee, Phòng Studio, "Kiem thu trinh duyet REAL") và được chuyển **CANCELLED** qua `DELETE /bookings/:id` bằng tài khoản Employee chủ lịch (không xóa bản ghi, không đụng booking khác). CSDL sau dọn: 4 người dùng, 5 phòng, 11 thiết bị, CONFIRMED 6 · CANCELLED 31 (38 lịch sau lượt chạy kiểm chứng bên dưới: CANCELLED 32). Cleanup Playwright: test 3 nay tự hủy đúng lịch do chính lượt chạy tạo (khớp người dùng, phòng, tiêu đề, ngày ngẫu nhiên của lượt) kể cả khi test lỗi, và khẳng định không còn lịch CONFIRMED của lượt đó; chạy kiểm chứng một lần: tạo id 40 → tự CANCELLED. Lịch sử cũ (mô tả trước khi dọn):

**Booking thử do Playwright tạo hôm nay:** id **36, 37, 38, 39** — Employee, Phòng Studio, tiêu đề "Kiem thu trinh duyet REAL", ngày 2032-09-26 / 2033-02-27 / 2036-05-06 / 2036-12-06, CONFIRMED. (id 39 do lượt chạy lại sau bản sửa.) Đề xuất dọn: chuyển 4 lịch sang `CANCELLED` bằng tài khoản Employee/Admin qua app hoặc API (giữ lịch sử, giống các lịch thử 28/11 id 8–32), không xóa cứng. Lưu ý: chạy lại `journey.spec.js` test 3 sẽ tạo thêm một lịch mỗi lần.

**Rủi ro còn lại:** thiết bị không có heartbeat (vd. mô phỏng cũ khi đang chạy nhưng không có lệnh) về UNKNOWN sau 150 s — đúng thiết kế nhưng có thể gây thắc mắc khi demo; thời gian chờ của app ngắn hơn hạn lệnh của Backend (app báo "Chưa xác định kết quả" trước khi DB chuyển `TIMEOUT`) — cả hai đều không khẳng định sai.
