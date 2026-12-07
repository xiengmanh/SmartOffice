// Unit test quản trị + phân quyền giao diện. Không gọi mạng. Mock Adapter chỉ chứng minh logic Mobile, KHÔNG chứng minh Backend thật có phân quyền.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const { createMockAdapter } = require('../src/services/mockAdapter');
const { createRealAdapter } = require('../src/services/realAdapter');
const { AppError } = require('../src/services/apiClient');
const createAdminService = require('../src/services/adminService');
const { normalizeRole, resolveRole, isAdmin } = require('../src/auth/roles');
const { allCaps, realCaps, GROUPS, capability } = require('../src/admin/capabilities');
const { validateUser, validateRoom, validateDevice, validateBookingTime } = require('../src/admin/validation');
const { jwtClaim } = require('../src/utils/jwt');
const contract = require('../src/config/backendContract');
const { makeStore, signedIn, signedOut } = require('../src/store');

const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const jwt = claims => `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`;
async function demoAdmin(scenario = 'normal', role = 'admin') {
  let current = scenario;
  const adapter = createMockAdapter({ getScenario: () => current, latency: 0 });
  const email = role === 'admin' ? 'admin.demo@example.com' : 'demo@example.com';
  const login = await adapter.login({ email });
  const state = { role: login.user.role, id: login.user.id };
  return { adapter, admin: createAdminService(adapter, { getRole: () => state.role, getUserId: () => state.id }), set: value => { current = value; }, state, login };
}
function fakeReal(routes = {}, caps = { admin: false }, bodies = []) {
  const calls = [];
  const request = async (path, options = {}) => { const key = `${options.method || 'GET'} ${path}`; calls.push(key); bodies.push({ key, body: options.body }); const handler = routes[key]; if (handler === undefined) throw new AppError('HTTP_ERROR', 'unexpected ' + key, 404); if (handler instanceof Error) throw handler; return typeof handler === 'function' ? handler(options) : handler; };
  const adapter = createRealAdapter(request, { ...contract, capabilities: { ...contract.capabilities, ...caps } }, { pollMs: 1 });
  return { calls, adapter, admin: createAdminService(adapter, { getRole: () => 'admin', getUserId: () => '1' }) };
}

test('role mapping: only EMPLOYEE and ADMIN are valid, case/space-insensitive; anything else is invalid', () => {
  assert.equal(normalizeRole('ADMIN'), 'admin'); assert.equal(normalizeRole(' Employee '), 'employee');
  for (const bad of ['MANAGER', 'root', '', null, undefined, 5, {}, 'administrator', 'ADMIN;']) assert.equal(normalizeRole(bad), null);
  assert.equal(isAdmin({ appRole: 'admin' }), true); assert.equal(isAdmin({ appRole: 'employee' }), false); assert.equal(isAdmin({ role: 'ADMIN' }), false); assert.equal(isAdmin(null), false);
});

test('REAL role resolution: server role must match the signed-in token claim; no env/local value can grant admin', () => {
  const token = jwt({ sub: 1, role: 'ADMIN', exp: 9999999999 });
  assert.equal(jwtClaim(token, 'role'), 'ADMIN'); assert.equal(jwtClaim('x.y', 'role'), null); assert.equal(jwtClaim(null, 'role'), null);
  assert.equal(resolveRole({ role: 'ADMIN' }, token), 'admin');
  assert.equal(resolveRole({ role: 'EMPLOYEE' }, jwt({ role: 'EMPLOYEE' })), 'employee');
  // lưu trữ cục bộ bị sửa thành ADMIN nhưng token là EMPLOYEE → từ chối
  assert.throws(() => resolveRole({ role: 'ADMIN' }, jwt({ role: 'EMPLOYEE' })), { code: 'ROLE_MISMATCH' });
  assert.throws(() => resolveRole({ role: 'ADMIN' }, jwt({})), { code: 'ROLE_MISMATCH' });
  assert.throws(() => resolveRole({ role: 'ADMIN' }, null), { code: 'ROLE_MISMATCH' });
  assert.throws(() => resolveRole({ role: 'MANAGER' }, jwt({ role: 'MANAGER' })), { code: 'ROLE_INVALID' });
  assert.throws(() => resolveRole({}, jwt({ role: 'ADMIN' })), { code: 'ROLE_INVALID' });
  process.env.EXPO_PUBLIC_ROLE = 'ADMIN'; process.env.EXPO_PUBLIC_FORCE_ADMIN = 'true';
  assert.throws(() => resolveRole({ role: 'EMPLOYEE' }, jwt({ role: 'ADMIN' })), { code: 'ROLE_MISMATCH' });
  assert.equal(resolveRole({ role: 'EMPLOYEE' }, jwt({ role: 'EMPLOYEE' })), 'employee');
  delete process.env.EXPO_PUBLIC_ROLE; delete process.env.EXPO_PUBLIC_FORCE_ADMIN;
  // DEMO không có token: chỉ dùng vai trò của Mock Backend
  assert.equal(resolveRole({ role: 'admin' }, null, { demo: true }), 'admin');
});

