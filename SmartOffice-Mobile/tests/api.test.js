// Test tích hợp REAL API với phản hồi có cùng hình dạng như Backend Smart Office (docs/architecture/API_CONTRACT.md), đã loại dữ liệu cá nhân.
// Không gọi mạng, không có thông tin đăng nhập thật. Kiểm tra gọi Backend thật nằm ở scripts/live-api-check.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { createRealAdapter } = require('../src/services/realAdapter');
const { createApiClient, verifyConfig, AppError } = require('../src/services/apiClient');
const { jwtExpiry, isTokenExpired } = require('../src/utils/jwt');
const contract = require('../src/config/backendContract');
const config = require('../src/config/appConfig');

const ROOMS = [{ id: 1, name: 'Phong thu A', capacity: 8, status: 'AVAILABLE' }, { id: 2, name: 'Phong thu B', capacity: 4, status: 'OCCUPIED' }];
const BOOKINGS = [
  { id: 1, userId: 1, roomId: 1, deskId: null, startTime: '2026-11-29T19:00:00.000Z', endTime: '2026-11-29T20:00:00.000Z', status: 'CONFIRMED', createdAt: '2026-11-23T12:47:46.588Z' },
  { id: 4, userId: 777, roomId: 2, deskId: null, startTime: '2026-12-01T02:00:00.000Z', endTime: '2026-12-01T03:00:00.000Z', status: 'CONFIRMED', createdAt: '2026-11-23T12:47:46.859Z' },
  { id: 5, userId: 1, roomId: 2, deskId: null, startTime: '2026-12-04T02:00:00.000Z', endTime: '2026-12-04T03:00:00.000Z', status: 'COMPLETED', createdAt: '2026-11-23T12:47:46.906Z' },
  { id: 6, userId: 1, roomId: null, deskId: 3, startTime: '2026-12-05T02:00:00.000Z', endTime: '2026-12-05T03:00:00.000Z', status: 'CONFIRMED', createdAt: '2026-11-23T12:47:46.906Z' },
];
const LOGIN = { access_token: 'header.payload.signature', user: { id: 1, email: 'user@example.test', fullName: 'Nguoi Dung Thu', role: 'EMPLOYEE', rfidCardId: null } };
// Giả lập request(path, options) của apiClient theo bảng phản hồi.
function fake(routes, userId = '1') {
  const calls = [];
  const request = async (path, options = {}) => {
    const key = `${options.method || 'GET'} ${path}`; calls.push({ key, body: options.body, auth: options.auth });
    const handler = routes[key]; if (handler === undefined) throw new AppError('HTTP_ERROR', `unexpected ${key}`, 404);
    if (handler instanceof Error) throw handler; return typeof handler === 'function' ? handler(options) : handler;
  };
  return { calls, adapter: createRealAdapter(request, contract, { getUserId: () => userId }) };
}
const MINE = BOOKINGS.filter(item => item.userId === 1 && item.roomId != null).map(item => ({ ...item, roomName: item.roomId === 1 ? 'Phong thu A' : 'Phong thu B' }));
const base = { 'GET /rooms': ROOMS, 'GET /bookings': BOOKINGS, 'GET /bookings/me': MINE };

test('contract: API 2.0 routes and capabilities, check-in still blocked, config verification', () => {
  assert.equal(contract.confirmed, true);
  assert.deepEqual(contract.paths, { login: '/auth/login', profile: '/auth/me', rooms: '/rooms', roomDetail: '/rooms/:id', bookings: '/bookings', createBooking: '/bookings', myBookings: '/bookings/me', devices: '/devices', deviceControl: '/devices/:id/control', deviceCommand: '/devices/:id/commands/:commandId', users: '/users', changePassword: '/auth/change-password', environment: '/environment', roomEnvironment: '/environment/rooms/:roomId' });
  assert.deepEqual([contract.capabilities.deviceList, contract.capabilities.deviceControl, contract.capabilities.deviceAck, contract.capabilities.admin], [true, true, true, true]);
  assert.equal(contract.capabilities.bookingDetails, true); assert.equal(contract.checkIn.confirmed, false);
  assert.doesNotThrow(() => verifyConfig({ ...config, baseUrl: 'http://192.168.2.51:3000' }));
  assert.throws(() => verifyConfig({ ...config, baseUrl: '' }), { code: 'CONFIG' });
  assert.throws(() => verifyConfig({ ...config, baseUrl: 'http://x', contract: { ...contract, paths: { ...contract.paths, rooms: '' } } }), { code: 'CONFIG' });
  assert.throws(() => verifyConfig({ ...config, baseUrl: 'http://x', contract: { ...contract, paths: { ...contract.paths, profile: '//evil' } } }), { code: 'CONFIG' });
});

