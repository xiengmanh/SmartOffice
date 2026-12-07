// Unit test cho Workup SDK (src/workup, bản của Nho Tuấn + chỉnh sửa tương thích). Không cần PostgreSQL/MQTT:
// client mqtt.js được thay bằng một EventEmitter giả lập đúng các hàm SDK dùng.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const W = require('../dist/workup');

class FakeMqtt extends EventEmitter {
  constructor(connected = true) { super(); this.connected = connected; this.published = []; this.subscribed = []; this.ended = false; }
  subscribe(topic, opts, cb) { this.subscribed.push({ topic, opts }); (typeof opts === 'function' ? opts : cb)?.(null); }
  publish(topic, payload, opts, cb) { this.published.push({ topic, payload: String(payload), opts }); cb?.(null); }
  end(_force, _opts, cb) { this.ended = true; cb?.(); }
  deliver(topic, value) { this.emit('message', topic, Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)), { retain: false }); }
}
const config = (prefix = 'office') => W.loadWorkupConfig({ WORKUP_TOPIC_PREFIX: prefix });
const tick = () => new Promise((r) => setImmediate(r));

describe('Workup: cấu hình', () => {
  it('giá trị mặc định, cắt "/" ở tiền tố, số không hợp lệ bị từ chối', () => {
    const c = W.loadWorkupConfig({});
    assert.equal(c.mqttUrl, 'mqtt://localhost:1883');
    assert.equal(c.topicPrefix, 'office');
    assert.equal(c.reconnectPeriodMs, 1000);
    assert.equal(W.loadWorkupConfig({ WORKUP_TOPIC_PREFIX: '/test/abc/' }).topicPrefix, 'test/abc');
    assert.throws(() => W.loadWorkupConfig({ WORKUP_MQTT_RECONNECT_MS: '-1' }), /non-negative/);
    assert.throws(() => W.loadWorkupConfig({ WORKUP_MQTT_CONNECT_TIMEOUT_MS: 'abc' }), /non-negative/);
  });
});

describe('Workup: WorkupMqttClient dùng chung kết nối', () => {
  it('không tạo kết nối mới; publish/subscribe đi qua client được mượn (QoS 1)', async () => {
    const fake = new FakeMqtt();
    const client = new W.WorkupMqttClient(config(), fake);
    await client.connect(); // đã kết nối → resolve ngay
    await client.publish('office/x', { a: 1 }, { qos: 1 });
    assert.deepEqual(fake.published, [{ topic: 'office/x', payload: '{"a":1}', opts: { qos: 1 } }]);
    client.subscribe('office/+/telemetry', () => {});
    assert.deepEqual(fake.subscribed[0], { topic: 'office/+/telemetry', opts: { qos: 1 } });
    assert.equal(client.topic('devices', 'L1', 'control'), 'office/devices/L1/control');
  });

  it('client mượn chưa kết nối: connect() chờ sự kiện connect', async () => {
    const fake = new FakeMqtt(false);
    const client = new W.WorkupMqttClient(config(), fake);
    let done = false;
    const p = client.connect().then(() => { done = true; });
    await tick();
    assert.equal(done, false);
    fake.connected = true; fake.emit('connect');
    await p;
    assert.equal(done, true);
  });

  it('khớp chủ đề + và #, không khớp sai số cấp', () => {
    const fake = new FakeMqtt();
    const client = new W.WorkupMqttClient(config(), fake);
    const got = [];
    client.subscribe('office/+/telemetry', (t) => got.push(['plus', t]));
    client.subscribe('office/rfid/#', (t) => got.push(['hash', t]));
    fake.deliver('office/floor1/telemetry', {});
    fake.deliver('office/devices/S1/telemetry', {}); // 4 cấp: không khớp office/+/telemetry
    fake.deliver('office/rfid/scan', {});
    fake.deliver('other/floor1/telemetry', {});
    assert.deepEqual(got, [['plus', 'office/floor1/telemetry'], ['hash', 'office/rfid/scan']]);
  });

  it('close() gỡ listener của SDK nhưng KHÔNG đóng kết nối dùng chung; client riêng thì publish trước connect bị từ chối', async () => {
    const fake = new FakeMqtt();
    const client = new W.WorkupMqttClient(config(), fake);
    client.subscribe('office/#', () => {});
    assert.equal(fake.listenerCount('message'), 1);
    await client.close();
    assert.equal(fake.listenerCount('message'), 0);
    assert.equal(fake.ended, false);
    const own = new W.WorkupMqttClient(config());
    await assert.rejects(own.publish('x', 1), /not connected/);
  });
});