test('DEMO accounts: admin and employee get their own role from the mock backend; locked account is refused', async () => {
  const adapter = createMockAdapter({ latency: 0 });
  assert.equal((await adapter.login({ email: 'admin.demo@example.com' })).user.role, 'admin');
  assert.equal((await adapter.login({ email: 'demo@example.com' })).user.role, 'employee');
  assert.equal((await adapter.login({ email: 'someone@x.com' })).user.role, 'employee');
  await assert.rejects(adapter.login({ email: 'hung.demo@example.com' }), { code: 'ACCOUNT_LOCKED', status: 403 });
  assert.equal(JSON.stringify(await adapter.login({ email: 'demo@example.com' })).includes('assword'), false);
});

test('redux: switching account replaces role; logout clears it', () => {
  const store = makeStore();
  store.dispatch(signedIn({ id: '1', fullName: 'A', role: 'ADMIN', appRole: 'admin' }));
  assert.equal(isAdmin(store.getState().auth.user), true);
  store.dispatch(signedIn({ id: '2', fullName: 'B', role: 'EMPLOYEE', appRole: 'employee' }));
  assert.equal(isAdmin(store.getState().auth.user), false);
  store.dispatch(signedOut()); assert.equal(store.getState().auth.user, null);
});

test('service guard: an employee can call NOTHING in admin service, and no request reaches the adapter', async () => {
  const { adapter, admin, state } = await demoAdmin('normal', 'employee');
  let touched = 0; for (const key of Object.keys(adapter)) if (typeof adapter[key] === 'function' && key.startsWith('admin')) { const fn = adapter[key]; adapter[key] = (...args) => { touched++; return fn(...args); }; }
  state.role = 'employee';
  const calls = [() => admin.users.list(), () => admin.rooms.list(), () => admin.devices.list(), () => admin.bookings.list(), () => admin.overview(),
    () => admin.users.create({ fullName: 'X Y', email: 'x@y.com', role: 'admin' }), () => admin.rooms.create({ name: 'Zed', capacity: 3, status: 'available' }), () => admin.bookings.cancel('demo-b-aurora'), () => admin.users.remove('demo-user-2')];
  for (const call of calls) await assert.rejects(call(), { code: 'FORBIDDEN_ROLE', status: 403 });
  assert.equal(touched, 0);
  for (const bad of [null, undefined, 'ADMIN', 'root']) { state.role = bad; await assert.rejects(admin.users.list(), { code: 'FORBIDDEN_ROLE' }); }
});

test('server side of the mock also refuses a non-admin actor (403) even if the client guard were bypassed', async () => {
  const { adapter } = await demoAdmin('normal', 'employee');
  await assert.rejects(adapter.adminUsers(), { status: 403 });
  await assert.rejects(adapter.adminCreateUser({ fullName: 'A B', email: 'a@b.co', role: 'admin' }), { status: 403 });
  await assert.rejects(adapter.adminBookings(), { status: 403 });
});

