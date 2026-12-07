# Smart Office — UI Design System

Cập nhật: 23/11/2026 · Owner: Mạnh (Mobile) · Áp dụng cho toàn bộ màn hình Lab 2.

Nguồn sự thật duy nhất: [src/theme/index.js](../../src/theme/index.js) (tokens) và [src/components/UI.js](../../src/components/UI.js) (component). Màn hình không tự đặt mã màu, cỡ chữ hay khoảng cách ngoài các token này.

## 1. Định hướng

**Premium Smart Office — Modern Enterprise.** Nền sáng trung tính, chữ Deep Navy, tương tác Teal. Một khối navy đặc (không gradient) dùng cho thông tin quan trọng nhất của mỗi màn hình (tổng quan phòng ở Dashboard, header phòng ở Room Detail, panel thương hiệu ở Login).

Dấu ấn thương hiệu: **BrandMark** — lưới 2×2 mô phỏng mặt bằng văn phòng, một ô được “đặt” màu teal. Cùng motif này xuất hiện ở ô số phòng (`RoomNumber`) và thanh tỷ lệ phòng trống.

## 2. Color tokens

| Token | Giá trị | Dùng cho | Contrast (WCAG 2.1) |
|---|---|---|---|
| `ink` / `text` | `#0B1F33` | Chữ chính, chip đã chọn | 16.69 trên trắng · 15.41 trên `bg` |
| `textSecondary` | `#475569` | Chữ phụ | 7.58 trên trắng · 6.99 trên `bg` |
| `muted` | `#5A6A7E` | Caption, overline, icon phụ | 5.53 trên trắng · 5.10 trên `bg` |
| `placeholder` | `#7B8A9C` | Placeholder input | 3.52 — chỉ gợi ý, nhãn luôn hiển thị phía trên |
| `bg` | `#F4F6F8` | Nền màn hình | — |
| `surface` / `surfaceMuted` | `#FFFFFF` / `#EEF2F5` | Card / ô thông tin, skeleton | — |
| `border` / `borderStrong` | `#E2E8F0` / `#CBD5E1` | Viền card / viền input | — |
| `primary` | `#0F766E` | Nút chính, link, focus | Chữ trắng trên nền: 5.47 |
| `primaryPressed` | `#115E59` | Trạng thái nhấn | 7.58 |
| `primarySoft` / `onPrimarySoft` | `#E3F3EF` / `#0B5D56` | Nút phụ, tab active, khối ngày | 6.75 |
| `inverse` | `#0B1F33` | Hero navy | Trắng 16.69 · `onInverseMuted #A9B8CC` 8.28 |
| `success` / `successBg` | `#166534` / `#E7F6EC` | Đang trống, Đã xác nhận | 6.38 |
| `warning` / `warningBg` | `#92560A` / `#FFF3DE` | Đang sử dụng, DEMO, chưa xác định | 5.38 |
| `danger` / `dangerBg` | `#B42318` / `#FDEDEB` | Lỗi, trùng lịch, đăng xuất | 5.79 |
| `info` / `infoBg` | `#1D4ED8` / `#EAF1FF` | Thông tin, ghi chú phiên | 5.91 |
| `chartAvailable` / `chartBusy` | `#7DD3C7` / `#F5B451` | Thanh tỷ lệ trên nền navy | 9.55 / 9.16 trên navy |

Quy tắc: **trạng thái không bao giờ chỉ dựa vào màu** — `StatusPill` luôn có icon + chữ (ví dụ `check-circle` + “Đang trống”, `clock` + “Đang sử dụng”, `help-circle` + “Chưa rõ trạng thái”).

## 3. Typography

Font hệ thống (Roboto trên Android). Cỡ nhỏ nhất 12.

