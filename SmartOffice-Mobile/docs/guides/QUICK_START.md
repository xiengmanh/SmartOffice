# Smart Office — Khởi động nhanh (cập nhật 05/12/2026)

Máy chạy demo: Windows, Docker Desktop, Node.js, VS Code + Wokwi for VS Code (Community License), PlatformIO. Mọi dịch vụ chỉ chạy **cục bộ**. Tài khoản thử nằm trong `smart-office-env/CREDENTIALS.local.txt` (không chia sẻ, không đưa lên GitHub).

## 1. Khởi động toàn bộ hệ thống (≈ 1 phút)
```powershell
# Mở Docker Desktop trước, rồi:
D:\Study\LTDD2\Code\SmartOffice\smart-office-env\start-system.ps1 -Metro -Visualization
```
Script tự bỏ qua dịch vụ đã chạy (không khởi động trùng). Kết quả in ra:

| Dịch vụ | Địa chỉ |
|---|---|
| Backend API | `http://<IP-LAN>:3000` (Swagger: `/api`) |
| Expo (Metro) | `exp://<IP-LAN>:8081` · Web: `http://localhost:8081` |
| Mô hình 3D | `http://127.0.0.1:8090` (chỉ máy này) |
| PostgreSQL / MQTT | `127.0.0.1:5432` / `127.0.0.1:1883` (chỉ máy này, MQTT có xác thực + ACL) |

Dừng: `smart-office-env\stop-system.ps1` (giữ dữ liệu; **không** dùng `-Purge`).

> IP LAN đổi khi đổi Wi-Fi. `start-system.ps1 -Metro` tự ghi IP mới vào `.env` của Mobile (`scripts/set-lan-env.cjs`). Nếu Metro đang chạy với IP cũ: dừng hệ thống rồi chạy lại.

## 2. Mở ESP32 Wokwi
1. `code -n D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Wokwi` (cửa sổ VS Code riêng).
2. F1 → **Wokwi: Start Simulator**. Đợi Serial in 5 dòng `da ket noi`; OLED hiện `MQTT 5/5`.
3. Giữ tab Wokwi hiển thị (bị che hoặc thu nhỏ thì mô phỏng có thể tạm dừng).
4. Sửa firmware → `python -m platformio run` (Wokwi tự nạp firmware mới). Sửa `diagram.json` → Stop rồi Start lại.
5. Kiểm tra không cần giao diện: `node tools/control.cjs LIGHT-WOKWI-01 ON` → `"result":"CONFIRMED"`.

## 3. Mở mô hình 3D
`http://127.0.0.1:8090` → đăng nhập bằng tài khoản Backend → bấm vào phòng. Đồ họa **Thấp** cho máy yếu. Mô hình chỉ điều khiển qua Backend (đúng phân quyền), hiệu ứng chỉ theo trạng thái thiết bị đã xác nhận.

## 4. Chạy Mobile
- Web (nhanh): `http://localhost:8081`.
- Android thật (Expo Go): xem [ANDROID_TEST_CHECKLIST.md](ANDROID_TEST_CHECKLIST.md).

## 5. Kiểm thử
```powershell
cd D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile; npm run check          # lint + typecheck + 129 unit test
cd D:\Study\LTDD2\Code\SmartOffice\smart-office-backend; npm test              # 74 test (DB tạm, không đụng dữ liệu thật)
cd D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Wokwi; python -m platformio run # build firmware
```
Playwright REAL mode (cần hệ thống đang chạy, đặt biến `E2E_*` từ file credentials): `npx playwright test -c playwright.browser.config.js`.

## 6. Sự cố thường gặp
| Hiện tượng | Cách xử lý |
|---|---|
| `docker: error during connect` | Mở Docker Desktop, đợi biểu tượng xanh |
| Thiết bị Wokwi "Offline" | Wokwi chưa Start/đang dừng; Start lại, chờ ≤ 15 s |
| Lệnh "Chưa xác định kết quả" (TIMEOUT) | Wokwi không chạy hoặc bị tạm dừng — **đúng thiết kế**, không có xác nhận giả |
| Cảm biến "Dữ liệu cũ" | Không có số liệu mới > 30 s (Wokwi dừng) |
| Điện thoại không vào được app | Cùng Wi-Fi với máy tính? Firewall cho phép Node.js trên mạng Private? IP trong `.env` đúng chưa? |
