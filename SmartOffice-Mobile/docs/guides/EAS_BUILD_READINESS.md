# Mức độ sẵn sàng EAS Development Build (Android, NFC)

Cập nhật: 23/11/2026 · **Chưa có build nào được chạy, chưa có gì được tải lên Cloud.** Mọi bước tải lên/khởi chạy cần bạn phê duyệt rõ ràng (mục 7).

## 1. Kết luận

**Sẵn sàng về cấu hình, chưa sẵn sàng để chạy** vì cần bạn (1) đăng nhập Expo, (2) phê duyệt tải mã lên Cloud, (3) hoàn tất đổi tên thư mục (mục 8). Lần build native đầu tiên cũng là lần đầu thư viện NFC được biên dịch: **chưa có bằng chứng biên dịch thành công**.

| Kiểm tra | Kết quả |
|---|---|
| Expo 58.0.26, RN 0.88.1, `react-native-nfc-manager` 4.3.0 (RN ≥ 0.76 + New Architecture), `expo-dev-client` 58.0.21 | PASS (`expo install --check`: up to date) |
| `npx expo-doctor` | PASS 20/20 |
| Plugin NFC trong `app.json`; `prebuild` Android trên bản sao; `newArchEnabled=true`; autolinking nhận thư viện | PASS (lượt trước); quyền `android.permission.NFC` đến từ manifest thư viện khi Gradle gộp manifest — **chưa xem được manifest đã gộp** |
| Profile `development` (`developmentClient: true`, `distribution: internal`) | Theo tài liệu Expo sẽ tạo **APK** cài trực tiếp; debug/release chưa nêu rõ trong tài liệu; **chưa kiểm chứng bằng build thật** |
| Unit 52/52, ESLint, typecheck, export web + Android | PASS |
| Đăng nhập Expo/EAS | **Chưa đăng nhập** (`eas whoami`: Not logged in) → không xem được hạn mức thực của tài khoản |
| Application ID | `vn.ltdd2.smartoffice` (đổi từ ID có tên cá nhân; 6 ID thử đều không có trên Google Play, nhưng chỉ kiểm được kho Google Play) |

## 2. Hạn mức và chi phí (đọc từ expo.dev/pricing và docs.expo.dev, 23/11/2026)

- Gói **Free: $0/tháng**, tối đa **15 build Android + 15 build iOS mỗi tháng**, hàng đợi **ưu tiên thấp** (trang giá cảnh báo có thể chờ **90+ phút** giờ cao điểm), **timeout 45 phút**, máy `medium` (máy `large` cần gói trả phí).
- Tài liệu: "Free plan accounts cannot incur overage charges" — gói Free không bị tính phí vượt hạn mức; chỉ gói trả phí mới dùng tính phí theo mức dùng (Android medium $1/build).
- **Chưa xác nhận được:** chuyện gì xảy ra khi hết 15 build (trang FAQ về việc này chưa đọc); số build còn lại của tài khoản bạn.
- Chi phí dự kiến cho 1 build development Android trên gói Free: **0 đồng**, miễn là bạn dùng tài khoản Free và **không nâng cấp/bật thanh toán**. Nên kiểm tra trang Billing trước khi build. Không dùng profile production, không dùng `--resource-class large`.
- Mỗi lần build lỗi vẫn có thể trừ vào hạn mức: chạy kiểm tra cục bộ (mục 5) trước khi build.

## 3. Những gì sẽ được tải lên Cloud

EAS nén project (không cần commit) rồi tải lên: mọi file **không** bị loại bởi ignore. Đã tạo [.easignore](../../.easignore) — khi có file này EAS dùng nó **thay cho** `.gitignore`, nên nó chép toàn bộ luật `.gitignore` và thêm loại trừ.

| | |
|---|---|
| Số file / dung lượng ước tính | ~79 file, ~1.2 MB (mô phỏng bằng `git ls-files -co --exclude-standard` rồi bỏ `.claude/`, `*.zip`; EAS chưa chạy nên đây là ước lượng) |
| Gồm | `src/`, `assets/`, `tests/`, `scripts/`, `app.json`, `eas.json`, `package.json`, `package-lock.json`, `.env.example`, `.easignore`, `.gitignore`, các file `.md`, cấu hình ESLint/Playwright |
| **Không** gồm | `node_modules/`, `dist*/`, `artifacts/`, `test-results/`, `.expo/`, `.env`/`.env.*` (trừ `.env.example`), `*.pem`, `*.key`, `*.jks`, `*.p12`, `.claude/`, `*.zip` (đã loại `artifacts.zip` 1.2 MB: ảnh chụp, không cần cho build) |
| Quét bí mật | Không tìm thấy khóa riêng, token, mật khẩu, JWT trong danh sách tải lên; `.env.example` chỉ có giá trị công khai không bí mật |
| Còn lại cần bạn cân nhắc | Các file `.md` có tên người phụ trách và đường dẫn máy; mã nguồn và test; `LICENSE`. Không có credential. Nếu không muốn tải tài liệu lên, thêm `*.md` (trừ README) vào `.easignore` |

