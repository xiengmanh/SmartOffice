// Unit test cho đợt hoàn thiện cuối: tạo lịch (Admin), sửa/hủy lịch của chính mình, đổi mật khẩu, trạng thái kết nối, thông báo phiên.
// Mock Adapter chỉ chứng minh logic Mobile; hành vi Backend thật được kiểm chứng bằng Backend tests và Playwright REAL.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockAdapter } = require('../src/services/mockAdapter');
const { createRealAdapter } = require('../src/services/realAdapter');
const createBookingService = require('../src/services/bookingService');
const createAdminService = require('../src/services/adminService');
const { createConnectivity } = require('../src/services/connectivity');
const { validatePasswordChange } = require('../src/utils/validation');
const { validateAdminBooking } = require('../src/admin/validation');
const { realCaps } = require('../src/admin/capabilities');
const contract = require('../src/config/backendContract');
const { makeStore, signedIn, signedOut, linkChanged } = require('../src/store');

const day = offset => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
const form = (extra = {}) => ({ roomId: 'demo-aurora', title: 'Họp thử', date: day(10), startTime: '09:00', endTime: '10:00', attendeeCount: '3', ...extra });
async function demo(email = 'demo@example.com') {
  const adapter = createMockAdapter({ getScenario: () => 'normal', latency: 0 });
  const login = await adapter.login({ email });
  return { adapter, bookings: createBookingService(adapter), user: login.user };
}

test('employee can edit and cancel their own booking; cancelled stays listed as cancelled', async () => {
  const { adapter, bookings } = await demo();
  const created = await bookings.create({ roomId: 'demo-aurora', title: 'A', startAt: `${day(10)}T09:00:00+07:00`, endAt: `${day(10)}T10:00:00+07:00`, attendeeCount: 3 });
  const edited = await bookings.update(created.id, form({ title: 'A đã sửa', startTime: '11:00', endTime: '12:00' }));
  assert.equal(edited.title, 'A đã sửa');
  assert.equal(edited.startAt, `${day(10)}T11:00:00+07:00`);
  const cancelled = await bookings.cancel(created.id);
  assert.equal(cancelled.status, 'cancelled');
  const mine = await adapter.bookings();
  assert.equal(mine.find(item => item.id === created.id).status, 'cancelled');
  await assert.rejects(() => bookings.cancel(created.id), error => error.code === 'BOOKING_NOT_ACTIVE' && error.status === 409);
  await assert.rejects(() => bookings.update(created.id, form()), error => error.status === 409);
});

test("employee cannot edit or cancel someone else's booking (404, no existence leak)", async () => {
  const { adapter, bookings } = await demo();
  const created = await bookings.create({ roomId: 'demo-focus', title: 'Của tôi', startAt: `${day(11)}T09:00:00+07:00`, endAt: `${day(11)}T10:00:00+07:00`, attendeeCount: 2 });
  await adapter.login({ email: 'mai.demo@example.com' });
  await assert.rejects(() => bookings.cancel(created.id), error => error.status === 404);
  await assert.rejects(() => bookings.update(created.id, form({ roomId: 'demo-focus', date: day(11) })), error => error.status === 404);
  await adapter.login({ email: 'demo@example.com' });
  assert.equal((await adapter.bookings()).find(item => item.id === created.id).status, 'confirmed');
});

test('edit validates per field before any request and reports a conflict from the server', async () => {
  const { adapter, bookings } = await demo();
  await bookings.create({ roomId: 'demo-aurora', title: 'X', startAt: `${day(12)}T09:00:00+07:00`, endAt: `${day(12)}T10:00:00+07:00`, attendeeCount: 2 });
  const second = await bookings.create({ roomId: 'demo-aurora', title: 'Y', startAt: `${day(12)}T11:00:00+07:00`, endAt: `${day(12)}T12:00:00+07:00`, attendeeCount: 2 });
  let calls = 0;
  const spy = createBookingService({ ...adapter, updateMyBooking: (...args) => { calls++; return adapter.updateMyBooking(...args); }, cancelMyBooking: adapter.cancelMyBooking });
  await assert.rejects(() => spy.update(second.id, form({ date: day(12), startTime: '12:00', endTime: '11:00' })), error => error.code === 'VALIDATION' && !!error.fields.endTime);
  await assert.rejects(() => spy.update(second.id, form({ title: '  ' })), error => !!error.fields.title);
  await assert.rejects(() => spy.update(second.id, form({ date: day(-1) })), error => !!error.fields.date);
  assert.equal(calls, 0);
  await assert.rejects(() => spy.update(second.id, form({ date: day(12), startTime: '09:30', endTime: '10:30' })), error => error.code === 'BOOKING_CONFLICT' && error.status === 409);
  assert.equal(calls, 1);
});

test('double submit of the same cancel is rejected while the first is in flight', async () => {
  const { adapter } = await demo();
  let release; const gate = new Promise(resolve => { release = resolve; });
  const service = createBookingService({ ...adapter, cancelMyBooking: async id => { await gate; return { id, status: 'cancelled' }; } });
  const first = service.cancel('x');
  await assert.rejects(() => service.cancel('x'), error => error.code === 'DUPLICATE_REQUEST');
  release(); await first;
});

