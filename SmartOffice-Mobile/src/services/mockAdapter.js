const { AppError } = require('./apiClient');
const { officeDate } = require('../utils/validation');
const { createMockAdmin, seedUsers, seedBookings } = require('./mockAdmin');
const rooms = [
  { id: 'demo-aurora', name: 'Aurora', location: 'Tầng 3 · Khu sáng tạo', capacity: 8, status: 'available', amenities: ['Màn hình 4K', 'Whiteboard', 'Video call'], description: 'Không gian sáng, yên tĩnh cho những ý tưởng mới.', accent: '#225A50', number: '301' },
  { id: 'demo-nexus', name: 'Nexus', location: 'Tầng 2 · Khu cộng tác', capacity: 12, status: 'busy', amenities: ['Máy chiếu', 'Video call'], description: 'Phòng họp lớn dành cho nhóm liên phòng ban.', accent: '#59618A', number: '202' },
  { id: 'demo-focus', name: 'Focus', location: 'Tầng 3 · Khu yên tĩnh', capacity: 4, status: 'available', amenities: ['Whiteboard', 'Wi-Fi'], description: 'Góc làm việc tập trung cho những cuộc trao đổi nhỏ.', accent: '#996C46', number: '305' },
];
// Vị trí check-in DEMO (khớp mã trên thẻ giả trong src/nfc/mockNfcAdapter.js). Chỉ là dữ liệu minh họa.
const locations = [
  ...rooms.map(room => ({ id: room.id, type: 'room', code: `ROOM-${room.number}`, name: room.name, description: room.location })),
  { id: 'demo-office-f3', type: 'office', code: 'OFFICE-F3', name: 'Khu làm việc chung', description: 'Tầng 3 · Khu sáng tạo' },
];
// Thiết bị DEMO (chỉ đèn). Dữ liệu minh họa, không có thiết bị thật phía sau. powerSource='device' mô phỏng việc thiết bị tự báo lại trạng thái.
const deviceSeeds = [
  { id: 'demo-light-aurora-main', code: 'DEMO-LIGHT-A1', name: 'Đèn trần chính', type: 'light', roomId: 'demo-aurora', power: 'off', connectivity: 'online' },
  { id: 'demo-light-aurora-board', code: 'DEMO-LIGHT-A2', name: 'Đèn khu trình chiếu', type: 'light', roomId: 'demo-aurora', power: 'on', connectivity: 'online' },
  { id: 'demo-light-nexus-main', code: 'DEMO-LIGHT-N1', name: 'Đèn trần phòng Nexus', type: 'light', roomId: 'demo-nexus', power: 'off', connectivity: 'offline' },
  { id: 'demo-light-focus-main', code: 'DEMO-LIGHT-F1', name: 'Đèn bàn họp Focus', type: 'light', roomId: 'demo-focus', power: 'off', connectivity: 'online' },
];
const freshDevices = () => deviceSeeds.map(item => ({ ...item, powerSource: 'device', updatedAt: new Date().toISOString() }));
function createMockAdapter({ getScenario = () => 'normal', latency = 450, nfcControl = null } = {}) {
  let checkins = [];
  let devices = freshDevices();
  let roomList = rooms.map(item => ({ ...item }));
  let users = seedUsers();
  let actorId = 'demo-user';
  const actor = () => users.find(item => item.id === actorId) || null;
  const ackLatency = Math.round(latency * 1.5);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  let bookings = [{ id: 'demo-meeting', roomId: rooms[1].id, roomName: 'Nexus', title: 'Planning · Smart Office', startAt: `${officeDate()}T23:00:00+07:00`, endAt: `${officeDate()}T23:30:00+07:00`, attendeeCount: 6, status: 'confirmed', userId: 'demo-user', userName: 'Người dùng Demo' }, ...seedBookings()];
  const user = { id: 'demo-user', fullName: 'Người dùng Demo', email: 'demo@example.com', role: 'employee' };
  async function before() {
    await new Promise(resolve => setTimeout(resolve, latency));
    const scenario = getScenario();
    if (scenario === 'offline') throw new AppError('NETWORK', 'DEMO: mô phỏng mất kết nối.');
    if (scenario === 'error') throw new AppError('HTTP_ERROR', 'DEMO: mô phỏng dịch vụ lỗi.', 503);
    if (scenario === 'unauthorized') throw new AppError('UNAUTHORIZED', 'DEMO: phiên đăng nhập đã hết hạn.', 401);
  }
  return {
    // DEMO: hai tài khoản mẫu. Vai trò do Mock Backend quyết định theo email (admin.demo@example.com); REAL MODE không dùng đường này.
    async login({ email }) {
      await before();
      const known = users.find(item => item.email.toLowerCase() === email.toLowerCase());
      if (known?.locked) throw new AppError('ACCOUNT_LOCKED', 'DEMO: tài khoản đã bị khóa.', 403);
      const account = known || { ...user, email };
      actorId = account.id;
      return { accessToken: null, user: { id: account.id, fullName: account.fullName, email: account.email, role: account.role } };
    },
    async profile() { await before(); return { ...user }; },
    async rooms() { await before(); return getScenario() === 'empty' ? [] : roomList.map(room => ({ ...room })); },
    async room(id) { await before(); const room = roomList.find(item => item.id === id); if (!room) throw new AppError('NOT_FOUND', 'Không tìm thấy phòng DEMO.', 404); return { ...room }; },
    async bookings() { await before(); return getScenario() === 'empty' ? [] : bookings.filter(item => item.userId === actorId).map(item => ({ ...item })); },
    async createBooking(input) {
      await before();
      if (getScenario() === 'timeout') throw new AppError('TIMEOUT', 'DEMO: chưa xác định kết quả; xem Lịch của tôi trước khi gửi lại.');
      if (getScenario() === 'conflict' || bookings.some(item => item.roomId === input.roomId && Date.parse(input.startAt) < Date.parse(item.endAt) && Date.parse(input.endAt) > Date.parse(item.startAt))) {
        throw new AppError('BOOKING_CONFLICT', 'DEMO: khung giờ đã có lịch đặt.', 409);
      }
      const item = { ...input, id: `demo-${Date.now()}-${bookings.length}`, roomName: roomList.find(room => room.id === input.roomId)?.name, userId: actorId, userName: actor()?.fullName, status: 'confirmed' };
      bookings = [...bookings, item];
      return item;
    },
    // DEMO: chủ lịch sửa/hủy lịch của mình (cùng quy tắc với Backend: người khác → 404; lịch không còn hiệu lực → 409).
    async updateMyBooking(id, input) {
      await before();
      const found = bookings.find(item => item.id === id && item.userId === actorId);
      if (!found) throw new AppError('NOT_FOUND', 'DEMO: không tìm thấy lịch đặt.', 404);
      if (found.status !== 'confirmed' || Date.parse(found.endAt) < Date.now()) throw new AppError('BOOKING_NOT_ACTIVE', 'DEMO: chỉ thao tác được với lịch đang hiệu lực.', 409);
      if (getScenario() === 'conflict' || bookings.some(item => item.id !== id && item.status === 'confirmed' && item.roomId === found.roomId && Date.parse(input.startAt) < Date.parse(item.endAt) && Date.parse(input.endAt) > Date.parse(item.startAt))) {
        throw new AppError('BOOKING_CONFLICT', 'DEMO: khung giờ đã có lịch đặt.', 409);
      }
      const next = { ...found, startAt: input.startAt, endAt: input.endAt, ...(input.title ? { title: input.title } : {}), ...(Number.isInteger(input.attendeeCount) ? { attendeeCount: input.attendeeCount } : {}) };
      bookings = bookings.map(item => (item.id === id ? next : item));
      return { ...next };
    },
    async cancelMyBooking(id) {
      await before();
      const found = bookings.find(item => item.id === id && item.userId === actorId);
      if (!found) throw new AppError('NOT_FOUND', 'DEMO: không tìm thấy lịch đặt.', 404);
      if (found.status !== 'confirmed' || Date.parse(found.endAt) < Date.now()) throw new AppError('BOOKING_NOT_ACTIVE', 'DEMO: chỉ thao tác được với lịch đang hiệu lực.', 409);
      const next = { ...found, status: 'cancelled' };
      bookings = bookings.map(item => (item.id === id ? next : item));
      return { ...next };
    },
    // DEMO: không có mật khẩu thật; chỉ áp dụng quy tắc "mật khẩu mới phải khác mật khẩu hiện tại" như Backend.
    async changePassword({ currentPassword, newPassword }) {
      await before();
      if (currentPassword === newPassword) throw new AppError('HTTP_ERROR', 'Mật khẩu mới phải khác mật khẩu hiện tại.', 400);
      return { changed: true };
    },
    // ── Thiết bị DEMO. Kịch bản device-* chỉ ảnh hưởng lệnh điều khiển (Hồ sơ → Công cụ kiểm thử). ──
    deviceSupport: () => ({ list: true, control: true, ack: true }),
    async devices() { await before(); return getScenario() === 'empty' ? [] : devices.map(item => ({ ...item })); },
    async sendDeviceCommand({ deviceId }) {
      await before();
      const found = devices.find(item => item.id === deviceId);
      if (!found) throw new AppError('NOT_FOUND', 'DEMO: không tìm thấy thiết bị.', 404);
      const scenario = getScenario();
      if (scenario === 'device-offline' || found.connectivity === 'offline') throw new AppError('DEVICE_OFFLINE', 'DEMO: thiết bị đang offline nên không nhận lệnh.', 409);
      if (scenario === 'device-rejected') throw new AppError('COMMAND_REJECTED', 'DEMO: Backend từ chối lệnh (không đủ quyền điều khiển thiết bị này).', 403);
      if (scenario === 'device-timeout') { await sleep(latency); throw new AppError('TIMEOUT', 'DEMO: chưa xác định kết quả; hãy làm mới trạng thái trước khi gửi lại.'); }
      return { accepted: true };
    },
    // Mô phỏng phản hồi trạng thái từ ESP32 (state ack theo dự thảo MQTT). Trạng thái chỉ đổi SAU phản hồi hợp lệ.
    async awaitDeviceState({ deviceId, commandId, desired, settings }) {
      const scenario = getScenario();
      await sleep(ackLatency);
      if (scenario === 'device-noack') { await sleep(latency); throw new AppError('ACK_TIMEOUT', 'DEMO: thiết bị không phản hồi trạng thái.'); }
      const report = { commandId, deviceId, state: desired.toUpperCase(), online: true, timestamp: new Date().toISOString(), ...(settings ? { settings: { ...settings } } : {}) };
      if (scenario === 'device-invalid') return { ...report, state: 'MAYBE' };
      devices = devices.map(item => (item.id === deviceId ? { ...item, power: desired, updatedAt: report.timestamp } : item));
      return report;
    },
    // NFC check-in (DEMO). Mock Backend: không phải xác thực thật. Kết quả server do nfcControl điều khiển.
    async resolveLocation({ type, code }) {
      await before();
      const location = locations.find(item => item.type === type && item.code === code);
      if (!location) throw new AppError('NOT_FOUND', 'DEMO: thẻ không thuộc hệ thống Smart Office.', 404);
      return { ...location };
    },
    async checkIn(input) {
      await before();
      const existing = checkins.find(item => item.requestId === input.requestId);
      if (existing) return { ...existing.result }; // idempotent theo requestId, như đề xuất trong NFC_CHECKIN_API_DRAFT.md
      const outcome = nfcControl?.get().server ?? 'success';
      if (outcome === 'rejected') throw new AppError('CHECKIN_NOT_ALLOWED', 'DEMO: bạn chưa có lịch họp tại phòng này nên chưa thể check-in.', 403);
      if (outcome === 'error') throw new AppError('HTTP_ERROR', 'DEMO: mô phỏng dịch vụ lỗi.', 503);
      const location = locations.find(item => item.type === input.type && item.code === input.code);
      if (!location) throw new AppError('NOT_FOUND', 'DEMO: thẻ không thuộc hệ thống Smart Office.', 404);
      const result = { id: `demo-checkin-${Date.now()}-${checkins.length}`, status: 'checked_in', locationId: location.id, locationType: location.type, locationName: location.name, checkedInAt: new Date().toISOString() };
      checkins = [...checkins, { requestId: input.requestId, result }];
      return { ...result };
    },
    ...createMockAdmin({
      before, scenario: getScenario, actor,
      get rooms() { return roomList; }, set rooms(value) { roomList = value; },
      get devices() { return devices; }, set devices(value) { devices = value; },
      get bookings() { return bookings; }, set bookings(value) { bookings = value; },
      get users() { return users; }, set users(value) { users = value; },
    }),
    reset() { bookings = seedBookings(); checkins = []; devices = freshDevices(); roomList = rooms.map(item => ({ ...item })); users = seedUsers(); actorId = 'demo-user'; },
  };
}
module.exports = { createMockAdapter };