Cách kiểm tra chính xác trước khi build thật (cần đã đăng nhập): `npx eas-cli@latest build:inspect --platform android --stage archive --output ./eas-archive` (xem `eas-archive`, rồi xóa; thư mục này không được commit). Giới hạn của EAS: cảnh báo > 150 MiB, lỗi > 2 GiB.

Biến `EXPO_PUBLIC_*` bị **nhúng công khai vào ứng dụng**; profile development chỉ đặt `EXPO_PUBLIC_APP_MODE=demo` và `EXPO_PUBLIC_NFC_MODE=auto`. Không đặt bí mật vào biến `EXPO_PUBLIC_*`.

## 4. Thông tin tài khoản Expo/EAS và project

- Slug `smart-office`, tên hiển thị `Smart Office`, package npm `smart-office-mobile`, Android Application ID `vn.ltdd2.smartoffice`.
- Lần đầu `eas build` có thể yêu cầu tạo project EAS và ghi `extra.eas.projectId` (và có thể `owner`) vào `app.json`; tài liệu đã đọc không nêu rõ — hãy xem lại `git diff app.json` sau đó.
- Khóa ký Android (keystore) cho build `internal` sẽ do EAS tạo và lưu trên máy chủ Expo nếu bạn đồng ý khi được hỏi (hiểu biết chung, chưa đọc trong tài liệu lượt này). Không có keystore nào trong project.
- Application ID là định danh vĩnh viễn của app đã cài; chưa có bản nào từng được cài nên đổi ID lúc này không làm mất khả năng nâng cấp. **Từ khi cài APK đầu tiên, không đổi ID nữa** nếu muốn cập nhật đè.

## 5. Kiểm tra trước khi build (đã chạy 23/11/2026 trên đường dẫn hiện tại)

`npm run check` (ESLint + typecheck + 52 unit), `npx expo-doctor`, `npx expo install --check`, `npx expo config --type public` (xác nhận tên/slug/package), `npm run export:android`. Chạy lại ngay trước khi build nếu có thay đổi code.

## 6. Lệnh khi bạn đã phê duyệt (chỉ Android, chỉ profile development)

```powershell
cd D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile      # xem mục 8 nếu thư mục chưa được đổi tên
npx eas-cli@latest login                        # BẠN tự nhập thông tin đăng nhập
npx eas-cli@latest whoami                       # kiểm tra tài khoản, vào trang Billing xem hạn mức
npx eas-cli@latest build --platform android --profile development
```
Không chạy: `--profile production`, `eas submit`, `eas update`, `--platform ios` hay `all`, `--resource-class large`. Build xong, trang kết quả cho APK/mã QR.

## 7. Những bước cần bạn xác nhận (tôi sẽ KHÔNG tự làm)

1. Đăng nhập Expo (bạn tự thực hiện hoặc cho phép tôi chạy `eas login` tương tác).
2. **Phê duyệt tải mã nguồn (~1.2 MB, danh sách ở mục 3) lên EAS Cloud.**
3. Đồng ý tạo project EAS cho slug `smart-office` dưới tài khoản của bạn.
4. Đồng ý để EAS tạo/lưu keystore Android.
5. Xác nhận bạn đang dùng gói Free và còn hạn mức; chấp nhận hàng đợi có thể dài và build có thể lỗi.
6. Cho phép chạy **đúng một lệnh** ở mục 6 (Android, development).

## 8. Đổi tên thư mục: đang dang dở

Nội dung đã chuẩn hóa tên (README/tài liệu trỏ tới `D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile`), nhưng thư mục vẫn là `SmartOffice-Mobile-Manh` vì Windows từ chối đổi tên (`Access denied`: có tiến trình đang giữ thư mục, nhiều khả năng là VS Code/phiên làm việc). Cách xử lý an toàn: đóng VS Code và các terminal đang mở trong thư mục, rồi chạy

```powershell
Rename-Item -LiteralPath 'D:\Study\LTDD2\Code\SmartOffice\SmartOffice-Mobile-Manh' -NewName 'SmartOffice-Mobile'
```
Git, `node_modules` và mọi dữ liệu giữ nguyên (chỉ đổi tên thư mục, chưa có remote). Sau đó chạy `npm run check` và `npx expo-doctor` để xác nhận.