test('login maps access_token/user.id to Mobile model and drops rfidCardId', async () => {
  const { adapter, calls } = fake({ 'POST /auth/login': LOGIN });
  const result = await adapter.login({ email: 'user@example.test', password: 'x' });
  assert.deepEqual(result, { accessToken: 'header.payload.signature', user: { id: '1', fullName: 'Nguoi Dung Thu', email: 'user@example.test', role: 'EMPLOYEE' } });
  assert.equal(calls[0].auth, false); assert.equal(JSON.stringify(result).includes('rfid'), false);
  for (const bad of [{}, { access_token: '', user: LOGIN.user }, { access_token: 't', user: { id: 'x' } }, { access_token: 't', user: { id: 0, fullName: 'A' } }, { access_token: 5, user: LOGIN.user }, [], null]) {
    await assert.rejects(fake({ 'POST /auth/login': bad }).adapter.login({}), { code: 'SCHEMA' });
  }
  await assert.rejects(fake({ 'POST /auth/login': new AppError('HTTP_ERROR', 'Email hoặc mật khẩu không đúng.', 401) }).adapter.login({}), { status: 401 });
});

test('profile validates the session with GET /auth/me; room detail uses GET /rooms/:id', async () => {
  const { adapter, calls } = fake({ ...base, 'GET /auth/me': { id: 1, email: 'user@example.test', fullName: 'Nguoi Dung Thu', role: 'EMPLOYEE', locked: false }, 'GET /rooms/1': ROOMS[0] });
  assert.deepEqual(await adapter.profile(), { id: '1', fullName: 'Nguoi Dung Thu', email: 'user@example.test', role: 'EMPLOYEE' });
  assert.deepEqual(await adapter.room('1'), { id: '1', name: 'Phong thu A', capacity: 8, status: 'available', rawStatus: 'AVAILABLE' });
  assert.deepEqual(calls.map(call => call.key), ['GET /auth/me', 'GET /rooms/1']);
  await assert.rejects(fake({ 'GET /rooms/999': new AppError('HTTP_ERROR', 'x', 404) }).adapter.room('999'), { status: 404 });
  await assert.rejects(fake({ 'GET /auth/me': new AppError('HTTP_ERROR', 'x', 401) }).adapter.profile(), { status: 401 });
  const noProfile = createRealAdapter(async () => ({}), { ...contract, paths: { ...contract.paths, profile: '' } });
  await assert.rejects(noProfile.profile(), { code: 'UNSUPPORTED' });
});

test('rooms: array response, status AVAILABLE only is known, bad data is rejected', async () => {
  const rooms = await fake(base).adapter.rooms();
  assert.deepEqual(rooms.map(item => [item.id, item.status, item.rawStatus]), [['1', 'available', 'AVAILABLE'], ['2', 'unknown', 'OCCUPIED']]);
  assert.equal(rooms[0].location, undefined); assert.equal(rooms[0].number, undefined);
  assert.equal((await fake({ 'GET /rooms': [{ id: 3, name: 'Khong trang thai', capacity: 2 }] }).adapter.rooms())[0].status, 'unknown');
  assert.deepEqual(await fake({ 'GET /rooms': [] }).adapter.rooms(), []);
  for (const bad of [{ items: ROOMS }, 'x', null, [{ id: 1, name: 'A', capacity: 0 }], [{ id: 1, name: '', capacity: 2 }], [{ id: 1, name: 'A', capacity: 2.5 }], [{ name: 'A', capacity: 2 }], [null]]) {
    await assert.rejects(fake({ 'GET /rooms': bad }).adapter.rooms(), { code: 'SCHEMA' });
  }
});