describe('Workup: IoTConnector', () => {
  const setup = (prefix) => { const fake = new FakeMqtt(); const iot = new W.IoTConnector(new W.WorkupMqttClient(config(prefix), fake)); return { fake, iot }; };

  it('controlDevice: đúng chủ đề, giữ nguyên trường lệnh, thêm sentAt, QoS 1; mã thiết bị lạ bị chặn', async () => {
    const { fake, iot } = setup('test/p1');
    await iot.controlDevice('AC-WOKWI-01', { status: 'ON', desiredState: 'ON', temperature: 22, commandId: 'abc12345' });
    const msg = fake.published[0];
    assert.equal(msg.topic, 'test/p1/devices/AC-WOKWI-01/control');
    assert.deepEqual(msg.opts, { qos: 1 });
    const body = JSON.parse(msg.payload);
    assert.equal(body.status, 'ON'); assert.equal(body.temperature, 22); assert.equal(body.commandId, 'abc12345');
    assert.ok(!Number.isNaN(Date.parse(body.sentAt)));
    assert.ok(msg.payload.length < 512, 'firmware giới hạn payload 512 byte');
    assert.throws(() => iot.controlDevice('A/B', {}), /Invalid device code/);
    assert.throws(() => iot.controlDevice('LIGHT+1', {}), /Invalid device code/);
    assert.equal(fake.published.length, 1);
  });

  it('telemetry chủ đề thiết bị: mã lấy từ chủ đề, payload KHÔNG giả mạo được thiết bị khác', async () => {
    const { fake, iot } = setup('office');
    const got = [];
    iot.subscribeTelemetry((m, topic) => got.push({ code: m.deviceCode, topic, t: m.data.temperature }));
    assert.deepEqual(fake.subscribed.map((s) => s.topic).sort(), ['office/+/telemetry', 'office/devices/+/telemetry']);
    fake.deliver('office/devices/SENSOR-WOKWI-01/telemetry', { temperature: 28.5, humidity: 62 });
    fake.deliver('office/devices/SENSOR-WOKWI-01/telemetry', { deviceCode: 'SENSOR-A1', temperature: 99, humidity: 1 });
    fake.deliver('office/floor1/telemetry', { deviceCode: 'GW-1', temperature: 20 });
    fake.deliver('office/floor2/telemetry', { temperature: 21 });
    fake.deliver('office/devices/SENSOR-WOKWI-01/telemetry', 'khong-phai-json');
    assert.deepEqual(got, [
      { code: 'SENSOR-WOKWI-01', topic: 'office/devices/SENSOR-WOKWI-01/telemetry', t: 28.5 },
      { code: 'SENSOR-WOKWI-01', topic: 'office/devices/SENSOR-WOKWI-01/telemetry', t: 99 },
      { code: 'GW-1', topic: 'office/floor1/telemetry', t: 20 },
      { code: 'floor2', topic: 'office/floor2/telemetry', t: 21 },
    ]);
  });

  it('lỗi trong handler (đồng bộ hoặc promise bị từ chối) không thoát ra ngoài', async () => {
    const { fake, iot } = setup('office');
    const unhandled = [];
    const onUnhandled = (e) => unhandled.push(e);
    process.on('unhandledRejection', onUnhandled);
    const origError = console.error; console.error = () => {};
    try {
      iot.subscribeTelemetry(async () => { throw new Error('db down'); });
      iot.subscribeRfid(() => { throw new Error('sync boom'); });
      assert.doesNotThrow(() => fake.deliver('office/devices/S1/telemetry', { temperature: 1, humidity: 1 }));
      assert.doesNotThrow(() => fake.deliver('office/rfid/scan', { rfidCardId: 'CARD-1' }));
      await tick(); await tick();
    } finally {
      console.error = origError;
      process.off('unhandledRejection', onUnhandled);
    }
    assert.deepEqual(unhandled, []);
  });

  it('RFID: chỉ chuyển tin có rfidCardId là chuỗi khác rỗng', () => {
    const { fake, iot } = setup('office');
    const got = [];
    iot.subscribeRfid((s) => got.push(s.rfidCardId));
    fake.deliver('office/rfid/scan', { rfidCardId: 'CARD-1', roomId: 2 });
    fake.deliver('office/rfid/scan', { rfidCardId: '' });
    fake.deliver('office/rfid/scan', { rfidCardId: 12 });
    fake.deliver('office/rfid/scan', 'null');
    fake.deliver('office/rfid/scan', '{hong');
    assert.deepEqual(got, ['CARD-1']);
  });
});

