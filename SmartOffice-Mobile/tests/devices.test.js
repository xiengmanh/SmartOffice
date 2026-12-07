// Unit test lớp điều khiển thiết bị IoT. Không gọi mạng. Phản hồi giả lập có cùng cấu trúc với API thiết bị của Backend (docs/architecture/API_CONTRACT.md).
// Mock Adapter chỉ chứng minh logic Mobile; KHÔNG chứng minh đèn thật bật/tắt (xem docs/testing/IOT_TEST_REPORT.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockAdapter } = require('../src/services/mockAdapter');
const { createRealAdapter } = require('../src/services/realAdapter');
const { createApiClient, AppError } = require('../src/services/apiClient');
const createDeviceService = require('../src/services/deviceService');
const { validateReport } = createDeviceService;
const { parseBackendStatus, deviceStats, groupByRoom, isLightType } = require('../src/devices/deviceModel');
const { classifyError, describeOutcome, needsRefresh } = require('../src/devices/commandOutcome');
const { deviceView } = require('../src/devices/deviceView');
const contract = require('../src/config/backendContract');
const config = require('../src/config/appConfig');

const V2 = (id, extra = {}) => ({ id, deviceCode: 'LIGHT-' + id, name: 'Đèn ' + id, type: 'LIGHT', roomId: 1, desiredState: null, reportedState: null, online: null, lastSeenAt: null, updatedAt: '2026-11-28T05:00:00.000Z', status: 'UNKNOWN', ...extra });
const CMD = (status, extra = {}) => ({ commandId: 'cmd-1', deviceId: 1, desiredState: 'ON', status, reportedState: null, error: null, requestedAt: '2026-11-28T05:00:00.000Z', respondedAt: null, expiresAt: '2026-11-28T05:00:15.000Z', ...extra });
function fakeReal(routes, caps = {}) {
  const calls = [];
  const request = async (path, options = {}) => {
    const key = `${options.method || 'GET'} ${path}`; calls.push({ key, body: options.body });
    const handler = routes[key]; if (handler === undefined) throw new AppError('HTTP_ERROR', `unexpected ${key}`, 404);
    if (handler instanceof Error) throw handler; return typeof handler === 'function' ? handler(options) : handler;
  };
  const used = { ...contract, capabilities: { ...contract.capabilities, ...caps } };
  const adapter = createRealAdapter(request, used, { pollMs: 1 });
  return { calls, adapter, service: createDeviceService(adapter) };
}
const demo = (scenario = 'normal', options = {}) => {
  let current = scenario;
  const adapter = createMockAdapter({ getScenario: () => current, latency: 0 });
  return { adapter, service: createDeviceService(adapter, options), set: value => { current = value; } };
};

test('backend status column mixes power and connectivity: only known values are interpreted', () => {
  assert.deepEqual(parseBackendStatus('ON'), { power: 'on', connectivity: 'unknown' });
  assert.deepEqual(parseBackendStatus(' off '), { power: 'off', connectivity: 'unknown' });
  assert.deepEqual(parseBackendStatus('ONLINE'), { power: 'unknown', connectivity: 'online' });
  assert.deepEqual(parseBackendStatus('OFFLINE'), { power: 'unknown', connectivity: 'offline' });
  for (const value of ['WEIRD', '', null, undefined, 5, {}]) assert.deepEqual(parseBackendStatus(value), { power: 'unknown', connectivity: 'unknown' });
});

