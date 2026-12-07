-- Rollback của 001_fullstack. KHÔNG tự động chạy. Phương án an toàn nhất vẫn là khôi phục bản pg_dump trước migration.
-- Rollback này đưa schema về dạng cũ mà KHÔNG xóa dữ liệu người dùng/phòng/lịch/thiết bị; bảng device_commands được GIỮ (đổi tên).
-- Chạy:  psql -v ON_ERROR_STOP=1 -f 001_fullstack.down.sql   (đổi Asia/Ho_Chi_Minh nếu đã đặt MIGRATION_LEGACY_TZ khác)
BEGIN;

ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_room_overlap, DROP CONSTRAINT IF EXISTS bookings_no_desk_overlap,
  DROP CONSTRAINT IF EXISTS chk_bookings_status, DROP CONSTRAINT IF EXISTS chk_bookings_time, DROP CONSTRAINT IF EXISTS chk_bookings_target,
  DROP CONSTRAINT IF EXISTS fk_bookings_user, DROP CONSTRAINT IF EXISTS fk_bookings_room, DROP CONSTRAINT IF EXISTS fk_bookings_desk;
DROP INDEX IF EXISTS idx_bookings_user;
DROP INDEX IF EXISTS idx_bookings_room_time;
ALTER TABLE bookings ALTER COLUMN start_time TYPE timestamp USING start_time AT TIME ZONE 'Asia/Ho_Chi_Minh';
ALTER TABLE bookings ALTER COLUMN end_time TYPE timestamp USING end_time AT TIME ZONE 'Asia/Ho_Chi_Minh';
ALTER TABLE bookings ALTER COLUMN created_at TYPE timestamp USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
-- title / attendee_count / cancelled_at / updated_at được GIỮ lại (cột thừa vô hại với Backend cũ, tránh mất dữ liệu đã nhập).

ALTER TABLE devices DROP CONSTRAINT IF EXISTS fk_devices_room, DROP CONSTRAINT IF EXISTS chk_devices_states;
ALTER TABLE devices RENAME COLUMN legacy_status TO status;
-- Trạng thái cũ phản ánh lệnh gần nhất; đồng bộ lại từ desired_state nếu đã có lệnh mới sau migration.
UPDATE devices SET status = desired_state WHERE desired_state IS NOT NULL;
DO $$ BEGIN
  IF to_regclass('public.device_commands') IS NOT NULL AND to_regclass('public.device_commands_archived') IS NULL THEN
    ALTER TABLE device_commands RENAME TO device_commands_archived;
  END IF;
END $$;

ALTER TABLE rooms DROP CONSTRAINT IF EXISTS chk_rooms_status, DROP CONSTRAINT IF EXISTS chk_rooms_capacity;
DROP INDEX IF EXISTS uq_rooms_name_lower;

ALTER TABLE users DROP CONSTRAINT IF EXISTS chk_users_role;
DROP INDEX IF EXISTS uq_users_email_lower;
ALTER TABLE users ALTER COLUMN created_at TYPE timestamp USING created_at AT TIME ZONE 'Asia/Ho_Chi_Minh';
-- is_locked được GIỮ: tài khoản đã khóa vẫn phải được ghi nhớ; Backend cũ bỏ qua cột này.

DELETE FROM schema_migrations WHERE name = '001_fullstack.sql';
COMMIT;
