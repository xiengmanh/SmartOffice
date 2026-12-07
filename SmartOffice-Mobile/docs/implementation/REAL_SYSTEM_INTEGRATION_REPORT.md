# Báo cáo tích hợp hệ thống thật (REAL) cho trình diễn

Ngày: 28/11/2026 · Mobile ở **REAL MODE mặc định**, dùng Backend NestJS của Kiệt + PostgreSQL + Mosquitto chạy cục bộ. Không mật khẩu nào trong tài liệu này hay trong Git.

## 1. Backend
- Repo: `tuankietjr011/smart-office-backend`, **commit `de54948fc79fa2fc365d4b70df898e4589fbdf7a`** (23/11/2026). Đã so sánh với lần kiểm thử trước: **không có commit mới** (`git ls-remote` chỉ có `main` ở commit này).
- Clone tại `D:\Study\LTDD2\Code\SmartOffice\smart-office-backend` (cạnh `SmartOffice-Mobile`), **không sửa source** (`git status` sạch). `npm install --legacy-peer-deps` và `typescript@6` cài `--no-save` chỉ để Nest CLI chạy được.
- Môi trường chạy nằm ngoài cả hai repo: `D:\Study\LTDD2\Code\SmartOffice\smart-office-env\` (compose, script khởi chạy/dừng, seed, log, file thông tin đăng nhập cục bộ).

## 2. Bảo mật môi trường
- Backend ghi cứng JWT secret và mật khẩu DB trong source (`app.module.ts`, `auth.module.ts`, `jwt.strategy.ts`). **Không sửa được nếu không sửa source Backend**, nên giảm thiểu bằng mạng: Postgres (5432) và Mosquitto (1883) chỉ mở trên `127.0.0.1`, **không** ra LAN; Postgres bắt buộc dùng mật khẩu mặc định của Backend nhưng không truy cập được từ ngoài máy. Chỉ Backend (3000) và Metro (8081) lắng nghe trên LAN.
- JWT secret hard-code vẫn là rủi ro đã báo Kiệt; do đó **chỉ dùng trong mạng LAN cục bộ, không đưa lên Internet**.
- Tài khoản ADMIN tạo bằng cách đăng ký (bcrypt) rồi nâng role bằng SQL, **không** dùng lỗ hổng `POST /users`. Mật khẩu sinh ngẫu nhiên, lưu ở `smart-office-env\CREDENTIALS.local.txt` (ngoài Git).

## 3. Cấu hình REAL
- `src/config/appConfig.js`: mặc định `real`; chỉ `EXPO_PUBLIC_APP_MODE=demo` mới là DEMO. Không tự chuyển sang DEMO khi lỗi (đã kiểm: Backend tắt → thông báo lỗi, không có chữ DEMO).
- API Base URL **không hard-code**: `npm run env:lan` (`scripts/set-lan-env.cjs`) ghi `.env` (gitignore) với IPv4 LAN hiện tại. Thiếu URL → thông báo cấu hình rõ ràng.
- Script mới: `start:demo`, `web:demo`, `export:web` (ép DEMO cho test cũ), `env:lan`.

## 4. Dữ liệu thử nghiệm (PostgreSQL, seed idempotent `seed.cjs`)
2 tài khoản (ADMIN, EMPLOYEE), 4 phòng (Phòng họp Aurora 8 chỗ, Phòng họp Nexus 12, Phòng Focus 4, Phòng Studio 6), 5 đèn (Aurora 2, Nexus 1, Focus 1, Studio 1; trạng thái ban đầu OFF), 3 lịch đặt (2 của Employee, 1 của Admin). Dữ liệu thử nghiệm riêng, không phải người dùng thật.

## 5. Trạng thái hệ thống đang chạy (giữ nguyên, không tự tắt)
| Thành phần | Địa chỉ | Trạng thái |
|---|---|---|
| Backend API | `http://<IPv4-LAN>:3000` (hiện `192.168.2.51`) | Chạy (nền, không cửa sổ) |
| Swagger | `http://<IPv4-LAN>:3000/api` | HTTP 200 |
| Metro/Expo (Web + Expo Go) | `http://<IPv4-LAN>:8081`, `exp://<IPv4-LAN>:8081` | Chạy; bundle Android biên dịch được (5,6 MB), nhúng đúng API URL |
| PostgreSQL | `127.0.0.1:5432` (container `smart_office_postgres`, volume bền) | Chạy |
| Mosquitto | `127.0.0.1:1883` (container `smart_office_mqtt`) | Chạy; Backend đã kết nối |

