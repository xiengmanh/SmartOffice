const test = require('node:test');
const assert = require('node:assert/strict');
const { validateLogin, parseOfficeDateTime, validateBooking } = require('../src/utils/validation');
const { createMockAdapter } = require('../src/services/mockAdapter');
const { createApiClient, verifyConfig } = require('../src/services/apiClient');
const { createRealAdapter } = require('../src/services/realAdapter');
const { makeStore, signedIn, signedOut, scenarioChanged, bookingCreated } = require('../src/store');
const config = { baseUrl: 'https://api.example.test', timeoutMs: 30, contract: { confirmed: true, version: 'test-only', paths: { login: '/fixture-login', profile: '/fixture-me', rooms: '/fixture-rooms', roomDetail: '/fixture-rooms/:id', bookings: '/fixture-mine', createBooking: '/fixture-book' } } };
// Đồng hồ cố định: 2026-11-23 10:00 giờ văn phòng (03:00Z), kết quả không phụ thuộc ngày chạy test.
const NOW = new Date('2026-11-23T03:00:00Z');
const form = { roomId: 'demo-aurora', title: 'Mobile review', date: '2026-12-01', startTime: '09:00', endTime: '10:00', attendeeCount: '3' };
test('login validates email and required password', () => {
  assert.ok(validateLogin('invalid', 'x')); assert.ok(validateLogin('demo@example.com', ''));
  assert.equal(validateLogin('demo@example.com', 'demo-input'), null);
});
test('strict calendar validation rejects rollover, invalid time and allows leap day', () => {
  for (const [date, time] of [['2026-02-29', '09:00'], ['2026-04-31', '09:00'], ['2026-12-01', '24:00'], ['2026-12-01', '12:60'], ['2026-1-01', '09:00']]) assert.equal(parseOfficeDateTime(date, time), null);
  assert.equal(parseOfficeDateTime('2028-02-29', '09:30'), '2028-02-29T09:30:00+07:00');
});
test('booking validates title, chronology, integer count and capacity', () => {
  for (const delta of [{ title: ' ' }, { endTime: '09:00' }, { endTime: '08:00' }, { attendeeCount: '0' }, { attendeeCount: '1.5' }, { attendeeCount: '9' }, { date: '2026-02-30' }]) assert.ok(validateBooking({ ...form, ...delta }, 8, NOW).error);
  assert.equal(validateBooking(form, 8, NOW).data.startAt, '2026-12-01T09:00:00+07:00');
});
test('mock adapter creates booking, detects overlap, accepts adjacent time', async () => {
  const adapter = createMockAdapter({ latency: 0 }); adapter.reset();
  // Ngày xa trong tương lai: lịch mẫu DEMO tính theo ngày chạy nên không được trùng ngày cố định của test.
  const data = { ...validateBooking(form, 8, NOW).data, startAt: '2031-12-01T09:00:00+07:00', endAt: '2031-12-01T10:00:00+07:00' };
  const result = await adapter.createBooking(data); assert.equal(result.status, 'confirmed');
  await assert.rejects(adapter.createBooking(data), { status: 409 });
  await adapter.createBooking({ ...data, startAt: data.endAt, endAt: '2031-12-01T11:00:00+07:00' });
  assert.equal((await adapter.bookings()).length, 2);
});
test('mock empty/error/offline/expired/conflict/timeout scenarios are explicit', async () => {
  let scenario = 'empty'; const adapter = createMockAdapter({ getScenario: () => scenario, latency: 0 });
  assert.deepEqual(await adapter.rooms(), []);
  for (const [name, code] of [['error', 'HTTP_ERROR'], ['offline', 'NETWORK'], ['unauthorized', 'UNAUTHORIZED'], ['conflict', 'BOOKING_CONFLICT'], ['timeout', 'TIMEOUT']]) {
    scenario = name; await assert.rejects(adapter.createBooking(validateBooking(form, 8, NOW).data), { code });
  }
});
test('Redux session and shared state reset on logout without storing token', () => {
  const store = makeStore(); store.dispatch(signedIn({ id: 'demo', fullName: 'Người dùng Demo' }));
  store.dispatch(scenarioChanged('error')); store.dispatch(bookingCreated());
  assert.equal(store.getState().auth.status, 'authenticated'); assert.equal(store.getState().app.bookingVersion, 1);
  store.dispatch(signedOut()); assert.equal(store.getState().auth.user, null); assert.equal(store.getState().app.scenario, 'normal');
  assert.equal(JSON.stringify(store.getState()).includes('accessToken'), false);
});
test('real mode stays blocked before contract is confirmed', () => {
  assert.throws(() => verifyConfig({ ...config, contract: { ...config.contract, confirmed: false } }), { code: 'CONFIG' });
  assert.throws(() => verifyConfig({ ...config, baseUrl: '' }), { code: 'CONFIG' });
});
test('apiClient injects Bearer only for authenticated calls, parses JSON', async () => {
  const requests = [];
  const request = createApiClient({ config, getToken: () => 'test-only-token', fetchImpl: async (url, options) => { requests.push({ url, options }); return new Response('{"ok":true}', { status: 200 }); } });
  assert.deepEqual(await request('/fixture'), { ok: true });
  await request('/fixture-login', { method: 'POST', body: { email: 'a@b.test' }, auth: false });
  assert.equal(requests[0].options.headers.Authorization, 'Bearer test-only-token');
  assert.equal(requests[1].options.headers.Authorization, undefined);
});
test('401 expires authenticated session but login failure does not expire it', async () => {
  let expired = 0;
  const request = createApiClient({ config, onUnauthorized: () => expired++, fetchImpl: async () => new Response('{}', { status: 401 }) });
  await assert.rejects(request('/fixture'), { status: 401 });
  await assert.rejects(request('/fixture-login', { auth: false }), { status: 401 });
  assert.equal(expired, 1);
});
test('HTTP forbidden/not-found/conflict/validation/server errors are mapped', async () => {
  for (const status of [403, 404, 409, 422, 503]) {
    const request = createApiClient({ config, fetchImpl: async () => new Response('{}', { status }) });
    await assert.rejects(request('/fixture'), { status });
  }
});
test('network, timeout and invalid JSON remain distinguishable; POST is never retried', async () => {
  let calls = 0;
  const request = createApiClient({ config, fetchImpl: async () => { calls++; throw new TypeError('offline'); } });
  await assert.rejects(request('/fixture', { method: 'POST', body: {} }), { code: 'NETWORK' }); assert.equal(calls, 1);
  const timeout = createApiClient({ config, fetchImpl: (_, { signal }) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))) });
  await assert.rejects(timeout('/fixture'), { code: 'TIMEOUT' });
  const invalid = createApiClient({ config, fetchImpl: async () => new Response('not-json') });
  await assert.rejects(invalid('/fixture'), { code: 'SCHEMA' });
});
test('realAdapter rejects missing models instead of returning fake success', async () => {
  const adapter = createRealAdapter(async () => ({}), config.contract);
  await assert.rejects(adapter.rooms(), { code: 'SCHEMA' });
  await assert.rejects(adapter.login({}), { code: 'SCHEMA' });
  await assert.rejects(adapter.createBooking({}), { code: 'VALIDATION' });
});
test('UI formatters use office time (UTC+07) and stay within the day', () => {
  const { addMinutes, durationLabel, dayLabel, clock, shortDate, greeting } = require('../src/utils/format');
  assert.equal(addMinutes('09:00', 90), '10:30'); assert.equal(addMinutes('23:30', 60), null); assert.equal(addMinutes('9:00', 30), null);
  assert.equal(durationLabel('2026-12-01T09:00:00+07:00', '2026-12-01T10:30:00+07:00'), '1 giờ 30 phút');
  assert.equal(durationLabel('2026-12-01T10:00:00+07:00', '2026-12-01T09:00:00+07:00'), null);
  assert.equal(dayLabel('2026-12-01T00:30:00+07:00'), 'Thứ Ba, 01/12/2026');
  assert.equal(clock('2026-11-30T17:15:00Z'), '00:15'); assert.equal(shortDate('2026-11-30T17:15:00Z'), 'T3 01/12');
  assert.equal(greeting(new Date('2026-11-23T01:00:00Z')), 'Chào buổi sáng'); assert.equal(dayLabel('not-a-date'), 'Chưa có ngày');
});