test('capability matrix: DEMO and REAL(admin) allow everything; REAL with admin locked allows only rooms/devices reads and light control', () => {
  for (const [group, ops] of Object.entries(GROUPS)) for (const op of ops) assert.equal(allCaps()[group][op].ok, true);
  const open = realCaps({ admin: true, ack: true });
  for (const [group, ops] of Object.entries(GROUPS)) for (const op of ops) assert.equal(open[group][op].ok, true, group + '.' + op);
  const real = realCaps();
  const allowed = []; for (const [group, ops] of Object.entries(GROUPS)) for (const op of ops) if (real[group][op].ok) allowed.push(group + '.' + op);
  assert.deepEqual(allowed, ['rooms.list', 'devices.list', 'devices.control']);
  for (const [group, ops] of Object.entries(GROUPS)) for (const op of ops) if (!real[group][op].ok) assert.match(real[group][op].reason, /cấu hình hệ thống/);
  assert.equal(real.users.list.ok, false); assert.equal(real.bookings.list.ok, false);
  assert.equal(realCaps({ deviceList: false, deviceControl: false }).devices.control.ok, false);
  assert.equal(realCaps({ admin: true, deviceControl: false }).devices.control.ok, false);
  assert.equal(capability(real, 'nope', 'x').ok, false);
  assert.equal(JSON.stringify(real).includes('assword'), false);
  assert.equal(/Kiệt|de54948|commit/.test(JSON.stringify(real) + JSON.stringify(open)), false, 'không có chữ nội bộ trong thông báo');
});

test('REAL service with admin locked in the contract: operations throw UNSUPPORTED with the reason and make ZERO requests', async () => {
  const { admin, calls } = fakeReal();
  assert.deepEqual(admin.support, realCaps());
  const blocked = [() => admin.users.list(), () => admin.users.create({ fullName: 'Aa', email: 'a@b.co', role: 'admin', password: 'matkhau-123' }), () => admin.users.update('1', { fullName: 'Aa', email: 'a@b.co', role: 'admin' }),
    () => admin.users.setLocked('2', true), () => admin.users.remove('2'), () => admin.rooms.create({ name: 'Zed', capacity: 3, status: 'available' }), () => admin.rooms.update('1', { name: 'Zed', capacity: 3, status: 'available' }),
    () => admin.rooms.remove('1'), () => admin.devices.create({ code: 'LIGHT-1', name: 'Den', roomId: '1' }), () => admin.devices.assign('1', '2'), () => admin.devices.remove('1'),
    () => admin.bookings.list(), () => admin.bookings.cancel('1'), () => admin.bookings.update('1', { date: '2026-12-01', startTime: '09:00', endTime: '10:00' })];
  for (const call of blocked) await assert.rejects(call(), error => error.code === 'UNSUPPORTED' && /cấu hình hệ thống/.test(error.message));
  assert.deepEqual(calls, []);
  // lớp adapter cũng tự chặn: gọi thẳng hàm ghi khi admin bị khóa không phát request nào
  const guarded = fakeReal();
  for (const call of [() => guarded.adapter.adminCreateUser({ email: 'a@b.co', password: 'x'.repeat(8), fullName: 'Aa', role: 'admin' }), () => guarded.adapter.adminDeleteRoom('1'), () => guarded.adapter.adminCancelBooking('1')]) await assert.rejects(call(), { code: 'UNSUPPORTED' });
  assert.deepEqual(guarded.calls, []);
});

test('REAL overview with admin locked: reads rooms/devices only, marks users/bookings unavailable without calling them', async () => {
  const dev = (id, extra) => ({ id, deviceCode: 'L' + id, name: 'Den ' + id, type: 'LIGHT', roomId: 1, desiredState: null, reportedState: null, online: null, lastSeenAt: null, ...extra });
  const { admin, calls } = fakeReal({ 'GET /rooms': [{ id: 1, name: 'A', capacity: 4, status: 'AVAILABLE' }, { id: 2, name: 'B', capacity: 4, status: 'OCCUPIED' }],
    'GET /devices': [dev(1, { desiredState: 'ON' }), dev(2, { online: false }), dev(3, { type: 'AC' })] });
  const view = await admin.overview();
  assert.deepEqual(calls.sort(), ['GET /devices', 'GET /rooms']);
  assert.equal(view.users.state, 'unavailable'); assert.equal(view.bookings.state, 'unavailable'); assert.ok(view.users.reason);
  assert.deepEqual([view.rooms.total, view.rooms.available, view.rooms.unknown], [2, 1, 1]);
  assert.deepEqual([view.devices.total, view.devices.lights, view.devices.on, view.devices.offline, view.devices.trusted], [3, 3, 0, 1, true]); // AC nay được tính là điều khiển được; "đang bật" chỉ đếm thiết bị đã báo bật VÀ kết nối đã xác minh (05/12/2026) — lệnh chưa xác nhận không được đếm
  assert.equal(view.connection, 'connected');
  const failing = await fakeReal({ 'GET /rooms': new Error('x') }).admin.overview().catch(error => error);
  assert.ok(failing);
});

