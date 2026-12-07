# NFC Check-in — API và định dạng thẻ (DỰ THẢO)

> **LƯU TRỮ — NGOÀI PHẠM VI (27/11/2026).** Nhóm xác nhận Smart Office tập trung vào quản lý phòng và điều khiển thiết bị; NFC/điểm danh thẻ không còn là tính năng chính thức. Mã NFC được giữ dưới cờ tắt `EXPO_PUBLIC_FEATURE_NFC`. Xem [PROJECT_SCOPE_CHANGE.md](../../architecture/PROJECT_SCOPE_CHANGE.md).

Cập nhật: 23/11/2026 · Người đề xuất: Mạnh (Mobile) · **Trạng thái: DỰ THẢO, CHƯA ĐƯỢC KIỆT XÁC NHẬN.**

> Không có endpoint nào dưới đây đã tồn tại hoặc hoạt động. Đường dẫn chỉ là **ví dụ để Kiệt quyết định**. Mobile hiện **chặn** mọi lệnh gọi check-in thật cho đến khi `contract.checkIn.confirmed = true` và có đủ 2 đường dẫn trong [src/config/backendContract.js](../../../src/config/backendContract.js). Ở DEMO MODE app dùng Mock Adapter, không gửi gì tới Backend. Tài liệu này không sửa, không thay thế các endpoint tối thiểu đã đề xuất ở Lab 1 (file 03).

## 1. Nguyên tắc bảo mật (bắt buộc)

Thẻ NFC chứa dữ liệu NDEF tĩnh có thể bị đọc, sao chép sang thẻ khác hoặc chụp lại bằng điện thoại. Vì vậy:

1. **UID thẻ và chuỗi NDEF tĩnh KHÔNG phải bằng chứng xác thực.** App không bao giờ đọc hay gửi UID. Nội dung thẻ chỉ dùng để **nhận diện vị trí**.
2. Mọi check-in phải kèm **người dùng đã đăng nhập** (`Authorization: Bearer …`, cơ chế do Kiệt chốt). Server quyết định người đó có được check-in tại vị trí đó không (ví dụ có lịch đặt phòng, đúng thời gian, đúng quyền).
3. **Chữ ký/token động của thẻ và chống phát lại phải do Backend thực hiện.** App chỉ chuyển nguyên văn trường `token` (nếu thẻ có) lên server, không tự diễn giải.
4. Không dùng NFC check-in để **mở khóa cửa vật lý** trong giai đoạn này.
5. `scannedAt` do client gửi chỉ để tham khảo; server dùng đồng hồ của mình.

### Rủi ro và việc Backend cần làm

| Rủi ro | Mô tả | Biện pháp đề xuất phía Backend |
|---|---|---|
| Sao chép thẻ (clone) | Ghi lại nội dung thẻ tĩnh sang thẻ khác | Dùng thẻ hỗ trợ xác thực động (ví dụ họ NTAG 424 DNA với Secure Dynamic Messaging: bộ đếm lăn + CMAC). Server kiểm tra chữ ký và bộ đếm tăng dần; từ chối bộ đếm cũ/lặp |
| Phát lại (replay) yêu cầu | Gửi lại request check-in đã chặn bắt | `requestId` chỉ dùng được một lần theo (người dùng, `requestId`); token động dùng một lần hoặc hết hạn rất ngắn; TLS bắt buộc |
| Check-in từ xa | Người không có mặt gửi nội dung thẻ đã chụp | Token động như trên; tùy chọn bổ sung ràng buộc ngữ cảnh (lịch đặt phòng đang diễn ra, mạng nội bộ, v.v.) do nhóm quyết định |
| Mạo danh người dùng | Dùng thẻ của người khác | Danh tính luôn lấy từ phiên đăng nhập, không từ thẻ |
| Gửi trùng do chạm 2 lần/mạng chậm | Hai request cùng một lần quét | Idempotency theo `requestId` (mục 4) |
| Rò rỉ dữ liệu | Log nội dung thẻ thô | Không log toàn bộ payload thẻ; chỉ log mã vị trí và kết quả |

## 2. Định dạng thẻ (đề xuất)

Một bản ghi NDEF **URI** (hoặc Text) duy nhất, chỉ ASCII:

```
smartoffice://checkin?v=1&type=<room|office>&loc=<mã vị trí>[&sig=<token>]
```

| Tham số | Bắt buộc | Quy tắc App kiểm tra |
|---|---|---|
| `v` | Có | Phải là `1` |
| `type` | Có | `room` (phòng họp) hoặc `office` (khu vực văn phòng) |
| `loc` | Có | `^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$` (mã do Backend cấp, ví dụ `ROOM-301`) |
| `sig` | Không | `^[A-Za-z0-9_\-.~=]{1,512}$`, App chuyển nguyên văn lên server |

App từ chối thẻ (trạng thái "Thẻ không hợp lệ", **không gọi Backend**) khi: không có NDEF, sai tiền tố, thiếu/trùng/lạ tham số, sai phiên bản hoặc kiểu, mã vị trí sai mẫu, nội dung không phải ASCII, bản ghi quá lớn (> 1024 byte), hơn 4 bản ghi hoặc có nhiều hơn một bản ghi check-in. Bản ghi khác (ví dụ Android Application Record) được bỏ qua. Triển khai: [src/nfc/tagMapping.js](../../../src/nfc/tagMapping.js).

Cần Tài/Kiệt xác nhận loại thẻ vật lý (NTAG215? NTAG 424 DNA?), cách ghi thẻ, khóa chỉ-đọc và việc `sig` có được dùng không.

## 3. API đề xuất