test('REAL list: reported state comes from the DEVICE; a command alone is only "desired" (powerSource backend)', async () => {
  const list = [V2(1, { desiredState: 'ON' }), V2(2, { desiredState: 'ON', reportedState: 'OFF', online: true, lastSeenAt: '2026-11-28T05:01:00.000Z' }), V2(3, { type: 'AC' }), V2(4, { online: false }), V2(5, { roomId: null })];
  const { adapter, calls, service } = fakeReal({ 'GET /devices': list });
  const mapped = await adapter.devices();
  assert.deepEqual(calls.map(call => call.key), ['GET /devices']);
  assert.deepEqual(mapped[0], { id: '1', code: 'LIGHT-1', name: 'Đèn 1', type: 'light', roomId: '1', power: 'on', connectivity: 'unknown', powerSource: 'backend', rawStatus: undefined, updatedAt: null, settings: null, settingsSource: null });
  assert.deepEqual([mapped[1].power, mapped[1].powerSource, mapped[1].connectivity, mapped[1].updatedAt], ['off', 'device', 'online', '2026-11-28T05:01:00.000Z']);
  assert.equal(mapped[3].connectivity, 'offline'); assert.equal(mapped[4].roomId, null); assert.equal(V2(9).status, 'UNKNOWN');
  const unknown = (await fakeReal({ 'GET /devices': [V2(8)] }).adapter.devices())[0];
  assert.deepEqual([unknown.power, unknown.powerSource], ['unknown', 'backend']);
  const shuffled = await fakeReal({ 'GET /devices': [V2(6), V2(2), V2(4)] }).adapter.devices();
  assert.deepEqual(shuffled.map(item => item.id), ['2', '4', '6']);
  assert.deepEqual((await service.lights()).map(item => item.id), ['1', '2', '3', '4', '5']); // điều hòa (id 3) nay cũng điều khiển được
  assert.deepEqual((await service.listByRoom(1)).map(item => item.id), ['1', '2', '3', '4']);
});

test('REAL list: malformed payloads are rejected as SCHEMA, never shown as devices', async () => {
  const bad = [null, {}, 'x', [{}], [{ id: 1, deviceCode: 'A', name: 'N' }], [{ id: 'x'.repeat(0), deviceCode: 'A', name: 'N', type: 'LIGHT' }], [{ id: 1, deviceCode: 'A', name: 'N', type: 'LIGHT', roomId: -3, status: 'ON' }], [{ id: 1, deviceCode: 5, name: 'N', type: 'LIGHT' }]];
  for (const payload of bad) await assert.rejects(fakeReal({ 'GET /devices': payload }).adapter.devices(), { code: 'SCHEMA' });
});

test('REAL control: sends status+commandId once, then CONFIRMED only when the device reports back (never from the 200 alone)', async () => {
  let polls = 0;
  const sentIds = [];
  const requests = [];
  const request = async (path, options = {}) => {
    const key = (options.method || 'GET') + ' ' + path; requests.push({ key, body: options.body });
    if (key === 'PATCH /devices/1/control') { sentIds.push(options.body.commandId); return { command: CMD('PENDING', { commandId: options.body.commandId }), device: V2(1, { desiredState: 'ON' }) }; }
    if (path.startsWith('/devices/1/commands/')) { polls++; const id = decodeURIComponent(path.split('/').pop()); return polls < 3 ? CMD('PENDING', { commandId: id }) : CMD('CONFIRMED', { commandId: id, reportedState: 'ON', respondedAt: '2026-11-28T05:00:02.000Z' }); }
    throw new AppError('HTTP_ERROR', 'unexpected ' + key, 404);
  };
  const svc = createDeviceService(createRealAdapter(request, contract, { pollMs: 1 }));
  assert.deepEqual(svc.support, { list: true, control: true, ack: true });
  const phases = [];
  const result = await svc.command({ id: '1', connectivity: 'unknown', power: 'off' }, 'on', { onPhase: phase => phases.push(phase) });
  assert.equal(result.kind, 'confirmed'); assert.equal(result.reported, 'on');
  assert.deepEqual(phases, ['sending', 'waiting']);
  assert.equal(requests.filter(item => item.key === 'PATCH /devices/1/control').length, 1);
  assert.equal(requests[0].body.status, 'ON'); assert.match(requests[0].body.commandId, /^cmd-[a-z0-9]+-[a-z0-9]+$/);
  assert.ok(polls >= 3 && sentIds.length === 1);
  assert.match(describeOutcome(result, { demo: false }).title, /đã/i);
});

