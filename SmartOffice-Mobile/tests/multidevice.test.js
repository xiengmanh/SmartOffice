// Đa thiết bị (đèn, điều hòa, quạt, máy chiếu) + môi trường phòng ở phía Mobile. Không gọi mạng.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createRealAdapter } = require('../src/services/realAdapter');
const { AppError } = require('../src/services/apiClient');
const createDeviceService = require('../src/services/deviceService');
const { deviceView } = require('../src/devices/deviceView');
const { describeOutcome } = require('../src/devices/commandOutcome');
const { isControllableType, typeMeta, deviceStats } = require('../src/devices/deviceModel');
const { validateDevice } = require('../src/admin/validation');
const contract = require('../src/config/backendContract');

const dev = (id, extra = {}) => ({ id, deviceCode: `D-${id}`, name: `Thiết bị ${id}`, type: 'LIGHT', roomId: 1, desiredState: null, reportedState: null, desiredSettings: null, reportedSettings: null, online: true, lastSeenAt: null, status: 'UNKNOWN', ...extra });
function fakeReal(routes) {
  const calls = [];
  const request = async (path, options = {}) => {
    const key = `${options.method || 'GET'} ${path}`; calls.push({ key, body: options.body });
    const h = routes[key]; if (h === undefined) throw new AppError('HTTP_ERROR', `unexpected ${key}`, 404);
    if (h instanceof Error) throw h; return typeof h === 'function' ? h(options) : h;
  };
  const adapter = createRealAdapter(request, contract, { getUserId: () => '1', pollMs: 1 });
  return { calls, adapter, service: createDeviceService(adapter, { ackTimeoutMs: 2000 }) };
}

test('loại thiết bị: 4 loại điều khiển được, cảm biến thì không', () => {
  for (const type of ['light', 'AC', 'fan', 'Projector']) assert.equal(isControllableType(type), true, type);
  for (const type of ['sensor', 'rfid_reader', '', undefined]) assert.equal(isControllableType(type), false);
  assert.equal(typeMeta('ac').label, 'Điều hòa'); assert.equal(typeMeta('fan').icon, 'wind'); assert.equal(typeMeta('xyz').label, 'Thiết bị');
  assert.deepEqual(deviceStats([{ type: 'ac', power: 'on' }, { type: 'sensor', power: 'unknown' }]), { total: 2, lights: 1, on: 1, offline: null, trusted: false });
});

test('REAL: cài đặt lấy từ thiết bị nếu đã báo, ngược lại là lệnh gần nhất (chưa xác nhận); giá trị lạ bị bỏ', async () => {
  const { adapter } = fakeReal({ 'GET /devices': [
    dev(1, { type: 'AC', reportedState: 'ON', reportedSettings: { temperature: 24 }, desiredSettings: { temperature: 20 } }),
    dev(2, { type: 'FAN', desiredState: 'ON', desiredSettings: { speed: 'HIGH' } }),
    dev(3, { type: 'AC', reportedSettings: { temperature: 99 } }),
    dev(4, { type: 'SENSOR', telemetry: { temperature: 28.5, humidity: 61, recordedAt: '2026-11-30T10:00:00.000Z' } }),
  ] });
  const [ac, fan, badAc, sensor] = await adapter.devices();
  assert.deepEqual([ac.type, ac.settings, ac.settingsSource], ['ac', { temperature: 24 }, 'device']);
  assert.deepEqual([fan.settings, fan.settingsSource], [{ speed: 'high' }, 'backend']);
  assert.deepEqual([badAc.settings, badAc.settingsSource], [null, null]);
  assert.deepEqual(sensor.telemetry, { temperature: 28.5, humidity: 61, recordedAt: '2026-11-30T10:00:00.000Z' });
});