test('REAL admin (Backend enforces ADMIN): users/rooms/devices/bookings map to the right requests and payloads', async () => {
  const user = (id, extra = {}) => ({ id, email: 'u' + id + '@x.test', fullName: 'Nguoi ' + id, role: 'EMPLOYEE', locked: false, createdAt: '2026-11-28T05:00:00.000Z', ...extra });
  const bodies = [];
  const routes = {
    'GET /users': [user(1, { role: 'ADMIN' }), user(2), user(3, { locked: true })],
    'POST /users': options => user(9, { email: options.body.email, fullName: options.body.fullName, role: options.body.role }),
    'PATCH /users/2': options => user(2, { ...options.body }), 'PATCH /users/2/lock': options => user(2, { locked: options.body.locked }), 'DELETE /users/2': { id: 2 },
    'POST /rooms': options => ({ id: 7, name: options.body.name, capacity: options.body.capacity, status: options.body.status }),
    'PATCH /rooms/7': options => ({ id: 7, name: 'Moi', capacity: 5, status: options.body.status }), 'DELETE /rooms/7': { id: 7 },
    'POST /devices': options => ({ id: 8, deviceCode: options.body.deviceCode, name: options.body.name, type: 'LIGHT', roomId: options.body.roomId ?? null }),
    'PATCH /devices/8': options => ({ id: 8, deviceCode: 'LIGHT-8', name: options.body.name || 'Den', type: 'LIGHT', roomId: options.body.roomId }), 'DELETE /devices/8': { id: 8 },
    'GET /bookings': [{ id: 1, userId: 2, userName: 'Nguoi 2', roomId: 1, roomName: 'A', title: 'Hop', startTime: '2026-12-01T02:00:00.000Z', endTime: '2026-12-01T03:00:00.000Z', status: 'CONFIRMED' }],
    'DELETE /bookings/1': { id: 1, userId: 2, roomId: 1, startTime: '2026-12-01T02:00:00.000Z', endTime: '2026-12-01T03:00:00.000Z', status: 'CANCELLED' },
    'PATCH /bookings/1': options => ({ id: 1, userId: 2, roomId: 1, startTime: options.body.startTime, endTime: options.body.endTime, status: 'CONFIRMED' }),
  };
  const { admin, calls } = fakeReal(routes, { admin: true }, bodies);
  assert.equal(admin.needsPassword, true);
  const list = await admin.users.list();
  assert.deepEqual(list.map(item => [item.id, item.role, item.locked]), [['1', 'admin', false], ['2', 'employee', false], ['3', 'employee', true]]);
  assert.equal(JSON.stringify(list).toLowerCase().includes('hash'), false);
  const created = await admin.users.create({ fullName: ' An ', email: 'An@X.test', role: 'admin', password: 'Matkhau-123' });
  assert.deepEqual(bodies.find(item => item.key === 'POST /users').body, { email: 'an@x.test', password: 'Matkhau-123', fullName: 'An', role: 'ADMIN' });
  assert.equal(created.role, 'admin'); assert.equal('password' in created, false);
  await assert.rejects(admin.users.create({ fullName: 'An', email: 'a@x.test', role: 'employee', password: 'ngan' }), { code: 'VALIDATION' });
  assert.equal((await admin.users.update('2', { fullName: 'Hai', email: 'u2@x.test', role: 'employee', currentRole: 'employee' })).fullName, 'Hai');
  assert.deepEqual(bodies.find(item => item.key === 'PATCH /users/2').body, { email: 'u2@x.test', fullName: 'Hai', role: 'EMPLOYEE' });
  assert.equal((await admin.users.setLocked('2', true)).locked, true);
  await admin.users.remove('2');
  await assert.rejects(admin.users.remove('1'), { code: 'CONFLICT', status: 409 }); // không tự xóa mình: chặn ngay ở Mobile, không gọi mạng
  await assert.rejects(admin.users.setLocked('1', true), { status: 409 });
  assert.equal(calls.includes('DELETE /users/1'), false);
  const room = await admin.rooms.create({ name: ' Moi ', capacity: '5', status: 'available' });
  assert.deepEqual(bodies.find(item => item.key === 'POST /rooms').body, { name: 'Moi', capacity: 5, status: 'AVAILABLE' });
  assert.equal(room.status, 'available');
  assert.equal((await admin.rooms.update('7', { name: 'Moi', capacity: 5, status: 'busy' })).status, 'busy'); // trạng thái hiển thị theo phản hồi của Backend
  assert.deepEqual(bodies.find(item => item.key === 'PATCH /rooms/7').body, { name: 'Moi', capacity: 5, status: 'BUSY' });
  await admin.rooms.remove('7');
  const device = await admin.devices.create({ code: 'light-8', name: 'Den 8', roomId: '3' });
  assert.deepEqual(bodies.find(item => item.key === 'POST /devices').body, { deviceCode: 'LIGHT-8', name: 'Den 8', type: 'LIGHT', roomId: 3 });
  assert.equal(device.roomId, '3');
  await admin.devices.assign('8', null);
  assert.deepEqual(bodies.filter(item => item.key === 'PATCH /devices/8').pop().body, { roomId: null });
  await admin.devices.remove('8');
  const bookings = await admin.bookings.list();
  assert.deepEqual([bookings[0].userName, bookings[0].roomName, bookings[0].title], ['Nguoi 2', 'A', 'Hop']);
  assert.equal((await admin.bookings.cancel('1')).status, 'cancelled');
  await admin.bookings.update('1', { date: '2026-12-02', startTime: '09:00', endTime: '10:00' });
  assert.deepEqual(bodies.find(item => item.key === 'PATCH /bookings/1').body, { startTime: '2026-12-02T09:00:00+07:00', endTime: '2026-12-02T10:00:00+07:00' });
  // mỗi thao tác ghi chỉ gửi đúng một request (không tự retry)
  for (const key of ['POST /users', 'PATCH /users/2', 'PATCH /users/2/lock', 'DELETE /users/2', 'POST /rooms', 'DELETE /bookings/1']) assert.equal(calls.filter(item => item === key).length, 1, key);
});