test('my bookings: GET /bookings/me (server-filtered), uses roomName/title/attendeeCount from the response, skips desk bookings', async () => {
  const withDetails = [{ ...MINE[0], title: 'Hop nhom', attendeeCount: 3 }, MINE[1], { ...BOOKINGS[3] }];
  const { adapter, calls } = fake({ ...base, 'GET /bookings/me': withDetails });
  const mine = await adapter.bookings();
  assert.deepEqual(calls.map(call => call.key), ['GET /bookings/me']);
  assert.deepEqual(mine.map(item => [item.id, item.roomId, item.roomName, item.status, item.title, item.attendeeCount]), [['1', '1', 'Phong thu A', 'confirmed', 'Hop nhom', 3], ['5', '2', 'Phong thu B', 'completed', undefined, undefined]]);
  assert.equal(mine[0].startAt, '2026-11-29T19:00:00.000Z');
  assert.deepEqual(await fake({ ...base, 'GET /bookings/me': [] }).adapter.bookings(), []);
  assert.equal((await fake({ ...base, 'GET /bookings/me': [{ ...MINE[0], status: 'ARCHIVED' }] }).adapter.bookings())[0].status, 'archived');
});

test('my bookings: 401 propagates for session expiry; malformed data is rejected as SCHEMA', async () => {
  await assert.rejects(fake({ 'GET /bookings/me': new AppError('HTTP_ERROR', 'x', 401) }).adapter.bookings(), { status: 401 });
  for (const bad of [{ bookings: [] }, 'x', [{ ...MINE[0], startTime: 'abc' }], [{ ...MINE[0], endTime: MINE[0].startTime }], [{ ...MINE[0], id: undefined }], [{ ...MINE[0], status: '' }]]) {
    await assert.rejects(fake({ ...base, 'GET /bookings/me': bad }).adapter.bookings(), { code: 'SCHEMA' });
  }
});

test('create booking sends the exact payload once (identity comes from the JWT, no userId), and maps the response', async () => {
  const response = { userId: 1, roomId: 1, roomName: 'Phong thu A', title: 'Hop', attendeeCount: 3, startTime: '2026-11-29T19:00:00.000Z', endTime: '2026-11-29T20:00:00.000Z', deskId: null, id: 9, status: 'CONFIRMED', createdAt: '2026-11-23T12:47:46.588Z' };
  const { adapter, calls } = fake({ 'POST /bookings': response });
  const result = await adapter.createBooking({ roomId: '1', title: 'Hop', attendeeCount: 3, startAt: '2026-11-30T02:00:00+07:00', endAt: '2026-11-30T03:00:00+07:00' });
  assert.deepEqual(calls.map(call => call.key), ['POST /bookings']);
  assert.deepEqual(calls[0].body, { roomId: 1, startTime: '2026-11-30T02:00:00+07:00', endTime: '2026-11-30T03:00:00+07:00', title: 'Hop', attendeeCount: 3 });
  assert.equal('userId' in calls[0].body, false);
  assert.deepEqual(result, { id: '9', roomId: '1', roomName: 'Phong thu A', startAt: '2026-11-29T19:00:00.000Z', endAt: '2026-11-29T20:00:00.000Z', status: 'confirmed', title: 'Hop', attendeeCount: 3, userId: '1' });
  for (const bad of [{}, { ...response, status: undefined }, { ...response, startTime: 'x' }, { ...response, roomId: null }]) await assert.rejects(fake({ 'POST /bookings': bad }).adapter.createBooking({ roomId: '1', startAt: 'a', endAt: 'b' }), { code: 'SCHEMA' });
  await assert.rejects(fake({}).adapter.createBooking({ roomId: 'abc' }), { code: 'VALIDATION' });
});