Hai bước để App hiển thị tên vị trí trước khi người dùng xác nhận. Nếu Kiệt không muốn có bước `resolve`, App có thể chỉ hiện mã vị trí trên thẻ (cần chỉnh nhỏ ở Mobile).

### 3.1 Nhận diện vị trí — `POST {resolvePath}` (ví dụ `/checkins/resolve`)

Chỉ đọc, không tạo check-in. Cần xác thực.

Request:
```json
{ "type": "room", "code": "ROOM-301", "token": "<sig nếu thẻ có>" }
```
Response `200`:
```json
{ "location": { "id": "loc_123", "type": "room", "name": "Aurora", "description": "Tầng 3 · Khu sáng tạo" } }
```
App yêu cầu `location.id`, `location.type` (`room`|`office`), `location.name` là chuỗi không rỗng; `description` tùy chọn. Thiếu trường hoặc `type` lạ → App coi là lỗi dữ liệu, không hiển thị vị trí.

### 3.2 Xác nhận check-in — `POST {submitPath}` (ví dụ `/checkins`)

Request:
```json
{
  "requestId": "3f0c9b64-0f5e-4e9c-9d2e-6a0f8a1f5f10",
  "type": "room",
  "code": "ROOM-301",
  "token": "<sig nếu thẻ có>",
  "scannedAt": "2026-11-23T03:20:15.000Z",
  "method": "nfc"
}
```
- `requestId`: sinh **một lần cho mỗi lần quét**, giữ nguyên nếu cùng lần quét; lần quét mới có `requestId` mới. Không có `token` thì trường này bị bỏ.
- Không có UID, không có tên/email người dùng (lấy từ phiên).

Response `201` (hoặc `200`):
```json
{ "id": "chk_456", "status": "checked_in", "locationId": "loc_123", "locationType": "room", "locationName": "Aurora", "checkedInAt": "2026-11-23T03:20:16Z" }
```
App chỉ báo thành công khi `id` là chuỗi và `status === "checked_in"`. Trạng thái khác hoặc thiếu trường → coi là **không xác định**, không báo thành công.

### 3.3 Mã lỗi đề xuất

| HTTP | Ý nghĩa đề xuất | App hiển thị |
|---|---|---|
| 401 | Hết phiên | Đưa về Login |
| 403 | Không được phép check-in tại vị trí này (chưa có lịch, sai giờ, sai quyền) | "Check-in bị từ chối" + thông điệp |
| 404 | Mã vị trí không tồn tại | "Thẻ không thuộc hệ thống Smart Office" |
| 409 | Đã check-in rồi / `requestId` tái dùng với nội dung khác | "Bạn đã check-in tại vị trí này" |
| 422 | Thẻ không hợp lệ, chữ ký sai/hết hạn/bộ đếm cũ | "Thẻ không hợp lệ hoặc đã hết hạn" |
| 5xx / timeout / mất mạng / JSON sai | Không biết kết quả | "Chưa xác định kết quả"; **App không tự gửi lại** |

Thông điệp tiếng Việt cho 403/404/409/422 do Mobile đặt (không dùng chung thông điệp đặt phòng của `apiClient`). Nếu Backend trả `error.code` riêng, App giữ lại để hiển thị/ghi nhận.

## 4. Chống gửi lặp (idempotency)

- **Phía App (đã triển khai):** nút xác nhận có khóa đồng bộ, chỉ hoạt động ở trạng thái "Đã đọc thẻ"; sau khi gửi không thể gửi lại cùng lần quét; kết quả không xác định khóa việc gửi lại và yêu cầu quét lại thẻ; không có retry tự động.
- **Phía Backend (cần Kiệt xác nhận):** cùng (người dùng, `requestId`) phải trả **cùng kết quả**, không tạo bản ghi thứ hai (Mock Adapter DEMO đã mô phỏng hành vi này). Cùng `requestId` nhưng khác nội dung → từ chối. Nên có thêm chống trùng theo (người dùng, vị trí, khoảng thời gian) vì người dùng có thể quét lại và nhận `requestId` mới.

## 5. Điều cần Kiệt (và nhóm) xác nhận

1. Có dùng hai bước `resolve` + `submit` không, hay một bước? Đường dẫn, phiên bản, cơ chế xác thực.
2. Quy tắc nghiệp vụ check-in: cần lịch đặt phòng? khung thời gian? check-out? quyền theo vai trò? một người check-in nhiều nơi cùng lúc?
3. Thẻ vật lý và cơ chế chống clone/replay (token động `sig`, bộ đếm, thời hạn) — phối hợp với Tài (phần cứng) và D. Tuấn (bảo mật).
4. Danh sách mã vị trí và quan hệ với `rooms` (mã `ROOM-301` hiện chỉ là dữ liệu DEMO).
5. Mã lỗi/`error.code` cho từng trường hợp ở mục 3.3 và định dạng lỗi theo trường.
6. Yêu cầu lưu nhật ký (audit), giới hạn tần suất, quyền riêng tư.
7. Có cần endpoint xem lịch sử check-in để người dùng kiểm tra khi App báo "Chưa xác định kết quả"?
8. Xác nhận `requestId` là UUID do client sinh, hay Backend cấp qua bước `resolve` (an toàn hơn: server phát `challenge` ngắn hạn gắn với người dùng + vị trí).

## 6. Cách bật phía Mobile khi contract được duyệt

Chỉ sau khi Kiệt xác nhận: điền `checkIn.paths.resolve`, `checkIn.paths.submit`, đặt `confirmed: true` trong `backendContract.js`, chỉnh adapter nếu response khác dự thảo, chạy lại test Real Mode, rồi kiểm thử với thẻ thật trên Development Build. Không ghi "tích hợp thành công" trước khi có kết quả chạy thực tế.
