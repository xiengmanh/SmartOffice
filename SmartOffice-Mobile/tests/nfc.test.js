// Unit test cho NFC check-in. Không dùng NFC thật, không gọi mạng: adapter/thư viện/backend đều là bản giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseCheckinTag, uriRecord, textRecord, tagUri, SCHEME } = require('../src/nfc/tagMapping');
const { chooseNfcKind, normalizeNfcMode } = require('../src/nfc/select');
const { createDemoNfcControl } = require('../src/nfc/demoControl');
const { createMockNfcAdapter, demoRecords } = require('../src/nfc/mockNfcAdapter');
const { createNativeNfcAdapter } = require('../src/nfc/nativeNfcAdapter');
const { createCheckinFlow } = require('../src/nfc/checkinFlow');
const { NfcError } = require('../src/nfc/errors');
const { createMockAdapter } = require('../src/services/mockAdapter');
const { createRealAdapter } = require('../src/services/realAdapter');
const { AppError } = require('../src/services/apiClient');
const createCheckinService = require('../src/services/checkinService');

const goodUri = (extra = {}) => uriRecord(tagUri({ type: 'room', code: 'ROOM-301', ...extra }));
const raw = (text, prefix = 0) => ({ tnf: 1, type: [0x55], payload: [prefix, ...Array.from(text, c => c.charCodeAt(0))] });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const rejectsWith = (fn, code) => assert.throws(fn, error => error instanceof NfcError && error.code === code);

