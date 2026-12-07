# Mô hình văn phòng tương tác 3D — báo cáo

Ngày: 30/11/2026 · Mã nguồn: `visualization/` (index.html, style.css, app.js) + `scripts/serve-visualization.cjs` · Chạy: `npm run visualization` → http://127.0.0.1:8090

## 1. Cấu hình máy và tài nguyên thực tế (khi Backend, Docker/PostgreSQL/Mosquitto, Expo, Wokwi, Chrome, VS Code cùng chạy)
| Hạng mục | Đo được |
|---|---|
| Máy | MSI GF63 Thin 11SC |
| CPU | Intel i5-11400H, 6 nhân / 12 luồng; tải ~37–41% |
| GPU | NVIDIA GTX 1650 Max-Q 4 GB (3D ~1,7%, dùng 547 MB) + Intel UHD |
| RAM | 15,7 GB; **còn trống ~2,2 GB** (VS Code ~2,9 GB, Chrome ~2,0 GB, WSL ~0,6 GB) |
| SSD | C: 85,6 GB · D: 112,6 GB · E: 203,2 GB trống |

## 2. Lựa chọn: C — 3D low-poly Three.js (kèm chế độ đồ họa thấp)
GPU rời gần như rảnh nên cảnh low-poly không đáng kể; giới hạn thật là RAM trống (~2,2 GB) và CPU đang bận ~40%. Vì vậy: không texture ảnh, không bóng đổ, vật liệu Lambert, hình hộp/trụ đơn giản; chỉ render khi có thay đổi (camera, dữ liệu) hoặc khi có animation (quạt quay, gió điều hòa); dừng khi tab ẩn; pixel ratio ≤ 1,5 (Thấp: 0,75 và tắt luồng gió). Không dùng Unity/Unreal. Không đưa 3D vào React Native (trình chiếu trên web).

**Hiệu năng đo trên Chrome (1366×800, đang quạt quay + gió điều hòa):** ~144 khung/giây, 74–119 draw call, ~1.250–1.900 tam giác, 119 geometry. Khi không có animation chỉ render theo sự kiện.

## 3. Nội dung
- Phòng lấy từ PostgreSQL (`GET /rooms`), bố trí lưới; mỗi phòng: sàn, tường (cửa sổ kính ở tường sau, cửa ra vào màu teal mở vào trong), bàn họp + số ghế theo sức chứa (≤8), bàn làm việc + ghế.
- Thiết bị theo `GET /devices` của từng phòng: đèn trần (đĩa phát sáng + đèn điểm), điều hòa treo tường (nhãn trạng thái + **nhiệt độ cài đặt**, luồng khí lạnh), quạt đứng (cánh quay theo mức **đã xác nhận**: Thấp/TB/Cao), máy chiếu trần + màn chiếu (màn sáng + chùm sáng khi bật).
- Nhãn phòng: tên, trạng thái lịch (Admin: theo lịch toàn hệ thống; Employee: chỉ lịch của mình), **nhiệt độ/độ ẩm DHT22 đo** (đánh dấu "cũ" khi quá hạn).
- Bấm sàn phòng → camera bay tới, bảng bên phải: lịch, môi trường, danh sách thiết bị với Bật/Tắt, nhiệt độ ±, ba mức quạt.

## 4. Tích hợp và an toàn
- Đăng nhập bằng tài khoản Backend; token chỉ trong bộ nhớ. Máy chủ mô hình chỉ chuyển tiếp `/api/*` tới Backend (127.0.0.1) — không có quyền riêng, không đường tắt MQTT.
- Điều khiển: `PATCH /devices/:id/control` (kèm `commandId`) → dò `GET …/commands/:commandId` → hiển thị *đã xác nhận / không phản hồi / bị từ chối*. Backend kiểm tra RBAC (Employee không có lịch → 403).
- **Hiệu ứng chỉ theo `reportedState`/`reportedSettings`** (do thiết bị báo). Wokwi dừng → lệnh `TIMEOUT`, hiệu ứng giữ nguyên; thiết bị offline → tô xám.

## 5. Kiểm thử (`tests/browser-real/visualization.spec.js`, Chrome, Backend + Wokwi thật)
PASS: tải đủ phòng từ DB; chọn Phòng Studio; bật đèn, máy chiếu, điều hòa; điều hòa giảm 26→22°C (mỗi bước được ESP32 xác nhận); quạt mức Cao; PostgreSQL khớp; animation chạy khi bật và dừng khi tắt hết; chế độ đồ họa Thấp; không lỗi Console. Ảnh: `artifacts/visualization/`.

## 6. Cập nhật 05/12/2026
- **DHT22 thật từ Wokwi:** đổi cảm biến sang 33.0°C/43% → nhãn phòng và bảng "Môi trường phòng (DHT22 đo)" hiện 33.0 °C / 43 %; điều hòa "BẬT · cài 18°C" hiển thị riêng (nhiệt độ cài đặt ≠ nhiệt độ đo). Dừng Wokwi → pill "Dữ liệu cũ", thiết bị "Offline", nút bị khóa, nhãn điều hòa "Điều hòa offline". Ảnh: `SmartOffice-Wokwi/artifacts/wokwi-integration/v2/30-…jpg`, `31-…jpg`.
- **Sửa bố cục:** nhãn phòng hạ thấp và đặt vào trong phòng (trước đây nổi cao ở tường sau nên khi phóng to trông như thuộc phòng phía sau).
- **Đo nhanh khi toàn hệ thống chạy** (Docker, Backend, Metro, Wokwi, VS Code ×2, Chrome + Playwright đang chạy test): CPU ~39%, RAM trống ~2,8/15,7 GB, GPU GTX 1650 24% · 774 MB; mô hình 144 khung/giây, 74–88 draw call, ~1.250–1.480 tam giác. Không cần giảm thêm chất lượng; máy yếu hơn chọn **Đồ họa: Thấp**.
- Playwright `visualization.spec.js` chạy lại 05/12: PASS.
