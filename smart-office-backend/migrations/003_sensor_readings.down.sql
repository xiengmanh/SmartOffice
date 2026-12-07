-- Rollback 003 (chạy tay, sau khi pg_dump). Xóa lịch sử cảm biến và cột giá trị mới nhất.
DROP TABLE IF EXISTS sensor_readings;
ALTER TABLE devices DROP COLUMN IF EXISTS last_telemetry;
DELETE FROM schema_migrations WHERE name = '003_sensor_readings.sql';
