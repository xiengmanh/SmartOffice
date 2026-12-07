const { AppError } = require('./apiClient');
const { allCaps } = require('../admin/capabilities');

// Mock Backend cho quản trị (DEMO). Mô phỏng cả việc server kiểm tra vai trò: actor không phải admin → 403.
// Dữ liệu chỉ nằm trong bộ nhớ; KHÔNG bao giờ được dùng ở REAL MODE.
const nowIso = () => new Date().toISOString();
const seedUsers = () => [
  { id: 'demo-admin', fullName: 'Quản trị viên Demo', email: 'admin.demo@example.com', role: 'admin', locked: false, createdAt: '2026-11-01T02:00:00.000Z' },
  { id: 'demo-user', fullName: 'Người dùng Demo', email: 'demo@example.com', role: 'employee', locked: false, createdAt: '2026-11-02T02:00:00.000Z' },
  { id: 'demo-user-2', fullName: 'Trần Thị Mai', email: 'mai.demo@example.com', role: 'employee', locked: false, createdAt: '2026-11-05T02:00:00.000Z' },
  { id: 'demo-user-3', fullName: 'Lê Văn Hùng', email: 'hung.demo@example.com', role: 'employee', locked: true, createdAt: '2026-11-09T02:00:00.000Z' },
];
const seedBookings = () => {
  const day = offset => new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
  return [
    { id: 'demo-b-aurora', roomId: 'demo-aurora', roomName: 'Aurora', userId: 'demo-user-2', userName: 'Trần Thị Mai', title: 'Sprint review', startAt: `${day(1)}T09:00:00+07:00`, endAt: `${day(1)}T10:00:00+07:00`, status: 'confirmed' },
    { id: 'demo-b-focus', roomId: 'demo-focus', roomName: 'Focus', userId: 'demo-user-2', userName: 'Trần Thị Mai', title: 'Phỏng vấn ứng viên', startAt: `${day(2)}T14:00:00+07:00`, endAt: `${day(2)}T15:30:00+07:00`, status: 'confirmed' },
    { id: 'demo-b-old', roomId: 'demo-nexus', roomName: 'Nexus', userId: 'demo-user-2', userName: 'Trần Thị Mai', title: 'Họp tuần trước', startAt: `${day(-6)}T09:00:00+07:00`, endAt: `${day(-6)}T10:00:00+07:00`, status: 'completed' },
  ];
};
let counter = 0;
const nextId = prefix => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