test('REAL admin: 403/409 from the Backend surface their own message; 401 is propagated; the Backend is the authority', async () => {
  const { admin } = fakeReal({ 'GET /users': new AppError('FORBIDDEN', 'Bạn không có quyền thực hiện thao tác này.', 403), 'DELETE /users/5': new AppError('USER_HAS_BOOKINGS', 'Tài khoản còn lịch đặt phòng liên quan; hãy khóa tài khoản thay vì xóa.', 409), 'POST /users': new AppError('EMAIL_TAKEN', 'Email đã được sử dụng.', 409) }, { admin: true });
  await assert.rejects(admin.users.list(), { status: 403 });
  await assert.rejects(admin.users.remove('5'), { code: 'USER_HAS_BOOKINGS', status: 409 });
  await assert.rejects(admin.users.create({ fullName: 'An', email: 'an@x.test', role: 'employee', password: 'Matkhau-123' }), { code: 'EMAIL_TAKEN' });
  await assert.rejects(fakeReal({ 'GET /users': new AppError('HTTP_ERROR', 'x', 401) }, { admin: true }).admin.users.list(), { status: 401 });
  await assert.rejects(fakeReal({ 'GET /users': [{ id: 1, fullName: 'A', email: 'a@x.test', role: 'MANAGER' }] }, { admin: true }).admin.users.list(), { code: 'SCHEMA' });
});