test('admin creates a booking for another user; validates room, user, locked user, past, capacity and conflicts', async () => {
  const { adapter, user } = await demo('admin.demo@example.com');
  const admin = createAdminService(adapter, { getRole: () => 'admin', getUserId: () => user.id });
  const users = await admin.users.list(); const target = users.find(item => item.role === 'employee' && !item.locked);
  const made = await admin.bookings.create(form({ userId: target.id }));
  assert.equal(made.status, 'confirmed'); assert.equal(made.userId, target.id); assert.ok(made.roomName);
  await assert.rejects(() => admin.bookings.create(form({ userId: target.id })), error => error.code === 'BOOKING_CONFLICT');
  await assert.rejects(() => admin.bookings.create(form({ userId: '', startTime: '13:00', endTime: '14:00' })), error => error.code === 'VALIDATION' && !!error.fields.userId);
  await assert.rejects(() => admin.bookings.create(form({ userId: target.id, roomId: 'nope' })), error => !!error.fields.roomId);
  await assert.rejects(() => admin.bookings.create(form({ userId: target.id, date: day(-2) })), error => !!error.fields.date);
  await assert.rejects(() => admin.bookings.create(form({ userId: target.id, attendeeCount: '999', startTime: '15:00', endTime: '16:00' })), error => !!error.fields.attendeeCount);
  const locked = users.find(item => item.locked);
  if (locked) await assert.rejects(() => admin.bookings.create(form({ userId: locked.id, startTime: '17:00', endTime: '18:00' })), error => !!error.fields.userId);
});

test('only admin can create bookings for others; employee role is refused before any call', async () => {
  const { adapter, user } = await demo();
  const admin = createAdminService(adapter, { getRole: () => 'employee', getUserId: () => user.id });
  await assert.rejects(() => admin.bookings.create(form({ userId: user.id })), error => error.code === 'FORBIDDEN_ROLE');
  await assert.rejects(() => adapter.adminCreateBooking({ roomId: 'demo-aurora', userId: user.id, startAt: `${day(20)}T09:00:00+07:00`, endAt: `${day(20)}T10:00:00+07:00` }), error => error.status === 403);
});

test('validateAdminBooking is pure and checks room/user lists', () => {
  const rooms = [{ id: 'r1', capacity: 4 }]; const users = [{ id: 'u1', locked: false }, { id: 'u2', locked: true }];
  assert.ok(validateAdminBooking(form({ roomId: 'r1', userId: 'u1', attendeeCount: '4' }), { rooms, users }).data);
  assert.ok(validateAdminBooking(form({ roomId: 'r1', userId: 'u2' }), { rooms, users }).errors.userId);
  assert.ok(validateAdminBooking(form({ roomId: 'r1', userId: 'u1', attendeeCount: '5' }), { rooms, users }).errors.attendeeCount);
});

test('real adapter sends the documented requests for edit, cancel, admin create and password change', async () => {
  const calls = [];
  const request = async (path, options = {}) => {
    calls.push({ path, method: options.method || 'GET', body: options.body });
    if (path === '/auth/change-password') return { changed: true };
    return { id: 7, roomId: 2, roomName: 'Aurora', userId: 3, userName: 'N', title: 'T', attendeeCount: 2, startTime: '2026-12-01T02:00:00.000Z', endTime: '2026-12-01T03:00:00.000Z', status: 'CONFIRMED' };
  };
  const adapter = createRealAdapter(request, contract);
  await adapter.updateMyBooking('7', { startAt: '2026-12-01T09:00:00+07:00', endAt: '2026-12-01T10:00:00+07:00', title: 'T', attendeeCount: 2 });
  await adapter.cancelMyBooking('7');
  await adapter.adminCreateBooking({ roomId: '2', userId: '3', startAt: '2026-12-01T09:00:00+07:00', endAt: '2026-12-01T10:00:00+07:00', title: 'T', attendeeCount: 2 });
  assert.deepEqual(await adapter.changePassword({ currentPassword: 'a-secret', newPassword: 'b-secret-2' }), { changed: true });
  assert.deepEqual(calls.map(call => `${call.method} ${call.path}`), ['PATCH /bookings/7', 'DELETE /bookings/7', 'POST /bookings', 'POST /auth/change-password']);
  assert.deepEqual(calls[0].body, { startTime: '2026-12-01T09:00:00+07:00', endTime: '2026-12-01T10:00:00+07:00', title: 'T', attendeeCount: 2 });
  assert.equal(calls[2].body.userId, 3); assert.equal(calls[2].body.roomId, 2);
  assert.deepEqual(Object.keys(calls[3].body).sort(), ['currentPassword', 'newPassword']);
  await assert.rejects(() => adapter.adminCreateBooking({ roomId: 'x', userId: '3', startAt: 'a', endAt: 'b' }), error => error.code === 'VALIDATION');
});

