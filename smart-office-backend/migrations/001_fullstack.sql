-- 001_fullstack: phân quyền, quản lý tài khoản, trạng thái thiết bị có xác nhận, ràng buộc lịch đặt.
-- BẢO TOÀN DỮ LIỆU: migration này chỉ THÊM cột/ràng buộc/bảng và đổi kiểu thời gian. Nó KHÔNG sửa email, vai trò, mật khẩu,
-- tên, không xóa bản ghi, không xóa cột (cột devices.status cũ được ĐỔI TÊN thành legacy_status, không mất dữ liệu).
-- Nếu dữ liệu hiện có vi phạm một ràng buộc mới, migration DỪNG và rollback toàn bộ (không tự sửa dữ liệu thay bạn).
-- Chạy MỘT lần trong một transaction (schema_migrations ghi nhận). Rollback: 001_fullstack.down.sql hoặc khôi phục pg_dump.
-- {{LEGACY_TZ}}: cột timestamp cũ do Backend cũ ghi theo giờ cục bộ của máy chạy Backend (mặc định Asia/Ho_Chi_Minh).

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- ───────── Kiểm tra dữ liệu hiện có trước khi thêm ràng buộc (dừng nếu vi phạm, không tự sửa) ─────────
DO $$
DECLARE n integer;
BEGIN
  SELECT count(*) INTO n FROM users WHERE role NOT IN ('ADMIN', 'EMPLOYEE');
  IF n > 0 THEN RAISE EXCEPTION 'Có % tài khoản có role ngoài ADMIN/EMPLOYEE; hãy xử lý thủ công rồi chạy lại', n; END IF;
  SELECT count(*) INTO n FROM (SELECT lower(email) FROM users GROUP BY lower(email) HAVING count(*) > 1) d;
  IF n > 0 THEN RAISE EXCEPTION 'Có email trùng nhau khi bỏ phân biệt hoa/thường; hãy xử lý thủ công'; END IF;
  SELECT count(*) INTO n FROM rooms WHERE status NOT IN ('AVAILABLE', 'BUSY') OR capacity < 1;
  IF n > 0 THEN RAISE EXCEPTION 'Có % phòng có status ngoài AVAILABLE/BUSY hoặc sức chứa < 1', n; END IF;
  SELECT count(*) INTO n FROM (SELECT lower(name) FROM rooms GROUP BY lower(name) HAVING count(*) > 1) d;
  IF n > 0 THEN RAISE EXCEPTION 'Có tên phòng trùng nhau khi bỏ phân biệt hoa/thường'; END IF;
  SELECT count(*) INTO n FROM devices WHERE room_id IS NOT NULL AND room_id NOT IN (SELECT id FROM rooms);
  IF n > 0 THEN RAISE EXCEPTION 'Có % thiết bị trỏ tới phòng không tồn tại', n; END IF;
  SELECT count(*) INTO n FROM bookings WHERE user_id NOT IN (SELECT id FROM users);
  IF n > 0 THEN RAISE EXCEPTION 'Có % lịch đặt trỏ tới người dùng không tồn tại', n; END IF;
  SELECT count(*) INTO n FROM bookings WHERE room_id IS NOT NULL AND room_id NOT IN (SELECT id FROM rooms);
  IF n > 0 THEN RAISE EXCEPTION 'Có % lịch đặt trỏ tới phòng không tồn tại', n; END IF;
  SELECT count(*) INTO n FROM bookings WHERE desk_id IS NOT NULL AND desk_id NOT IN (SELECT id FROM desks);
  IF n > 0 THEN RAISE EXCEPTION 'Có % lịch đặt trỏ tới bàn không tồn tại', n; END IF;
  SELECT count(*) INTO n FROM bookings WHERE start_time >= end_time OR status NOT IN ('CONFIRMED', 'CANCELLED', 'COMPLETED') OR (room_id IS NULL AND desk_id IS NULL);
  IF n > 0 THEN RAISE EXCEPTION 'Có % lịch đặt vi phạm ràng buộc thời gian/trạng thái/đối tượng', n; END IF;
END $$;

-- ───────── users ─────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_locked boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE users ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE '{{LEGACY_TZ}}';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_users_role') THEN
    ALTER TABLE users ADD CONSTRAINT chk_users_role CHECK (role IN ('ADMIN', 'EMPLOYEE'));
  END IF;
END $$;
-- Email không phân biệt hoa/thường (không sửa dữ liệu; ứng dụng so sánh bằng lower(email)).
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_email_lower ON users (lower(email));

