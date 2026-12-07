# Báo cáo kiểm thử Mobile Lab 2

> ## Cập nhật 27/11/2026 (điều chỉnh phạm vi sang quản lý phòng + điều khiển thiết bị)
> Kết quả chạy lại: ESLint **PASS**; typecheck **PASS**; unit **PASS 85/85** (23 core + 29 NFC + 11 API thật + 22 thiết bị); Playwright DEMO **PASS 37, 15 skipped** (bộ NFC bị cờ tắt, không tính PASS); Playwright REAL **PASS 18/18** trên Backend thật cục bộ; live phòng/booking **12/12**, live thiết bị **11/11**; bundle Web/Android **PASS**; `expo-doctor` **FAIL 19/20** (lệch phiên bản `expo`/`expo-dev-client`, không do thay đổi này); Android thật, ESP32, Wokwi **NOT VERIFIED**; phản hồi trạng thái từ ESP32 **BLOCKED** (Backend chưa có kênh). Các con số cũ bên dưới là lịch sử các lần chạy trước. Chi tiết: [IOT_TEST_REPORT.md](IOT_TEST_REPORT.md).


Kiểm thử ban đầu: 16/11/2026. Rà soát bàn giao và chạy lại kiểm tra: 23/11/2026, Asia/Saigon. Chỉ ghi PASS cho phần đã thực thi; các test service dùng fetch giả lập không phải gọi Backend thật.

## Môi trường

Windows, Node 24.18.0, npm 11.2.0, Expo 58.0.25, React Native 0.88.1, React 19.3.0. UI automation: Playwright/Chrome cài trên máy, viewport 412 × 915. Android SDK/ADB hiện có; không có AVD hoặc system image hoàn chỉnh.

## Kết quả đã chạy ngày 16/11/2026

| Kiểm tra | Kết quả | Bằng chứng/phạm vi |
|---|---|---|
| Cài dependency | PASS | npm install hoàn tất; lockfile có phiên bản cụ thể |
| `npx expo install --check` | PASS | Dependencies are up to date |
| `npx expo-doctor` | PASS | 20/20 checks passed |
| `npm run check` | PASS | ESLint, tsc đọc JS/JSX, 12 unit/service tests |
| `npm run export:web` | PASS | Bundle Expo web được tạo trong dist |
| `npm run export:android` | PASS | Bundle Android Hermes được tạo trong dist-android, không phải APK |
| `npm run test:ui` | PASS | 8/8 bài UI trên Chrome; lần chạy cuối 34,1 giây |
| Mở app trên Android | BLOCKED | CLI báo: No Android connected device found, and no emulators could be started automatically |
| API thật của Kiệt | BLOCKED | Chưa có contract/URL/môi trường bàn giao |
| SecureStore/restore native | NOT VERIFIED | Chưa chạy Android/iOS với phiên thật |
| Workup/MQTT/ESP32 | NOT VERIFIED | Không triển khai tích hợp Lab 3 |

## 12 bài test logic/service

1. Email và password bắt buộc.
2. Ngày lịch thật, rollover, năm nhuận và giới hạn giờ/phút.
3. Booking: tiêu đề, thứ tự thời gian, số nguyên/sức chứa.
4. Mock tạo lịch, phát hiện overlap và cho phép khung liền kề trong mô hình DEMO.
5. Mock empty/error/offline/expired/conflict/timeout.
6. Redux session/shared state reset khi logout; không lưu accessToken trong Redux.
7. Real Adapter bị chặn trước khi xác nhận contract.
8. Bearer header chỉ cho request cần phiên và parse JSON.
9. HTTP 401 làm hết phiên; lỗi login không kích hoạt xử lý hết phiên của request có auth.
10. HTTP 403/404/409/422/503 được ánh xạ.
11. Phân biệt network/timeout/JSON sai; POST không tự retry.
12. Response thiếu model bị từ chối thay vì báo thành công giả.

Các path/token trong test là fixture cục bộ, không phải endpoint hoặc credential thật.