test('change password validation: all rules, and no password ever appears in an error message', () => {
  const ok = validatePasswordChange({ currentPassword: 'old-password', newPassword: 'new-password-1', confirmPassword: 'new-password-1' });
  assert.deepEqual(ok.data, { currentPassword: 'old-password', newPassword: 'new-password-1' });
  assert.ok(validatePasswordChange({ currentPassword: '', newPassword: 'new-password-1', confirmPassword: 'new-password-1' }).errors.currentPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'old-password', newPassword: 'short', confirmPassword: 'short' }).errors.newPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'same-password', newPassword: 'same-password', confirmPassword: 'same-password' }).errors.newPassword);
  assert.ok(validatePasswordChange({ currentPassword: 'old-password', newPassword: 'x'.repeat(73), confirmPassword: 'x'.repeat(73) }).errors.newPassword);
  const mismatch = validatePasswordChange({ currentPassword: 'old-password', newPassword: 'new-password-1', confirmPassword: 'new-password-2' });
  assert.ok(mismatch.errors.confirmPassword);
  for (const text of Object.values(mismatch.errors)) assert.ok(!text.includes('new-password') && !text.includes('old-password'));
});

test('demo change password rejects an unchanged password and accepts a different one', async () => {
  const { adapter } = await demo();
  await assert.rejects(() => adapter.changePassword({ currentPassword: 'abcdefgh', newPassword: 'abcdefgh' }), error => error.status === 400);
  assert.deepEqual(await adapter.changePassword({ currentPassword: 'abcdefgh', newPassword: 'abcdefgh2' }), { changed: true });
});

// ── Trạng thái kết nối ──
function harness(responses) {
  const phases = []; const timers = []; let index = 0;
  const fetchImpl = async () => { const next = responses[Math.min(index++, responses.length - 1)]; if (next === 'error') throw new Error('network'); return { status: next }; };
  const connectivity = createConnectivity({
    baseUrl: 'http://x', fetchImpl, onChange: phase => phases.push(phase),
    setTimer: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t; }, clearTimer: t => { if (t) t.live = false; },
  });
  // Chạy bộ hẹn giờ kiểm tra (>= 1000ms) gần nhất còn sống.
  const fire = async () => { const t = timers.filter(item => item.live && item.ms >= 1000).pop(); t.live = false; await t.fn(); await new Promise(resolve => setImmediate(resolve)); return t.ms; };
  return { connectivity, phases, fire };
}
test('connectivity: connecting → connected; HTTP 404/401 still means the Backend answered', async () => {
  const h = harness([404, 401]);
  assert.equal(h.connectivity.phase, 'connecting');
  await h.connectivity.start();
  assert.deepEqual(h.phases, ['connected']);
  h.connectivity.stop();
});
test('connectivity: loss, retrying with backoff and recovery; 5xx is "unavailable"; never leaves REAL', async () => {
  const h = harness([200, 'error', 'error', 200, 503, 200]);
  await h.connectivity.start();
  assert.equal(h.connectivity.phase, 'connected');
  await h.fire();
  assert.equal(h.connectivity.phase, 'lost');
  const wait1 = await h.fire();
  assert.equal(h.connectivity.phase, 'lost');
  const wait2 = await h.fire();
  assert.ok(wait2 >= wait1);
  assert.equal(h.connectivity.phase, 'connected');
  await h.fire();
  assert.equal(h.connectivity.phase, 'unavailable');
  await h.fire();
  assert.equal(h.connectivity.phase, 'connected');
  assert.ok(h.phases.includes('retrying'));
  assert.ok(h.phases.every(phase => ['connecting', 'connected', 'lost', 'retrying', 'unavailable'].includes(phase)));
  h.connectivity.stop();
});
test('connectivity: first failure is "retrying" (never connected before), and a reachable API response recovers it', async () => {
  const h = harness(['error', 'error', 200]);
  await h.connectivity.start();
  assert.equal(h.connectivity.phase, 'retrying');
  h.connectivity.reportReachable();
  assert.equal(h.connectivity.phase, 'connected');
  h.connectivity.stop();
});

test('store: session notice is set with the sign-out reason and cleared on sign-in; link state is independent from auth', () => {
  const store = makeStore();
  store.dispatch(signedIn({ id: '1', appRole: 'employee' }));
  store.dispatch(signedOut({ tone: 'warning', message: 'Hết phiên' }));
  assert.deepEqual(store.getState().auth.notice, { tone: 'warning', message: 'Hết phiên' });
  store.dispatch(linkChanged('lost'));
  assert.equal(store.getState().app.link, 'lost');
  store.dispatch(signedIn({ id: '1', appRole: 'employee' }));
  assert.equal(store.getState().auth.notice, null);
  store.dispatch(signedOut());
  assert.equal(store.getState().auth.notice, null);
});

test('capabilities: admin can create bookings in REAL only when the contract enables admin', () => {
  assert.equal(realCaps({ admin: true }).bookings.create.ok, true);
  assert.equal(realCaps({ admin: false }).bookings.create.ok, false);
});