-- ───────── rooms ─────────
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_rooms_status') THEN
    ALTER TABLE rooms ADD CONSTRAINT chk_rooms_status CHECK (status IN ('AVAILABLE', 'BUSY'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_rooms_capacity') THEN
    ALTER TABLE rooms ADD CONSTRAINT chk_rooms_capacity CHECK (capacity >= 1);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_rooms_name_lower ON rooms (lower(name));

-- ───────── devices ─────────
ALTER TABLE devices ADD COLUMN IF NOT EXISTS desired_state varchar(3);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS reported_state varchar(3);
ALTER TABLE devices ADD COLUMN IF NOT EXISTS online boolean;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
-- Cột status cũ trộn ON/OFF (lệnh gần nhất) với ONLINE/OFFLINE. Giữ nguyên dưới tên legacy_status; ON/OFF được sao sang
-- desired_state (CHỈ là lệnh gần nhất, KHÔNG phải trạng thái thiết bị đã xác nhận; reported_state để trống).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'devices' AND column_name = 'status') THEN
    ALTER TABLE devices RENAME COLUMN status TO legacy_status;
    UPDATE devices SET desired_state = upper(legacy_status) WHERE upper(legacy_status) IN ('ON', 'OFF');
  END IF;
END $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_devices_room') THEN
    ALTER TABLE devices ADD CONSTRAINT fk_devices_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_devices_states') THEN
    ALTER TABLE devices ADD CONSTRAINT chk_devices_states CHECK (
      (desired_state IS NULL OR desired_state IN ('ON', 'OFF')) AND (reported_state IS NULL OR reported_state IN ('ON', 'OFF')));
  END IF;
END $$;

-- Lệnh điều khiển: yêu cầu → PENDING → xác nhận từ thiết bị (CONFIRMED) | FAILED | TIMEOUT.
CREATE TABLE IF NOT EXISTS device_commands (
  id varchar(64) PRIMARY KEY,
  device_id integer NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
  desired_state varchar(3) NOT NULL CHECK (desired_state IN ('ON', 'OFF')),
  status varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'CONFIRMED', 'FAILED', 'TIMEOUT')),
  requested_by integer REFERENCES users (id) ON DELETE SET NULL,
  reported_state varchar(3) CHECK (reported_state IS NULL OR reported_state IN ('ON', 'OFF')),
  error varchar(255),
  requested_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_device_commands_device ON device_commands (device_id, requested_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_commands_pending ON device_commands (status, expires_at) WHERE status = 'PENDING';

-- ───────── bookings ─────────
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS title varchar(120);
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS attendee_count integer;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at timestamptz;
-- timestamp (không múi giờ) → timestamptz: giữ nguyên thời điểm thực, diễn giải theo giờ cục bộ Backend cũ đã dùng khi ghi.
ALTER TABLE bookings ALTER COLUMN start_time TYPE timestamptz USING start_time AT TIME ZONE '{{LEGACY_TZ}}';
ALTER TABLE bookings ALTER COLUMN end_time TYPE timestamptz USING end_time AT TIME ZONE '{{LEGACY_TZ}}';
ALTER TABLE bookings ALTER COLUMN created_at TYPE timestamptz USING created_at AT TIME ZONE '{{LEGACY_TZ}}';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_user') THEN
    ALTER TABLE bookings ADD CONSTRAINT fk_bookings_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_room') THEN
    ALTER TABLE bookings ADD CONSTRAINT fk_bookings_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_bookings_desk') THEN
    ALTER TABLE bookings ADD CONSTRAINT fk_bookings_desk FOREIGN KEY (desk_id) REFERENCES desks (id) ON DELETE RESTRICT;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_bookings_status') THEN
    ALTER TABLE bookings ADD CONSTRAINT chk_bookings_status CHECK (status IN ('CONFIRMED', 'CANCELLED', 'COMPLETED'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_bookings_time') THEN
    ALTER TABLE bookings ADD CONSTRAINT chk_bookings_time CHECK (start_time < end_time);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_bookings_target') THEN
    ALTER TABLE bookings ADD CONSTRAINT chk_bookings_target CHECK (room_id IS NOT NULL OR desk_id IS NOT NULL);
  END IF;
  -- Chống đặt trùng do request đồng thời: PostgreSQL từ chối ở mức ràng buộc (lịch liền kề [start,end) vẫn hợp lệ).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_room_overlap') THEN
    ALTER TABLE bookings ADD CONSTRAINT bookings_no_room_overlap EXCLUDE USING gist
      (room_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (status = 'CONFIRMED' AND room_id IS NOT NULL);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'bookings_no_desk_overlap') THEN
    ALTER TABLE bookings ADD CONSTRAINT bookings_no_desk_overlap EXCLUDE USING gist
      (desk_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (status = 'CONFIRMED' AND desk_id IS NOT NULL);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id, start_time DESC);
CREATE INDEX IF NOT EXISTS idx_bookings_room_time ON bookings (room_id, start_time);
