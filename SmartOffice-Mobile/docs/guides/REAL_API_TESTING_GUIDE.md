# Hướng dẫn chạy Backend + Mobile và kiểm thử REAL API

Cập nhật: 24/11/2026 · Mobile: `D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile` · Backend: `tuankietjr011/smart-office-backend` (của Kiệt, không sửa).

**Trạng thái:** REAL API đã **PASS trên máy tính** (script gọi Backend thật 12/12; Playwright web REAL 10/10). **Trên điện thoại Android: NOT VERIFIED** — chưa chạy. Chỉ ghi "REAL API hoạt động trên điện thoại" sau khi bạn hoàn tất mục 5.

## 1. Chạy Backend của Kiệt (máy tính)

Cần Node.js, Docker Desktop (đã khởi động). Các lệnh dưới đây phản ánh những gì tôi đã chạy được; các vấn đề phải vòng qua được ghi ở tài liệu riêng gửi Kiệt (`BACKEND_ISSUES_FOR_KIET.md`, bàn giao riêng, không nằm trong repository) (mục 20–22).

```powershell
git clone https://github.com/tuankietjr011/smart-office-backend
cd smart-office-backend
npm install --legacy-peer-deps      # npm install thường lỗi ERESOLVE (TypeScript 7 vs swagger)
docker compose up -d                # Postgres :5432 + Mosquitto :1883
npx tsc -p .                        # ts-node không chạy với TypeScript 7
node dist/main.js                   # nghe cổng 3000 trên mọi giao diện; Swagger: http://localhost:3000/api
```
Backend chưa có dữ liệu. Tạo tài khoản và phòng thử (chỉ trên máy thử nghiệm; mật khẩu tự đặt, **không dùng mật khẩu thật**):

```powershell
curl -X POST http://localhost:3000/auth/register -H "Content-Type: application/json" -d "{\"email\":\"thu@example.test\",\"password\":\"<mat-khau-thu-nghiem>\",\"fullName\":\"Nguoi Dung Thu\"}"
curl -X POST http://localhost:3000/rooms -H "Content-Type: application/json" -d "{\"name\":\"Phong thu A\",\"capacity\":8}"
curl -X POST http://localhost:3000/rooms -H "Content-Type: application/json" -d "{\"name\":\"Phong thu B\",\"capacity\":4}"
```
(Backend thử nghiệm hiện cho tạo phòng không cần đăng nhập; xem tài liệu riêng gửi Kiệt.) Dừng và xóa dữ liệu thử: `docker compose down -v`.

## 2. Địa chỉ Backend cho điện thoại

Điện thoại **không** dùng `localhost` (đó là chính điện thoại). Dùng IPv4 LAN của máy chạy Backend:

```powershell
ipconfig        # tìm "Wireless LAN adapter Wi-Fi" → IPv4 Address. Máy này lúc kiểm tra: 192.168.2.51 (có thể đổi theo mạng/DHCP)
```
Điều kiện: điện thoại và máy tính **cùng mạng Wi-Fi** (không bật "AP isolation"/mạng khách). Mạng Wi-Fi của máy này đang ở hồ sơ **Public**; tường lửa Windows đã có luật cho phép `C:\Program Files\nodejs\node.exe` (Public + Private). Nếu vẫn không vào được, thêm luật cho cổng 3000 hoặc đổi hồ sơ mạng sang Private.

Kiểm tra từ **trình duyệt điện thoại**: mở `http://<IP>:3000/api` — phải thấy Swagger. Nếu không thấy: sai IP/khác mạng/tường lửa. (Trình duyệt vào được **chưa** chứng minh app vào được; xem mục 6 về HTTP.)

## 3. Chạy Mobile ở REAL MODE với Development Build đã cài

Cấu hình REAL chỉ là biến môi trường JavaScript, **không đổi mã native** → **không cần EAS Build mới**; dùng lại APK đã cài. Dừng Metro đang chạy (Ctrl+C trong cửa sổ đó), rồi:

```powershell
cd D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile
$env:EXPO_PUBLIC_APP_MODE = "real"
$env:EXPO_PUBLIC_API_BASE_URL = "http://192.168.2.51:3000"    # thay bằng IP của bạn
npx expo start --dev-client --clear
```
Mở app Smart Office trên điện thoại → kết nối tới Metro (quét QR hoặc chọn máy chủ trong Dev Client). `EXPO_PUBLIC_*` bị nhúng **công khai** vào bundle: không đặt bí mật. Quay lại DEMO: đặt `EXPO_PUBLIC_APP_MODE=demo` (hoặc xóa biến) rồi `--clear`.

Trong REAL MODE: banner trên cùng là **"Kết nối thật"**, không có nhãn DEMO, không có "Công cụ kiểm thử", NFC check-in hiện "NFC thật chưa khả dụng/…" cho đến khi có API check-in (và chỉ dùng thẻ thật; không bao giờ dùng thẻ giả).