test('REAL overview: one failing section does not hide the other; 401 is propagated for session expiry', async () => {
  const calls = [];
  const adapter = createRealAdapter(async path => { calls.push(path); if (path === '/rooms') throw new AppError('NETWORK', 'mất mạng'); return []; }, contract, {});
  const view = await createAdminService(adapter, { getRole: () => 'admin' }).overview();
  assert.equal(view.rooms.state, 'error'); assert.equal(view.devices.state, 'ok'); assert.equal(view.connection, 'degraded');
  const expired = createRealAdapter(async () => { throw new AppError('HTTP_ERROR', 'x', 401); }, contract, {});
  await assert.rejects(createAdminService(expired, { getRole: () => 'admin' }).overview(), { status: 401 });
});

test('DEMO users CRUD: create, edit, lock, unlock, delete; duplicate email refused; no password field anywhere', async () => {
  const { admin } = await demoAdmin();
  const before = (await admin.users.list()).length;
  const user = await admin.users.create({ fullName: '  Nguyễn Văn An ', email: 'AN@Demo.test', role: 'employee' });
  assert.deepEqual([user.fullName, user.email, user.role, user.locked], ['Nguyễn Văn An', 'an@demo.test', 'employee', false]);
  assert.equal(JSON.stringify(user).toLowerCase().includes('password'), false);
  assert.equal((await admin.users.list()).length, before + 1);
  await assert.rejects(admin.users.create({ fullName: 'An 2', email: 'an@demo.test', role: 'employee' }), { status: 409 });
  assert.equal((await admin.users.update(user.id, { fullName: 'An Nguyễn', email: 'an@demo.test', role: 'admin', currentRole: 'employee' })).role, 'admin');
  assert.equal((await admin.users.setLocked(user.id, true)).locked, true);
  assert.equal((await admin.users.setLocked(user.id, false)).locked, false);
  await admin.users.remove(user.id);
  assert.equal((await admin.users.list()).length, before);
  await assert.rejects(admin.users.remove('khong-co'), { status: 404 });
});

test('DEMO safety rules: cannot delete, lock or demote yourself or the last admin', async () => {
  const { admin, state } = await demoAdmin();
  await assert.rejects(admin.users.remove(state.id), { code: 'CONFLICT' });
  await assert.rejects(admin.users.setLocked(state.id, true), { code: 'CONFLICT' });
  await assert.rejects(admin.users.update(state.id, { fullName: 'Quản trị', email: 'admin.demo@example.com', role: 'employee', currentRole: 'admin' }), { code: 'CONFLICT' });
  // máy chủ mock cũng chặn dù client bỏ qua kiểm tra
  const { adapter } = await demoAdmin();
  await assert.rejects(adapter.adminDeleteUser('demo-admin'), { code: 'CONFLICT' });
  await assert.rejects(adapter.adminSetUserLocked('demo-admin', true), { code: 'CONFLICT' });
});

test('DEMO rooms CRUD with referential rules', async () => {
  const { admin } = await demoAdmin();
  const room = await admin.rooms.create({ name: ' Orion ', capacity: '10', status: 'available' });
  assert.deepEqual([room.name, room.capacity], ['Orion', 10]);
  await assert.rejects(admin.rooms.create({ name: 'orion', capacity: 4, status: 'available' }), { status: 409 });
  assert.equal((await admin.rooms.update(room.id, { name: 'Orion 2', capacity: 12, status: 'busy' })).capacity, 12);
  assert.ok((await admin.rooms.list()).some(item => item.name === 'Orion 2'));
  await assert.rejects(admin.rooms.remove('demo-aurora'), { code: 'CONFLICT' }); // còn thiết bị
  await admin.rooms.remove(room.id);
  assert.equal((await admin.rooms.list()).some(item => item.id === room.id), false);
});