## 6. Lệnh
```powershell
# Khởi chạy toàn bộ (Docker Desktop phải đang mở); thêm -Metro để chạy cả Expo/Metro
D:\Study\LTDD2\Code\SmartOffice\smart-office-env\start-system.ps1 -Metro
# Seed lại dữ liệu (an toàn chạy nhiều lần)
node D:\Study\LTDD2\Code\SmartOffice\smart-office-env\seed.cjs
# Dừng (giữ dữ liệu)   |   dừng và XÓA dữ liệu
D:\Study\LTDD2\Code\SmartOffice\smart-office-env\stop-system.ps1
D:\Study\LTDD2\Code\SmartOffice\smart-office-env\stop-system.ps1 -Purge
# Xem log: smart-office-env\logs\backend.out.log, metro.out.log
```
Nếu đổi mạng Wi-Fi (đổi IP): chạy lại `npm run env:lan` trong Mobile và khởi động lại Metro.

## 7. Chức năng REAL đã hoạt động (kiểm chứng trên Chrome + PostgreSQL + MQTT)
Đăng nhập Admin và Employee từ Database; điều hướng theo vai trò (JWT khớp role); Dashboard (số phòng, thiết bị, lịch); danh sách và chi tiết phòng; **đặt phòng lưu thật vào PostgreSQL** (đúng 1 dòng dù bấm đúp; trùng lịch bị Backend từ chối); Lịch của tôi; hồ sơ, đăng xuất; Admin xem phòng/thiết bị; **bật/tắt đèn**: Mobile → `PATCH /devices/:id/control` → Backend ghi DB → **phát MQTT `office/devices/<mã>/control` `{"status":"ON|OFF"}`** (đã bắt được bằng `mosquitto_sub` trên Broker). Giao diện luôn hiển thị "Đã gửi lệnh · chưa xác nhận từ thiết bị".

## 8. Còn bị chặn
- **Xác nhận đèn thật bật/tắt**: Backend không nhận phản hồi ESP32; chưa có ESP32/Wokwi → **chưa PASS, không được tuyên bố**.
- **Quản trị ghi/đọc toàn hệ thống** (người dùng, tạo/sửa/xóa phòng và thiết bị, danh sách/hủy/sửa lịch toàn hệ thống): Backend chưa phân quyền ADMIN và thiếu API → giao diện hiện "Chưa khả dụng" kèm lý do, không gửi request. Xem [ADMIN_API_MAPPING.md](../archive/ADMIN_API_MAPPING.md).
- Điện thoại thật, Expo Go thật: **NOT VERIFIED** (chưa thử trong phiên này).

## 9. Việc cần từng thành viên
- **Kiệt**: phân quyền ADMIN + API quản trị còn thiếu; lưu/đẩy phản hồi trạng thái ESP32; đưa secret DB/JWT/Broker ra biến môi trường (hiện hard-code nên môi trường chỉ an toàn nhờ chặn mạng).
- **Đức Tài**: topic/payload và firmware ESP32 (LED) hoặc Wokwi; Broker hiện chỉ mở `127.0.0.1` nên ESP32 trên LAN chưa kết nối được — khi có thông tin, mở listener LAN **kèm xác thực** (Backend hiện hard-code `mqtt://localhost:1883`, cần Kiệt cấu hình).
- **Lê Nho Tuấn**: vai trò và giao diện Workup SDK; Mobile qua SDK hay Backend.
- **Đoàn Tuấn**: môi trường dùng chung (URL, Broker, TLS), kiểm thử tích hợp, minh chứng thiết bị thực hiện lệnh.

## 10. Hướng dẫn Expo Go
1. Điện thoại cùng Wi-Fi với máy tính; cài Expo Go hỗ trợ **SDK 58** (manifest báo `runtimeVersion exposdk:58.0.0`; nếu Expo Go báo sai SDK, dùng Development Build đã cài: mở app Smart Office → nhập `http://<IPv4-LAN>:8081`).
2. Chạy `start-system.ps1 -Metro` (hoặc `npx expo start --host lan` trong Mobile), mở Expo Go → Enter URL manually: `exp://192.168.2.51:8081`, hoặc quét QR hiện trong terminal của Metro.
3. Đăng nhập bằng tài khoản Admin hoặc Employee (thông tin gửi riêng).
4. Nếu không tải được: kiểm tra Windows Firewall cho phép `node.exe` ở mạng hiện tại (hiện đã có quy tắc Allow inbound cho Node.js; mạng đang là **Public**), tắt VPN, và thử trình duyệt điện thoại mở `http://192.168.2.51:3000/api` (Swagger) để kiểm tra đường LAN.
- HTTP không mã hóa được Expo Go cho phép. **Development Build đã cài trước đó chưa kiểm chứng có cho phép HTTP** (cleartext) — nếu không đăng nhập được ở đó mà Expo Go thì được, nguyên nhân là cấu hình cleartext và cần một lần build lại (không làm ở đây).
