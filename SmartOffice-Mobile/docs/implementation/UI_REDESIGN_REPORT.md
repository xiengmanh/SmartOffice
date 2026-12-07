# Báo cáo thiết kế lại giao diện Mobile — Lab 2

Ngày: 23/11/2026 · Owner: Mạnh · Phạm vi: Frontend React Native (Expo SDK 58) trong `SmartOffice-Mobile`.

## 1. Khảo sát giao diện cũ (dựa trên source và screenshot `artifacts/dashboard.png`, `artifacts/booking-success.png` trước khi sửa)

| Hạng mục | Vấn đề ghi nhận | Bằng chứng |
|---|---|---|
| Icon | Dùng ký tự Unicode `⌂ ▤ ◷ ○ →` làm icon tab và link; hiển thị phụ thuộc font máy | `AppNavigator.js`, `RoomCard` cũ |
| Contrast | Chữ phụ `#6C7C76` trên nền `#F5F6F1` chỉ đạt **4.04**, trên trắng **4.39** (< AA 4.5) | Đo theo WCAG 2.1 |
| Cỡ chữ | Banner chế độ và Badge dùng 11px (dưới mức tối thiểu 12) | `ModeBanner`, `Badge` |
| Phân cấp | Vị trí nổi bật nhất Dashboard là khẩu hiệu marketing; KPI là 3 card nhỏ giống hệt nhau | `DashboardScreen` cũ |
| Lặp layout | Gần như mọi khối dùng chung một style `s.card` (radius 20, viền) → màn hình nào cũng giống nhau | `theme` cũ |
| Màu tùy tiện | Màu nền ô số phòng lấy từ `accent` trong dữ liệu mock (`#225A50`, `#59618A`, `#996C46`) | `mockAdapter` + `RoomCard` cũ |
| Ngôn ngữ | Overline tiếng Anh xen tiếng Việt: “WORKSPACE OVERVIEW”, “BOOK A SPACE”, “YOUR WORKSPACE IDENTITY” | Các screen cũ |
| Trạng thái | “Đang sử dụng” và “Chưa rõ trạng thái” cùng một kiểu badge amber; không có icon | `Badge warning` |
| Input | Không có focus state, không có lỗi theo từng trường; nút hiện/ẩn mật khẩu là link chữ 13px, vùng chạm nhỏ | `Field`, `LoginScreen` cũ |
| Filter | Chip lọc là badge, không có trạng thái được chọn cho trình đọc màn hình | `RoomsScreen` cũ |
| Booking | Chỉ có các ô nhập tự do, không có tóm tắt yêu cầu; lỗi trùng lịch và lỗi không xác định hiển thị cùng một kiểu | `BookingScreen` cũ |
| Spacing | Padding 22, gap 18, 10 — không theo lưới 4/8 | `theme` cũ |
| Loading/Empty | Spinner trong card; empty chung chung không có icon | `ResourceState` cũ |

Điểm đã tốt và được giữ nguyên: tách Auth/Main, Redux tối giản, adapter DEMO/Real, các nhãn DEMO trung thực, logic khóa gửi trùng, xử lý timeout/409/401.

## 2. Phong cách mới

**Premium Smart Office — Modern Enterprise.** Deep Navy `#0B1F33` cho chữ và khối hero, Teal `#0F766E` cho tương tác, nền `#F4F6F8`. Không gradient; elevation nhẹ; icon Feather nét mảnh thống nhất. Dấu ấn riêng: BrandMark lưới 2×2 (mặt bằng văn phòng có một ô được đặt). Chi tiết token: [UI_DESIGN_SYSTEM.md](../architecture/UI_DESIGN_SYSTEM.md).

## 3. Màn hình đã thiết kế lại