// ── Validation thời gian đặt phòng với đồng hồ cố định ──
const fieldsOf = (delta, now = NOW) => validateBooking({ ...form, ...delta }, 8, now);
test('booking rejects a past date with the error on the date field, without a start-time duplicate', () => {
  for (const date of ['2026-11-22', '2026-01-01', '2020-02-29']) {
    const result = fieldsOf({ date });
    assert.equal(result.field, 'date'); assert.deepEqual(Object.keys(result.errors), ['date']);
    assert.match(result.errors.date, /đã qua/);
  }
});
test('booking rejects a past start time today but accepts later today and any future day', () => {
  const past = fieldsOf({ date: '2026-11-23', startTime: '09:59', endTime: '11:00' });
  assert.equal(past.field, 'startTime'); assert.match(past.errors.startTime, /đã qua/); assert.equal(past.data, undefined);
  assert.ok(fieldsOf({ date: '2026-11-23', startTime: '00:00', endTime: '00:30' }).errors.startTime);
  assert.equal(fieldsOf({ date: '2026-11-23', startTime: '10:01', endTime: '11:00' }).data.startAt, '2026-11-23T10:01:00+07:00');
  assert.ok(fieldsOf({ date: '2026-11-24', startTime: '00:00', endTime: '00:30' }).data);
});
test('booking compares by minute: starting in the current minute is allowed, one minute earlier is not', () => {
  const now = new Date('2026-11-23T03:00:45Z'); // 10:00:45 +07
  assert.ok(fieldsOf({ startTime: '10:00', endTime: '11:00', date: '2026-11-23' }, now).data);
  assert.ok(fieldsOf({ startTime: '09:59', endTime: '11:00', date: '2026-11-23' }, now).errors.startTime);
});
test('booking requires end after start on its own field and independently of the date', () => {
  for (const endTime of ['09:00', '08:59', '00:00']) {
    const result = fieldsOf({ date: '2026-12-01', startTime: '09:00', endTime });
    assert.equal(result.field, 'endTime'); assert.equal(result.errors.endTime, 'Giờ kết thúc phải sau giờ bắt đầu.');
  }
  assert.ok(fieldsOf({ date: '2026-12-01', startTime: '09:00', endTime: '09:01' }).data);
  assert.equal(fieldsOf({ startTime: '24:00' }).errors.startTime, 'Giờ bắt đầu phải đúng định dạng HH:mm.');
  assert.equal(fieldsOf({ endTime: '9:5' }).errors.endTime, 'Giờ kết thúc phải đúng định dạng HH:mm.');
});
test('booking handles Vietnam midnight: 23:59 still today, 00:00 next day makes the date past', () => {
  const late = new Date('2026-11-23T16:59:00Z'); // 23:59 +07
  assert.ok(fieldsOf({ date: '2026-11-23', startTime: '23:59', endTime: '23:59' }, late).errors.endTime);
  assert.equal(fieldsOf({ date: '2026-11-23', startTime: '23:00', endTime: '23:59' }, late).errors.startTime, 'Giờ bắt đầu đã qua. Chọn giờ từ bây giờ trở đi.');
  assert.ok(fieldsOf({ date: '2026-11-24', startTime: '00:00', endTime: '01:00' }, late).data);
  const midnight = new Date('2026-11-23T17:00:00Z'); // 00:00 ngày 24 +07 (vẫn là 23/11 theo UTC)
  assert.equal(fieldsOf({ date: '2026-11-23', startTime: '23:00', endTime: '23:30' }, midnight).field, 'date');
  assert.ok(fieldsOf({ date: '2026-11-24', startTime: '00:00', endTime: '01:00' }, midnight).data);
});
test('booking reports one error per field in form order and never returns data when invalid', () => {
  const result = validateBooking({ ...form, title: ' ', date: '2026-11-01', endTime: '08:00', attendeeCount: '99' }, 8, NOW);
  assert.deepEqual(Object.keys(result.errors), ['title', 'date', 'endTime', 'attendeeCount']);
  assert.equal(result.field, 'title'); assert.equal(result.error, 'Nhập tên cuộc họp.'); assert.equal(result.data, undefined);
  assert.equal(validateBooking({ ...form, date: '2026-02-30' }, 8, NOW).errors.date, 'Ngày phải đúng định dạng YYYY-MM-DD và là ngày có thật.');
});
test('booking validation uses the real clock when none is injected', () => {
  assert.equal(validateBooking({ ...form, date: '2000-01-01' }, 8).field, 'date');
  assert.equal(validateBooking({ ...form, date: '2999-01-01' }, 8).data.startAt, '2999-01-01T09:00:00+07:00');
});