test('DEMO devices CRUD: create, assign, edit, delete; light control still goes through the confirmed-command flow', async () => {
  const { admin, adapter } = await demoAdmin();
  const device = await admin.devices.create({ code: 'light-new-1', name: 'Đèn mới', roomId: 'demo-focus' });
  assert.deepEqual([device.code, device.type, device.roomId, device.power], ['LIGHT-NEW-1', 'light', 'demo-focus', 'off']);
  await assert.rejects(admin.devices.create({ code: 'LIGHT-NEW-1', name: 'Trùng', roomId: null }), { status: 409 });
  assert.equal((await admin.devices.assign(device.id, 'demo-aurora')).roomId, 'demo-aurora');
  assert.equal((await admin.devices.assign(device.id, '')).roomId, null);
  assert.equal((await admin.devices.update(device.id, { code: 'LIGHT-NEW-1', name: 'Đèn đổi tên', roomId: null })).name, 'Đèn đổi tên');
  const createDeviceService = require('../src/services/deviceService');
  const service = createDeviceService(adapter);
  const [found] = (await service.lights()).filter(item => item.id === device.id);
  assert.equal((await service.command(found, 'on')).kind, 'confirmed');
  await admin.devices.remove(device.id);
  assert.equal((await admin.devices.list()).some(item => item.id === device.id), false);
});

test('DEMO bookings: system-wide list with owners, cancel and reschedule with conflict detection', async () => {
  const { admin } = await demoAdmin();
  const list = await admin.bookings.list();
  assert.ok(list.length >= 3); assert.ok(list.every(item => item.userName && item.roomName));
  assert.ok(Date.parse(list[0].startAt) >= Date.parse(list[list.length - 1].startAt));
  const aurora = list.find(item => item.id === 'demo-b-aurora');
  const day = aurora.startAt.slice(0, 10);
  const moved = await admin.bookings.update(aurora.id, { date: day, startTime: '13:00', endTime: '14:00' });
  assert.equal(moved.startAt, `${day}T13:00:00+07:00`);
  await assert.rejects(admin.bookings.update(aurora.id, { date: day, startTime: '14:00', endTime: '13:00' }), { code: 'VALIDATION' });
  assert.equal((await admin.bookings.cancel(aurora.id)).status, 'cancelled');
  await assert.rejects(admin.bookings.cancel(aurora.id), { status: 409 });
  await assert.rejects(admin.bookings.update(aurora.id, { date: day, startTime: '09:00', endTime: '10:00' }), { status: 409 });
  await assert.rejects(admin.bookings.cancel('demo-b-old'), { status: 409 }); // đã hoàn thành
});

test('employee booking view is unchanged and never shows other people\'s bookings', async () => {
  const { adapter } = await demoAdmin('normal', 'employee');
  const mine = await adapter.bookings();
  assert.ok(mine.every(item => item.userId === 'demo-user')); assert.equal(mine.length, 1);
  const admin = createMockAdapter({ latency: 0 }); await admin.login({ email: 'admin.demo@example.com' });
  assert.equal((await admin.bookings()).length, 0); // quản trị dùng adminBookings, không dùng API của nhân viên
});

test('scenarios: forbidden (403), validation (422), server error, offline, empty, unauthorized (401) are explicit', async () => {
  const { admin, set } = await demoAdmin();
  set('forbidden'); await assert.rejects(admin.rooms.create({ name: 'Zed', capacity: 3, status: 'available' }), { status: 403 });
  set('admin-validation'); await assert.rejects(admin.rooms.create({ name: 'Zed', capacity: 3, status: 'available' }), { status: 422 });
  set('error'); await assert.rejects(admin.users.list(), { status: 503 });
  set('offline'); await assert.rejects(admin.bookings.list(), { code: 'NETWORK' });
  set('empty'); assert.deepEqual(await admin.users.list(), []); assert.deepEqual(await admin.bookings.list(), []);
  set('unauthorized'); await assert.rejects(admin.users.list(), { status: 401 });
  set('forbidden'); assert.ok((await admin.users.list()).length > 0); // chỉ ghi bị từ chối
});

