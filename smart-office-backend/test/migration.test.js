// Kiểm thử migration trên CSDL mang schema CŨ của Backend gốc (commit de54948): bảo toàn dữ liệu, ràng buộc mới, idempotent, rollback.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');

const DB = 'smart_office_test_migration';
let db;
const target = () => ({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
const q = async (sql, params) => (await db.query(sql, params)).rows;
const rowsOf = async () => ({
  users: await q('SELECT id, email, password_hash, full_name, role, rfid_card_id FROM users ORDER BY id'),
  rooms: await q('SELECT id, name, capacity, status FROM rooms ORDER BY id'),
  devices: await q('SELECT id, device_code, name, type, room_id FROM devices ORDER BY id'),
  bookings: await q("SELECT id, user_id, room_id, desk_id, status, to_char(start_time AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD HH24:MI') AS s FROM bookings ORDER BY id").catch(() => null),
});

describe('migration 001_fullstack', () => {
  let before_;
  before(async () => {
    db = await h.createDatabase(DB);
    await h.seedLegacy(db);
    before_ = await rowsOf();
    before_.bookings = (await q("SELECT id, user_id, room_id, desk_id, status, to_char(start_time, 'YYYY-MM-DD HH24:MI') AS s FROM bookings ORDER BY id"));
  });
  after(async () => { await db?.end(); await h.dropDatabase(DB); });

  it('áp dụng thành công và ghi nhận vào schema_migrations', async () => {
    const applied = await runMigrations(target());
    assert.deepEqual(applied, ['001_fullstack.sql', '002_device_settings.sql', '003_sensor_readings.sql']);
    assert.equal((await q('SELECT count(*)::int AS n FROM schema_migrations'))[0].n, 3);
  });
  it('chạy lại không làm gì (idempotent)', async () => {
    assert.deepEqual(await runMigrations(target()), []);
  });
  it('bảo toàn người dùng: ID, email, password hash, tên, role không đổi', async () => {
    const after_ = await rowsOf();
    assert.deepEqual(after_.users, before_.users);
  });
  it('bảo toàn phòng, thiết bị (trừ cột status được đổi tên), lịch đặt và quan hệ', async () => {
    const after_ = await rowsOf();
    assert.deepEqual(after_.rooms, before_.rooms);
    assert.deepEqual(after_.devices, before_.devices);
    assert.deepEqual(after_.bookings.map(({ id, user_id, room_id, status }) => ({ id, user_id, room_id, status })), before_.bookings.map(({ id, user_id, room_id, status }) => ({ id, user_id, room_id, status })));
  });
  it('thời gian đặt phòng giữ nguyên thời điểm thật (09:00 giờ VN = 02:00 UTC)', async () => {
    const [row] = await q("SELECT start_time, to_char(start_time AT TIME ZONE 'UTC','HH24:MI') AS utc, pg_typeof(start_time)::text AS type FROM bookings WHERE id=1");
    assert.equal(row.utc, '02:00');
    assert.equal(row.type, 'timestamp with time zone');
  });
  it('trạng thái thiết bị cũ được giữ: legacy_status nguyên văn, ON/OFF sang desired_state, reported_state để trống', async () => {
    const rows = await q('SELECT device_code, legacy_status, desired_state, reported_state, online FROM devices ORDER BY id');
    assert.deepEqual(rows.map((r) => r.legacy_status), ['OFF', 'ON', 'ONLINE']);
    assert.deepEqual(rows.map((r) => r.desired_state), ['OFF', 'ON', null]);
    assert.ok(rows.every((r) => r.reported_state === null && r.online === null), 'không tự khẳng định trạng thái thiết bị');
  });
  it('mật khẩu văn bản thường được GIỮ NGUYÊN (không bị ghi đè)', async () => {
    assert.equal((await q("SELECT password_hash FROM users WHERE email='plain@test.local'"))[0].password_hash, 'matkhau-dang-van-ban');
  });
  it('ràng buộc mới có hiệu lực: role, trạng thái phòng, trùng lịch, thời gian', async () => {
    await assert.rejects(db.query("UPDATE users SET role='SUPER' WHERE id=2"), /chk_users_role/);
    await assert.rejects(db.query("UPDATE rooms SET status='WEIRD' WHERE id=1"), /chk_rooms_status/);
    await assert.rejects(db.query("INSERT INTO bookings (user_id, room_id, start_time, end_time) VALUES (3, 1, '2031-03-01 02:30+00', '2031-03-01 03:30+00')"), /bookings_no_room_overlap/);
    await assert.rejects(db.query("INSERT INTO bookings (user_id, room_id, start_time, end_time) VALUES (3, 1, '2031-04-01 03:30+00', '2031-04-01 02:30+00')"), /chk_bookings_time/);
    await assert.rejects(db.query('DELETE FROM rooms WHERE id=1'), /fk_/);
    await assert.rejects(db.query("INSERT INTO users (email, password_hash, full_name) VALUES ('ADMIN@TEST.LOCAL', 'x', 'dup')"), /uq_users_email_lower/);
  });
  it('rollback (down.sql) đưa schema về dạng cũ mà không mất dữ liệu', async () => {
    // Rollback theo thứ tự ngược: 003 → 002 → 001.
    for (const file of ['003_sensor_readings.down.sql', '002_device_settings.down.sql', '001_fullstack.down.sql']) await db.query(fs.readFileSync(path.join(__dirname, '..', 'migrations', file), 'utf8'));
    const cols = (await q("SELECT column_name FROM information_schema.columns WHERE table_name='devices'")).map((r) => r.column_name);
    assert.ok(cols.includes('status') && !cols.includes('legacy_status'));
    assert.equal((await q("SELECT data_type FROM information_schema.columns WHERE table_name='bookings' AND column_name='start_time'"))[0].data_type, 'timestamp without time zone');
    assert.equal((await q("SELECT to_char(start_time, 'YYYY-MM-DD HH24:MI') AS s FROM bookings WHERE id=1"))[0].s, '2031-03-01 09:00');
    assert.deepEqual((await rowsOf()).users, before_.users);
    assert.equal((await q('SELECT count(*)::int AS n FROM schema_migrations'))[0].n, 0);
    // áp dụng lại sau rollback vẫn được
    assert.deepEqual(await runMigrations(target()), ['001_fullstack.sql', '002_device_settings.sql', '003_sensor_readings.sql']);
    assert.deepEqual((await rowsOf()).users, before_.users);
  });
  it('migration DỪNG và rollback nếu dữ liệu hiện có vi phạm ràng buộc (không tự sửa dữ liệu)', async () => {
    const other = 'smart_office_test_migration_bad';
    const bad = await h.createDatabase(other);
    try {
      await h.seedLegacy(bad);
      await bad.query("UPDATE users SET role='SUPERVISOR' WHERE id=3");
      await assert.rejects(runMigrations({ ...target(), database: other }), /role ngoài ADMIN\/EMPLOYEE/);
      assert.equal((await bad.query("SELECT role FROM users WHERE id=3")).rows[0].role, 'SUPERVISOR', 'dữ liệu giữ nguyên');
      assert.equal((await bad.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='devices' AND column_name='desired_state'")).rows[0].n, 0, 'không có thay đổi schema nào còn sót');
    } finally {
      await bad.end();
      await h.dropDatabase(other);
    }
  });
});