| Màn hình | Thay đổi chính |
|---|---|
| Login | Panel thương hiệu navy (logo, tiêu đề, 3 tính năng) + sheet form bo góc; icon trong input; nút mắt hiện/ẩn mật khẩu 48dp; lỗi hiển thị ngay dưới trường liên quan; cảnh báo offline; khối hướng dẫn DEMO |
| Dashboard | Lời chào theo giờ văn phòng + ngày; hero navy “Tổng quan phòng họp” với số phòng trống/tổng, thanh tỷ lệ và chú giải; nguồn dữ liệu giữ nguyên; thẻ cuộc họp sắp tới có khối giờ; 3 Quick Actions (Tìm phòng / Phòng trống / Lịch của tôi); khối “Môi trường văn phòng” placeholder trung thực |
| Meeting Rooms | Thanh tìm kiếm có icon + nút xóa; chip lọc có số đếm và trạng thái chọn; RoomCard mới: ô số phòng, vị trí, sức chứa, icon tiện ích, StatusPill có icon |
| Room Detail | Header phòng navy; 3 ô thông số; tiện ích dạng lưới có icon; cảnh báo “Chưa có dữ liệu lịch trống”; CTA “Đặt phòng này” ghim đáy màn hình |
| Booking | Phòng đã chọn; nhóm “Thông tin cuộc họp” / “Thời gian”; stepper số người kèm lỗi vượt sức chứa; chip Hôm nay/Ngày mai; chip thời lượng 30 phút–2 giờ; thẻ “Tóm tắt yêu cầu”; lỗi phân loại; màn kết quả chỉ hiện sau phản hồi, ghi rõ nguồn phản hồi |
| My Bookings | Nhóm “Sắp tới” / “Đã diễn ra”; khối ngày; thời lượng; mở rộng chi tiết tại chỗ |
| Profile | Thẻ danh tính (avatar, vai trò, email, nguồn dữ liệu); ghi chú phiên; khối mô phỏng DEMO dạng chip; nút đăng xuất kiểu danger |
| Toàn app | Tab bar icon Feather + pill active; header stack phẳng; banner DEMO/offline có icon; màn khởi động có logo |

## 4. Component đã tạo/sửa

Mới: `AppText`, `ScreenHeader`, `SectionHeader`, `IconButton`, `TextField` (thay `Field`, giữ alias), `Chip`, `Card`, `Divider`, `StatusPill` + `roomStatus()`/`bookingStatus()`, `InlineAlert` (giữ alias `Notice`), `Avatar`, `BrandMark`, `Skeleton`, `StateView`, `LoadingState`, `InfoTile`, `Icon` + `amenityIcon()`, `RoomNumber`.
Sửa: `Button` (6 variant, 3 size, icon), `Page` (footer CTA ghim đáy), `Badge` (dựa trên StatusPill), `ModeBanner`, `ResourceState`, `RoomCard` (chuyển sang file riêng).

## 5. File đã chỉnh sửa

| File | Loại |
|---|---|
| `src/theme/index.js` | Viết lại tokens |
| `src/components/UI.js` | Viết lại component dùng chung |
| `src/components/Icon.js` | Mới |
| `src/components/RoomCard.js` | Mới |
| `src/utils/format.js` | Mới — định dạng ngày giờ UTC+07 cho UI |
| `src/navigation/AppNavigator.js` | Style tab/header, icon; route giữ nguyên |
| `src/screens/*.js` (7 màn hình) | Thiết kế lại; logic nghiệp vụ giữ nguyên |
| `tests/core.test.js` | Thêm 1 test cho `format.js` |
| `tests/ui/demo.spec.js` | Đổi điểm chờ Dashboard sang “Tổng quan phòng họp” |
| `tests/ui/screens.spec.js` | Mới — chụp ảnh 2 kích thước + test Quick Action |
| `package.json`, `package-lock.json`, `app.json` | Thêm `@expo/vector-icons`, `expo-font` qua `npx expo install` (plugin `expo-font` được Expo CLI tự thêm) |
| `docs/architecture/UI_DESIGN_SYSTEM.md`, `docs/implementation/UI_REDESIGN_REPORT.md`, `docs/testing/LAB2_TEST_REPORT.md` | Tài liệu |

**Không sửa:** `src/services/*`, `src/store/index.js`, `src/hooks/useResource.js`, `src/config/*`, `src/utils/validation.js`, `App.js`, `index.js`. Không chạm Backend, Workup SDK, firmware hay project khác.

## 6. Chức năng được bảo toàn

- Route và luồng điều hướng (Auth ↔ Main, stack phòng, `popToTop` + chuyển tab sau đặt phòng).
- Redux: `auth`, `app` (scenario, online, bookingVersion) — không đổi reducer/action.
- Service/adapter/apiClient và API contract placeholder — không đổi.
- Demo Mode và 7 kịch bản mô phỏng; nhãn DEMO ở mọi nơi hiển thị kết quả.
- Booking: lock chống double-submit, không tự retry POST, khóa form khi kết quả không xác định, chỉ báo thành công sau phản hồi.
- KPI Real Mode vẫn hiện “—” khi contract chưa xác nhận danh sách đầy đủ; IoT không hiển thị số giả.

## 7. Hành vi UI mới cần biết