## 4. Kiểm thử tự động đã có (trên máy tính)

| Lệnh | Mục đích | Kết quả 24/11/2026 |
|---|---|---|
| `npm test` | 63 unit test (gồm 11 test API với phản hồi y hệt Backend) | PASS 63/63 |
| `$env:LIVE_API_URL="http://<IP>:3000"; $env:LIVE_EMAIL="..."; $env:LIVE_PASSWORD="..."; npm run live:check` | Gọi **Backend thật** bằng đúng `apiClient`+`realAdapter` của Mobile; **ghi 1 booking** vào DB thử | PASS 12/12 (qua IP LAN) |
| `npm run export:web:real` (kèm 2 biến EXPO_PUBLIC) rồi `$env:E2E_EMAIL=...; $env:E2E_PASSWORD=...; npm run test:real` | UI web REAL MODE với Backend thật | PASS 10/10 |
| `npm run test:ui` | UI web DEMO (hồi quy toàn bộ) | PASS 34/34 |

Thông tin đăng nhập chỉ truyền qua biến môi trường, không nằm trong source.

## 5. Kiểm thử trên điện thoại Android (cần bạn thực hiện)

Ghi PASS/FAIL từng mục kèm model máy, phiên bản Android:

| # | Thao tác | Kết quả mong đợi |
|---|---|---|
| 1 | Mở app ở REAL MODE | Banner "Kết nối thật"; màn Login không có hộp "Chế độ DEMO" |
| 2 | Đăng nhập sai mật khẩu | "Email hoặc mật khẩu không đúng." |
| 3 | Đăng nhập đúng | Vào Dashboard; Hồ sơ hiện tên/email/vai trò "Nhân viên" từ Backend |
| 4 | Tab Phòng | Hiện đúng các phòng đã tạo; "Vị trí chưa được cung cấp"; lọc/tìm kiếm hoạt động |
| 5 | Chi tiết phòng → Đặt phòng | Form có chú thích "Backend hiện chưa lưu tên cuộc họp"; chọn ngày/giờ bằng hộp thoại Android |
| 6 | Đặt khung giờ tương lai | "Đặt phòng thành công" **không** có chữ DEMO; xem lại ở Swagger `GET /bookings` thấy bản ghi |
| 7 | Đặt lại đúng khung giờ đó | "Khung giờ đã có lịch" + thông điệp của Backend; không có thành công giả |
| 8 | Tab Lịch | Chỉ booking của tài khoản này (tên phòng đúng); không thấy booking của người khác |
| 9 | Tắt Wi-Fi rồi đặt phòng | Báo mất kết nối / "Chưa xác định kết quả"; **không** tự gửi lại; bật lại mạng rồi kiểm tra Lịch trước khi đặt tiếp |
| 10 | Dừng Backend rồi mở tab Phòng | Thông điệp lỗi kết nối + nút "Thử tải lại" |
| 11 | Đóng hẳn app rồi mở lại (token còn hạn) | Vào thẳng Dashboard (khôi phục từ SecureStore) — **chưa kiểm chứng trên máy thật** |
| 12 | Đăng xuất rồi mở lại app | Về Login |
| 13 | NFC check-in vẫn mở được, không crash | Trạng thái "Sẵn sàng" (Development Build) và quét thẻ như trước; không gọi Backend |

## 6. Sự cố thường gặp

| Triệu chứng | Nguyên nhân/cách xử lý |
|---|---|
| Đăng nhập báo "Không kết nối được dịch vụ" | Sai IP, khác mạng, Backend chưa chạy, tường lửa (mục 2). Trình duyệt điện thoại có vào được `http://<IP>:3000/api` không? |
| Trình duyệt vào được nhưng app vẫn không kết nối | Android chặn HTTP (cleartext). Manifest **debug** của dự án có `usesCleartextTraffic="true"` (đã kiểm chứng bằng `expo prebuild` trên bản sao), nên Development Build **nhiều khả năng** cho phép HTTP — nhưng **chưa xác minh trên máy**. Nếu bị chặn, cần HTTPS (tunnel) hoặc build mới với `expo-build-properties` (khi đó mới cần EAS Build và phê duyệt của bạn) |
| Banner vẫn là DEMO | Metro chưa khởi động lại với biến môi trường; chạy lại với `--clear` |
| "Real API chưa được cấu hình…" | Thiếu `EXPO_PUBLIC_API_BASE_URL` hoặc không bắt đầu bằng `http://`/`https://` |
| 401 ngay sau đăng nhập ở tab Phòng | Token không hợp lệ/hết hạn (JWT sống 1 ngày); đăng nhập lại |
| Lịch có booking tên phòng là số (ví dụ `999`) | Backend cho đặt phòng không tồn tại (mục 15 trong file issues) |
| Đặt phòng báo 500 → "Chưa xác định" | Lỗi Backend; xem log server; Mobile không tự gửi lại |