describe('Workup: BookingEngine (store trong bộ nhớ)', () => {
  const memoryStore = () => {
    const rows = []; let id = 0;
    return {
      rows,
      findOverlapping: async (res, s, e) => rows.find((b) => b.status === 'CONFIRMED' && (res.roomId ? b.roomId === res.roomId : b.deskId === res.deskId) && b.startTime < e && b.endTime > s) ?? null,
      save: async (b) => { const row = { ...b, id: ++id }; rows.push(row); return row; },
      findActiveForUser: async (userId, at) => rows.find((b) => b.userId === userId && b.status === 'CONFIRMED' && b.startTime <= at && b.endTime >= at) ?? null,
      update: async (bid, patch) => Object.assign(rows.find((b) => b.id === bid), patch),
    };
  };
  const t = (h) => new Date(Date.UTC(2031, 2, 1, h));

  it('tạo lịch hợp lệ (CONFIRMED); chặn trùng giờ cùng phòng; giờ tiếp giáp và phòng khác được phép', async () => {
    const store = memoryStore(); const engine = new W.BookingEngine(store);
    const b = await engine.create({ userId: 2, roomId: 1, startTime: t(9), endTime: t(10) });
    assert.equal(b.status, 'CONFIRMED');
    await assert.rejects(engine.create({ userId: 3, roomId: 1, startTime: t(9), endTime: t(11) }), /overlaps/);
    await engine.create({ userId: 3, roomId: 1, startTime: t(10), endTime: t(11) });
    await engine.create({ userId: 3, roomId: 2, startTime: t(9), endTime: t(10) });
    assert.equal(store.rows.length, 3);
  });

  it('kiểm tra đầu vào: đúng một đối tượng, thời gian hợp lệ, userId hợp lệ', async () => {
    const engine = new W.BookingEngine(memoryStore());
    await assert.rejects(engine.create({ userId: 1, roomId: 1, deskId: 1, startTime: t(9), endTime: t(10) }), /exactly one/);
    await assert.rejects(engine.create({ userId: 1, startTime: t(9), endTime: t(10) }), /exactly one/);
    await assert.rejects(engine.create({ userId: 1, roomId: 1, startTime: t(10), endTime: t(9) }), /end time/);
    await assert.rejects(engine.create({ userId: 1, roomId: 1, startTime: 'x', endTime: t(9) }), /end time/);
    await assert.rejects(engine.create({ userId: 0, roomId: 1, startTime: t(9), endTime: t(10) }), /userId/);
  });

  it('findActiveForUser; checkIn/checkOut (chức năng SDK, CHƯA bật trong Smart Office)', async () => {
    const engine = new W.BookingEngine(memoryStore());
    const b = await engine.create({ userId: 5, roomId: 1, startTime: t(9), endTime: t(10) });
    assert.equal((await engine.findActiveForUser(5, new Date(Date.UTC(2031, 2, 1, 9, 30)))).id, b.id);
    assert.equal(await engine.findActiveForUser(5, t(11)), null);
    await assert.rejects(engine.checkIn(b, t(8)), /not active/);
    const inB = await engine.checkIn(b, new Date(Date.UTC(2031, 2, 1, 9, 5)));
    await assert.rejects(engine.checkIn(inB, new Date(Date.UTC(2031, 2, 1, 9, 6))), /already/);
    const out = await engine.checkOut(inB, new Date(Date.UTC(2031, 2, 1, 9, 50)));
    assert.equal(out.status, 'COMPLETED');
  });
});

describe('Workup: phân quyền, workspace, analytics', () => {
  it('hasRole không phân biệt hoa/thường ở vai trò người dùng; thiếu người dùng → false; assertAccess mặc định từ chối', () => {
    assert.equal(W.hasRole({ id: 1, role: 'admin' }, 'ADMIN'), true);
    assert.equal(W.hasRole({ id: 1, role: 'EMPLOYEE' }, 'ADMIN'), false);
    assert.equal(W.hasRole(null, 'ADMIN'), false);
    assert.throws(() => W.assertAccess({ id: 1, role: 'ADMIN' }, {}), /Access denied/);
    assert.doesNotThrow(() => W.assertAccess({ id: 1, role: 'EMPLOYEE', permissions: ['devices:control'] }, { permission: 'devices:control' }));
    assert.throws(() => W.assertAccess(undefined, { roles: ['ADMIN'] }), /Access denied/);
  });

  it('WorkspaceManager.setStatus chuẩn hóa và kiểm tra đầu vào', async () => {
    const calls = [];
    const wm = new W.WorkspaceManager({ list: async () => [], get: async () => null, setStatus: async (id, type, status) => (calls.push([id, type, status]), { id, type, status, name: 'R' }) });
    await wm.setStatus(3, 'room', ' busy ');
    assert.deepEqual(calls, [[3, 'room', 'BUSY']]);
    await assert.rejects(wm.setStatus(0, 'room', 'BUSY'), /valid resource/);
    await assert.rejects(wm.setStatus(1, 'room', '  '), /valid resource/);
  });

  it('summarizeActivity: đếm theo loại/ngày, người dùng hoạt động, lọc khoảng thời gian, bỏ ngày không hợp lệ', () => {
    const s = W.summarizeActivity([
      { occurredAt: '2026-12-01T02:00:00Z', type: 'BOOKING', userId: 1 },
      { occurredAt: '2026-12-01T05:00:00Z', type: 'DEVICE', userId: 1 },
      { occurredAt: '2026-12-02T05:00:00Z', type: 'BOOKING', userId: 2 },
      { occurredAt: 'khong-hop-le', type: 'BOOKING', userId: 3 },
    ], new Date('2026-12-01T00:00:00Z'), new Date('2026-12-31T00:00:00Z'));
    assert.deepEqual(s, { total: 3, byType: { BOOKING: 2, DEVICE: 1 }, byDay: { '2026-12-01': 2, '2026-12-02': 1 }, activeUsers: 2 });
  });
});
