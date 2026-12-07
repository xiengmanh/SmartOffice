# DATABASE_MIGRATION_REPORT — Migration `001_fullstack`

Ngày chạy trên CSDL thật cục bộ: 28/11/2026 (12:12 giờ máy, `smart_office_db`, container `smart_office_postgres`).

## Nguyên tắc bảo toàn dữ liệu (yêu cầu bắt buộc)

- Không reset, truncate, drop database; không xóa Docker volume; không chạy `stop-system.ps1 -Purge`.
- Không ghi đè dữ liệu hiện có bằng seed. Migration chỉ **thêm** cột/bảng/ràng buộc và đổi kiểu thời gian; **không** sửa email, vai trò, mật khẩu, tên; không xóa bản ghi; **không xóa cột** (`devices.status` → đổi tên `legacy_status`).
- Nếu dữ liệu hiện có vi phạm ràng buộc mới, migration **dừng và rollback**, không tự sửa dữ liệu (đã có test).
- Backend gốc của Kiệt **không có seed nào** (đã đọc toàn bộ `src/`: không có seeder, không chèn dữ liệu khi khởi động). Mọi dữ liệu hiện có (tài khoản `admin@smartoffice.test`, `nhanvien@smartoffice.test`, 4 phòng, 5 đèn, các lịch đặt) là **dữ liệu kiểm thử cục bộ do Claude/seed môi trường tạo**, không phải dữ liệu của Backend gốc.
- Backend mới **không tự seed**. Quản trị viên khởi tạo chỉ được tạo từ `BOOTSTRAP_ADMIN_*` khi **chưa có ADMIN nào** và không bao giờ ghi đè tài khoản hiện có. `seed.cjs` của môi trường được viết lại: chỉ thêm cái còn thiếu, không `UPDATE`, không đổi mật khẩu.

## Sao lưu