- Quick Action “Phòng trống” mở tab Phòng với bộ lọc `available` (chỉ khi được phép lọc phía client như trước).
- Stepper số người giới hạn trong [1, sức chứa]; nhập tay vẫn được và vẫn qua `validateBooking`.
- Chip thời lượng chỉ đặt giờ kết thúc khi giờ bắt đầu hợp lệ và không vượt quá 23:59.
- Nhãn trạng thái phòng đổi từ “Sẵn sàng” → “Đang trống” (cùng nghĩa `available` = trạng thái hiện tại). Chip lọc: “Đang trống” / “Đang dùng”.

## 8. Hạn chế còn lại

- **Chưa chạy trên Android Emulator** — SDK có emulator + WHPX nhưng thư mục system image rỗng và thiếu `cmdline-tools`; thao tác tải/cài SDK bị từ chối bởi chế độ phân quyền của phiên làm việc. Bàn phím native, nút Back vật lý, TalkBack, edge-to-edge chưa được kiểm chứng.
- Ngày/giờ vẫn nhập dạng văn bản (đã có chip hỗ trợ); chưa thêm date/time picker native để tránh thêm dependency khi chưa test được trên thiết bị.
- `KeyboardAvoidingView` giữ hành vi cũ (`padding` chỉ trên iOS); cần xác nhận trên Android rằng bàn phím không che ô dưới cùng của form Booking.
- Placeholder `#7B8A9C` contrast 3.52 — chấp nhận vì nhãn luôn hiển thị, nhưng có thể đậm thêm nếu QA yêu cầu.


---

# Vòng polish và sửa lỗi — 23/11/2026

Giữ nguyên phong cách Navy–Teal, logo, 7 màn hình, navigation, Redux, service/adapter và Demo Mode. Chỉ xử lý 4 vấn đề dưới đây.

## A. Nguyên nhân từng vấn đề (đã xác minh bằng code, không suy đoán)

| # | Vấn đề | Nguyên nhân thực tế | Cách xác minh |
|---|---|---|---|
| 1 | Đặt được 09:00–10:30 hôm nay dù đã quá giờ | **Lỗi nghiệp vụ thật, không phải đồng hồ giả lập.** `validateBooking` chỉ kiểm tra định dạng, thứ tự giờ, số người; không hề so với thời điểm hiện tại. Form mặc định `09:00` cố định nên rất dễ rơi vào quá khứ. Test không dùng clock giả (grep không có `clock`/`setFixedTime`); đồng hồ máy lúc chụp là buổi chiều (Dashboard hiện "Chào buổi chiều") | Chạy `validateBooking` cũ với ngày hôm nay 00:00–00:30 và ngày `2020-01-01` → cả hai trả `data` (được chấp nhận) |
| 2 | Chip lọc bị cắt ở 360px | Bộ lọc là `ScrollView` ngang không có dấu hiệu cuộn. Khi danh sách đã tải, 3 chip kèm số đếm rộng tổng 379px, vùng nội dung chỉ 320px (360) và 372px (412) → **tràn ở cả hai kích thước**, chỉ 360 bị cắt rõ. Lần đo đầu của tôi sai vì đo lúc chưa tải dữ liệu (chip chưa có số đếm); đã đo lại đúng điều kiện | Đo `boundingBox` bằng Playwright: chip cuối kết thúc ở x=399 |
| 3 | Nhập ngày giờ bằng chuỗi | Chỉ có `TextInput` YYYY-MM-DD / HH:mm | Đọc source |
| 4 | Profile | Hiển thị thẳng `user.role` ("employee"); 7 chip mô phỏng DEMO chiếm ~⅓ màn hình Profile; còn các từ nội bộ "Mock Adapter", "Real API", "access token" | Đọc source + ảnh |

## B. Giải pháp

