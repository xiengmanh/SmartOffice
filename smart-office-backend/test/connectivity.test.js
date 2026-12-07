// Trạng thái kết nối thiết bị ĐÃ KIỂM CHỨNG: ONLINE / OFFLINE / UNKNOWN, độc lập với bật/tắt báo cuối (reportedState).
// Thiết bị phản hồi là MÔ PHỎNG MQTT (không phải ESP32/Wokwi).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');
const { devicePresence } = require('../dist/devices/devices.service');
const { MqttService } = require('../dist/devices/mqtt.service');

describe('devicePresence (hàm thuần)', () => {
  const t0 = new Date('2026-12-05T10:00:00Z');
  const at = (sec) => new Date(t0.getTime() + sec * 1000);
  const ctx = { connectedSince: t0, ttlMs: 150_000, now: at(60) };
  it('ONLINE chỉ khi có bằng chứng trong phiên broker hiện tại và còn hạn', () => {
    assert.equal(devicePresence({ online: true, lastSeenAt: at(30) }, ctx), 'ONLINE');
    assert.equal(devicePresence({ online: true, lastSeenAt: at(30) }, { ...ctx, now: at(30 + 151) }), 'UNKNOWN', 'quá hạn');
    assert.equal(devicePresence({ online: true, lastSeenAt: at(-5) }, ctx), 'UNKNOWN', 'trước phiên broker hiện tại');
    assert.equal(devicePresence({ online: true, lastSeenAt: new Date('2026-11-30T10:39:49Z') }, ctx), 'UNKNOWN', 'bằng chứng từ 5 ngày trước');
    assert.equal(devicePresence({ online: true, lastSeenAt: null }, ctx), 'UNKNOWN');
    assert.equal(devicePresence({ online: null, lastSeenAt: null }, ctx), 'UNKNOWN');
  });
  it('OFFLINE khi có bằng chứng offline; Backend mất broker → UNKNOWN cho mọi thiết bị', () => {
    assert.equal(devicePresence({ online: false, lastSeenAt: at(-999) }, ctx), 'OFFLINE');
    for (const d of [{ online: true, lastSeenAt: at(30) }, { online: false, lastSeenAt: at(30) }]) {
      assert.equal(devicePresence(d, { ...ctx, connectedSince: null }), 'UNKNOWN');
    }
  });
});

const DB = 'smart_office_test_presence';
const PREFIX = `test/officepresence_${process.pid}`;
let db, ctx, api, sim, admin;

describe('Kết nối thiết bị qua Backend + broker thật', () => {
  before(async () => {
    db = await h.createDatabase(DB);
    await h.seedLegacy(db);
    Object.assign(process.env, { DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, DB_PASSWORD: process.env.DB_PASSWORD || h.ADMIN_DB.password });
    await runMigrations({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
    // Giống đèn Aurora: báo ON + online từ 5 ngày trước, sau đó broker dừng nên không có Last Will.
    await db.query(`UPDATE devices SET reported_state = 'ON', online = true, last_seen_at = now() - interval '5 days' WHERE device_code = 'LIGHT-A1'`);
    sim = await h.simulateDevice(PREFIX);
    // Tin retained có sẵn trên broker TRƯỚC khi Backend đăng ký: Backend sẽ nhận với cờ retain.
    await sim.client.publishAsync(`${PREFIX}/devices/LIGHT-B1/availability`, 'online', { qos: 1, retain: true });
    await sim.client.publishAsync(`${PREFIX}/devices/LIGHT-B1/state`, JSON.stringify({ state: 'OFF', online: true }), { qos: 1, retain: true });
    ctx = await h.startApp({ DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, DEVICE_PRESENCE_TTL_MS: '1500' });
    api = h.client(ctx.base);
    admin = await api.login('admin@test.local');
  });
  after(async () => {
    // Dọn tin retained của test.
    await sim?.client.publishAsync(`${PREFIX}/devices/LIGHT-B1/availability`, '', { qos: 1, retain: true }).catch(() => {});
    await sim?.client.publishAsync(`${PREFIX}/devices/LIGHT-B1/state`, '', { qos: 1, retain: true }).catch(() => {});
    await sim?.close();
    await ctx?.app.close();
    await db?.end();
    await h.dropDatabase(DB);
  });
  const device = async (id) => (await api.get(`/devices/${id}`, admin)).body;

  it('bằng chứng online từ phiên trước → UNKNOWN; bật/tắt báo cuối giữ nguyên', async () => {
    const d = await device(1);
    assert.equal(d.connectivity, 'UNKNOWN');
    assert.equal(d.online, null);
    assert.equal(d.reportedState, 'ON');
    assert.equal(d.status, 'ON');
  });

  it('tin retained: cập nhật bật/tắt báo cuối nhưng KHÔNG làm thiết bị ONLINE', async () => {
    const d = await h.waitFor(async () => { const x = await device(2); return x.reportedState === 'OFF' ? x : null; });
    assert.ok(d, 'retained state đã được nhận');
    assert.equal(d.connectivity, 'UNKNOWN');
    assert.equal(d.lastSeenAt, null);
  });

  it('heartbeat trực tiếp → ONLINE; quá hạn không có heartbeat → UNKNOWN; reportedState không bị đổi', async () => {
    await sim.publish('devices/LIGHT-A1/availability', 'online');
    const on = await h.waitFor(async () => { const x = await device(1); return x.connectivity === 'ONLINE' ? x : null; });
    assert.ok(on, 'heartbeat làm thiết bị ONLINE');
    assert.equal(on.online, true);
    await h.sleep(1800);
    const stale = await device(1);
    assert.equal(stale.connectivity, 'UNKNOWN');
    assert.equal(stale.reportedState, 'ON');
  });

  it('Last Will "offline" → OFFLINE; trạng thái báo lại kèm lệnh → ONLINE', async () => {
    await sim.publish('devices/LIGHT-A1/availability', 'offline');
    assert.ok(await h.waitFor(async () => (await device(1)).connectivity === 'OFFLINE'));
    const r = await api.patch('/devices/1/control', { status: 'OFF' }, admin);
    assert.equal(r.status, 200);
    const c = await h.waitFor(async () => { const x = (await api.get(`/devices/1/commands/${r.body.command.commandId}`, admin)).body; return x.status !== 'PENDING' ? x : null; });
    assert.equal(c.status, 'CONFIRMED');
    const d = await device(1);
    assert.equal(d.connectivity, 'ONLINE');
    assert.equal(d.reportedState, 'OFF');
  });

  it('Backend mất kết nối broker → mọi thiết bị UNKNOWN (không hiển thị Online như đã xác minh)', async () => {
    const mqtt = ctx.app.get(MqttService);
    await mqtt.client.endAsync(true);
    const d = await h.waitFor(async () => { const x = await device(1); return x.connectivity === 'UNKNOWN' ? x : null; });
    assert.ok(d);
    assert.equal(d.online, null);
    assert.equal(d.reportedState, 'OFF', 'không ghi đè bật/tắt báo cuối');
  });
});