test('REAL control errors: rejection (403/409/503), timeout, device mismatch, command failure and unknown outcome are all distinguishable', async () => {
  const device = { id: '1', connectivity: 'unknown', power: 'off' };
  const run = routes => fakeReal(routes).service.command(device, 'on');
  await assert.rejects(run({ 'PATCH /devices/1/control': new AppError('DEVICE_NOT_ALLOWED', 'Bạn chỉ điều khiển được thiết bị của phòng mà bạn đang có lịch đặt hiệu lực.', 403) }), error => error.code === 'COMMAND_REJECTED' && error.status === 403);
  await assert.rejects(run({ 'PATCH /devices/1/control': new AppError('MQTT_UNAVAILABLE', 'Chưa gửi được lệnh tới thiết bị.', 503) }), { code: 'COMMAND_REJECTED', status: 503 });
  await assert.rejects(run({ 'PATCH /devices/1/control': new AppError('HTTP_ERROR', 'x', 404) }), { code: 'COMMAND_REJECTED', status: 404 });
  await assert.rejects(run({ 'PATCH /devices/1/control': { id: 1 } }), { code: 'SCHEMA' });
  await assert.rejects(run({ 'PATCH /devices/1/control': { command: CMD('FAILED'), device: V2(1) } }), { code: 'SCHEMA' }); // Backend không ghi nhận lệnh
  // lệnh quá hạn / thất bại / lệch trạng thái do Backend báo qua GET command
  const makeSvc = (commandBody) => createDeviceService(createRealAdapter(async (path, options = {}) => {
    if ((options.method || 'GET') === 'PATCH') return { command: CMD('PENDING', { commandId: options.body.commandId }), device: V2(1, { desiredState: 'ON' }) };
    return { ...commandBody, commandId: decodeURIComponent(path.split('/').pop()) };
  }, contract, { pollMs: 1 }));
  await assert.rejects(makeSvc(CMD('TIMEOUT', { error: 'x' })).command(device, 'on'), { code: 'ACK_TIMEOUT' });
  await assert.rejects(makeSvc(CMD('FAILED', { error: 'MQTT_UNAVAILABLE' })).command(device, 'on'), { code: 'COMMAND_REJECTED' });
  const mismatch = await makeSvc(CMD('FAILED', { reportedState: 'OFF', error: 'Thiết bị báo trạng thái khác với lệnh.' })).command(device, 'on');
  assert.equal(mismatch.kind, 'mismatch'); assert.equal(mismatch.reported, 'off');
  for (const error of [new AppError('TIMEOUT', 'x'), new AppError('NETWORK', 'x'), new AppError('HTTP_ERROR', 'x', 500)]) {
    const caught = await run({ 'PATCH /devices/1/control': error }).catch(value => value);
    assert.equal(classifyError(caught).kind, 'unknown'); assert.equal(needsRefresh(classifyError(caught)), true);
  }
  assert.equal(classifyError(new AppError('HTTP_ERROR', 'x', 401)).kind, 'unauthorized');
  // id không hợp lệ không được chèn vào đường dẫn
  await assert.rejects(fakeReal({}).adapter.sendDeviceCommand({ deviceId: '../x', desired: 'on' }), { code: 'COMMAND_REJECTED' });
  await assert.rejects(fakeReal({}).adapter.sendDeviceCommand({ deviceId: '1', desired: 'toggle' }), { code: 'COMMAND_REJECTED' });
});

