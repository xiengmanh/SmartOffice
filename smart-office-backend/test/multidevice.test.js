// Đa thiết bị (LIGHT, AC, FAN, PROJECTOR) + cảm biến môi trường. Thiết bị phản hồi là MÔ PHỎNG MQTT (không phải ESP32/Wokwi).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');

const DB = 'smart_office_test_multi';
const PREFIX = `test/officemulti_${process.pid}`;
let db, ctx, api, sim, admin, emp1;
const ids = {};

describe('Đa thiết bị và cảm biến môi trường', () => {
  before(async () => {
    db = await h.createDatabase(DB);
    await h.seedLegacy(db);
    Object.assign(process.env, { DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, DB_PASSWORD: process.env.DB_PASSWORD || h.ADMIN_DB.password });
    await runMigrations({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
    ctx = await h.startApp({ DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, ENV_HISTORY_INTERVAL_MS: '300', ENV_STALE_MS: '1500' });
    api = h.client(ctx.base);
    sim = await h.simulateDevice(PREFIX);
    [admin, emp1] = await Promise.all(['admin@test.local', 'emp1@test.local'].map((e) => api.login(e)));
    for (const [key, type] of [['ac', 'AC'], ['fan', 'FAN'], ['proj', 'PROJECTOR']]) {
      const r = await api.post('/devices', { deviceCode: `${type}-T1`, name: `${type} test`, type, roomId: 2 }, admin);
      assert.equal(r.status, 201, `tạo ${type}`);
      ids[key] = r.body.id;
    }
  });
  after(async () => {
    await sim?.close();
    await ctx?.app.close();
    await db?.end();
    await h.dropDatabase(DB);
  });
  const waitCommand = (deviceId, commandId, token = admin) => h.waitFor(async () => {
    const c = (await api.get(`/devices/${deviceId}/commands/${commandId}`, token)).body;
    return c && c.status !== 'PENDING' ? c : null;
  });
  const device = async (id) => (await api.get(`/devices/${id}`, admin)).body;

  it('loại FAN/PROJECTOR hợp lệ; loại lạ vẫn bị từ chối', async () => {
    assert.equal((await api.post('/devices', { deviceCode: 'TOASTER-1', name: 'x y', type: 'TOASTER' }, admin)).status, 400);
    assert.equal((await device(ids.proj)).type, 'PROJECTOR');
  });

  it('AC: bật kèm nhiệt độ → lệnh mang temperature; CONFIRMED khi thiết bị báo đúng; mặc định 26°C', async () => {
    sim.mode = 'ack';
    const first = await api.patch(`/devices/${ids.ac}/control`, { status: 'ON' }, admin);
    assert.equal(first.status, 200);
    assert.deepEqual(first.body.command.desiredSettings, { temperature: 26 });
    const c1 = await waitCommand(ids.ac, first.body.command.commandId);
    assert.equal(c1.status, 'CONFIRMED');
    const r = await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature: 22 }, admin);
    const c2 = await waitCommand(ids.ac, r.body.command.commandId);
    assert.equal(c2.status, 'CONFIRMED');
    assert.deepEqual(c2.reportedSettings, { temperature: 22 });
    const d = await device(ids.ac);
    assert.deepEqual(d.reportedSettings, { temperature: 22 });
    assert.equal(d.reportedState, 'ON');
    assert.equal(sim.received.find((m) => m.commandId === r.body.command.commandId).temperature, 22);
    // Lệnh tắt không kèm nhiệt độ giữ giá trị đã cài.
    const off = await api.patch(`/devices/${ids.ac}/control`, { status: 'OFF' }, admin);
    assert.deepEqual(off.body.command.desiredSettings, { temperature: 22 });
    assert.equal((await waitCommand(ids.ac, off.body.command.commandId)).status, 'CONFIRMED');
  });

  it('AC: nhiệt độ ngoài 16–30 / không nguyên → 400; gửi speed cho AC → 400 SETTING_NOT_SUPPORTED', async () => {
    for (const temperature of [15, 31, 22.5, '24', -1]) assert.equal((await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature }, admin)).status, 400, `temperature=${temperature}`);
    const r = await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', speed: 'HIGH' }, admin);
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'SETTING_NOT_SUPPORTED');
  });

  it('FAN: ba mức tốc độ được xác nhận; mức lạ → 400; nhiệt độ cho quạt → 400', async () => {
    sim.mode = 'ack';
    for (const speed of ['LOW', 'medium', 'HIGH']) {
      const r = await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', speed }, admin);
      assert.equal(r.status, 200, speed);
      const c = await waitCommand(ids.fan, r.body.command.commandId);
      assert.equal(c.status, 'CONFIRMED');
      assert.deepEqual(c.reportedSettings, { speed: speed.toUpperCase() });
    }
    assert.deepEqual((await device(ids.fan)).reportedSettings, { speed: 'HIGH' });
    assert.equal((await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', speed: 'TURBO' }, admin)).status, 400);
    assert.equal((await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', temperature: 20 }, admin)).body.error.code, 'SETTING_NOT_SUPPORTED');
  });

  it('LIGHT/PROJECTOR: không nhận cài đặt; PROJECTOR bật/tắt được xác nhận', async () => {
    assert.equal((await api.patch('/devices/1/control', { status: 'ON', temperature: 24 }, admin)).body.error.code, 'SETTING_NOT_SUPPORTED');
    const r = await api.patch(`/devices/${ids.proj}/control`, { status: 'ON' }, admin);
    assert.equal(r.body.command.desiredSettings, null);
    assert.equal((await waitCommand(ids.proj, r.body.command.commandId)).status, 'CONFIRMED');
  });

  it('thiết bị báo sai cài đặt → FAILED; không báo cài đặt → FAILED; reported_state vẫn đúng thiết bị báo', async () => {
    sim.mode = 'wrong-setting';
    const r = await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature: 18 }, admin);
    const c = await waitCommand(ids.ac, r.body.command.commandId);
    assert.equal(c.status, 'FAILED');
    assert.match(c.error, /cài đặt khác/);
    assert.deepEqual(c.reportedSettings, { temperature: 19 });
    sim.mode = 'no-setting';
    const r2 = await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', speed: 'LOW' }, admin);
    const c2 = await waitCommand(ids.fan, r2.body.command.commandId);
    assert.equal(c2.status, 'FAILED');
    assert.match(c2.error, /không báo lại cài đặt/);
    sim.mode = 'ack';
  });

  it('idempotent tính cả cài đặt: cùng commandId nhưng nhiệt độ khác → 409', async () => {
    const commandId = 'cmd-ac-idem-01';
    assert.equal((await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature: 24, commandId }, admin)).status, 200);
    assert.equal((await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature: 24, commandId }, admin)).status, 200);
    assert.equal((await api.patch(`/devices/${ids.ac}/control`, { status: 'ON', temperature: 25, commandId }, admin)).status, 409);
  });

  it('RBAC giữ nguyên cho loại mới: Employee không lịch → 403; có lịch hiệu lực → điều khiển được quạt của phòng đó', async () => {
    assert.equal((await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', speed: 'LOW' }, emp1)).status, 403);
    const booking = await api.post('/bookings', { roomId: 2, startTime: h.iso(0), endTime: h.iso(h.HOUR) }, emp1);
    assert.equal(booking.status, 201);
    const r = await api.patch(`/devices/${ids.fan}/control`, { status: 'ON', speed: 'MEDIUM' }, emp1);
    assert.equal(r.status, 200);
    assert.equal((await waitCommand(ids.fan, r.body.command.commandId, emp1)).status, 'CONFIRMED');
    assert.equal((await api.del(`/bookings/${booking.body.id}`, emp1)).status, 200);
    assert.equal((await api.patch(`/devices/${ids.fan}/control`, { status: 'OFF' }, emp1)).status, 403);
  });

  it('cảm biến: telemetry hợp lệ được lưu (mới nhất + lịch sử thưa); tin sai/ngoài khoảng/thiết bị không phải SENSOR bị bỏ qua', async () => {
    await sim.publish('devices/SENSOR-A1/telemetry', { temperature: 27.34, humidity: 61.2 });
    const latest = await h.waitFor(async () => (await api.get('/environment', emp1)).body.find((e) => e.roomId === 1));
    assert.equal(latest.temperature, 27.3);
    assert.equal(latest.humidity, 61.2);
    assert.equal(latest.stale, false);
    // Lấy mẫu thưa: gửi liên tiếp trong cửa sổ 300ms chỉ tạo 1 dòng lịch sử.
    await sim.publish('devices/SENSOR-A1/telemetry', { temperature: 27.5, humidity: 60 });
    await h.sleep(150);
    let rows = Number((await db.query('SELECT count(*) FROM sensor_readings')).rows[0].count);
    assert.equal(rows, 1);
    await h.sleep(350);
    await sim.publish('devices/SENSOR-A1/telemetry', { temperature: 28, humidity: 59 });
    await h.waitFor(async () => Number((await db.query('SELECT count(*) FROM sensor_readings')).rows[0].count) === 2);
    rows = Number((await db.query('SELECT count(*) FROM sensor_readings')).rows[0].count);
    assert.equal(rows, 2);
    for (const bad of [{ temperature: 'x', humidity: 50 }, { temperature: 200, humidity: 50 }, { temperature: 20, humidity: 101 }, 'khong-phai-json']) await sim.publish('devices/SENSOR-A1/telemetry', bad);
    await sim.publish('devices/LIGHT-A1/telemetry', { temperature: 20, humidity: 50 });
    await sim.publish('devices/KHONG-CO/telemetry', { temperature: 20, humidity: 50 });
    await h.sleep(300);
    const after = (await api.get('/environment', admin)).body.find((e) => e.roomId === 1);
    assert.equal(after.temperature, 28);
    assert.equal(Number((await db.query('SELECT count(*) FROM sensor_readings')).rows[0].count), 2);
  });

  it('lịch sử theo phòng gộp theo khoảng; phòng không có → 404; dữ liệu cũ bị đánh dấu stale, không tự sinh số', async () => {
    const hist = await api.get('/environment/rooms/1?hours=1', emp1);
    assert.equal(hist.status, 200);
    assert.equal(hist.body.bucketMinutes, 5);
    assert.ok(hist.body.points.length >= 1);
    assert.ok(hist.body.points.every((p) => typeof p.temperature === 'number' && typeof p.humidity === 'number'));
    assert.equal((await api.get('/environment/rooms/9999', admin)).status, 404);
    assert.equal((await api.get('/environment', null)).status, 401);
    await h.sleep(1700);
    const stale = (await api.get('/environment', admin)).body.find((e) => e.roomId === 1);
    assert.equal(stale.stale, true);
    assert.equal(stale.temperature, 28, 'giữ đúng giá trị đo cuối cùng, không nội suy');
  });

  it('chính sách lưu giữ: dòng cũ hơn ENV_RETENTION_DAYS bị xóa', async () => {
    await db.query(`INSERT INTO sensor_readings (device_id, room_id, temperature, humidity, recorded_at) VALUES (3, 1, 20, 50, now() - interval '30 days')`);
    const env = ctx.app.get(require('../dist/devices/environment.service').EnvironmentService);
    assert.equal(await env.purgeOld(), 1);
  });
});