// ctx: truy cập trạng thái dùng chung với mockAdapter (rooms, devices, bookings, users, actor) + before().
function createMockAdmin(ctx) {
  const guard = async (write = true) => {
    await ctx.before();
    const actor = ctx.actor();
    if (!actor || actor.role !== 'admin') throw new AppError('FORBIDDEN', 'DEMO: Backend từ chối vì tài khoản không phải ADMIN.', 403);
    if (!write) return;
    const scenario = ctx.scenario();
    if (scenario === 'forbidden') throw new AppError('FORBIDDEN', 'DEMO: Backend từ chối thao tác (403).', 403);
    if (scenario === 'admin-validation') throw new AppError('VALIDATION', 'DEMO: Backend từ chối dữ liệu (422).', 422);
  };
  const missing = what => new AppError('NOT_FOUND', `DEMO: không tìm thấy ${what}.`, 404);
  const clone = list => list.map(item => ({ ...item }));
  const admins = () => ctx.users.filter(item => item.role === 'admin' && !item.locked);
  return {
    adminSupport: () => allCaps(),

    async adminUsers() { await guard(false); return ctx.scenario() === 'empty' ? [] : clone(ctx.users); },
    async adminCreateUser(input) {
      await guard();
      if (ctx.users.some(item => item.email.toLowerCase() === input.email.toLowerCase())) throw new AppError('CONFLICT', 'DEMO: email đã tồn tại.', 409);
      const user = { id: nextId('demo-user'), fullName: input.fullName, email: input.email, role: input.role, locked: false, createdAt: nowIso() };
      ctx.users = [...ctx.users, user]; return { ...user };
    },
    async adminUpdateUser(id, patch) {
      await guard();
      const found = ctx.users.find(item => item.id === id); if (!found) throw missing('người dùng');
      if (patch.email && ctx.users.some(item => item.id !== id && item.email.toLowerCase() === patch.email.toLowerCase())) throw new AppError('CONFLICT', 'DEMO: email đã tồn tại.', 409);
      if (found.role === 'admin' && patch.role === 'employee' && (found.id === ctx.actor().id || admins().length <= 1)) throw new AppError('CONFLICT', 'DEMO: không thể hạ quyền chính mình hoặc quản trị viên cuối cùng.', 409);
      const user = { ...found, ...patch }; ctx.users = ctx.users.map(item => (item.id === id ? user : item)); return { ...user };
    },
    async adminSetUserLocked(id, locked) {
      await guard();
      const found = ctx.users.find(item => item.id === id); if (!found) throw missing('người dùng');
      if (locked && (found.id === ctx.actor().id || (found.role === 'admin' && admins().length <= 1))) throw new AppError('CONFLICT', 'DEMO: không thể khóa chính mình hoặc quản trị viên cuối cùng.', 409);
      const user = { ...found, locked }; ctx.users = ctx.users.map(item => (item.id === id ? user : item)); return { ...user };
    },
    async adminDeleteUser(id) {
      await guard();
      const found = ctx.users.find(item => item.id === id); if (!found) throw missing('người dùng');
      if (found.id === ctx.actor().id || (found.role === 'admin' && admins().length <= 1)) throw new AppError('CONFLICT', 'DEMO: không thể xóa chính mình hoặc quản trị viên cuối cùng.', 409);
      ctx.users = ctx.users.filter(item => item.id !== id); return { id };
    },

    async adminCreateRoom(input) {
      await guard();
      if (ctx.rooms.some(item => item.name.toLowerCase() === input.name.toLowerCase())) throw new AppError('CONFLICT', 'DEMO: tên phòng đã tồn tại.', 409);
      const room = { id: nextId('demo-room'), name: input.name, capacity: input.capacity, status: input.status, location: undefined, amenities: [] };
      ctx.rooms = [...ctx.rooms, room]; return { ...room };
    },
    async adminUpdateRoom(id, patch) {
      await guard();
      const found = ctx.rooms.find(item => item.id === id); if (!found) throw missing('phòng');
      if (patch.name && ctx.rooms.some(item => item.id !== id && item.name.toLowerCase() === patch.name.toLowerCase())) throw new AppError('CONFLICT', 'DEMO: tên phòng đã tồn tại.', 409);
      const room = { ...found, ...patch }; ctx.rooms = ctx.rooms.map(item => (item.id === id ? room : item)); return { ...room };
    },
    async adminDeleteRoom(id) {
      await guard();
      if (!ctx.rooms.some(item => item.id === id)) throw missing('phòng');
      if (ctx.devices.some(item => item.roomId === id)) throw new AppError('CONFLICT', 'DEMO: phòng còn thiết bị; hãy chuyển hoặc xóa thiết bị trước.', 409);
      if (ctx.bookings.some(item => item.roomId === id && item.status === 'confirmed')) throw new AppError('CONFLICT', 'DEMO: phòng còn lịch đặt đang hiệu lực; hãy hủy lịch trước.', 409);
      ctx.rooms = ctx.rooms.filter(item => item.id !== id); return { id };
    },

    async adminCreateDevice(input) {
      await guard();
      if (ctx.devices.some(item => item.code.toUpperCase() === input.code.toUpperCase())) throw new AppError('CONFLICT', 'DEMO: mã thiết bị đã tồn tại.', 409);
      if (input.roomId && !ctx.rooms.some(item => item.id === input.roomId)) throw missing('phòng');
      const device = { id: nextId('demo-device'), code: input.code, name: input.name, type: input.type || 'light', roomId: input.roomId || null, power: 'off', connectivity: 'online', powerSource: 'device', updatedAt: nowIso() };
      ctx.devices = [...ctx.devices, device]; return { ...device };
    },
    async adminUpdateDevice(id, patch) {
      await guard();
      const found = ctx.devices.find(item => item.id === id); if (!found) throw missing('thiết bị');
      if (patch.roomId && !ctx.rooms.some(item => item.id === patch.roomId)) throw missing('phòng');
      const device = { ...found, ...patch }; ctx.devices = ctx.devices.map(item => (item.id === id ? device : item)); return { ...device };
    },
    async adminDeleteDevice(id) {
      await guard();
      if (!ctx.devices.some(item => item.id === id)) throw missing('thiết bị');
      ctx.devices = ctx.devices.filter(item => item.id !== id); return { id };
    },

    async adminBookings() { await guard(false); return ctx.scenario() === 'empty' ? [] : clone(ctx.bookings); },
    // DEMO: admin đặt hộ người dùng (không đặt cho tài khoản bị khóa), cùng quy tắc trùng lịch với Backend.
    async adminCreateBooking(input) {
      await guard();
      const room = ctx.rooms.find(item => item.id === input.roomId); if (!room) throw missing('phòng');
      const target = ctx.users.find(item => item.id === input.userId);
      if (!target || target.locked) throw new AppError('NOT_FOUND', 'DEMO: không tìm thấy người dùng hợp lệ để đặt hộ.', 404);
      if (ctx.scenario() === 'conflict' || ctx.bookings.some(item => item.status === 'confirmed' && item.roomId === input.roomId && Date.parse(input.startAt) < Date.parse(item.endAt) && Date.parse(input.endAt) > Date.parse(item.startAt))) throw new AppError('BOOKING_CONFLICT', 'DEMO: khung giờ đã có lịch đặt.', 409);
      const booking = { id: nextId('demo-b'), roomId: room.id, roomName: room.name, userId: target.id, userName: target.fullName, title: input.title, startAt: input.startAt, endAt: input.endAt, ...(Number.isInteger(input.attendeeCount) ? { attendeeCount: input.attendeeCount } : {}), status: 'confirmed' };
      ctx.bookings = [...ctx.bookings, booking]; return { ...booking };
    },
    async adminCancelBooking(id) {
      await guard();
      const found = ctx.bookings.find(item => item.id === id); if (!found) throw missing('lịch đặt');
      if (found.status !== 'confirmed') throw new AppError('CONFLICT', 'DEMO: chỉ hủy được lịch đang hiệu lực.', 409);
      const booking = { ...found, status: 'cancelled' }; ctx.bookings = ctx.bookings.map(item => (item.id === id ? booking : item)); return { ...booking };
    },
    async adminUpdateBooking(id, { startAt, endAt }) {
      await guard();
      const found = ctx.bookings.find(item => item.id === id); if (!found) throw missing('lịch đặt');
      if (found.status !== 'confirmed') throw new AppError('CONFLICT', 'DEMO: chỉ sửa được lịch đang hiệu lực.', 409);
      if (ctx.bookings.some(item => item.id !== id && item.status === 'confirmed' && item.roomId === found.roomId && Date.parse(startAt) < Date.parse(item.endAt) && Date.parse(endAt) > Date.parse(item.startAt))) throw new AppError('BOOKING_CONFLICT', 'DEMO: khung giờ đã có lịch đặt.', 409);
      const booking = { ...found, startAt, endAt }; ctx.bookings = ctx.bookings.map(item => (item.id === id ? booking : item)); return { ...booking };
    },
  };
}
module.exports = { createMockAdmin, seedUsers, seedBookings };