test('REAL MODE never falls back to mock data: disabled contract means unavailable and zero requests', async () => {
  const off = fakeReal({}, { deviceList: false, deviceControl: false });
  assert.deepEqual(off.service.support, { list: false, control: false, ack: true });
  await assert.rejects(off.service.list(), { code: 'UNSUPPORTED' });
  await assert.rejects(off.service.command({ id: '1', connectivity: 'online' }, 'on'), { code: 'UNSUPPORTED' });
  assert.deepEqual(off.calls, []);
  const noPaths = createRealAdapter(async () => { throw new Error('không được gọi'); }, { ...contract, paths: { ...contract.paths, devices: '', deviceControl: '', deviceCommand: '' } });
  assert.deepEqual(noPaths.deviceSupport(), { list: false, control: false, ack: false });
  await assert.rejects(noPaths.devices(), { code: 'UNSUPPORTED' });
  const noAck = fakeReal({ 'PATCH /devices/1/control': { command: CMD('PENDING'), device: V2(1, { desiredState: 'ON' }) } }, { deviceAck: false });
  assert.equal((await noAck.service.command({ id: '1', connectivity: 'unknown' }, 'on')).kind, 'sent_unconfirmed');
  assert.equal(Object.values(demo().adapter).length > 0 && typeof createRealAdapter(async () => ({}), contract).deviceSupport, 'function');
});

test('DEMO list: lights with DEMO data; scenarios empty and error apply', async () => {
  const { service, set } = demo();
  const lights = await service.lights();
  assert.equal(lights.length, 4); assert.ok(lights.every(item => item.type === 'light' && item.powerSource === 'device' && typeof item.updatedAt === 'string'));
  assert.deepEqual((await service.listByRoom('demo-aurora')).map(item => item.name), ['Đèn trần chính', 'Đèn khu trình chiếu']);
  set('empty'); assert.deepEqual(await service.list(), []);
  set('error'); await assert.rejects(service.list(), { status: 503 });
});

test('DEMO control: state changes only AFTER a valid device report; pending phases are reported in order', async () => {
  const { service } = demo();
  const [device] = await service.listByRoom('demo-aurora');
  assert.equal(device.power, 'off');
  const phases = [];
  const pending = service.command(device, 'on', { onPhase: phase => phases.push(phase) });
  // trong lúc chờ, nguồn dữ liệu vẫn báo "off": giao diện không được coi là đã bật
  assert.equal((await service.listByRoom('demo-aurora'))[0].power, 'off');
  const result = await pending;
  assert.deepEqual(phases, ['sending', 'waiting']);
  assert.equal(result.kind, 'confirmed'); assert.equal(result.reported, 'on');
  const after = (await service.listByRoom('demo-aurora'))[0];
  assert.equal(after.power, 'on'); assert.equal(after.powerSource, 'device');
  assert.equal((await service.command(after, 'off')).kind, 'confirmed');
  assert.equal((await service.listByRoom('demo-aurora'))[0].power, 'off');
});

test('DEMO failure scenarios: offline, rejected, timeout, no ack, invalid ack — none changes the device state', async () => {
  const cases = [['device-offline', 'DEVICE_OFFLINE', 'offline'], ['device-rejected', 'COMMAND_REJECTED', 'rejected'], ['device-timeout', 'TIMEOUT', 'unknown'], ['device-noack', 'ACK_TIMEOUT', 'unknown'], ['device-invalid', 'SCHEMA', 'invalid']];
  for (const [scenario, code, kind] of cases) {
    const { service, set } = demo();
    const [device] = await service.listByRoom('demo-aurora');
    set(scenario);
    const error = await service.command(device, 'on').catch(value => value);
    assert.equal(error.code, code, scenario);
    const outcome = classifyError(error);
    assert.equal(outcome.kind, kind, scenario);
    assert.equal(service.isBusy(device.id), false, `${scenario}: khóa phải được nhả`);
    set('normal');
    assert.equal((await service.listByRoom('demo-aurora'))[0].power, 'off', `${scenario}: trạng thái không được đổi`);
    assert.equal(needsRefresh(outcome), ['unknown', 'invalid'].includes(kind));
  }
});

test('device that is known offline is refused before any request; also offline reported at send time', async () => {
  const { service, adapter } = demo();
  const nexus = (await service.listByRoom('demo-nexus'))[0];
  assert.equal(nexus.connectivity, 'offline');
  let sent = 0; const original = adapter.sendDeviceCommand; adapter.sendDeviceCommand = async input => { sent++; return original(input); };
  await assert.rejects(service.command(nexus, 'on'), { code: 'DEVICE_OFFLINE' });
  assert.equal(sent, 0);
});

