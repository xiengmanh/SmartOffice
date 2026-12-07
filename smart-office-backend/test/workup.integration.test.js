// Tích hợp Workup SDK vào Backend thật (CSDL tạm riêng + Mosquitto có xác thực/ACL). Thiết bị phản hồi là MÔ PHỎNG MQTT, không phải ESP32.
// Kiểm chứng: Workup chạy trên ĐÚNG một kết nối MQTT của Backend; lệnh điều khiển, telemetry, RFID đi qua IoTConnector;
// đặt lịch qua BookingEngine vẫn giữ mã lỗi và ràng buộc EXCLUDE; RolesGuard dùng hasRole; kết nối lại broker không làm mất đăng ký.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');

const DB = 'smart_office_test_workup';
const PREFIX = `test/officeworkup_${process.pid}`;
let db, ctx, api, sim, admin, emp1, emp2, mqttService, sensorB;

describe('Workup SDK tích hợp trong Backend', () => {
  before(async () => {
    db = await h.createDatabase(DB);
    await h.seedLegacy(db);
    Object.assign(process.env, { DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, DB_PASSWORD: process.env.DB_PASSWORD || h.ADMIN_DB.password });
    await runMigrations({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
    ctx = await h.startApp({ DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, RFID_AUTOMATION_ENABLED: 'true' });
    api = h.client(ctx.base);
    sim = await h.simulateDevice(PREFIX);
    [admin, emp1, emp2] = await Promise.all(['admin@test.local', 'emp1@test.local', 'emp2@test.local'].map((e) => api.login(e)));
    const { MqttService } = require('../dist/devices/mqtt.service');
    mqttService = ctx.app.get(MqttService);
    await h.waitFor(() => mqttService.connected);
    const r = await api.post('/devices', { deviceCode: 'SENSOR-B1', name: 'Sensor B1', type: 'SENSOR', roomId: 2 }, admin);
    assert.equal(r.status, 201);
    sensorB = r.body.id;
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
  const env = async (roomId) => (await api.get('/environment', admin)).body.find((e) => e.roomId === roomId);

  it('một kết nối MQTT duy nhất: Workup mượn đúng client của MqttService', () => {
    const workup = mqttService.workup;
    assert.ok(workup, 'Workup đã được khởi tạo');
    assert.equal(workup.client.client, mqttService.client, 'WorkupMqttClient dùng chính client mqtt.js của Backend');
    assert.equal(workup.client.ownsClient, false);
  });

  it('lệnh điều khiển phát qua Workup IoTConnector: đúng hợp đồng (commandId, issuedAt) + sentAt; CONFIRMED khi thiết bị báo đúng', async () => {
    sim.mode = 'ack';
    const r = await api.patch('/devices/1/control', { status: 'ON' }, admin);
    assert.equal(r.status, 200);
    const c = await waitCommand(1, r.body.command.commandId);
    assert.equal(c.status, 'CONFIRMED');
    const sent = sim.received.find((m) => m.commandId === r.body.command.commandId);
    assert.equal(sent.code, 'LIGHT-A1');
    assert.equal(sent.status, 'ON'); assert.equal(sent.desiredState, 'ON');
    assert.ok(sent.issuedAt && sent.sentAt, 'có issuedAt (Backend) và sentAt (Workup)');
  });

  it('ACK/timeout không đổi: thiết bị im lặng → TIMEOUT, không xác nhận giả', async () => {
    sim.mode = 'silent';
    try {
      const r = await api.patch('/devices/1/control', { status: 'OFF' }, admin);
      assert.equal(r.status, 200);
      const c = await h.waitFor(async () => { const x = (await api.get(`/devices/1/commands/${r.body.command.commandId}`, admin)).body; return x.status !== 'PENDING' ? x : null; }, { timeout: 5000 });
      assert.equal(c.status, 'TIMEOUT');
      assert.equal((await api.get('/devices/1', admin)).body.reportedState, 'ON');
    } finally { sim.mode = 'ack'; }
  });

  it('telemetry qua Workup được lưu; payload ghi deviceCode khác KHÔNG giả mạo được cảm biến khác; telemetry nhóm không ghi CSDL', async () => {
    await sim.publish('devices/SENSOR-A1/telemetry', { temperature: 25.5, humidity: 55 });
    const a = await h.waitFor(() => env(1));
    assert.equal(a.temperature, 25.5);
    await sim.publish('devices/SENSOR-A1/telemetry', { deviceCode: 'SENSOR-B1', temperature: 31, humidity: 40 });
    await sim.publish('floor1/telemetry', { deviceCode: 'SENSOR-B1', temperature: 32, humidity: 41 });
    await h.waitFor(async () => (await env(1))?.temperature === 31);
    await h.sleep(300);
    assert.equal((await env(1)).temperature, 31, 'giá trị thuộc về SENSOR-A1 (mã theo chủ đề)');
    assert.equal(await env(2), undefined, 'SENSOR-B1 không nhận số liệu giả mạo');
    assert.equal((await api.get(`/devices/${sensorB}`, admin)).body.telemetry, null);
  });

  it('RFID qua Workup: thẻ hợp lệ + lịch đang diễn ra → bật thiết bị phòng (qua cơ chế lệnh có xác nhận); tin sai bị bỏ qua', async () => {
    await db.query(`UPDATE users SET rfid_card_id = 'CARD-EMP2' WHERE email = 'emp2@test.local'`);
    const b = await api.post('/bookings', { roomId: 1, startTime: h.iso(-30 * 1000), endTime: h.iso(h.HOUR) }, emp2);
    assert.equal(b.status, 201, JSON.stringify(b.body));
    const before = Number((await db.query(`SELECT count(*) FROM device_commands WHERE requested_by = 3`)).rows[0].count);
    await sim.publish('rfid/scan', 'khong-phai-json');
    await sim.publish('rfid/scan', { rfidCardId: '' });
    await sim.publish('rfid/scan', { rfidCardId: 'CARD-EMP2' });
    const cmd = await h.waitFor(async () => (await db.query(`SELECT status FROM device_commands WHERE requested_by = 3 AND device_id = 1 ORDER BY requested_at DESC LIMIT 1`)).rows[0]);
    assert.ok(cmd, 'có lệnh do quét thẻ tạo ra');
    const after = Number((await db.query(`SELECT count(*) FROM device_commands WHERE requested_by = 3`)).rows[0].count);
    assert.equal(after - before, 1, 'chỉ tin quét hợp lệ tạo lệnh (thiết bị LIGHT duy nhất của phòng 1)');
    assert.equal((await api.del(`/bookings/${b.body.id}`, emp2)).status, 200);
  });

  it('đặt lịch qua Workup BookingEngine: mã lỗi giữ nguyên; ràng buộc EXCLUDE vẫn còn; đồng thời chỉ một lịch thắng', async () => {
    const start = h.iso(5 * 24 * h.HOUR); const end = h.iso(5 * 24 * h.HOUR + h.HOUR);
    const ok = await api.post('/bookings', { roomId: 2, startTime: start, endTime: end, title: 'Workup', attendeeCount: 2 }, emp1);
    assert.equal(ok.status, 201);
    assert.equal(ok.body.title, 'Workup'); assert.equal(ok.body.attendeeCount, 2); assert.equal(ok.body.status, 'CONFIRMED');
    const dup = await api.post('/bookings', { roomId: 2, startTime: start, endTime: end }, emp1);
    assert.equal(dup.status, 409); assert.equal(dup.body.error.code, 'BOOKING_CONFLICT');
    assert.equal((await api.post('/bookings', { roomId: 2, deskId: 1, startTime: start, endTime: end }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 2, startTime: end, endTime: start }, emp1)).status, 400);
    const ex = await db.query(`SELECT conname FROM pg_constraint WHERE contype = 'x' AND conname = 'bookings_no_room_overlap'`);
    assert.equal(ex.rows.length, 1);
    const s2 = h.iso(6 * 24 * h.HOUR); const e2 = h.iso(6 * 24 * h.HOUR + h.HOUR);
    const results = await Promise.all([emp1, emp2, emp1, emp2, admin].map((tk) => api.post('/bookings', { roomId: 1, startTime: s2, endTime: e2 }, tk)));
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    assert.ok(results.filter((r) => r.status !== 201).every((r) => r.status === 409 && r.body.error.code === 'BOOKING_CONFLICT'));
  });

  it('RolesGuard qua Workup hasRole: Employee 403 với API quản trị, Admin được phép', async () => {
    assert.equal((await api.get('/users', emp1)).status, 403);
    assert.equal((await api.get('/users', admin)).status, 200);
    assert.equal((await api.patch('/devices/2/control', { status: 'ON' }, emp1)).status, 403, 'Employee không lịch ở phòng 2');
  });

  it('mất kết nối broker rồi kết nối lại: đăng ký Workup (telemetry) và lệnh điều khiển vẫn hoạt động', async () => {
    const since = mqttService.connectedSince;
    mqttService.client.stream.destroy();
    await h.waitFor(() => mqttService.connected && mqttService.connectedSince > since, { timeout: 10000 });
    assert.ok(mqttService.connected, 'đã kết nối lại');
    await h.sleep(300);
    await sim.publish('devices/SENSOR-A1/telemetry', { temperature: 22.2, humidity: 50 });
    const got = await h.waitFor(async () => (await env(1))?.temperature === 22.2, { timeout: 5000 });
    assert.ok(got, 'telemetry sau khi kết nối lại vẫn tới Workup');
    const r = await api.patch('/devices/1/control', { status: 'OFF' }, admin);
    assert.equal(r.status, 200);
    assert.equal((await waitCommand(1, r.body.command.commandId)).status, 'CONFIRMED');
  });
});