| Token | Size / line-height / weight | Dùng cho |
|---|---|---|
| `display` | 30 / 38 / 700 | Tiêu đề Login |
| `h1` | 26 / 32 / 700 | Tiêu đề màn hình |
| `h2` | 20 / 28 / 700 | Tiêu đề khối, kết quả |
| `h3` | 17 / 24 / 600 | Section header, tên phòng |
| `body` / `bodyStrong` | 15 / 22 / 400·600 | Nội dung, giá trị |
| `small` | 14 / 20 / 400 | Mô tả phụ |
| `label` | 13 / 18 / 600 | Nhãn input, chip |
| `caption` | 12 / 16 / 400 | Chú thích, nguồn dữ liệu |
| `overline` | 12 / 16 / 700, uppercase, +0.8 | Nhóm nội dung |
| `metric` | 32–44 / 700 | Số liệu KPI |

Dùng qua `<AppText variant="h1">`.

## 4. Spacing, radius, elevation

- **Spacing (bội số 4):** `xs 4 · sm 8 · md 12 · lg 16 · xl 20 · xxl 24 · xxxl 32 · huge 40`. Lề màn hình 20, khoảng cách giữa các section 24, trong card 12–16.
- **Radius:** `sm 8` (ô icon) · `md 12` (input, nút, ô thông tin) · `lg 16` (card) · `xl 24` (sheet Login) · `pill`.
- **Elevation:** chỉ 3 mức nhẹ, dùng `boxShadow`: `card` (gần như phẳng), `raised`, `bar` (footer CTA). Không dùng shadow đậm.
- **Touch target:** tối thiểu 48dp cho nút/input; nút nhỏ 40dp kèm `hitSlop`; icon button 36–40dp kèm `hitSlop` bù lên 48.
- **Max width nội dung:** 640 (tablet/web không bị kéo giãn).

## 5. Components

| Component | Variant / trạng thái | Ghi chú |
|---|---|---|
| `Button` | `primary` · `secondary` · `outline` · `ghost` · `danger` · `inverse`; size `sm 40` · `md 48` · `lg 52`; `loading`, `disabled`, `icon`, `iconRight` | `accessibilityState` disabled/busy |
| `IconButton` | default / inverse | Bắt buộc `label` cho trình đọc màn hình |
| `TextField` (`Field`) | default · focus (viền teal + vòng 3px) · error (viền đỏ + icon + text) · disabled (nền muted) · `hint` · `icon` · `right` accessory · `hideLabel` | `accessibilityLabel` = label |
| `Chip` | default · selected (navy + check) · disabled · `count` | `accessibilityState.selected`; web thêm `aria-pressed`. Nhóm chip luôn dùng `flexWrap` (không cuộn ngang) để không bao giờ bị cắt |
| `Card` | `default` (viền + elevation card) · `flat` · `muted` · `inverse`; tự thành Pressable khi có `onPress` | Trạng thái nhấn đổi nền/viền |
| `StatusPill` | tone `success · warning · danger · info · neutral · brand` | Helper `roomStatus()`, `bookingStatus()` |
| `InlineAlert` (`Notice`) | `info · success · warning · danger`, có `title` | `accessibilityLiveRegion="polite"` |
| `ScreenHeader`, `SectionHeader` | overline/title/subtitle; action link | `accessibilityRole="header"` |
| `Avatar`, `BrandMark`, `RoomNumber` | brand / inverse | Trang trí → `aria-hidden` |
| `InfoTile` | icon + label + value | Thông số phòng, IoT placeholder |
| `PickerField` | Ô bấm để mở hộp chọn: default · error · disabled; hiển thị chữ thân thiện ("Thứ Hai, 23/11/2026") | Dùng bởi `ScheduleField` trên Android |
| `ScheduleField` | `kind` `date`/`time`. Android: `PickerField` + `DateTimePickerAndroid`; web/iOS: `TextField` YYYY-MM-DD / HH:mm + ngày thân thiện | Dữ liệu luôn là chuỗi 'YYYY-MM-DD' / 'HH:mm' nên payload không đổi |
| `ModeBanner` | DEMO (warning) · REAL (brand) · offline (danger) | Luôn hiển thị trên cùng |
| `Page` | `keyboard`, `footer` (CTA ghim đáy, tôn trọng safe area) | |
| `Icon` | Feather (`@expo/vector-icons`) | Ẩn khỏi accessibility; nghĩa nằm trong chữ |