### 1. Validation thời gian ([src/utils/validation.js](../../src/utils/validation.js))
- `validateBooking(form, capacity, now = new Date())`: nhận đồng hồ truyền vào (test cố định, runtime dùng giờ hiện tại).
- Trả `{ data }` hoặc `{ error, field, errors }`: `errors` là bản đồ lỗi theo trường (mỗi trường tối đa một lỗi), `error/field` là lỗi đầu tiên theo thứ tự form. Tương thích cũ vì vẫn có `.error`.
- Quy tắc mới: ngày đã qua → lỗi ở **ngày** ("Ngày đã qua…"); hôm nay mà giờ bắt đầu đã qua → lỗi ở **giờ bắt đầu**; giờ kết thúc ≤ giờ bắt đầu → lỗi ở **giờ kết thúc**; sai định dạng từng ô; số người/sức chứa như cũ.
- So sánh bằng mốc epoch (parse ISO có offset `+07:00`), không so chuỗi. "Quá khứ" tính theo **phút**: bắt đầu trong chính phút hiện tại vẫn hợp lệ. Thứ tự giờ được kiểm trên ngày cố định nên độc lập với trường ngày. Nửa đêm giờ Việt Nam được test cả hai phía (23:59 và 00:00 khi UTC vẫn là ngày hôm trước).
- [BookingScreen](../../src/screens/BookingScreen.js): lỗi hiện ngay dưới ô liên quan (viền đỏ + icon + chữ); thêm cảnh báo tổng "Có N mục chưa hợp lệ…" cạnh nút gửi; **tự cuộn tới nhóm có lỗi** (form dài hơn một màn hình); sửa ô nào thì lỗi ô đó biến mất (đổi ngày cũng xóa lỗi "giờ bắt đầu đã qua"). Không gửi request khi lỗi.
- Khung giờ mặc định (`defaultSlot` trong [format.js](../../src/utils/format.js)): giờ tròn kế tiếp, dài 1 tiếng, luôn sau `now`; trước 08:00 gợi ý 08:00; từ 21:00 gợi ý 09:00 ngày mai. Chỉ là gợi ý, **không phải giờ làm việc đã được duyệt**.
- Giữ nguyên: khóa chống bấm đúp (`lock`), không tự retry POST, khóa form khi kết quả không xác định, chỉ báo thành công sau phản hồi của adapter. Mock Adapter không bị sửa (quy tắc đặt quá khứ ở Backend chưa được Kiệt chốt — D05).

### 2. Chip lọc Meeting Rooms ([RoomsScreen](../../src/screens/RoomsScreen.js), [Chip](../../src/components/UI.js))
Chuyển sang `flexWrap` thay cho cuộn ngang; thu padding ngang chip từ 14 → 12. Kết quả đo: 412px vừa một hàng; 360px tự xuống hàng thứ hai; mọi chip nằm trong lề 20px, cao ≥ 40px, không chồng nhau; `selected`/`aria-pressed` và logic lọc không đổi. Wrap còn an toàn khi người dùng tăng cỡ chữ hệ thống.

### 3. Chọn ngày/giờ ([ScheduleField](../../src/components/ScheduleField.js), [picker.js](../../src/utils/picker.js))
- Đánh giá: SDK 58 đóng gói sẵn `@react-native-community/datetimepicker@9.2.1` và README ghi module nằm trong Expo Go → dùng `npx expo install`, **không nâng SDK**, không thêm native module ngoài Expo Go.
- **Android**: ô bấm hiển thị chữ thân thiện ("Thứ Hai, 23/11/2026", giờ 24h) mở hộp thoại chuẩn `DateTimePickerAndroid.open` (ngày chặn chọn trước hôm nay bằng `minimumDate`; giờ có thể gõ chính xác bằng bàn phím trong hộp thoại). Dùng `onValueChange` (API mới, `onChange` đã deprecated ở 9.x).
- **Web/iOS**: giữ ô nhập chính xác YYYY-MM-DD / HH:mm và thêm dòng ngày thân thiện bên dưới. Lý do: `DateTimePickerAndroid` chỉ chạy trên Android; không thể test iOS native ở đây nên không đưa thêm đường code chưa kiểm chứng.
- Dữ liệu vẫn là chuỗi `YYYY-MM-DD` / `HH:mm` → `validateBooking` và payload `startAt/endAt` (ISO `+07:00`) **không đổi**. Cầu nối `picker.js` đọc/ghi theo thành phần "đồng hồ treo tường" của Date, không dùng `timeZoneOffsetInMinutes` (README thư viện cảnh báo prop này có lỗi trên Android và sẽ bị gỡ); hàm `open` được truyền vào nên unit test được bằng bản giả.
- **Giới hạn trung thực:** hộp thoại native Android chưa được chạy trên thiết bị/emulator → **NOT VERIFIED**.

