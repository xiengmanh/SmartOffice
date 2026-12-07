# Trạng thái dự án Smart Office — 06/12/2026

Đề tài: Xây dựng App di động quản lý văn phòng thông minh, phần cứng Working và thư viện Workup (Lập trình Di động 2, Đại học Đông Á).

**Checkpoint: SOFTWARE & SIMULATED IOT INTEGRATION COMPLETED — FINAL ACCEPTANCE PENDING** (chờ kiểm thử Android thật và duyệt PowerPoint).

Expo Go: `exp://192.168.2.35:8081` (IP LAN lúc 05/12/2026 18:16; đổi Wi-Fi thì chạy lại `start-system.ps1 -Metro`).

## Tổng quan
| Thành phần | Trạng thái | Ghi chú |
|---|---|---|
| Mobile (Expo SDK 58, Employee + Admin) | **Hoàn thành, đã kiểm thử trên Web** | 132/132 unit test, lint/typecheck sạch; Playwright REAL mode (xem dưới) |
| Backend NestJS (bản cục bộ) | **Hoàn thành** | 104/104 test (06/12/2026, gồm 23 test Workup); chưa đưa lên repo của Kiệt (patch bàn giao) |
| PostgreSQL | **Chạy**, dữ liệu giữ nguyên | 4 người dùng, 4 phòng, 10 thiết bị, 38 lịch (07/12/2026: đã xóa "Phòng Demo KTTX" + `LIGHT-DEMO-01` + 2 lịch của phòng; sao lưu `smart-office-env/backups/kttx-room16-backup-20261207/`); lịch thử Playwright id 36–40 đã CANCELLED; migration 001–003, không đổi schema |
| MQTT (Mosquitto) | **Chạy**, xác thực + ACL | chỉ 127.0.0.1 |
| ESP32 Wokwi (4 thiết bị + DHT22 + OLED) | **Nghiệm thu PASS trên Wokwi** | `SmartOffice-Wokwi/docs/reports/WOKWI_TEST_REPORT.md` đợt 2 |
| Mô hình văn phòng 3D (Three.js) | **Hoàn thành** | 144 khung/giây khi toàn hệ thống chạy |
| Android thật | **Đã kiểm thử thủ công 07/12/2026: 33/33 PASS (G01 đã kiểm thử lại)** | [báo cáo mục 15](docs/testing/FINAL_ACCEPTANCE_TEST_REPORT.md) · chưa kiểm thử độc lập trên máy khác |
| ESP32 vật lý | **NOT VERIFIED** | có hướng dẫn: `SmartOffice-Wokwi/docs/guides/ESP32_PHYSICAL_GUIDE.md` |
| Workup SDK / phần cứng Working | **SDK đã tích hợp ở Backend (06/12/2026)**: lệnh, telemetry, RFID, tạo lịch, kiểm tra vai trò; workspace/analytics/check-in chưa bật; "phần cứng Working" chưa rõ | `SmartOffice-Wokwi/docs/reports/WORKUP_SDK_READINESS.md` mục 5 |
| Slide thuyết trình | `presentation/` | thành viên/MSSV cần nhóm xác nhận |
| GitHub | **Chưa commit/push** | người phụ trách Git thực hiện |

## Kết quả kiểm thử mới (05/12/2026)
| Bộ kiểm thử | Kết quả |
|---|---|
| Backend `npm test` | 81/81 PASS (sau bản sửa kết nối thiết bị) |
| Mobile unit `npm test` | 132/132 PASS (sau bản sửa kết nối thiết bị) |
| Mobile lint / typecheck | sạch / sạch |
| Firmware `pio run` | SUCCESS (RAM 15.7%, Flash 75.2%) |
| Wokwi đợt 2 (16 hạng mục) | 16/16 PASS |
| Playwright browser-real (REAL mode, Chrome) | 13 PASS · 1 bỏ qua (test 5 lỗi thời) · 0 FAIL |
| Nghiệm thu thủ công Android thật (07/12/2026, chủ dự án) | **Cuối cùng: 33/33 PASS** (lần đầu 32/33 với G01 FAIL; sửa phía Mobile: tự làm mới danh sách thiết bị; kiểm thử lại G01 PASS). Hạn chế chấp nhận: phát hiện Offline chậm do keepalive 60 s — [báo cáo mục 15](docs/testing/FINAL_ACCEPTANCE_TEST_REPORT.md) |
| Chrome thật (Playwright REAL, 07/12/2026) | 13 PASS · 1 SKIP · 0 FAIL (không thay thế Android thật) |
| Trạng thái kết nối thiết bị (ONLINE/OFFLINE/UNKNOWN) | Đã sửa lỗi "Online" cũ — [FINAL_INTEGRATION_REPORT.md](docs/implementation/FINAL_INTEGRATION_REPORT.md) mục 6 |

## Rủi ro còn lại
1. **Wokwi phụ thuộc máy demo**: RAM trống chỉ ~2,8 GB; Wokwi có thể chạy chậm hơn thời gian thực. Đã tăng keepalive để tránh offline giả; nên đóng ứng dụng thừa khi trình diễn.
2. **Expo Go SDK 58** trên điện thoại phải đúng phiên bản; nếu không, cần Development Build (chưa làm, không tự chạy EAS).
3. **IP LAN thay đổi** theo mạng Wi-Fi → chạy lại `start-system.ps1 -Metro`.
4. Thay đổi Backend chỉ có ở bản cục bộ; nếu repo của Kiệt thay đổi nhiều, patch có thể xung đột.
5. ESP32 thật chưa có → không trình bày là đã tích hợp. Workup chỉ trình bày phần đã tích hợp (READINESS mục 5); chờ Lê Nho Tuấn xác nhận các sửa đổi SDK.