test('validation: users, rooms, devices and booking time', () => {
  assert.deepEqual(Object.keys(validateUser({ fullName: 'A', email: 'bad', role: 'root' }).errors).sort(), ['email', 'fullName', 'role']);
  assert.equal(validateUser({ fullName: 'An Bình', email: 'x@y.co', role: 'admin' }, { takenEmails: ['X@Y.CO'] }).errors.email, 'Email đã được sử dụng.');
  assert.deepEqual(validateUser({ fullName: ' An Bình ', email: ' X@Y.CO ', role: 'employee' }).data, { fullName: 'An Bình', email: 'x@y.co', role: 'employee' });
  for (const capacity of ['0', '-1', '1.5', 'abc', '', '501', '1e2']) assert.ok(validateRoom({ name: 'Phòng A', capacity, status: 'available' }).errors.capacity, capacity);
  assert.equal(validateRoom({ name: 'Phòng A', capacity: '500', status: 'available' }).data.capacity, 500);
  assert.ok(validateRoom({ name: 'P', capacity: '4', status: 'maintenance' }).errors.name && validateRoom({ name: 'Phòng', capacity: '4', status: 'maintenance' }).errors.status);
  for (const code of ['', 'ab', '-ab', 'ab cd', 'a'.repeat(51), 'a;b', '<x>']) assert.ok(validateDevice({ code, name: 'Đèn' }).errors.code, code);
  assert.equal(validateDevice({ code: 'light-01', name: 'Đèn' }, { takenCodes: ['LIGHT-01'] }).errors.code, 'Mã thiết bị đã tồn tại.');
  assert.equal(validateDevice({ code: 'light-01', name: 'Đèn', roomId: 'r1' }).data.code, 'LIGHT-01');
  assert.equal(validateBookingTime({ date: '2026-02-30', startTime: '09:00', endTime: '10:00' }).errors.date, 'Nhập ngày hợp lệ (YYYY-MM-DD).');
  assert.ok(validateBookingTime({ date: '2026-12-01', startTime: '25:00', endTime: '10:00' }).errors.startTime);
  assert.equal(validateBookingTime({ date: '2026-12-01', startTime: '10:00', endTime: '10:00' }).errors.endTime, 'Giờ kết thúc phải sau giờ bắt đầu.');
  assert.equal(validateBookingTime({ date: '2026-12-01', startTime: '09:00', endTime: '10:30' }).data.endAt, '2026-12-01T10:30:00+07:00');
});

test('duplicate submit: the same write is refused while in flight, a different target is not', async () => {
  const releases = []; let sent = 0;
  const adapter = { adminSupport: () => allCaps(), adminDeleteRoom: () => { sent++; return new Promise(resolve => { releases.push(() => resolve({})); }); } };
  const admin = createAdminService(adapter, { getRole: () => 'admin' });
  const first = admin.rooms.remove('r1');
  await assert.rejects(admin.rooms.remove('r1'), { code: 'DUPLICATE_REQUEST' });
  const other = admin.rooms.remove('r2');
  assert.equal(sent, 2);
  releases[0](); await first; releases[1](); await other;
  const again = admin.rooms.remove('r1'); releases[2](); await again; // khóa đã được nhả
  assert.equal(sent, 3);
  // thất bại cũng nhả khóa và KHÔNG tự retry
  let attempts = 0;
  const failing = createAdminService({ adminSupport: () => allCaps(), adminDeleteRoom: async () => { attempts++; throw new AppError('TIMEOUT', 'x'); } }, { getRole: () => 'admin' });
  await assert.rejects(failing.rooms.remove('r1'), { code: 'TIMEOUT' }); assert.equal(attempts, 1);
  await assert.rejects(failing.rooms.remove('r1'), { code: 'TIMEOUT' }); assert.equal(attempts, 2);
});

test('validation runs before any request and never leaks input into errors as secrets', async () => {
  let sent = 0;
  const admin = createAdminService({ adminSupport: () => allCaps(), adminCreateUser: async () => { sent++; return {}; } }, { getRole: () => 'admin' });
  const error = await admin.users.create({ fullName: 'A', email: 'bad', role: 'x' }).catch(value => value);
  assert.equal(error.code, 'VALIDATION'); assert.ok(error.fields.email); assert.equal(sent, 0);
});