## 8 kịch bản UI web

1. Login validation → login DEMO → Dashboard → detail phòng → booking validation → hai lần click submit tạo một booking → My bookings → logout. Không có pageerror trong kịch bản này.
2. Search phòng và empty khi không có tên phù hợp.
3. Tình huống DEMO dữ liệu trống.
4. Tình huống DEMO lỗi dịch vụ.
5. Tình huống DEMO mất mạng.
6. Hết phiên DEMO đưa về Login.
7. Booking conflict DEMO hiển thị lỗi, không báo thành công.
8. Booking timeout DEMO khóa submit và có đường xem lại lịch.

Đã xem screenshot Dashboard sau tải dữ liệu và điều chỉnh chiều cao tab bar. Ảnh `artifacts/dashboard.png`, `artifacts/booking-success.png` và báo cáo `artifacts/ui-results.json` là minh chứng web trong máy, được gitignore. Kiểm thử này không thay thế thao tác Android, bàn phím native, Back vật lý hoặc mạng thật.

## Kiểm tra cú pháp và bảo mật

`typecheck` chạy tsc với allowJs, checkJs=false, noEmit: kiểm tra chương trình JS/JSX ở phạm vi cấu hình, không phải chứng minh type safety đầy đủ. Runtime service validators và test được dùng bổ sung.

Không cấu hình token/password/key thật. `.env`, private keys, node_modules và build/test artifacts được bỏ qua Git. Source ứng dụng không log request/password/token. Không có git remote được tạo.

`npm audit --omit=dev` ngày 16/11 báo 3 vấn đề moderate trong chuỗi Expo → @expo/fingerprint → minimatch. Công cụ đề xuất force downgrade Expo sang SDK 52; chưa áp dụng thay đổi phá tương thích đó. Cần theo dõi bản vá tương thích và audit lại trước khi phát hành.

## Kết quả chạy tiếp ngày 23/11/2026

Đã chạy lại `npm run check`: ESLint và kiểm tra JS/JSX thành công, 12/12 test logic/service PASS. Chạy lại UI trên bundle trước cập nhật cũng đạt 8/8 PASS.

`expo install --check` ban đầu phát hiện bản vá Expo 58.0.26 mới. Đã cập nhật bằng Expo CLI, hoàn tất đồng bộ cài đặt từ cache sau pha npm audit kéo dài. Có lần lệnh export/check được gọi trong lúc npm đang liên kết lại CLI nên báo `expo is not recognized`; đã chạy lại sau khi cài đặt hoàn tất, không coi lần lỗi đó là PASS.

Sau cập nhật: package.json, lockfile và node_modules đều dùng Expo 58.0.26; `npm run check` PASS (12/12), `expo install --check` trả Dependencies are up to date, xuất lại bundle web và Android thành công. Kết quả UI trên bundle sau cập nhật được xác nhận riêng bên dưới.

UI trên bundle sau cập nhật: **8/8 PASS**, 0 failed, 0 skipped, 34,1 giây. Đã mở xem ảnh booking thành công có nhãn DEMO và nội dung chỉ lưu trong bộ nhớ. Server static QA do Playwright quản lý đã đóng sau khi test kết thúc.

Audit hiện tại: npm install báo 8 vấn đề moderate toàn bộ dependency; `npm audit --omit=dev --json --fetch-retries=0 --fetch-timeout=15000` xác nhận 3 moderate cho dependency production (Expo/fingerprint/minimatch), không có high/critical trong báo cáo production này. Lệnh audit exit 1 do phát hiện cảnh báo, không được ghi PASS. Chưa dùng force downgrade SDK.

Android Emulator vẫn BLOCKED vì chưa có AVD/system image hoàn chỉnh; API thật vẫn BLOCKED vì chưa có bàn giao mới. Chưa tạo/cấu hình endpoint thật hoặc thực hiện kiểm thử MQTT/ESP32/SDK.

## Kiểm thử sau thiết kế lại UI — 23/11/2026

