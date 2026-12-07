-- Rollback 002 (chạy tay, sau khi pg_dump). Xóa cột cài đặt; trạng thái bật/tắt và lịch sử lệnh giữ nguyên.
ALTER TABLE device_commands DROP CONSTRAINT IF EXISTS chk_device_commands_settings;
ALTER TABLE devices DROP CONSTRAINT IF EXISTS chk_devices_settings;
ALTER TABLE device_commands DROP COLUMN IF EXISTS reported_settings;
ALTER TABLE device_commands DROP COLUMN IF EXISTS desired_settings;
ALTER TABLE devices DROP COLUMN IF EXISTS reported_settings;
ALTER TABLE devices DROP COLUMN IF EXISTS desired_settings;
DELETE FROM schema_migrations WHERE name = '002_device_settings.sql';