// ── Khung giờ gợi ý, định dạng, nhãn, cầu nối picker ──
test('default booking slot is always after now and rolls to tomorrow late in the day', () => {
  const { defaultSlot } = require('../src/utils/format');
  assert.deepEqual(defaultSlot(new Date('2026-11-23T03:20:00Z')), { date: '2026-11-23', startTime: '11:00', endTime: '12:00' });
  assert.deepEqual(defaultSlot(new Date('2026-11-23T13:30:00Z')), { date: '2026-11-24', startTime: '09:00', endTime: '10:00' });
  assert.deepEqual(defaultSlot(new Date('2026-11-22T20:00:00Z')), { date: '2026-11-23', startTime: '08:00', endTime: '09:00' });
  for (let hour = 0; hour < 24; hour++) {
    const now = new Date(Date.UTC(2026, 10, 23, hour, 30));
    assert.ok(validateBooking({ ...form, ...defaultSlot(now) }, 8, now).data, `slot at UTC hour ${hour} must be valid`);
  }
});
test('friendly dates and role labels are display-only', () => {
  const { friendlyDate } = require('../src/utils/format'); const { roleLabel } = require('../src/utils/labels');
  assert.equal(friendlyDate('2026-11-23'), 'Thứ Hai, 23/11/2026'); assert.equal(friendlyDate('2026-02-30'), null); assert.equal(friendlyDate('x'), null);
  assert.equal(roleLabel('employee'), 'Nhân viên'); assert.equal(roleLabel('Manager'), 'Quản lý'); assert.equal(roleLabel('admin'), 'Quản trị viên');
  assert.equal(roleLabel('facility_staff'), 'facility_staff'); assert.equal(roleLabel(undefined), null); assert.equal(roleLabel(''), null);
});
test('native picker bridge maps wall-clock values both ways and ignores cancellation', () => {
  const { toPickerDate, fromPickerDate, openNativePicker } = require('../src/utils/picker');
  const d = toPickerDate('2026-11-23', '09:05');
  assert.deepEqual([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()], [2026, 10, 23, 9, 5]);
  assert.deepEqual(fromPickerDate(new Date(2026, 0, 5, 7, 3)), { date: '2026-01-05', time: '07:03' });
  assert.equal(toPickerDate('2026-02-30', '09:00', new Date(2026, 5, 1)).getMonth(), 5);
  const now = new Date(2026, 10, 23, 15, 40);
  let call; const picked = [];
  openNativePicker(options => { call = options; }, { mode: 'time', time: '09:05', onPick: value => picked.push(value), now });
  assert.equal(call.mode, 'time'); assert.equal(call.is24Hour, true); assert.equal(call.minimumDate, undefined);
  assert.deepEqual([call.value.getHours(), call.value.getMinutes()], [9, 5]);
  call.onValueChange({}, new Date(2026, 10, 23, 14, 45)); call.onValueChange({}, undefined); call.onValueChange({}, new Date(NaN));
  assert.deepEqual(picked, ['14:45']);
  openNativePicker(options => { call = options; }, { mode: 'date', date: '2026-12-01', minDate: '2026-11-23', onPick: value => picked.push(value), now });
  assert.equal(call.mode, 'date'); assert.deepEqual([call.minimumDate.getMonth(), call.minimumDate.getDate(), call.minimumDate.getHours()], [10, 23, 0]);
  call.onValueChange({}, new Date(2026, 11, 2, 0, 30));
  assert.equal(picked.at(-1), '2026-12-02');
  openNativePicker(options => { call = options; }, { mode: 'time', time: 'oops', onPick: () => {}, now });
  assert.deepEqual([call.value.getHours(), call.value.getMinutes()], [15, 40]);
});
