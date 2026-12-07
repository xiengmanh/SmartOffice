# Smart Office

Hệ thống quản lý văn phòng thông minh tích hợp ứng dụng di động, Backend API, thư viện Workup, IoT ESP32 và mô hình văn phòng 3D.

## Thông tin đồ án

- Trường: Đại học Đông Á
- Học phần: Lập trình Di động 2
- Giảng viên: Tạ Quốc Ý
- Lớp: ST23D
- Nhóm: 10
- Năm: 2026

## Đề tài

Xây dựng App di động quản lý văn phòng thông minh, phần cứng Working và thư viện Workup.

## Thành viên và phân công

| STT | Họ và tên | Nhiệm vụ được phân công |
|---|---|---|
| 1 | Trịnh Hoàng Tuấn Kiệt | Backend API |
| 2 | Xiêng Lăng Đức Mạnh | Mobile App |
| 3 | Huỳnh Đức Tài | Phần cứng Working |
| 4 | Lê Nho Tuấn | Thư viện Workup |
| 5 | Nguyễn Đoàn Tuấn | DevOps & QA |

## Cấu trúc dự án

| Thư mục | Nội dung |
|---|---|
| [SmartOffice-Mobile](./SmartOffice-Mobile) | Ứng dụng React Native, Expo và Office 3D |
| [smart-office-backend](./smart-office-backend) | Backend NestJS, PostgreSQL, Workup SDK |
| [SmartOffice-Wokwi](./SmartOffice-Wokwi) | Firmware ESP32, PlatformIO và Wokwi |
| [smart-office-env](./smart-office-env) | Docker, MQTT và công cụ vận hành |

## Công nghệ sử dụng

- React Native
- Expo
- NestJS
- TypeScript
- PostgreSQL
- Workup SDK
- ESP32
- Arduino C++
- MQTT
- Eclipse Mosquitto
- Wokwi
- Three.js
- Docker
- PlatformIO
- Playwright

## Kiến trúc hệ thống

```mermaid
flowchart TD
    Mobile["Mobile App - React Native"]
    Web3D["Office 3D - Three.js"]
    Backend["Backend - NestJS / Workup SDK"]
    DB[("PostgreSQL")]
    MQTT["Mosquitto MQTT Broker"]
    ESP["ESP32 - Wokwi"]
    Simulator["MQTT Simulator"]

    Mobile <-->|REST API| Backend
    Web3D <-->|REST API| Backend
    Backend <--> DB
    Backend <-->|MQTT| MQTT
    MQTT <--> ESP
    MQTT <--> Simulator
```

## Chức năng chính

### Quản trị viên

- Quản lý người dùng.
- Quản lý phòng họp.
- Quản lý lịch đặt phòng.
- Quản lý và điều khiển thiết bị.
- Giám sát nhiệt độ và độ ẩm.

### Nhân viên

- Đăng nhập và quản lý tài khoản.
- Xem danh sách phòng.
- Đặt lịch và hủy lịch phòng.
- Điều khiển thiết bị theo quyền sử dụng.

### IoT và văn phòng 3D

- Điều khiển đèn, điều hòa, quạt và máy chiếu.
- Đọc dữ liệu cảm biến DHT22.
- Hiển thị thông tin trên OLED.
- Theo dõi trạng thái kết nối thiết bị.
- Đồng bộ trạng thái thiết bị với ứng dụng và mô hình văn phòng 3D.

## Workup SDK

Thư viện Workup được tích hợp trực tiếp trong Backend, bao gồm các chức năng đã tích hợp:

- MQTT Client.
- IoT Connector.
- Booking Engine.
- Authorization.
- Xử lý Telemetry và RFID message.

Mã nguồn: [Workup SDK](./smart-office-backend/src/workup).

## Quy mô hệ thống tại thời điểm nghiệm thu

- 4 người dùng.
- 4 phòng.
- 10 thiết bị, gồm 9 thiết bị điều khiển và 1 cảm biến.

Các phòng:

- Phòng họp Aurora.
- Phòng họp Nexus.
- Phòng Focus.
- Phòng Studio.

## Kết quả kiểm thử

| Bộ kiểm thử | Kết quả |
|---|---|
| Backend | 104/104 PASS |
| Mobile | 132/132 PASS |
| Workup SDK | 23/23 PASS |
| Wokwi | 16/16 PASS |
| Chrome Playwright | 13 PASS, 1 SKIP |
| Kiểm thử thủ công Android | 33/33 PASS |

Các kết quả được ghi nhận tại những checkpoint kiểm thử khác nhau. 23 ca kiểm thử Workup đã nằm trong tổng số 104 ca Backend.

## Hướng dẫn triển khai

### Yêu cầu môi trường

- Node.js và npm.
- Docker Desktop.
- Visual Studio Code.
- PlatformIO.
- Wokwi for VS Code.
- Expo Go.

### Chuẩn bị

1. Clone repository.
2. Cài đặt dependencies cho Backend và Mobile bằng npm ci.
3. Tạo cấu hình môi trường từ các file .env.example.
4. Tạo cấu hình firmware từ include/secrets.example.h.
5. Khởi tạo tài khoản MQTT và file passwd phù hợp với ACL.
6. Chuẩn bị các file thông tin xác thực local theo hướng dẫn của từng thành phần.
7. Khởi tạo cơ sở dữ liệu và dữ liệu mẫu theo tài liệu Backend.

Các file mật khẩu và cấu hình riêng tư không được cung cấp trong repository. Cần hoàn thành cấu hình local trước khi khởi động hệ thống.

### Khởi động hệ thống

Sau khi cấu hình đầy đủ, sử dụng PowerShell tại thư mục gốc:

```powershell
.\smart-office-env\start-system.ps1 -Metro -Simulator -Visualization
```

Mở dự án SmartOffice-Wokwi trong VS Code và khởi động Wokwi Simulator.

### Tài liệu chi tiết

- [Mobile App](./SmartOffice-Mobile/README.md)
- [Backend](./smart-office-backend/README.md)
- [Firmware ESP32](./SmartOffice-Wokwi/README.md)
- [Wokwi Web Export](./SmartOffice-Wokwi/web-export)

## Giới hạn hiện tại

- Phần cứng ESP32 được triển khai trong môi trường mô phỏng Wokwi.
- Chưa nghiệm thu trên thiết bị ESP32 vật lý.
- Thời gian phát hiện mất kết nối MQTT còn có độ trễ.
- Một số module Workup chưa được tích hợp đầy đủ.
- Hệ thống hiện được triển khai local.
- Phiên bản Wokwi Web phục vụ chia sẻ mã nguồn và sơ đồ mạch, chưa kết nối với MQTT Broker local.
- Repository tổng chưa được kiểm thử triển khai độc lập sau khi đóng gói.

## Repository thành phần

- [Mobile App](https://github.com/xiengmanh/SmartOffice-Mobile)
- [Backend API](https://github.com/tuankietjr011/smart-office-backend)
- [Arduino / ESP32](https://github.com/xiengmanh/SmartOffice-Wokwi)

---

Đồ án môn Lập trình Di động 2 - Nhóm 10 - ST23D - Đại học Đông Á.