## 6. Loading / Empty / Error

- **Loading:** `LoadingState` — skeleton card + spinner nhỏ “Đang tải dữ liệu...”. Không dùng số 0 hoặc danh sách rỗng thay cho loading.
- **Empty:** `StateView` icon `inbox`/`search`/`calendar`, tiêu đề “Chưa có dữ liệu”, thông điệp theo ngữ cảnh, nút “Tải lại dữ liệu”.
- **Error:** tone danger; lỗi mạng/timeout dùng icon `wifi-off` + “Không kết nối được dịch vụ”, lỗi khác `alert-triangle` + “Không tải được dữ liệu”; hiển thị nguyên `error.message` và nút “Thử tải lại”.
- **Booking:** lỗi phân loại thành *Kiểm tra lại thông tin* (validation), *Khung giờ đã có lịch* (409), *Chưa xác định kết quả* (timeout/network/5xx — khóa gửi lại, hiện nút “Kiểm tra Lịch của tôi”), *Không gửi được yêu cầu*.

## 7. Navigation

- Bottom tabs: Trang chủ (`home`) · Phòng (`grid`) · Lịch (`calendar`) · Hồ sơ (`user`). Tab active có pill `primarySoft` sau icon (kiểu Material 3), chiều cao 68 + safe-area bottom.
- Stack header phẳng (không shadow), nền `bg`, nút back dạng minimal.
- Tên route không đổi: `Login`, `Main`, `HomeTab`, `RoomsTab` → `RoomsList`/`RoomDetail`/`Booking`, `BookingsTab`, `ProfileTab`. `RoomsList` nhận thêm param tùy chọn `{ filter, at }` từ Quick Action.

## 8. Quy tắc nội dung dữ liệu

- Mọi dữ liệu DEMO được gắn nhãn (banner, thông báo, “DEMO · Đặt phòng thành công”, “Chỉ lưu trong phiên DEMO”).
- IoT chỉ hiển thị `— °C`, `— %` và “Chưa kết nối cảm biến” cho đến khi có contract Lab 3.
- Trạng thái phòng luôn kèm câu “không bảo đảm phòng trống ở giờ đặt”.
- Ngày giờ hiển thị theo UTC+07 bằng [src/utils/format.js](../../src/utils/format.js), không phụ thuộc Intl của Hermes.

## 9. Ngôn ngữ hiển thị và công cụ kiểm thử

- Mọi nhãn người dùng thấy bằng tiếng Việt. Giá trị kỹ thuật (role, status) giữ nguyên trong Redux/API; chỉ đổi khi hiển thị qua [src/utils/labels.js](../../src/utils/labels.js) (`employee` → Nhân viên, `manager` → Quản lý, `admin` → Quản trị viên). Giá trị chưa biết hiện nguyên văn.
- Không dùng thuật ngữ nội bộ ("Mock Adapter", "Real API", "access token") trong giao diện; dùng "dữ liệu minh họa (DEMO)", "Kết nối thật", "mã truy cập".
- Tính năng chỉ dành cho kiểm thử (mô phỏng tình huống) nằm trong mục "Công cụ kiểm thử" thu gọn ở cuối Profile, chỉ hiện ở Demo Mode; khi đang mô phỏng, tiêu đề mục luôn hiển thị "Đang mô phỏng: …" để không bị nhầm với lỗi thật.
- Trạng thái toggle/mở rộng phải có `aria-expanded`/`aria-pressed` (web) song song `accessibilityState` (native).