test('REAL: lệnh điều hòa/quạt gửi kèm cài đặt; xác nhận khi thiết bị báo đúng; FAILED vì sai cài đặt → không bao giờ "confirmed"', async () => {
  const ok = fakeReal({
    'PATCH /devices/5/control': opts => ({ command: { commandId: opts.body.commandId, status: 'PENDING', desiredState: 'ON' }, device: dev(5, { type: 'AC', desiredState: 'ON' }) }),
    'GET /devices/5/commands/cmd': null,
  });
  ok.adapter.awaitDeviceState = async ({ commandId, deviceId }) => ({ state: 'ON', online: true, commandId, deviceId: String(deviceId), timestamp: new Date().toISOString(), settings: { temperature: 22 }, failed: false });
  const r = await ok.service.command({ id: '5', connectivity: 'online', type: 'ac' }, 'on', { settings: { temperature: 22 } });
  assert.equal(r.kind, 'confirmed'); assert.deepEqual(r.reportedSettings, { temperature: 22 });
  assert.deepEqual(ok.calls[0].body, { status: 'ON', commandId: ok.calls[0].body.commandId, temperature: 22 });

  const fan = fakeReal({ 'PATCH /devices/6/control': opts => ({ command: { commandId: opts.body.commandId, status: 'PENDING', desiredState: 'ON' }, device: dev(6, { type: 'FAN' }) }) });
  fan.adapter.awaitDeviceState = async ({ commandId, deviceId }) => ({ state: 'ON', online: true, commandId, deviceId: String(deviceId), timestamp: new Date().toISOString(), settings: { speed: 'low' }, failed: true, error: 'Thiết bị báo cài đặt khác với lệnh.' });
  const bad = await fan.service.command({ id: '6', connectivity: 'online', type: 'fan' }, 'on', { settings: { speed: 'high' } });
  assert.equal(fan.calls[0].body.speed, 'HIGH');
  assert.equal(bad.kind, 'mismatch'); assert.match(describeOutcome({ ...bad, type: 'fan' }).message, /cài đặt khác/);
  assert.notEqual(describeOutcome({ ...bad, type: 'fan' }).tone, 'success');
});

test('REAL: awaitDeviceState đọc cài đặt và kết luận FAILED từ Backend', async () => {
  const { adapter } = fakeReal({ 'GET /devices/7/commands/c1': { commandId: 'c1', deviceId: 7, status: 'FAILED', desiredState: 'ON', reportedState: 'ON', reportedSettings: { temperature: 19 }, error: 'Thiết bị báo cài đặt khác với lệnh.' } });
  const report = await adapter.awaitDeviceState({ deviceId: '7', commandId: 'c1' });
  assert.deepEqual([report.state, report.failed, report.settings, report.error], ['ON', true, { temperature: 19 }, 'Thiết bị báo cài đặt khác với lệnh.']);
});

test('giao diện: nhãn nút theo loại; cài đặt bị khóa khi đang gửi / offline', () => {
  const base = { id: '1', power: 'off', powerSource: 'device', connectivity: 'online' };
  assert.deepEqual(deviceView({ ...base, type: 'ac' }).actions.map(a => a.title), ['Bật điều hòa']);
  assert.deepEqual(deviceView({ ...base, type: 'projector', power: 'on' }).actions.map(a => a.title), ['Tắt máy chiếu']);
  assert.deepEqual(deviceView({ ...base, type: 'light' }).actions.map(a => a.title), ['Bật đèn']);
  assert.equal(deviceView({ ...base, type: 'fan' }, { phase: 'sending' }).settingsLocked, true);
  assert.equal(deviceView({ ...base, type: 'fan', connectivity: 'offline' }).settingsLocked, true);
  assert.equal(deviceView({ ...base, type: 'fan' }).settingsLocked, false);
  assert.equal(describeOutcome({ kind: 'confirmed', desired: 'on', type: 'fan', reportedSettings: { speed: 'high' } }).title, 'Thiết bị đã xác nhận: quạt đã bật · mức Cao');
});

test('môi trường phòng: số liệu đúng kiểu; sai kiểu bị từ chối; không có API → rỗng, không tự sinh số', async () => {
  const { service } = fakeReal({
    'GET /environment': [{ roomId: 4, deviceId: 21, deviceCode: 'SENSOR-WOKWI-01', temperature: 28.5, humidity: 62, recordedAt: '2026-11-30T10:00:00.000Z', stale: true }],
    'GET /environment/rooms/4?hours=6': { roomId: 4, hours: 6, bucketMinutes: 5, latest: null, points: [{ at: '2026-11-30T09:55:00.000Z', temperature: 28.4, humidity: 61, samples: 5 }, { at: 'x', temperature: 'bad' }] },
  });
  assert.deepEqual(await service.environment(), [{ roomId: '4', temperature: 28.5, humidity: 62, recordedAt: '2026-11-30T10:00:00.000Z', stale: true }]);
  const hist = await service.roomEnvironment('4', 6);
  assert.equal(hist.points.length, 1); assert.equal(hist.latest, null); assert.equal(hist.bucketMinutes, 5);
  await assert.rejects(fakeReal({ 'GET /environment': [{ roomId: 4, temperature: '28' , humidity: 1, recordedAt: 'x' }] }).service.environment(), { code: 'SCHEMA' });
  const none = createRealAdapter(async () => { throw new Error('không được gọi'); }, { ...contract, paths: { ...contract.paths, environment: '', roomEnvironment: '' } });
  const svc = createDeviceService(none);
  assert.deepEqual(await svc.environment(), []); assert.equal(await svc.roomEnvironment('4'), null);
});