Phạm vi: redesign giao diện theo [UI_REDESIGN_REPORT.md](../implementation/UI_REDESIGN_REPORT.md). Không thay đổi service, store, adapter, validation. Mọi kết quả dưới đây chạy thực tế trên máy, Demo Mode.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `npx expo install @expo/vector-icons expo-font` | PASS | Thêm bằng Expo CLI theo SDK 58 |
| `npx expo install --check` | PASS | Dependencies are up to date |
| `npx expo-doctor` | PASS 20/20 | Lần đầu báo thiếu peer `expo-font` → đã cài, chạy lại đạt |
| `npm run check` (ESLint + tsc + unit) | PASS | 13/13 test (thêm 1 test cho `src/utils/format.js`); ESLint sạch sau khi sửa 3 lỗi `react-hooks` (purity, set-state-in-effect) |
| `npm run export:web` | PASS | Bundle có font Feather.ttf |
| `npm run export:android` | PASS | Hermes bytecode 2.3MB; chỉ là bundle, không phải APK |
| `npm run test:ui` | PASS 11/11 | 8 kịch bản cũ + chụp ảnh 412×915, 360×800 + Quick Action lọc phòng trống |
| `npm audit --omit=dev` | 3 moderate | Không đổi so với trước redesign (chuỗi Expo); exit 1 nên không ghi PASS |
| Android Emulator | BLOCKED | System image trong SDK rỗng, thiếu `cmdline-tools`; lệnh tải/cài SDK bị từ chối bởi chế độ phân quyền của phiên |
| API thật / Workup / ESP32 | NOT VERIFIED | Như trước, chưa có bàn giao |

### Lỗi phát hiện qua screenshot và đã sửa

1. BrandMark bị xếp thành cột thay vì lưới 2×2 (làm tròn kích thước + viền) → dựng 2 hàng tường minh.
2. Thẻ “Lịch họp sắp tới” ở 360px bị bóp tiêu đề và giờ → chuyển StatusPill xuống dưới, gộp phòng + giờ một dòng.
3. Dòng “Thời gian” trong Tóm tắt yêu cầu xuống dòng ở 360px → tách thành “Thời gian” và “Thời lượng”.
4. Thẻ phòng trong Booking cắt chữ vị trí → bỏ pill trạng thái hiện tại (không liên quan khung giờ đặt), cho 2 dòng.
5. Chip “Đang sử dụng” tràn mép ở 412px → rút gọn “Đang dùng”.
6. Giá trị “Nguồn dữ liệu” ở Profile bị cắt ở 360px → cho 2 dòng.
7. Chip lọc không công bố trạng thái chọn trên web (RN-web không map `accessibilityState.selected`) → thêm `aria-pressed`, có test kiểm tra.

### Screenshot

`artifacts/redesign/` (gitignore, chỉ là bằng chứng trên máy): với mỗi kích thước `412x915-*` và `360x800-*` gồm 01-login, 02-login-error, 03-dashboard, 03b-dashboard-bottom, 04-rooms, 05-room-detail, 05b-room-detail-bottom, 06-booking, 07-booking-filled, 08-booking-success, 09-my-bookings, 10-profile, 10b-profile-bottom, 11-rooms-error, 12-bookings-empty. Đây là render web (Chrome) ở viewport kích thước điện thoại, không phải ảnh Android thật.


---

## Kiểm thử vòng polish và sửa lỗi — 23/11/2026

