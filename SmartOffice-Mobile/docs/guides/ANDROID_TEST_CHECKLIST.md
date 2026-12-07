# Checklist kiểm thử trên điện thoại Android thật

Trạng thái 05/12/2026: **chưa kiểm thử trên điện thoại vật lý**. Máy tính đã sẵn sàng: Metro trả `packager-status:running` qua IP LAN, Backend trả HTTP 200 qua IP LAN (`http://192.168.2.35:3000`). IP có thể đổi khi đổi Wi-Fi.

## Chuẩn bị
- [ ] Điện thoại và máy tính **cùng một mạng Wi-Fi** (không dùng mạng khách cách ly thiết bị).
- [ ] Cài **Expo Go** bản hỗ trợ **SDK 58** (dự án dùng `expo ~58.0.26`; không nâng SDK). Nếu Expo Go trên Play Store không chạy được SDK 58 thì cần Development Build; **không** tự chạy EAS Build khi chưa thống nhất.
- [ ] Trên máy tính: `smart-office-env\start-system.ps1 -Metro` → ghi lại dòng `Expo Go URL : exp://<IP>:8081`.
- [ ] Windows Firewall: lần đầu Node.js hỏi quyền thì chỉ cho phép mạng **Private**. Không tắt firewall.
- [ ] Wokwi đang chạy (OLED `MQTT 5/5`) nếu muốn thử điều khiển thiết bị.

## Mở app
- [ ] Expo Go → "Enter URL manually" → `exp://<IP>:8081` (hoặc quét QR trong terminal Metro).
- [ ] Màn đăng nhập hiện banner **"Đã kết nối Backend"**. Nếu báo mất kết nối: kiểm tra IP trong `.env` (`EXPO_PUBLIC_API_BASE_URL`) có khớp IP LAN hiện tại không.

## Employee
- [ ] Đăng nhập Employee; sai mật khẩu → thông báo rõ ràng, không lộ mật khẩu.
- [ ] Dashboard: tổng quan phòng, "Môi trường phòng" (nhiệt độ/độ ẩm đo bằng DHT22, giờ cập nhật).
- [ ] Danh sách phòng → Chi tiết phòng: thiết bị, môi trường, biểu đồ lịch sử.
- [ ] Đặt phòng (ngày tương lai) → hiện ở "Lịch của tôi"; đặt trùng → Backend từ chối với thông báo rõ.
- [ ] Sửa lịch, hủy lịch (có hộp xác nhận).
- [ ] Điều khiển thiết bị khi **không** có lịch hợp lệ → bị từ chối (403), thiết bị không đổi.
- [ ] Bàn phím không che ô nhập; cuộn mượt; chữ không tràn ở cỡ chữ hệ thống lớn.
- [ ] Đăng xuất.

## Admin
- [ ] Đăng nhập Admin → Tổng quan hệ thống: số người dùng/phòng/thiết bị/lịch, môi trường phòng.
- [ ] Tài khoản: xem, tạo thử (dùng email thử), khóa/mở khóa. **Không đổi mật khẩu 2 tài khoản chính.**
- [ ] Phòng: tạo/sửa thử. Thiết bị: chọn loại (Đèn/Điều hòa/Quạt/Máy chiếu/Cảm biến).
- [ ] Phòng Studio: Đèn Bật/Tắt; Điều hòa Bật + −/+ nhiệt độ; Quạt Thấp/Trung bình/Cao; Máy chiếu Bật/Tắt.
  - Mỗi lệnh: "Đang chờ thiết bị xác nhận" → "Thiết bị đã xác nhận…" (CONFIRMED); LED tương ứng trong Wokwi đổi.
- [ ] Dừng Wokwi → bấm Bật → sau ~15 s "Chưa xác định kết quả" (TIMEOUT); sau ≤ 90 s thiết bị "Offline"; cảm biến "Dữ liệu cũ".
- [ ] Mở mô hình 3D trên máy tính cùng lúc: thao tác trên điện thoại → mô hình 3D đổi theo (qua Backend).

## Ghi nhận kết quả
| Hạng mục | Thiết bị (hãng, Android) | Kết quả | Ghi chú/ảnh |
|---|---|---|---|
| | | | |

Chỉ ghi PASS khi đã làm trên điện thoại thật; chụp màn hình không chứa mật khẩu/token.