test('admin: loại thiết bị hợp lệ khi tạo; loại lạ bị từ chối', () => {
  assert.equal(validateDevice({ code: 'AC-01', name: 'Điều hòa', type: 'ac' }).data.type, 'ac');
  assert.equal(validateDevice({ code: 'AC-01', name: 'Điều hòa' }).data.type, 'light');
  assert.ok(validateDevice({ code: 'AC-01', name: 'Điều hòa', type: 'toaster' }).errors.type);
});

// ───────── Kết nối đã kiểm chứng (05/12/2026): ONLINE / OFFLINE / UNKNOWN tách khỏi bật/tắt báo cuối ─────────
test('REAL: dùng connectivity Backend trả về; UNKNOWN không bị coi là online, bật/tắt báo cuối giữ nguyên', async () => {
  const { adapter } = fakeReal({ 'GET /devices': [
    dev(1, { reportedState: 'ON', online: null, connectivity: 'UNKNOWN', lastSeenAt: '2026-11-30T10:39:49.461Z' }),
    dev(2, { reportedState: 'OFF', online: true, connectivity: 'ONLINE' }),
    dev(3, { reportedState: 'ON', online: false, connectivity: 'OFFLINE' }),
    dev(4, { reportedState: 'ON', online: true }), // Backend cũ chưa có connectivity: suy từ online
  ] });
  const list = await adapter.devices();
  assert.deepEqual(list.map(d => d.connectivity), ['unknown', 'online', 'offline', 'online']);
  assert.deepEqual(list.map(d => d.power), ['on', 'off', 'on', 'on']);
  assert.equal(list[0].powerSource, 'device');
});

test('nhãn: "Đang bật/tắt" chỉ khi kết nối đã xác minh; chưa rõ/offline → "Báo cuối"; vẫn cho gửi lệnh khi chưa rõ', () => {
  const base = { id: '1', name: 'Đèn trần', type: 'light', power: 'on', powerSource: 'device' };
  assert.equal(deviceView({ ...base, connectivity: 'online' }).power.label, 'Đang bật');
  const unknown = deviceView({ ...base, connectivity: 'unknown' });
  assert.equal(unknown.power.label, 'Báo cuối: bật');
  assert.equal(unknown.connection.label, 'Chưa rõ kết nối');
  assert.equal(unknown.blocked, null);
  assert.deepEqual(unknown.actions.map(a => a.desired), ['off']);
  const offline = deviceView({ ...base, power: 'off', connectivity: 'offline' });
  assert.equal(offline.power.label, 'Báo cuối: tắt');
  assert.match(offline.blocked, /offline/);
  // Lệnh chưa xác nhận (nguồn backend) giữ nhãn cũ.
  assert.match(deviceView({ ...base, powerSource: 'backend', connectivity: 'unknown' }).power.label, /Lệnh gần nhất: bật · chưa xác nhận/);
});

test('thống kê có kênh xác nhận thật: chỉ đếm "đang bật" khi kết nối đã xác minh', () => {
  const list = [
    { type: 'light', power: 'on', connectivity: 'online' },
    { type: 'light', power: 'on', connectivity: 'unknown' },
    { type: 'fan', power: 'on', connectivity: 'offline' },
  ];
  assert.deepEqual(deviceStats(list, { trusted: true }), { total: 3, lights: 3, on: 1, offline: 1, trusted: true });
  assert.equal(deviceStats(list).on, 3, 'DEMO (không có kênh xác nhận) giữ cách đếm cũ');
});
