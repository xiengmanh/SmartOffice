-- 002: thiết bị nhiều loại (LIGHT, AC, FAN, PROJECTOR) có cài đặt kèm lệnh.
-- Chỉ THÊM cột có thể null; không xóa/đổi dữ liệu cũ. Rollback: 002_device_settings.down.sql.
ALTER TABLE devices ADD COLUMN IF NOT EXISTS desired_settings jsonb;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS reported_settings jsonb;
ALTER TABLE device_commands ADD COLUMN IF NOT EXISTS desired_settings jsonb;
ALTER TABLE device_commands ADD COLUMN IF NOT EXISTS reported_settings jsonb;

-- Ràng buộc giá trị hợp lệ: temperature 16–30 (số nguyên), speed LOW|MEDIUM|HIGH. Áp cho cả bốn cột.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_devices_settings') THEN
    ALTER TABLE devices ADD CONSTRAINT chk_devices_settings CHECK (
      (desired_settings IS NULL OR jsonb_typeof(desired_settings) = 'object') AND (reported_settings IS NULL OR jsonb_typeof(reported_settings) = 'object')
      AND (desired_settings->>'temperature' IS NULL OR (desired_settings->>'temperature')::int BETWEEN 16 AND 30)
      AND (reported_settings->>'temperature' IS NULL OR (reported_settings->>'temperature')::int BETWEEN 16 AND 30)
      AND (desired_settings->>'speed' IS NULL OR desired_settings->>'speed' IN ('LOW', 'MEDIUM', 'HIGH'))
      AND (reported_settings->>'speed' IS NULL OR reported_settings->>'speed' IN ('LOW', 'MEDIUM', 'HIGH')));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_device_commands_settings') THEN
    ALTER TABLE device_commands ADD CONSTRAINT chk_device_commands_settings CHECK (
      (desired_settings IS NULL OR jsonb_typeof(desired_settings) = 'object') AND (reported_settings IS NULL OR jsonb_typeof(reported_settings) = 'object')
      AND (desired_settings->>'temperature' IS NULL OR (desired_settings->>'temperature')::int BETWEEN 16 AND 30)
      AND (reported_settings->>'temperature' IS NULL OR (reported_settings->>'temperature')::int BETWEEN 16 AND 30)
      AND (desired_settings->>'speed' IS NULL OR desired_settings->>'speed' IN ('LOW', 'MEDIUM', 'HIGH'))
      AND (reported_settings->>'speed' IS NULL OR reported_settings->>'speed' IN ('LOW', 'MEDIUM', 'HIGH')));
  END IF;
END $$;