| Tệp (trong `smart-office-env\backups\`) | Thời điểm | Nội dung |
|---|---|---|
| `smart_office_db_pre-fullstack_20261128_115739.sql` | trước khi viết code | `pg_dump --clean --if-exists` toàn bộ CSDL |
| `smart_office_db_pre-migration001_20261128_121208.sql` | ngay trước migration | như trên (xác nhận dữ liệu chưa đổi) |
| `snapshot_before_migration.json`, `snapshot_premigrate_check.json`, `snapshot_after_migration.json` | trước / ngay trước / sau | số bản ghi + hash từng dòng (cột gốc), do `scripts/snapshot.js` |

Khôi phục toàn bộ từ bản sao lưu (nếu cần): `docker exec -i smart_office_postgres psql -U postgres -d smart_office_db < <file.sql>` (dump dùng `--clean --if-exists`, khôi phục về đúng trạng thái lúc sao lưu).

## Kiểm tra toàn vẹn trước và sau

`node scripts/snapshot.js --compare snapshot_before_migration.json snapshot_after_migration.json`:

| Bảng | Trước | Sau | Mất | Đổi | Ghi chú |
|---|---|---|---|---|---|
| users | 2 | 2 | 0 | 0 | ID, email, password hash, tên, role, rfid, `created_at` nguyên vẹn |
| rooms | 4 | 4 | 0 | 0 | |
| devices | 5 | 5 | 0 | 0 | `legacy_status` giữ nguyên `OFF`; `desired_state`=`OFF`; `reported_state` rỗng |
| bookings | 4 | 4 | 0 | 0 | thời điểm thực không đổi (so sánh quy về giờ `Asia/Ho_Chi_Minh`) |
| desks | 0 | 0 | 0 | 0 | |

Kết quả: **OK cả 5 bảng, mã thoát 0**. Mật khẩu `$2b$10$…` của 2 tài khoản giữ nguyên (đăng nhập bằng mật khẩu cũ thành công sau migration).

## Thay đổi schema (`migrations/001_fullstack.sql`)

| Bảng | Thay đổi |
|---|---|
| users | + `is_locked`, `updated_at`; `created_at` → `timestamptz`; CHECK `role IN ('ADMIN','EMPLOYEE')`; chỉ mục unique `lower(email)` |
| rooms | CHECK `status IN ('AVAILABLE','BUSY')`, `capacity ≥ 1`; chỉ mục unique `lower(name)` |
| devices | + `desired_state`, `reported_state`, `online`, `last_seen_at`, `updated_at`; `status` → `legacy_status`; `ON/OFF` cũ sao sang `desired_state`; FK `room_id → rooms` (RESTRICT); CHECK trạng thái |
| device_commands | **bảng mới**: id (commandId), device_id (CASCADE), desired_state, status (PENDING/CONFIRMED/FAILED/TIMEOUT), requested_by (SET NULL), reported_state, error, requested_at, responded_at, expires_at |
| bookings | + `title`, `attendee_count`, `updated_at`, `cancelled_at`; `start_time/end_time/created_at` → `timestamptz`; FK `user_id/room_id/desk_id` (RESTRICT); CHECK status/thời gian/đối tượng; **EXCLUDE** chống trùng lịch phòng và bàn (cần `btree_gist`) |

Cách xử lý múi giờ: Backend cũ ghi `timestamp` theo **giờ cục bộ máy chạy Backend** (đã kiểm chứng: lịch 14:00 giờ VN lưu `14:00`). Migration diễn giải theo `Asia/Ho_Chi_Minh` (đổi bằng `MIGRATION_LEGACY_TZ` nếu máy cũ dùng múi giờ khác). Sau migration `2026-11-29 09:00` giờ VN = `02:00Z`.

## Cách chạy

- Tự động: Backend chạy `migrations/*.sql` chưa áp dụng khi khởi động (`DB_MIGRATE_ON_START=true`, có advisory lock, mỗi file một transaction, ghi vào `schema_migrations`).
- Thủ công: `npm run build && npm run migrate`.
- **Luôn `pg_dump` trước** khi nâng cấp CSDL có dữ liệu: `docker exec smart_office_postgres pg_dump -U postgres --clean --if-exists smart_office_db > backup.sql`.
- CSDL trống hoàn toàn: migration chuyển đổi bị bỏ qua (không có bảng để chuyển). Với môi trường mới hãy đặt `DB_SYNCHRONIZE=true` cho **lần khởi động đầu** để TypeORM tạo bảng, sau đó **tắt lại**. Lưu ý: ràng buộc chống trùng lịch (`EXCLUDE`), CHECK và chỉ mục `lower()` chỉ có sau migration; nếu cần cho CSDL mới, tạo schema Backend gốc rồi chạy migration (test tự động làm đúng như vậy bằng `test/fixtures/legacy-schema.sql`).

## Rollback

- **An toàn nhất:** khôi phục `pg_dump` trước migration (xem trên).
- **Rollback có kiểm soát:** `psql -v ON_ERROR_STOP=1 -f migrations/001_fullstack.down.sql` đưa schema về dạng cũ **mà không mất dữ liệu**: đổi tên `legacy_status` → `status` (đồng bộ lại từ `desired_state`), `timestamptz` → `timestamp` (giờ VN), gỡ ràng buộc/chỉ mục mới, giữ lại cột phụ (`title`, `is_locked`…) và **đổi tên** `device_commands` thành `device_commands_archived` thay vì xóa; xóa dòng `001_fullstack.sql` khỏi `schema_migrations` để có thể áp dụng lại. Đã kiểm thử: rollback rồi áp dụng lại, dữ liệu người dùng vẫn nguyên.
- Rollback chỉ chạy tay, không tự động.

## Kiểm thử migration (tự động, `test/migration.test.js`, 10 test đạt)

Dựng CSDL tạm với **schema cũ của Backend gốc** + dữ liệu mẫu (kể cả mật khẩu văn bản thường và trạng thái thiết bị trộn): áp dụng thành công; idempotent; người dùng/phòng/thiết bị/lịch nguyên vẹn; thời điểm lịch đúng; `legacy_status` nguyên văn; mật khẩu văn bản thường **không bị ghi đè**; ràng buộc mới có hiệu lực; rollback + áp dụng lại; dữ liệu vi phạm → dừng, không thay đổi gì.

## Trạng thái CSDL sau các lần thử giao diện

Các thao tác kiểm thử giao diện (tạo/khóa/xóa người dùng thử, phòng thử, thiết bị thử, đặt/sửa/hủy lịch thử) đã dọn lại: 2 người dùng, 4 phòng, 5 thiết bị giữ nguyên. Còn lại do kiểm thử: lịch #7 `CANCELLED` (giữ làm lịch sử), vài dòng `device_commands`, và đèn Studio (id 5) có `reported_state=OFF`, `online=true` do **thiết bị mô phỏng** phản hồi. Lịch #6 (yêu cầu giữ) vẫn `CONFIRMED`.