### 4. Profile và ngôn ngữ ([ProfileScreen](../../src/screens/ProfileScreen.js), [labels.js](../../src/utils/labels.js))
- `roleLabel()` chỉ dùng để hiển thị: employee → Nhân viên, manager → Quản lý, admin → Quản trị viên; giá trị lạ hiện nguyên văn; role trong Redux/API không đổi.
- "Mô phỏng tình huống" chuyển thành mục **"Công cụ kiểm thử"** thu gọn mặc định ở cuối Profile (chỉ ở Demo Mode); khi đang mô phỏng, tiêu đề mục hiện "Đang mô phỏng: …" nên không bị nhầm với lỗi thật. 7 tình huống vẫn đủ và vẫn hoạt động.
- Việt hóa các từ nội bộ: "Mock Adapter" → "dữ liệu minh họa (DEMO)"; "REAL API" → "Kết nối thật"; "access token" → "mã truy cập"; "Workspace Mobile" → "Văn phòng thông minh". Nhãn DEMO không bị bỏ.
- Thêm `aria-expanded` cho phần thu gọn (Profile, Lịch của tôi).

## C. File đã chỉnh sửa

| File | Thay đổi |
|---|---|
| `src/utils/validation.js` | `validateBooking` nhận `now`, lỗi theo trường, kiểm tra quá khứ |
| `src/utils/format.js` | + `friendlyDate`, `defaultSlot` |
| `src/utils/picker.js` | **Mới** — cầu nối chuỗi form ↔ hộp thoại Android |
| `src/utils/labels.js` | **Mới** — `roleLabel` |
| `src/components/ScheduleField.js` | **Mới** — ô ngày/giờ theo nền tảng |
| `src/components/UI.js` | + `PickerField`, `Page` nhận `scrollRef`, padding Chip, chữ banner |
| `src/screens/BookingScreen.js` | Lỗi theo trường, cuộn tới lỗi, khung giờ mặc định, `ScheduleField` |
| `src/screens/RoomsScreen.js` | Chip wrap |
| `src/screens/ProfileScreen.js` | Nhãn vai trò, Công cụ kiểm thử thu gọn |
| `src/screens/MyBookingsScreen.js`, `LoginScreen.js` | `aria-expanded`; phụ đề thương hiệu |
| `tests/core.test.js` | Đồng hồ cố định cho test cũ + 10 test mới |
| `tests/ui/demo.spec.js` | Ngày tính động thay `2026-12-01`, helper mở Công cụ kiểm thử, thông báo tên cuộc họp |
| `tests/ui/screens.spec.js`, `tests/ui/polish.spec.js` | Ảnh vòng polish (clock cố định) và 8 test hành vi mới |
| `scripts/make-comparison.cjs` | **Mới** — ghép ảnh trước/sau từ ảnh thật |
| `app.json`, `package.json`, `package-lock.json` | Dependency + config plugin do `npx expo install` thêm |
| `README.md`, `docs/archive/BACKEND_INTEGRATION_STATUS.md`, `docs/implementation/LAB2_IMPLEMENTATION_STATUS.md`, `docs/architecture/UI_DESIGN_SYSTEM.md`, `docs/testing/LAB2_TEST_REPORT.md` | Cập nhật |

Test cũ phải sửa vì chúng ngầm dựa vào việc đặt phòng "hôm nay 09:00" hoặc ngày cố định `2026-12-01` (sẽ vỡ khi quá ngày đó); đây là hệ quả trực tiếp của luật mới, không phải nới lỏng test.

**Dependency mới:** `@react-native-community/datetimepicker@9.2.1` (phiên bản SDK 58 chỉ định). Expo CLI tự thêm plugin cùng tên vào `app.json` (không cấu hình, chỉ cần cho tùy biến kiểu dáng ở development build). Không đổi SDK, không đổi dependency khác.

## D. Được bảo toàn

Navigation (tên route, `popToTop` + chuyển tab), Redux (không đổi reducer/action), toàn bộ `src/services/*`, `useResource`, `config`, payload booking, Demo Mode + 7 tình huống, nhãn DEMO, chống gửi trùng, không tự retry, bảng màu/logo/7 màn hình. Không sửa Backend, SDK, firmware; không push, không deploy.

## E. Giới hạn còn lại

- Hộp thoại ngày/giờ native Android **NOT VERIFIED**; Android Emulator vẫn BLOCKED; bàn phím/Back vật lý/TalkBack/edge-to-edge chưa kiểm trên Android.
- iOS và web dùng ô nhập tay (không có picker native).
- Luật "không đặt quá khứ" là kiểm tra client tạm thời; Backend quyết định cuối cùng.
- Khung giờ gợi ý (08:00–21:00) là gợi ý UX, không phải giờ làm việc đã duyệt.
- `npm audit --omit=dev` vẫn 3 moderate (chuỗi Expo), không đổi.
