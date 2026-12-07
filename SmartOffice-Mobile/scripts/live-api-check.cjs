// Kiểm tra REAL API bằng đúng apiClient + realAdapter của Mobile, gọi Backend Smart Office thật.
// Dùng: LIVE_API_URL=http://<ip-lan>:3000 LIVE_EMAIL=... LIVE_PASSWORD=... node scripts/live-api-check.cjs   (tài khoản EMPLOYEE hoặc ADMIN thử nghiệm)
// KHÔNG lưu thông tin đăng nhập trong source. Script tạo 1 booking ở khung giờ ngẫu nhiên trong tương lai xa rồi HỦY lại (ghi vào DB của Backend!);
// chỉ chạy với Backend/DB thử nghiệm. Cần tối thiểu 1 phòng đã tồn tại.
const { createApiClient, AppError } = require('../src/services/apiClient');
const { createRealAdapter } = require('../src/services/realAdapter');
const contract = require('../src/config/backendContract');

const baseUrl = process.env.LIVE_API_URL; const email = process.env.LIVE_EMAIL; const password = process.env.LIVE_PASSWORD;
if (!baseUrl || !email || !password) { console.error('Thiếu LIVE_API_URL / LIVE_EMAIL / LIVE_PASSWORD'); process.exit(2); }
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const code = async fn => { try { await fn(); return 'ok'; } catch (error) { return error instanceof AppError ? `${error.code}/${error.status}` : `lỗi:${error.message}`; } };

(async () => {
  let token = null; let user = null; let expired = 0;
  const config = { baseUrl, timeoutMs: 12000, contract };
  const request = createApiClient({ config, getToken: () => token, onUnauthorized: () => { expired++; } });
  const adapter = createRealAdapter(request, contract);

  check('đăng nhập sai mật khẩu → 401', (await code(() => adapter.login({ email, password: `${password}-sai` }))) === 'UNAUTHORIZED/401');
  const login = await adapter.login({ email, password });
  token = login.accessToken; user = login.user;
  check('đăng nhập đúng → accessToken + user (id chuỗi), không có băm mật khẩu', typeof token === 'string' && token.split('.').length === 3 && typeof user.id === 'string' && !!user.fullName && !JSON.stringify(login).toLowerCase().includes('hash'), `role=${user.role}`);
  check('GET /auth/me khớp người đăng nhập', (await adapter.profile()).id === user.id);

  const rooms = await adapter.rooms();
  check('danh sách phòng', Array.isArray(rooms) && rooms.length > 0, `${rooms.length} phòng`);
  if (!rooms.length) { console.error('Backend chưa có phòng nào: không thể kiểm tra đặt phòng.'); process.exit(1); }
  const room = await adapter.room(rooms[0].id);
  check('chi tiết phòng (GET /rooms/:id)', room.id === rooms[0].id && room.name === rooms[0].name);
  check('phòng không tồn tại → 404', (await code(() => adapter.room('99999999'))) === 'NOT_FOUND/404');

  const day = 365 * 3 + Math.floor(Math.random() * 3000);
  const start = new Date(Date.now() + day * 86400000); start.setUTCHours(2, 0, 0, 0);
  const input = { roomId: room.id, title: 'Live API check', attendeeCount: 1, startAt: start.toISOString(), endAt: new Date(start.getTime() + 3600000).toISOString() };
  const created = await adapter.createBooking(input);
  check('tạo booking → CONFIRMED, lưu tên cuộc họp, danh tính từ JWT', created.status === 'confirmed' && created.roomId === room.id && created.title === 'Live API check' && created.userId === user.id, `id=${created.id}`);
  check('tạo trùng lịch → BOOKING_CONFLICT (HTTP 409)', (await code(() => adapter.createBooking({ ...input, startAt: new Date(start.getTime() + 1800000).toISOString(), endAt: new Date(start.getTime() + 5400000).toISOString() }))) === 'BOOKING_CONFLICT/409');
  check('giờ kết thúc ≤ bắt đầu → 400 kèm thông điệp server', (await code(() => adapter.createBooking({ ...input, endAt: input.startAt }))) === 'BAD_REQUEST/400');
  check('đặt trong quá khứ → 400 BOOKING_IN_PAST', (await code(() => adapter.createBooking({ ...input, startAt: '2020-01-01T02:00:00Z', endAt: '2020-01-01T03:00:00Z' }))) === 'BOOKING_IN_PAST/400');

  const mine = await adapter.bookings();
  check('booking của tôi chứa booking vừa tạo, đủ tên phòng và chỉ của chính mình', mine.some(item => item.id === created.id && item.roomName === room.name) && mine.every(item => item.userId === user.id), `${mine.length} booking`);
  const anonymous = await fetch(`${baseUrl}${contract.paths.bookings}`);
  check('GET /bookings không token → 401 (không lộ lịch của người khác)', anonymous.status === 401);
  check('hủy booking vừa tạo (dọn dữ liệu thử)', (await request(`${contract.paths.bookings}/${created.id}`, { method: 'DELETE' })).status === 'CANCELLED');

  const saved = token; token = 'khong.phai.jwt';
  check('token sai → 401 và kích hoạt hết phiên', (await code(() => adapter.rooms())) === 'UNAUTHORIZED/401' && expired === 1);
  token = saved;
  const unreachable = createRealAdapter(createApiClient({ config: { ...config, baseUrl: 'http://127.0.0.1:9', timeoutMs: 3000 }, getToken: () => token }), contract);
  check('server không kết nối được → NETWORK (không đặt phòng giả)', (await code(() => unreachable.createBooking(input))) === 'NETWORK/0');

  const failed = results.filter(ok => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} kiểm tra đạt${failed ? `, ${failed} LỖI` : ''}`);
  process.exit(failed ? 1 : 0);
})().catch(error => { console.error('LỖI KHÔNG MONG ĐỢI:', error.code || '', error.message); process.exit(1); });