Phạm vi: 4 vấn đề trong [UI_REDESIGN_REPORT.md](../implementation/UI_REDESIGN_REPORT.md) (mục "Vòng polish"). Demo Mode, web (Chrome) ở viewport điện thoại. Mọi kết quả bên dưới đã chạy thực tế trên máy lúc ghi báo cáo.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `npx expo install @react-native-community/datetimepicker` | PASS | 9.2.1, đúng phiên bản SDK 58 chỉ định; không nâng SDK |
| `npm run check` (ESLint + tsc + unit) | PASS | **23/23** test (trước 13; thêm 10) |
| Mutation check | PASS | Gỡ luật "giờ bắt đầu đã qua" → 3 test mới fail, khôi phục → 23/23 |
| `npx expo-doctor` | PASS 20/20 | |
| `npx expo install --check` | PASS | Dependencies are up to date |
| `npm run export:web` | PASS | |
| `npm run export:android` | PASS | Hermes `.hbc` 2.3MB; chỉ là bundle, không phải APK, không chứng minh chạy native |
| `npm run test:ui` (Playwright, Chrome) | PASS **19/19** | 8 cũ (đã chỉnh) + 8 polish + 2 ảnh 412×915/360×800 + 1 quick action |
| `npm audit --omit=dev` | 3 moderate | Không đổi, chuỗi Expo; exit 1 nên không ghi PASS |
| **Hộp thoại chọn ngày/giờ native Android** | **NOT VERIFIED** | Chưa chạy trên Android thật/emulator. Chỉ xác nhận: bundle Android biên dịch được; logic cầu nối được unit test bằng hàm `open` giả; nhánh Android được ép chạy tạm trên web để xem bố cục (ô, chữ ngày thân thiện, giờ 24h ở 360px) và không crash — đây chỉ là kiểm tra bố cục, **không** chứng minh hộp thoại hoạt động; ảnh kiểm tra tạm đó không được lưu |
| Expo Go trên điện thoại thật | NOT VERIFIED | Cần Mạnh kiểm tra thủ công (hướng dẫn bên dưới) |
| Android Emulator | BLOCKED | Chưa có system image/cmdline-tools; không thử lại cài SDK vì phiên làm việc đã từ chối thao tác đó ở lượt trước |
| API thật / Workup / ESP32 | BLOCKED / NOT VERIFIED | Như trước, chưa có bàn giao |

### Unit test mới (đồng hồ cố định 2026-11-23 10:00 +07, không phụ thuộc ngày chạy)
Ngày quá khứ (3 giá trị, lỗi chỉ ở ô ngày) · giờ quá khứ hôm nay / sau hôm nay / ngày mai 00:00 · so sánh theo phút (10:00 hợp lệ, 09:59 không lúc 10:00:45) · giờ kết thúc ≤ bắt đầu và sai định dạng giờ · nửa đêm Việt Nam (23:59; 00:00 khi UTC vẫn là hôm trước) · nhiều lỗi cùng lúc theo thứ tự form, không bao giờ trả `data` khi lỗi · dùng đồng hồ thật khi không truyền `now` · khung giờ mặc định hợp lệ ở cả 24 giờ trong ngày · `friendlyDate`, `roleLabel` · cầu nối picker (hai chiều, hủy hộp thoại không gọi callback, giá trị sai quay về `now`).

### UI test hành vi mới (Playwright, `tests/ui/polish.spec.js`, đồng hồ trình duyệt cố định 10:20)
- Khung giờ mặc định 11:00–12:00 và ngày thân thiện "Thứ Hai, 23/11/2026".
- Giờ bắt đầu quá khứ bị chặn **tại ô giờ bắt đầu**, không có "Đặt phòng thành công", nút vẫn bấm lại được, Lịch của tôi không có booking mới; sửa giờ → lỗi biến mất → gửi thành công sau phản hồi mock.
- Ngày quá khứ chỉ báo ở ô ngày; sửa ngày xóa lỗi; 00:30 ngày mai hợp lệ.
- Ba lỗi cùng lúc (tên, giờ kết thúc, sức chứa) đều được đánh dấu + cảnh báo tổng "Có 3 mục…".
- Chip lọc ở 360×800 và 412×915: nằm trong lề, cao ≥ 40px, không chồng nhau; chip cuối lọc đúng phòng và giữ `aria-pressed`.
- Profile: "Vai trò: Nhân viên", không còn "employee"/"Mock Adapter"; Công cụ kiểm thử thu gọn mặc định, mở được, chọn tình huống vẫn có tác dụng, thu gọn lại vẫn báo "Đang mô phỏng: Lỗi dịch vụ".