test('duplicate taps: second command while one is in flight is rejected and only ONE request is sent', async () => {
  let sent = 0; let release;
  const adapter = { deviceSupport: () => ({ list: true, control: true, ack: false }), sendDeviceCommand: () => { sent++; return new Promise(resolve => { release = () => resolve({ accepted: true, recordedPower: 'on' }); }); } };
  const service = createDeviceService(adapter);
  const device = { id: '9', connectivity: 'online', power: 'off' };
  const first = service.command(device, 'on');
  assert.equal(service.isBusy('9'), true);
  await assert.rejects(service.command(device, 'on'), { code: 'DUPLICATE_COMMAND' });
  await assert.rejects(service.command(device, 'off'), { code: 'DUPLICATE_COMMAND' });
  assert.equal(sent, 1); assert.equal(classifyError(new AppError('DUPLICATE_COMMAND', 'x')).kind, 'busy');
  release(); assert.equal((await first).kind, 'sent_unconfirmed');
  assert.equal(service.isBusy('9'), false);
  // thiết bị khác không bị khóa
  const other = service.command({ id: '10', connectivity: 'online', power: 'off' }, 'on'); release(); await other;
  assert.equal(sent, 2);
});

test('no automatic retry: a failed or ambiguous send is attempted exactly once', async () => {
  for (const error of [new AppError('TIMEOUT', 'x'), new AppError('NETWORK', 'x'), new AppError('HTTP_ERROR', 'x', 500)]) {
    let sent = 0;
    const service = createDeviceService({ deviceSupport: () => ({ list: true, control: true, ack: true }), sendDeviceCommand: async () => { sent++; throw error; } });
    await assert.rejects(service.command({ id: '1', connectivity: 'online' }, 'on'));
    assert.equal(sent, 1);
  }
});

test('ack timeout: a hung adapter yields ACK_TIMEOUT (unknown result), not success', async () => {
  const service = createDeviceService({ deviceSupport: () => ({ list: true, control: true, ack: true }), sendDeviceCommand: async () => ({ accepted: true }), awaitDeviceState: () => new Promise(() => {}) }, { ackTimeoutMs: 20 });
  const error = await service.command({ id: '1', connectivity: 'online' }, 'on').catch(value => value);
  assert.equal(error.code, 'ACK_TIMEOUT');
  const outcome = classifyError(error); assert.equal(outcome.kind, 'unknown'); assert.equal(outcome.sent, true);
  assert.match(describeOutcome(outcome).message, /không tự gửi lại/i);
});

test('state reports are validated: wrong shape/commandId/deviceId/state/online/timestamp never confirm', () => {
  const now = () => Date.parse('2026-11-27T10:00:00Z'); const sentAt = now();
  const good = { commandId: 'c1', deviceId: 'd1', state: 'ON', online: true, timestamp: '2026-11-27T10:00:01Z' };
  const check = report => validateReport(report, { deviceId: 'd1', commandId: 'c1', sentAt, now });
  assert.deepEqual(check(good), { state: 'on', online: true, at: '2026-11-27T10:00:01.000Z' });
  assert.equal(check({ ...good, state: 'off' }).state, 'off');
  for (const bad of [null, undefined, 'ON', [], {}, { ...good, state: 'MAYBE' }, { ...good, state: 1 }, { ...good, online: 'true' }, { ...good, online: undefined }, { ...good, commandId: 'other' }, { ...good, deviceId: 'd2' },
    { ...good, timestamp: 'hôm qua' }, { ...good, timestamp: undefined }, { ...good, timestamp: '2026-11-27T09:00:00Z' }, { ...good, timestamp: '2026-11-27T12:00:00Z' }]) assert.throws(() => check(bad), { code: 'SCHEMA' });
});