test('create booking: 409 BOOKING_CONFLICT passes through unchanged, other errors pass through, nothing is retried', async () => {
  const conflict = new AppError('BOOKING_CONFLICT', 'Khung giờ này đã có người đặt trước!', 409);
  const { adapter, calls } = fake({ 'POST /bookings': conflict });
  await assert.rejects(adapter.createBooking({ roomId: '1', startAt: 'a', endAt: 'b' }), error => error.code === 'BOOKING_CONFLICT' && error.status === 409 && /đã có người đặt/.test(error.message));
  assert.equal(calls.length, 1);
  for (const error of [new AppError('HTTP_ERROR', 'Thời gian kết thúc phải lớn hơn thời gian bắt đầu', 400), new AppError('HTTP_ERROR', 'Dịch vụ lỗi', 500), new AppError('NETWORK', 'offline'), new AppError('TIMEOUT', 'timeout')]) {
    const failing = fake({ 'POST /bookings': error }); await assert.rejects(failing.adapter.createBooking({ roomId: '1', startAt: 'a', endAt: 'b' }), { code: error.code, status: error.status }); assert.equal(failing.calls.length, 1);
  }
});

test('apiClient surfaces Nest error messages for 400, keeps generic wording elsewhere and never retries', async () => {
  const run = (status, body) => createApiClient({ config: { ...config, baseUrl: 'http://api.test' }, getToken: () => 't', fetchImpl: async () => new Response(JSON.stringify(body), { status }) });
  await assert.rejects(run(400, { message: 'Khung giờ này đã có người đặt trước!', error: 'Bad Request', statusCode: 400 })('/bookings', { method: 'POST', body: {} }), error => error.status === 400 && error.message === 'Khung giờ này đã có người đặt trước!' && error.serverMessage === error.message);
  await assert.rejects(run(400, { message: ['email must be an email', 'password must be a string'], error: 'Bad Request', statusCode: 400 })('/x'), { message: 'email must be an email; password must be a string' });
  await assert.rejects(run(400, { message: { evil: true } })('/x'), { message: 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.' });
  await assert.rejects(run(400, { message: 'x'.repeat(400) })('/x'), { message: 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.' });
  await assert.rejects(run(401, { message: 'Unauthorized', statusCode: 401 })('/x'), { status: 401, message: 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.' });
  await assert.rejects(run(500, { statusCode: 500, message: 'Internal server error' })('/x'), { status: 500, message: 'Dịch vụ đang gặp lỗi. Vui lòng thử lại sau.' });
  let calls = 0; const flaky = createApiClient({ config: { ...config, baseUrl: 'http://api.test' }, fetchImpl: async () => { calls++; throw new TypeError('network'); } });
  await assert.rejects(flaky('/bookings', { method: 'POST', body: {} }), { code: 'NETWORK' }); assert.equal(calls, 1);
});

test('401 on login is a credential error, 401 with a token expires the session', async () => {
  let expired = 0;
  const client = createApiClient({ config: { ...config, baseUrl: 'http://api.test' }, getToken: () => 'tok', onUnauthorized: () => expired++, fetchImpl: async () => new Response('{"message":"Sai email hoặc mật khẩu","statusCode":401}', { status: 401 }) });
  await assert.rejects(client('/auth/login', { method: 'POST', body: {}, auth: false }), { status: 401, message: 'Email hoặc mật khẩu không đúng.' }); assert.equal(expired, 0);
  await assert.rejects(client('/rooms'), { status: 401 }); assert.equal(expired, 1);
});

test('JWT expiry helper reads exp without verifying, treats garbage as expired and keeps a 30s margin', () => {
  const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = exp => `${b64({ alg: 'none' })}.${b64(exp === undefined ? { sub: 1 } : { sub: 1, exp })}.sig`;
  const now = Date.parse('2026-11-24T00:00:00Z');
  assert.equal(jwtExpiry(token(1795549657)), 1795549657);
  assert.equal(isTokenExpired(token(now / 1000 + 3600), now), false);
  assert.equal(isTokenExpired(token(now / 1000 + 20), now), true); // trong 30 giây cuối coi như hết
  assert.equal(isTokenExpired(token(now / 1000 - 1), now), true);
  for (const bad of [undefined, null, '', 'abc', 'a.b', 'a.b.c.d', token(undefined), `${b64({})}.!!!.sig`, `${b64({})}.${Buffer.from('not json').toString('base64url')}.sig`, 12345]) assert.equal(isTokenExpired(bad, now), true);
  assert.equal(jwtExpiry(`x.${Buffer.from(JSON.stringify({ exp: 'soon' })).toString('base64url')}.y`), null);
});