### Screenshot (web, `artifacts/polish/`, gitignore, đồng hồ trình duyệt cố định 10:20)
Mỗi kích thước `412x915-*` và `360x800-*` (36 ảnh): 01-login, 02-login-error, 03-dashboard, 03b-dashboard-bottom, 04-rooms, 04b-rooms-filter-busy, 05-room-detail, 06-booking, **06b-booking-past-time-error**, 07-booking-filled, 08-booking-success, 09-my-bookings, 10-profile, 10b-profile-bottom, **10c-profile-tools-open**, 10d-profile-scenario-active, 11-rooms-error, 12-bookings-empty.

Ảnh so sánh trước/sau (ghép từ ảnh thật bằng `node scripts/make-comparison.cjs`, "trước" là `artifacts/redesign/`):
`compare-1-rooms-chips-360.png`, `compare-2-booking-validation-412.png`, `compare-3-booking-form-360.png`, `compare-4-profile-412.png`.
Đây là render web, không phải ảnh Android.

### Hướng dẫn kiểm thử thủ công bằng Expo Go (điện thoại Android thật)
1. Cài Expo Go bản hỗ trợ SDK 58, điện thoại và máy tính cùng mạng. Chạy `npx expo start` (mặc định Demo Mode, `EXPO_PUBLIC_APP_MODE=demo`), quét QR.
2. Đăng nhập (email đúng định dạng + mật khẩu bất kỳ) → Phòng → Aurora → Đặt phòng này.
3. **Ngày:** bấm ô "Ngày họp" → hộp thoại Android mở; các ngày trước hôm nay bị khóa; chọn ngày → chữ "Thứ …, dd/mm/yyyy" và phần Tóm tắt cập nhật. Bấm Hủy/Back → giá trị không đổi.
4. **Giờ:** bấm "Giờ bắt đầu"/"Giờ kết thúc" → đồng hồ 24h; thử biểu tượng bàn phím trong hộp thoại để gõ giờ chính xác (ví dụ 14:05); xác nhận đúng giờ vừa nhập hiện trong ô.
5. **Validation:** điền tên cuộc họp, chọn hôm nay + giờ bắt đầu đã qua → Xác nhận → lỗi đỏ dưới ô giờ bắt đầu, màn hình tự cuộn tới nhóm "Thời gian", **không** hiện "Đặt phòng thành công". Chọn giờ tương lai → gửi lại → màn thành công có nhãn DEMO.
6. **Bàn phím:** chạm "Tên cuộc họp" và "Số người" → bàn phím không che ô đang nhập; vẫn cuộn tới nút Xác nhận được (ghi chú: `KeyboardAvoidingView` chỉ padding trên iOS, Android dựa vào `adjustResize`).
7. **Safe area / edge-to-edge:** tab bar và nút "Đặt phòng này" không bị thanh điều hướng/cử chỉ che.
8. **Chip lọc:** tab Phòng, thử Cài đặt → Cỡ chữ lớn nhất: chip xuống hàng, không bị cắt; bấm từng chip.
9. **Profile:** Vai trò hiện "Nhân viên"; "Công cụ kiểm thử" thu gọn; mở ra, chọn "Mất mạng" → banner đỏ, Booking bị khóa; thu gọn lại vẫn thấy "Đang mô phỏng: Mất mạng"; chọn lại "Bình thường".
10. **TalkBack:** ô ngày/giờ đọc "Ngày họp: …, nút, Mở hộp chọn"; mục Công cụ kiểm thử báo trạng thái mở/đóng.
11. (Tùy chọn) Đổi múi giờ điện thoại sang nước khác: ngày/giờ đã chọn trong form vẫn là giờ treo tường hiển thị, validation vẫn tính theo UTC+07.
Ghi kết quả từng mục là PASS/FAIL kèm model máy và phiên bản Android.