test('reports that say offline or a different state are not confirmations', async () => {
  const make = report => createDeviceService({ deviceSupport: () => ({ list: true, control: true, ack: true }), sendDeviceCommand: async () => ({ accepted: true }),
    awaitDeviceState: async ({ deviceId, commandId }) => ({ commandId, deviceId, timestamp: new Date().toISOString(), ...report }) });
  const device = { id: 'd1', connectivity: 'online' };
  const mismatch = await make({ state: 'OFF', online: true }).command(device, 'on');
  assert.equal(mismatch.kind, 'mismatch'); assert.equal(mismatch.reported, 'off'); assert.match(describeOutcome(mismatch).title, /khác lệnh/);
  await assert.rejects(make({ state: 'ON', online: false }).command(device, 'on'), { code: 'DEVICE_OFFLINE' });
  await assert.rejects(createDeviceService({ deviceSupport: () => ({ list: true, control: true, ack: true }), sendDeviceCommand: async () => ({ accepted: false }) }).command(device, 'on'), { code: 'SCHEMA' });
});

test('service validates input before sending', async () => {
  const { service, adapter } = demo();
  await assert.rejects(service.command({ id: 'nope', connectivity: 'online' }, 'on'), { status: 404 });
  let sent = 0; adapter.sendDeviceCommand = async () => { sent++; return { accepted: true }; };
  for (const desired of ['toggle', 'ON', '', null, undefined]) await assert.rejects(service.command({ id: 'a', connectivity: 'online' }, desired), { code: 'INVALID' });
  assert.equal(sent, 0);
});

test('view: backend-recorded power is shown as an unconfirmed command, never as "đang bật"', () => {
  const base = { id: '1', name: 'Đèn', type: 'light', power: 'on', connectivity: 'unknown', powerSource: 'backend' };
  const real = deviceView(base, undefined, { controlAvailable: true, online: true });
  assert.match(real.power.label, /Lệnh gần nhất: bật · chưa xác nhận/); assert.doesNotMatch(real.power.label, /^Đang bật$/);
  assert.equal(real.power.tone, 'info'); assert.deepEqual(real.actions.map(item => item.desired), ['off']);
  const confirmed = deviceView({ ...base, powerSource: 'device', connectivity: 'online' }, undefined, {});
  assert.equal(confirmed.power.label, 'Đang bật'); assert.equal(confirmed.connection.label, 'Online');
  assert.equal(deviceView({ ...base, power: 'off', powerSource: 'device', connectivity: 'online' }, undefined, {}).power.label, 'Đang tắt');
  // 05/12/2026: thiết bị đã báo nhưng chưa rõ kết nối → trạng thái báo cuối, không khẳng định hiện tại.
  assert.equal(deviceView({ ...base, power: 'off', powerSource: 'device' }, undefined, {}).power.label, 'Báo cuối: tắt');
  assert.deepEqual(deviceView({ ...base, power: 'unknown' }, undefined, {}).actions.map(item => item.desired), ['on', 'off']);
  assert.equal(deviceView({ ...base, power: 'unknown' }, undefined, {}).power.label, 'Chưa rõ bật/tắt');
});

test('view: pending, offline, no network, unavailable and uncertain outcomes lock the controls', () => {
  const device = { id: '1', power: 'off', connectivity: 'online', powerSource: 'device' };
  const sending = deviceView(device, { phase: 'sending', desired: 'on' }, {});
  assert.equal(sending.busy, true); assert.match(sending.power.label, /Đang gửi lệnh/);
  assert.match(deviceView(device, { phase: 'waiting' }, {}).power.label, /chờ thiết bị/);
  assert.deepEqual(deviceView({ ...device, connectivity: 'offline' }, undefined, {}).actions, []);
  assert.match(deviceView({ ...device, connectivity: 'offline' }, undefined, {}).blocked, /offline/);
  assert.deepEqual(deviceView(device, undefined, { online: false }).actions, []);
  assert.deepEqual(deviceView(device, undefined, { controlAvailable: false }).actions, []);
  for (const kind of ['unknown', 'invalid', 'busy']) {
    const view = deviceView(device, { phase: 'idle', result: { kind } }, {});
    assert.equal(view.refreshOnly, true); assert.deepEqual(view.actions, []); assert.equal(view.power.label, 'Chưa xác định');
  }
  assert.deepEqual(deviceView(device, { phase: 'idle', result: { kind: 'confirmed' } }, {}).actions.map(item => item.desired), ['on']);
});