// ── Ánh xạ dữ liệu thẻ ──
test('tag mapping reads a valid URI record, a Text record and the optional token', () => {
  assert.deepEqual(parseCheckinTag([goodUri()]), { version: 1, type: 'room', code: 'ROOM-301', token: null, format: 'uri' });
  const withToken = parseCheckinTag([goodUri({ token: 'abc_DEF-1.2~3=' })]);
  assert.equal(withToken.token, 'abc_DEF-1.2~3='); assert.equal(withToken.type, 'room');
  assert.deepEqual(parseCheckinTag([textRecord(tagUri({ type: 'office', code: 'OFFICE-F3' }))]), { version: 1, type: 'office', code: 'OFFICE-F3', token: null, format: 'text' });
  // type dạng chuỗi (một số nền tảng trả 'U') và bản ghi lạ (AAR) được bỏ qua.
  const aar = { tnf: 4, type: 'android.com:pkg', payload: [1, 2, 3] };
  assert.equal(parseCheckinTag([aar, { ...goodUri(), type: 'U' }]).code, 'ROOM-301');
});
test('tag mapping rejects anything that is not a strict Smart Office check-in tag', () => {
  const bad = {
    'no records': [], 'not an array': null, 'foreign url': [raw('https://example.com/?v=1&type=room&loc=ROOM-1')], 'plain text': [textRecord('hello')],
    'no query': [raw(SCHEME)], 'empty query': [raw(`${SCHEME}?`)], 'bad version': [raw(`${SCHEME}?v=2&type=room&loc=ROOM-301`)], 'missing version': [raw(`${SCHEME}?type=room&loc=ROOM-301`)],
    'bad type': [raw(`${SCHEME}?v=1&type=desk&loc=ROOM-301`)], 'missing loc': [raw(`${SCHEME}?v=1&type=room`)], 'short code': [raw(`${SCHEME}?v=1&type=room&loc=A`)],
    'code injection': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-1%3Bdrop`)], 'code slash': [raw(`${SCHEME}?v=1&type=room&loc=../etc`)], 'code too long': [raw(`${SCHEME}?v=1&type=room&loc=${'A'.repeat(65)}`)],
    'duplicate param': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-301&loc=ROOM-302`)], 'unknown param': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-301&uid=04AABB`)],
    'bad token': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-301&sig=a b`)], 'token too long': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-301&sig=${'a'.repeat(513)}`)],
    'bad escape': [raw(`${SCHEME}?v=1&type=room&loc=%E0%A4`)], 'param without value': [raw(`${SCHEME}?v=1&type`)],
    'unsupported uri prefix': [raw(`${SCHEME}?v=1&type=room&loc=ROOM-301`, 0x05)], 'non ascii bytes': [{ tnf: 1, type: [0x55], payload: [0, 0xc3, 0xa9] }],
    'utf16 text': [{ tnf: 1, type: [0x54], payload: [0x82, 0x65, 0x6e, 0x41] }], 'empty payload': [{ tnf: 1, type: [0x55], payload: [] }], 'oversize': [{ tnf: 1, type: [0x55], payload: [0, ...new Array(1100).fill(0x41)] }],
    'too many records': new Array(5).fill(goodUri()), 'two check-in records': [goodUri(), goodUri()],
  };
  for (const [name, records] of Object.entries(bad)) assert.throws(() => parseCheckinTag(records), error => error instanceof NfcError && error.code === 'INVALID_TAG', name);
});
test('tag mapping never needs or exposes a tag UID', () => {
  const parsed = parseCheckinTag([{ ...goodUri(), id: '04a1b2c3' }]);
  assert.equal(JSON.stringify(parsed).includes('04a1b2c3'), false); assert.deepEqual(Object.keys(parsed).sort(), ['code', 'format', 'token', 'type', 'version']);
});

// ── Chọn adapter, điều khiển DEMO ──
test('adapter selection never feeds a fake tag to a real Backend', () => {
  assert.equal(chooseNfcKind({ nfcMode: 'auto', appMode: 'demo', nativeAvailable: false }), 'mock'); // Expo Go demo
  assert.equal(chooseNfcKind({ nfcMode: 'auto', appMode: 'demo', nativeAvailable: true }), 'native'); // Dev build demo: thẻ thật
  assert.equal(chooseNfcKind({ nfcMode: 'auto', appMode: 'real', nativeAvailable: false }), 'native');
  assert.equal(chooseNfcKind({ nfcMode: 'mock', appMode: 'real', nativeAvailable: false }), 'native');
  assert.equal(chooseNfcKind({ nfcMode: 'mock', appMode: 'demo', nativeAvailable: true }), 'mock');
  assert.equal(chooseNfcKind({ nfcMode: 'native', appMode: 'demo', nativeAvailable: false }), 'native');
  assert.equal(normalizeNfcMode('nonsense'), 'auto'); assert.equal(normalizeNfcMode(undefined), 'auto'); assert.equal(chooseNfcKind({}), 'mock');
});
test('demo control validates values, notifies and resets', () => {
  const control = createDemoNfcControl(); let calls = 0; const off = control.subscribe(() => calls++);
  control.set({ tag: 'office' }); assert.equal(control.get().tag, 'office'); assert.equal(calls, 1);
  assert.throws(() => control.set({ device: 'weird' })); assert.throws(() => control.set({ server: 'x' })); assert.equal(control.get().tag, 'office');
  control.reset(); assert.deepEqual({ ...control.get() }, { device: 'ready', tag: 'room-aurora', server: 'success' }); off(); control.set({ tag: 'none' }); assert.equal(calls, 2);
});

// ── Mock NFC adapter ──
test('mock NFC adapter is labelled demo and produces records that pass the real parser', async () => {
  const control = createDemoNfcControl(); const adapter = createMockNfcAdapter({ control, latencyMs: 0 });
  assert.equal(adapter.kind, 'mock'); assert.deepEqual(await adapter.getStatus(), { state: 'ready' });
  for (const [tag, code, type] of [['room-aurora', 'ROOM-301', 'room'], ['room-nexus', 'ROOM-202', 'room'], ['office', 'OFFICE-F3', 'office'], ['unknown-location', 'ROOM-999', 'room']]) {
    control.set({ tag }); const read = await adapter.scan({});
    assert.equal(read.source, 'demo'); assert.deepEqual([parseCheckinTag(read.records).type, parseCheckinTag(read.records).code], [type, code]);
  }
  control.set({ tag: 'invalid' }); rejectsWith(() => parseCheckinTag((demoRecords('invalid'))), 'INVALID_TAG');
});
test('mock NFC adapter simulates device states, cancellation, timeout and enabling NFC', async () => {
  const control = createDemoNfcControl(); const adapter = createMockNfcAdapter({ control, latencyMs: 20, demoTimeoutMs: 30 });
  control.set({ device: 'unsupported' }); assert.equal((await adapter.getStatus()).state, 'unsupported'); await assert.rejects(adapter.scan({}), { code: 'UNSUPPORTED' });
  control.set({ device: 'disabled' }); assert.equal((await adapter.getStatus()).state, 'disabled'); await assert.rejects(adapter.scan({}), { code: 'DISABLED' });
  assert.equal(await adapter.openSettings(), true); assert.equal((await adapter.getStatus()).state, 'ready');
  const pending = adapter.scan({}); adapter.cancel(); await assert.rejects(pending, { code: 'CANCELLED' });
  control.set({ tag: 'none' }); await assert.rejects(adapter.scan({}), { code: 'TIMEOUT' });
});

// ── Native adapter với thư viện giả ──
function fakeLib(overrides = {}) {
  const calls = [];
  const manager = {
    start: async () => { calls.push('start'); }, isSupported: async () => true, isEnabled: async () => true, goToNfcSetting: async () => { calls.push('settings'); return true; },
    requestTechnology: async tech => { calls.push(`request:${tech}`); },
    getTag: async () => ({ id: '04deadbeef', ndefMessage: [{ ...goodUri(), id: 'aa' }] }),
    cancelTechnologyRequest: async () => { calls.push('cancelTech'); }, ...overrides,
  };
  return { calls, lib: { default: manager, NfcTech: { Ndef: 'Ndef' } } };
}
test('native adapter loads the library lazily and reports unavailable when the module is missing (Expo Go)', async () => {
  let loads = 0;
  const adapter = createNativeNfcAdapter({ load: () => { loads++; throw new Error('The NfcManager native module is unavailable'); } });
  assert.equal(loads, 0); assert.equal(adapter.kind, 'native');
  const status = await adapter.getStatus(); assert.equal(status.state, 'unavailable'); assert.match(status.reason, /Development Build/);
  await assert.rejects(adapter.scan({}), { code: 'UNAVAILABLE' }); assert.equal(await adapter.openSettings(), false); adapter.cancel();
  const ios = createNativeNfcAdapter({ load: () => fakeLib().lib, platform: 'ios' }); assert.equal((await ios.getStatus()).state, 'unavailable');
});
test('native adapter maps device states and failures to unsupported/disabled/unavailable', async () => {
  assert.equal((await createNativeNfcAdapter({ load: () => fakeLib({ isSupported: async () => false }).lib }).getStatus()).state, 'unsupported');
  assert.equal((await createNativeNfcAdapter({ load: () => fakeLib({ isEnabled: async () => false }).lib }).getStatus()).state, 'disabled');
  assert.equal((await createNativeNfcAdapter({ load: () => fakeLib().lib }).getStatus()).state, 'ready');
  const failing = await createNativeNfcAdapter({ load: () => fakeLib({ start: async () => { throw new Error('boom'); } }).lib }).getStatus();
  assert.equal(failing.state, 'unavailable'); assert.match(failing.reason, /boom/);
});
test('native adapter reads NDEF only, starts once, always closes the session and never returns the tag id', async () => {
  const { calls, lib } = fakeLib(); const adapter = createNativeNfcAdapter({ load: () => lib });
  await adapter.getStatus(); const read = await adapter.scan({}); await adapter.scan({});
  assert.equal(calls.filter(call => call === 'start').length, 1); assert.equal(calls.filter(call => call === 'request:Ndef').length, 2);
  assert.equal(calls.filter(call => call === 'cancelTech').length, 2);
  assert.equal(read.source, 'native'); assert.equal(parseCheckinTag(read.records).code, 'ROOM-301');
  assert.equal(JSON.stringify(read).includes('04deadbeef'), false); assert.deepEqual(Object.keys(read.records[0]).sort(), ['payload', 'tnf', 'type']);
  assert.equal(await adapter.openSettings(), true);
});
test('native adapter turns read failures into READ_FAILED, empty tags into no records and cancel into CANCELLED', async () => {
  const failing = createNativeNfcAdapter({ load: () => fakeLib({ requestTechnology: async () => { throw new Error('Ndef not supported by tag'); } }).lib });
  await assert.rejects(failing.scan({}), { code: 'READ_FAILED' });
  const blank = createNativeNfcAdapter({ load: () => fakeLib({ getTag: async () => ({ id: 'x' }) }).lib });
  assert.deepEqual((await blank.scan({})).records, []);
  let release; const { lib } = fakeLib({ requestTechnology: () => new Promise((_, reject) => { release = reject; }) });
  const adapter = createNativeNfcAdapter({ load: () => lib }); const pending = adapter.scan({}); await wait(5);
  adapter.cancel(); release(new Error('cancelled')); await assert.rejects(pending, { code: 'CANCELLED' });
});

// ── Mock Backend (DEMO) ──
test('mock backend resolves locations, is idempotent per requestId and simulates server outcomes', async () => {
  const control = createDemoNfcControl(); const backend = createMockAdapter({ latency: 0, nfcControl: control });
  assert.equal((await backend.resolveLocation({ type: 'room', code: 'ROOM-301' })).name, 'Aurora');
  assert.equal((await backend.resolveLocation({ type: 'office', code: 'OFFICE-F3' })).type, 'office');
  await assert.rejects(backend.resolveLocation({ type: 'room', code: 'ROOM-999' }), { status: 404 });
  await assert.rejects(backend.resolveLocation({ type: 'office', code: 'ROOM-301' }), { status: 404 });
  const input = { requestId: 'r-1', type: 'room', code: 'ROOM-301', token: null, scannedAt: '2026-11-23T03:00:00.000Z' };
  const first = await backend.checkIn(input); const again = await backend.checkIn(input);
  assert.equal(first.status, 'checked_in'); assert.equal(first.locationName, 'Aurora'); assert.deepEqual(again, first);
  const other = await backend.checkIn({ ...input, requestId: 'r-2' }); assert.notEqual(other.id, first.id);
  control.set({ server: 'rejected' }); await assert.rejects(backend.checkIn({ ...input, requestId: 'r-3' }), { status: 403 });
  control.set({ server: 'error' }); await assert.rejects(backend.checkIn({ ...input, requestId: 'r-4' }), { status: 503 });
  control.set({ server: 'success' }); await assert.rejects(backend.checkIn({ ...input, requestId: 'r-5', code: 'ROOM-999' }), { status: 404 });
  backend.reset(); const afterReset = await backend.checkIn(input); assert.notEqual(afterReset.id, first.id);
});
test('mock backend applies the shared offline/unauthorized scenarios to check-in', async () => {
  let scenario = 'offline'; const backend = createMockAdapter({ latency: 0, getScenario: () => scenario });
  await assert.rejects(backend.resolveLocation({ type: 'room', code: 'ROOM-301' }), { code: 'NETWORK' });
  scenario = 'unauthorized'; await assert.rejects(backend.checkIn({ requestId: 'x', type: 'room', code: 'ROOM-301' }), { status: 401 });
});

// ── Real adapter (DỰ THẢO, bị chặn tới khi Backend xác nhận) ──
const realContract = checkIn => ({ paths: {}, checkIn });
test('real adapter refuses to call check-in endpoints until the contract is confirmed', async () => {
  let calls = 0; const request = async () => { calls++; return {}; };
  for (const checkIn of [undefined, { confirmed: false, paths: { resolve: '/r', submit: '/s' } }, { confirmed: true, paths: { resolve: '', submit: '/s' } }, { confirmed: true, paths: { resolve: '//evil.test/r', submit: '/s' } }]) {
    const adapter = createRealAdapter(request, realContract(checkIn));
    await assert.rejects(adapter.resolveLocation({ type: 'room', code: 'ROOM-301' }), { code: 'CONFIG' });
    await assert.rejects(adapter.checkIn({ requestId: 'r', type: 'room', code: 'ROOM-301', scannedAt: 'x' }), { code: 'CONFIG' });
  }
  assert.equal(calls, 0);
});
test('real adapter sends minimal check-in payloads and validates responses strictly', async () => {
  const sent = []; const contract = realContract({ confirmed: true, paths: { resolve: '/fixture-resolve', submit: '/fixture-submit' } });
  const responses = { '/fixture-resolve': { location: { id: 'L1', type: 'room', name: 'Aurora' } }, '/fixture-submit': { id: 'C1', status: 'checked_in' } };
  const adapter = createRealAdapter(async (path, options) => { sent.push({ path, ...options }); return responses[path]; }, contract);
  assert.equal((await adapter.resolveLocation({ type: 'room', code: 'ROOM-301', token: null })).name, 'Aurora');
  assert.deepEqual(sent[0], { path: '/fixture-resolve', method: 'POST', body: { type: 'room', code: 'ROOM-301' } });
  assert.equal((await adapter.checkIn({ requestId: 'r-1', type: 'room', code: 'ROOM-301', token: 'tok', scannedAt: '2026-11-23T03:00:00.000Z' })).id, 'C1');
  assert.deepEqual(sent[1].body, { requestId: 'r-1', type: 'room', code: 'ROOM-301', token: 'tok', scannedAt: '2026-11-23T03:00:00.000Z', method: 'nfc' });
  assert.equal(JSON.stringify(sent).includes('uid'), false);
  responses['/fixture-submit'] = { id: 'C2', status: 'pending' }; await assert.rejects(adapter.checkIn({ requestId: 'r-2', type: 'room', code: 'ROOM-301', scannedAt: 'x' }), { code: 'SCHEMA' });
  responses['/fixture-submit'] = {}; await assert.rejects(adapter.checkIn({ requestId: 'r-3', type: 'room', code: 'ROOM-301', scannedAt: 'x' }), { code: 'SCHEMA' });
  responses['/fixture-resolve'] = { location: { id: 'L1', type: 'desk', name: 'x' } }; await assert.rejects(adapter.resolveLocation({ type: 'room', code: 'ROOM-301' }), { code: 'SCHEMA' });
  responses['/fixture-resolve'] = {}; await assert.rejects(adapter.resolveLocation({ type: 'room', code: 'ROOM-301' }), { code: 'SCHEMA' });
});
test('real adapter replaces booking-specific HTTP messages with check-in wording', async () => {
  const contract = realContract({ confirmed: true, paths: { resolve: '/a', submit: '/b' } });
  for (const [status, text] of [[403, /chưa được phép/], [404, /không thuộc hệ thống/], [409, /đã check-in/], [422, /không hợp lệ hoặc đã hết hạn/]]) {
    const adapter = createRealAdapter(async () => { throw new AppError('X', 'Phòng đã có lịch trùng khoảng thời gian.', status); }, contract);
    await assert.rejects(adapter.checkIn({ requestId: 'r', type: 'room', code: 'ROOM-301', scannedAt: 'x' }), error => error.status === status && text.test(error.message) && !/lịch trùng/.test(error.message));
  }
  const network = createRealAdapter(async () => { throw new AppError('NETWORK', 'offline', 0); }, contract);
  await assert.rejects(network.checkIn({ requestId: 'r', type: 'room', code: 'ROOM-301', scannedAt: 'x' }), { code: 'NETWORK', message: 'offline' });
});

// ── Máy trạng thái check-in ──
function harness(options = {}) {
  const control = createDemoNfcControl(); const log = { submits: [], resolves: [], unauthorized: 0, cancels: 0 };
  const nfc = options.nfc || createMockNfcAdapter({ control, latencyMs: 5, demoTimeoutMs: 10000 });
  const realCancel = nfc.cancel.bind(nfc); nfc.cancel = () => { log.cancels++; realCancel(); };
  const backend = createMockAdapter({ latency: 0, nfcControl: control, getScenario: options.getScenario });
  const checkin = createCheckinService(backend);
  const service = {
    resolve: input => { log.resolves.push(input); return options.resolve ? options.resolve(input) : checkin.resolve(input); },
    submit: input => { log.submits.push(input); return options.submit ? options.submit(input) : checkin.submit(input); },
  };
  let online = true; let ids = 0;
  const flow = createCheckinFlow({ nfc, checkin: service, isOnline: () => online, onUnauthorized: () => { log.unauthorized++; }, scanTimeoutMs: options.timeoutMs || 5000, newId: () => `req-${++ids}`, now: () => new Date('2026-11-23T03:00:00Z') });
  const seen = []; flow.subscribe(() => { const status = flow.getState().status; if (seen.at(-1) !== status) seen.push(status); });
  const until = async (status, ms = 1000) => { const end = Date.now() + ms; while (flow.getState().status !== status) { if (Date.now() > end) throw new Error(`Chờ ${status} nhưng đang ${flow.getState().status} (đã qua: ${seen.join('>')})`); await wait(2); } };
  return { flow, control, log, seen, until, setOnline: value => { online = value; }, nfc };
}
test('flow: happy path from device check to check-in success with a single request', async () => {
  const { flow, seen, until, log } = harness();
  await flow.checkDevice(); assert.equal(flow.getState().status, 'ready');
  await flow.startScan(); await until('read');
  const read = flow.getState(); assert.equal(read.location.name, 'Aurora'); assert.equal(read.source, 'demo'); assert.equal(read.requestId, 'req-1'); assert.equal(read.tag.code, 'ROOM-301');
  await flow.confirm(); assert.equal(flow.getState().status, 'success'); assert.equal(flow.getState().result.locationName, 'Aurora');
  assert.deepEqual(seen, ['checking', 'ready', 'scanning', 'resolving', 'read', 'submitting', 'success']);
  assert.deepEqual(log.submits, [{ requestId: 'req-1', type: 'room', code: 'ROOM-301', token: parseCheckinTag(demoRecords('room-aurora')).token, scannedAt: '2026-11-23T03:00:00.000Z' }]);
  await flow.confirm(); assert.equal(log.submits.length, 1); // đã thành công: không gửi lại
});
test('flow: double tap and concurrent confirm send exactly one request', async () => {
  const slow = () => new Promise(resolve => setTimeout(() => resolve({ id: 'c', status: 'checked_in', locationName: 'Aurora', checkedInAt: 'x' }), 40));
  const { flow, until, log } = harness({ submit: slow });
  await flow.checkDevice(); await flow.startScan(); await until('read');
  const taps = [flow.confirm(), flow.confirm(), flow.confirm()];
  assert.equal(flow.getState().status, 'submitting'); await Promise.all(taps);
  assert.equal(log.submits.length, 1); assert.equal(flow.getState().status, 'success');
});
test('flow: user cancel stops scanning and a late tag result is ignored', async () => {
  const { flow, until, log } = harness(); await flow.checkDevice(); const scan = flow.startScan(); assert.equal(flow.getState().status, 'scanning');
  flow.cancel(); assert.equal(flow.getState().status, 'cancelled'); assert.equal(log.cancels, 1); await scan; await wait(30);
  assert.equal(flow.getState().status, 'cancelled'); assert.equal(log.resolves.length, 0);
  await flow.startScan(); await until('read'); assert.equal(flow.getState().requestId, 'req-1');
  flow.cancel(); assert.equal(flow.getState().status, 'read'); // chỉ hủy được khi đang quét/nhận diện
});
test('flow: scan timeout cancels the adapter and a later tag cannot resurrect the session', async () => {
  const { flow, log, nfc } = harness({ timeoutMs: 40, nfc: { kind: 'mock', getStatus: async () => ({ state: 'ready' }), scan: () => new Promise(resolve => setTimeout(() => resolve({ source: 'demo', records: demoRecords('room-aurora') }), 120)), cancel: () => {} } });
  void nfc; await flow.checkDevice(); const scan = flow.startScan(); await wait(70);
  assert.equal(flow.getState().status, 'timeout'); assert.equal(flow.getState().errorCode, 'TIMEOUT'); assert.equal(log.cancels, 1);
  await scan; await wait(100); assert.equal(flow.getState().status, 'timeout'); assert.equal(log.resolves.length, 0);
});
test('flow: adapter timeout, invalid tag, unknown location and read errors land in the right states', async () => {
  let h = harness(); h.control.set({ tag: 'none' }); h.nfc.scan = () => Promise.reject(new NfcError('TIMEOUT', 'hết giờ')); await h.flow.checkDevice(); await h.flow.startScan(); assert.equal(h.flow.getState().status, 'timeout');
  h = harness(); h.control.set({ tag: 'invalid' }); await h.flow.checkDevice(); await h.flow.startScan(); assert.equal(h.flow.getState().status, 'invalid'); assert.match(h.flow.getState().error, /không phải thẻ check-in/); assert.equal(h.log.resolves.length, 0);
  h = harness(); h.control.set({ tag: 'unknown-location' }); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('rejected'); assert.equal(h.flow.getState().errorCode, 'NOT_FOUND');
  h = harness({ nfc: { kind: 'native', getStatus: async () => ({ state: 'ready' }), scan: async () => { throw new NfcError('READ_FAILED', 'Không đọc được thẻ.'); }, cancel: () => {} } });
  await h.flow.checkDevice(); await h.flow.startScan(); assert.equal(h.flow.getState().status, 'failed'); assert.equal(h.flow.getState().errorCode, 'READ_FAILED');
  h = harness({ nfc: { kind: 'native', getStatus: async () => ({ state: 'ready' }), scan: async () => ({ source: 'native', records: [] }), cancel: () => {} } });
  await h.flow.checkDevice(); await h.flow.startScan(); assert.equal(h.flow.getState().status, 'invalid'); assert.equal(h.flow.getState().source, 'native');
});
test('flow: device states block scanning and recover after NFC is enabled', async () => {
  const { flow, control, log } = harness(); control.set({ device: 'unsupported' }); await flow.checkDevice(); assert.equal(flow.getState().status, 'unsupported'); await flow.startScan(); assert.equal(flow.getState().status, 'unsupported');
  control.set({ device: 'disabled' }); await flow.checkDevice(); assert.equal(flow.getState().status, 'disabled'); await flow.startScan(); assert.equal(flow.getState().status, 'disabled');
  control.set({ device: 'ready' }); await flow.checkDevice(); assert.equal(flow.getState().status, 'ready'); assert.equal(log.resolves.length, 0);
  const unavailable = harness({ nfc: createNativeNfcAdapter({ load: () => { throw new Error('missing'); } }) }); await unavailable.flow.checkDevice();
  assert.equal(unavailable.flow.getState().status, 'unavailable'); assert.match(unavailable.flow.getState().reason, /Development Build/);
  const crashing = harness({ nfc: { kind: 'native', getStatus: async () => { throw new Error('crash'); }, scan: async () => ({}), cancel: () => {} } }); await crashing.flow.checkDevice(); assert.equal(crashing.flow.getState().status, 'unavailable');
});
test('flow: scan cannot be started twice and idle/busy states ignore startScan', async () => {
  const { flow, until, log } = harness(); await flow.startScan(); assert.equal(flow.getState().status, 'idle');
  await flow.checkDevice(); const scan = flow.startScan(); await flow.startScan(); await scan; await until('read'); assert.equal(log.resolves.length, 1);
});
test('flow: server refusal (403) is a final rejection and the same request is not re-sent', async () => {
  const { flow, control, until, log } = harness(); await flow.checkDevice(); await flow.startScan(); await until('read'); control.set({ server: 'rejected' });
  await flow.confirm(); assert.equal(flow.getState().status, 'rejected'); assert.match(flow.getState().error, /chưa có lịch họp/); await flow.confirm(); assert.equal(log.submits.length, 1);
  control.set({ server: 'success' }); await flow.startScan(); await until('read'); assert.equal(flow.getState().requestId, 'req-2'); await flow.confirm(); assert.equal(flow.getState().status, 'success'); assert.equal(log.submits.length, 2);
});
test('flow: uncertain outcomes (network, timeout, 5xx, bad schema) lock re-submission instead of retrying', async () => {
  for (const error of [new AppError('NETWORK', 'x'), new AppError('TIMEOUT', 'x'), new AppError('SCHEMA', 'x'), new AppError('HTTP_ERROR', 'x', 503)]) {
    const { flow, until, log } = harness({ submit: () => Promise.reject(error) }); await flow.checkDevice(); await flow.startScan(); await until('read');
    await flow.confirm(); assert.equal(flow.getState().status, 'uncertain', error.code); assert.match(flow.getState().error, /không tự gửi lại/);
    await flow.confirm(); await flow.confirm(); assert.equal(log.submits.length, 1);
  }
});
test('flow: 401 expires the session, other errors are plain failures', async () => {
  let h = harness({ submit: () => Promise.reject(new AppError('UNAUTHORIZED', 'hết phiên', 401)) }); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('read'); await h.flow.confirm();
  assert.equal(h.flow.getState().status, 'failed'); assert.equal(h.log.unauthorized, 1);
  h = harness({ submit: () => Promise.reject(new AppError('CONFIG', 'API check-in NFC chưa được Backend xác nhận.')) }); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('read'); await h.flow.confirm();
  assert.equal(h.flow.getState().status, 'failed'); assert.match(h.flow.getState().error, /chưa được Backend xác nhận/); assert.equal(h.log.unauthorized, 0);
  h = harness({ resolve: () => Promise.reject(new AppError('NETWORK', 'Không kết nối được dịch vụ.')) }); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('failed'); assert.equal(h.flow.getState().errorCode, 'NETWORK'); // đọc: có thể thử lại, không phải "uncertain"
});
test('flow: offline blocks resolve and submit without losing the scanned tag', async () => {
  let h = harness(); h.setOnline(false); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('failed'); assert.equal(h.flow.getState().errorCode, 'OFFLINE'); assert.equal(h.log.resolves.length, 0);
  h = harness(); await h.flow.checkDevice(); await h.flow.startScan(); await h.until('read'); h.setOnline(false); await h.flow.confirm();
  assert.equal(h.flow.getState().status, 'read'); assert.equal(h.flow.getState().errorCode, 'OFFLINE'); assert.equal(h.log.submits.length, 0);
  h.setOnline(true); await h.flow.confirm(); assert.equal(h.flow.getState().status, 'success'); assert.equal(h.log.submits.length, 1); assert.equal(h.flow.getState().error, null);
});
test('flow: dispose cancels a pending scan, silences listeners and ignores late results', async () => {
  const { flow, log } = harness(); await flow.checkDevice(); let notified = 0; flow.subscribe(() => notified++);
  const scan = flow.startScan(); const before = notified; flow.dispose(); assert.equal(log.cancels, 1); await scan; await wait(30);
  assert.equal(notified, before); assert.equal(flow.getState().status, 'scanning'); assert.equal(log.resolves.length, 0);
  const other = harness(); await other.flow.checkDevice(); await other.flow.startScan(); await other.until('read'); other.flow.dispose(); await other.flow.confirm(); await other.flow.startScan();
  assert.equal(other.log.submits.length, 0); assert.equal(other.flow.getState().status, 'read');
});
test('flow: rescan after success or read generates a fresh requestId; each scan is bound to its own tag', async () => {
  const { flow, control, until, log } = harness(); await flow.checkDevice(); await flow.startScan(); await until('read'); await flow.confirm();
  control.set({ tag: 'office' }); await flow.startScan(); await until('read'); assert.equal(flow.getState().tag.code, 'OFFICE-F3'); assert.equal(flow.getState().requestId, 'req-2'); assert.equal(flow.getState().result, null);
  control.set({ tag: 'room-nexus' }); await flow.startScan(); await until('read'); assert.equal(flow.getState().requestId, 'req-3'); await flow.confirm();
  assert.deepEqual(log.submits.map(item => [item.requestId, item.code]), [['req-1', 'ROOM-301'], ['req-3', 'ROOM-202']]);
});