### Việc cần làm trước khi tích hợp Backend của Kiệt
1. Kiệt chốt: có cho đặt quá khứ không; giờ làm việc; thời lượng tối thiểu/tối đa; bước phút (15/30?); đầu mút hai lịch liền kề; mã lỗi 409/422 và có trả lỗi theo trường không (để map vào đúng ô). Nếu khác luật client hiện tại thì sửa `validateBooking` theo contract.
2. Chốt danh sách `role` và `status` (booking, phòng) để mở rộng `roleLabel`/`bookingStatus`/`roomStatus`; giá trị chưa biết hiện nguyên văn.
3. Nhập `backendContract.js` + `EXPO_PUBLIC_API_BASE_URL`, đặt `confirmed: true`, chạy lại test Real Mode. URL HTTP trong bản build Android cần cấu hình cleartext hoặc dùng HTTPS.
4. Xác nhận payload `startAt/endAt` ISO `+07:00` được Backend chấp nhận (không đổi ở vòng này).
5. Cài Android system image, chạy emulator + Expo Go thực hiện lại các mục 3–10 ở trên với API thật.


---

## NFC check-in — 23/11/2026

Kết quả kiểm thử NFC nằm riêng ở [NFC_TEST_REPORT.md](../archive/nfc/NFC_TEST_REPORT.md): unit 52/52 PASS, Playwright 34/34 PASS (gồm 15 test NFC và toàn bộ hồi quy Lab 2), `expo-doctor` 20/20, prebuild + autolinking Android PASS. **NFC thật, Expo Go thật và Development Build: NOT VERIFIED/BLOCKED.** API check-in thật: BLOCKED.


---

## Tích hợp Backend thật — 24/11/2026

Backend của Kiệt được clone vào thư mục tạm và chạy thật (Postgres + Mosquitto bằng `docker-compose.yml` của Kiệt; DB thử dùng một lần, đã xóa). Không có thông tin đăng nhập thật; tài khoản/phòng thử do tôi tạo.

| Kiểm tra | Kết quả | Ghi chú |
|---|---|---|
| `npm test` | PASS 63/63 | 52 trước + 11 test API với phản hồi y hệt Backend (login, rooms, bookings, tạo booking, trùng lịch 400, lỗi 400/401/403/500, mạng, JWT hết hạn) |
| `npm run live:check` (qua IP LAN `192.168.2.51:3000`) | PASS 12/12 | Đăng nhập sai/đúng, phòng, 404, tạo booking, trùng lịch, giờ sai, Lịch của tôi + lọc đúng người, 401, mất kết nối |
| `npm run test:real` (Playwright, web REAL MODE, Backend thật) | PASS 10/10 | Đăng nhập, không nhãn DEMO, phòng, đặt thành công + trùng lịch thật, 500 và mất mạng không tự gửi lại, phản hồi sai định dạng bị từ chối, 401 → Login, 403, NFC vẫn bị chặn, đăng xuất |
| `npm run test:ui` (DEMO) | PASS 34/34 | Hồi quy toàn bộ, gồm 15 test NFC |
| ESLint, typecheck, `expo-doctor` 20/20, `expo install --check`, export web + Android | PASS | |
| Điện thoại Android + Backend LAN | **NOT VERIFIED** | Hướng dẫn: [REAL_API_TESTING_GUIDE.md](../guides/REAL_API_TESTING_GUIDE.md) mục 5 |
| Khôi phục phiên SecureStore (token + user) khi mở lại app | **NOT VERIFIED** | Chưa chạy trên thiết bị; logic hết hạn JWT đã unit test |
| Android cho phép HTTP tới Backend LAN | **NOT VERIFIED** | Manifest debug có `usesCleartextTraffic=true` (kiểm bằng `expo prebuild` trên bản sao); chưa thử trên máy |
| Check-in NFC với Backend | **BLOCKED** | Backend chưa có endpoint |

Lỗi test tự gây ra và đã sửa: một test REAL bấm tab sau khi app đã tự đăng xuất do 401 (hành vi đúng, sai thứ tự trong test); một kiểm tra trong script live ban đầu "luôn đạt" nên đã thay bằng so sánh với dữ liệu thô của server.