test('outcome copy: every kind produces a distinct message and only confirmed claims success', () => {
  const kinds = ['confirmed', 'sent_unconfirmed', 'offline', 'rejected', 'unknown', 'invalid', 'mismatch', 'no_network', 'busy', 'unavailable', 'failed'];
  const titles = kinds.map(kind => describeOutcome({ kind, desired: 'on', reported: 'off' }, { demo: true }).title);
  assert.equal(new Set(titles).size, kinds.length);
  for (const kind of kinds.filter(item => item !== 'confirmed')) assert.notEqual(describeOutcome({ kind, desired: 'on' }).tone, 'success', kind);
  assert.equal(describeOutcome({ kind: 'confirmed', desired: 'on' }, { demo: true }).title.startsWith('DEMO ·'), true);
  assert.equal(describeOutcome({ kind: 'offline' }, { demo: true }).title.startsWith('DEMO ·'), true);
});

test('dashboard stats: offline count only with a trusted state channel; groups by room', () => {
  const list = [{ type: 'light', power: 'on', connectivity: 'online', roomId: '1' }, { type: 'light', power: 'off', connectivity: 'offline', roomId: '1' }, { type: 'ac', power: 'on', connectivity: 'online', roomId: null }];
  // Điều hòa (ac) nay là thiết bị điều khiển được nên được tính vào số thiết bị điều khiển/đang bật.
  assert.deepEqual(deviceStats(list, { trusted: true }), { total: 3, lights: 3, on: 2, offline: 1, trusted: true });
  assert.deepEqual(deviceStats(list), { total: 3, lights: 3, on: 2, offline: null, trusted: false });
  assert.deepEqual(deviceStats([], { trusted: true }), { total: 0, lights: 0, on: 0, offline: 0, trusted: true });
  assert.deepEqual([...groupByRoom(list).keys()], ['1', '']);
  assert.equal(isLightType(' Light '), true); assert.equal(isLightType('AC'), false); assert.equal(isLightType(undefined), false);
});

test('apiClient: a PATCH that gets no response is reported as UNKNOWN outcome; a failed GET is reported as not reached', async () => {
  const cfg = { baseUrl: 'http://backend.example.test', timeoutMs: 20, contract };
  const failing = error => createApiClient({ config: cfg, getToken: () => 'token', fetchImpl: async () => { throw error; } });
  const patch = await failing(new TypeError('network')).call(null, '/devices/1/control', { method: 'PATCH', body: { status: 'ON' } }).catch(value => value);
  assert.equal(patch.code, 'NETWORK'); assert.match(patch.message, /Chưa xác định/); assert.match(patch.message, /làm mới trạng thái/);
  const hang = createApiClient({ config: cfg, getToken: () => 'token', fetchImpl: (url, init) => new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('abort'), { name: 'AbortError' })))) });
  const timeout = await hang('/devices/1/control', { method: 'PATCH', body: { status: 'ON' } }).catch(value => value);
  assert.equal(timeout.code, 'TIMEOUT'); assert.match(timeout.message, /Chưa xác định/);
  const get = await failing(new TypeError('network'))('/devices').catch(value => value);
  assert.equal(get.code, 'NETWORK'); assert.doesNotMatch(get.message, /Chưa xác định/);
  const post = await failing(new TypeError('network'))('/bookings', { method: 'POST', body: { a: 1 } }).catch(value => value);
  assert.match(post.message, /Lịch của tôi/);
});

test('NFC is out of scope: feature flag is OFF by default and no NFC adapters are required by the main flow', () => {
  assert.equal(process.env.EXPO_PUBLIC_FEATURE_NFC, undefined);
  assert.equal(config.features.nfcCheckin, false);
  assert.equal(contract.checkIn.confirmed, false); // API check-in vẫn bị chặn
});
