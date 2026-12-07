-- 003: cảm biến môi trường (DHT22 qua MQTT). Chỉ THÊM bảng/cột; không đổi dữ liệu cũ. Rollback: 003_sensor_readings.down.sql.
-- Chính sách dữ liệu:
--   * devices.last_telemetry: giá trị MỚI NHẤT (ghi đè mỗi lần nhận, ~5 giây) — không tạo dòng mới.
--   * sensor_readings: lịch sử, tối đa 1 dòng / cảm biến / ENV_HISTORY_INTERVAL_MS (mặc định 60 giây);
--     dòng cũ hơn ENV_RETENTION_DAYS (mặc định 7 ngày) bị xóa định kỳ. ~10.080 dòng/cảm biến/tuần.
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_telemetry jsonb;

CREATE TABLE IF NOT EXISTS sensor_readings (
  id bigserial PRIMARY KEY,
  device_id integer NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
  room_id integer REFERENCES rooms (id) ON DELETE SET NULL,
  temperature numeric(5, 2) NOT NULL CHECK (temperature BETWEEN -40 AND 80),
  humidity numeric(5, 2) NOT NULL CHECK (humidity BETWEEN 0 AND 100),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_room_time ON sensor_readings (room_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_device_time ON sensor_readings (device_id, recorded_at DESC);
