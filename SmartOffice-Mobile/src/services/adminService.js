const { AppError } = require('./apiClient');
const { capability } = require('../admin/capabilities');
const { validateUser, validateRoom, validateDevice, validateBookingTime, validateAdminBooking } = require('../admin/validation');
const { isControllableType } = require('../devices/deviceModel');

// Dịch vụ quản trị. Ba lớp bảo vệ ở phía Mobile (KHÔNG thay thế phân quyền của Backend):
//  1. vai trò: chỉ appRole === 'admin' mới gọi được bất kỳ hàm nào (kể cả đọc);
//  2. năng lực: thao tác phải được ma trận năng lực cho phép (REAL: Backend chưa phân quyền → bị chặn, KHÔNG gọi mạng);
//  3. chống gửi trùng: mỗi thao tác ghi có khóa theo (nhóm, thao tác, đối tượng); không tự retry.
function createAdminService(adapter, { getRole = () => null, getUserId = () => null } = {}) {
  const caps = adapter.adminSupport?.() || {};
  const needsPassword = !!adapter.adminNeedsPassword; // REAL: Backend cần mật khẩu ban đầu khi tạo tài khoản
  const inflight = new Set();
  const can = (group, op) => capability(caps, group, op);
  function gate(group, op) {
    if (getRole() !== 'admin') throw new AppError('FORBIDDEN_ROLE', 'Chỉ quản trị viên được thực hiện thao tác này.', 403);
    const cap = can(group, op);
    if (!cap.ok) throw new AppError('UNSUPPORTED', cap.reason);
  }
  const invalid = errors => { const error = new AppError('VALIDATION', Object.values(errors)[0], 0); error.fields = errors; return error; };
  const checked = outcome => { if (outcome.errors && Object.keys(outcome.errors).length) throw invalid(outcome.errors); return outcome.data; };
  async function write(group, op, target, fn) {
    gate(group, op);
    const key = `${group}.${op}:${target ?? 'new'}`;
    if (inflight.has(key)) throw new AppError('DUPLICATE_REQUEST', 'Yêu cầu đang được xử lý.');
    inflight.add(key);
    try { return await fn(); } finally { inflight.delete(key); }
  }
  const notSelf = (id, what) => { if (getUserId() !== null && String(id) === String(getUserId())) throw new AppError('CONFLICT', `Không thể ${what} chính tài khoản đang đăng nhập.`, 409); };
  const byName = (a, b) => String(a.fullName ?? a.name).localeCompare(String(b.fullName ?? b.name), 'vi');
  const settle = async (fn) => { try { return { state: 'ok', ...(await fn()) }; } catch (error) { if (error.status === 401) throw error; return { state: 'error', error: { code: error.code, message: error.message } }; } };

  return {
    support: caps,
    needsPassword,
    can,
    users: {
      async list() { gate('users', 'list'); return (await adapter.adminUsers()).sort(byName); },
      create: form => write('users', 'create', null, () => adapter.adminCreateUser(checked(validateUser(form, { requirePassword: needsPassword })))),
      update: (id, form) => write('users', 'update', id, () => { const data = checked(validateUser(form)); if (form.currentRole === 'admin' && data.role !== 'admin') notSelf(id, 'hạ quyền'); return adapter.adminUpdateUser(id, data); }),
      setLocked: (id, locked) => write('users', 'lock', id, () => { if (locked) notSelf(id, 'khóa'); return adapter.adminSetUserLocked(id, !!locked); }),
      remove: id => write('users', 'remove', id, () => { notSelf(id, 'xóa'); return adapter.adminDeleteUser(id); }),
    },
    rooms: {
      async list() { gate('rooms', 'list'); return (await adapter.rooms()).sort(byName); },
      create: form => write('rooms', 'create', null, () => adapter.adminCreateRoom(checked(validateRoom(form)))),
      update: (id, form) => write('rooms', 'update', id, () => adapter.adminUpdateRoom(id, checked(validateRoom(form)))),
      remove: id => write('rooms', 'remove', id, () => adapter.adminDeleteRoom(id)),
    },
    devices: {
      // Chỉ đèn (phạm vi đã xác nhận). Trạng thái hiển thị theo nguồn dữ liệu; REAL chỉ là "lệnh gần nhất", không phải xác nhận thiết bị.
      async list() { gate('devices', 'list'); return (await adapter.devices()).filter(item => isControllableType(item.type)).sort((a, b) => a.name.localeCompare(b.name, 'vi')); },
      create: form => write('devices', 'create', null, () => adapter.adminCreateDevice(checked(validateDevice(form)))),
      update: (id, form) => write('devices', 'update', id, () => { const data = checked(validateDevice({ ...form })); return adapter.adminUpdateDevice(id, { name: data.name, roomId: data.roomId, type: data.type }); }),
      assign: (id, roomId) => write('devices', 'assign', id, () => adapter.adminUpdateDevice(id, { roomId: roomId || null })),
      remove: id => write('devices', 'remove', id, () => adapter.adminDeleteDevice(id)),
    },
    bookings: {
      async list() { gate('bookings', 'list'); return (await adapter.adminBookings()).sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)); },
      // Tạo lịch hộ: kiểm tra phòng/người đặt trên dữ liệu vừa tải từ Backend; Backend vẫn quyết định trùng lịch, quá khứ, sức chứa.
      async create(form) {
        gate('bookings', 'create');
        const [rooms, users] = await Promise.all([adapter.rooms(), adapter.adminUsers()]);
        const data = checked(validateAdminBooking(form, { rooms, users }));
        return write('bookings', 'create', null, () => adapter.adminCreateBooking(data));
      },
      cancel: id => write('bookings', 'cancel', id, () => adapter.adminCancelBooking(id)),
      update: (id, form) => write('bookings', 'update', id, () => adapter.adminUpdateBooking(id, checked(validateBookingTime(form)))),
    },
    // Tổng quan: mỗi mục độc lập (một mục lỗi không làm mất mục khác). Mục bị chặn trả { state:'unavailable', reason } và KHÔNG gọi mạng.
    async overview() {
      if (getRole() !== 'admin') throw new AppError('FORBIDDEN_ROLE', 'Chỉ quản trị viên được thực hiện thao tác này.', 403);
      const section = (group, fn) => { const cap = can(group, 'list'); return cap.ok ? settle(fn) : Promise.resolve({ state: 'unavailable', reason: cap.reason }); };
      const trusted = !!adapter.deviceSupport?.().ack;
      const [rooms, devices, users, bookings] = await Promise.all([
        section('rooms', async () => { const list = await adapter.rooms(); const available = list.filter(item => item.status === 'available').length; const busy = list.filter(item => item.status === 'busy').length; return { total: list.length, available, busy, unknown: list.length - available - busy }; }),
        section('devices', async () => { const list = await adapter.devices(); const lights = list.filter(item => isControllableType(item.type)); return { total: list.length, lights: lights.length, on: lights.filter(item => item.power === 'on' && (!trusted || item.connectivity === 'online')).length, offline: trusted ? list.filter(item => item.connectivity === 'offline').length : null, trusted }; }),
        section('users', async () => { const list = await adapter.adminUsers(); return { total: list.length, admins: list.filter(item => item.role === 'admin').length, locked: list.filter(item => item.locked).length }; }),
        section('bookings', async () => { const list = await adapter.adminBookings(); const now = Date.now(); return { total: list.length, confirmed: list.filter(item => item.status === 'confirmed').length, upcoming: list.filter(item => item.status === 'confirmed' && Date.parse(item.startAt) > now).length }; }),
      ]);
      const attempted = [rooms, devices, users, bookings].filter(item => item.state !== 'unavailable');
      const failed = attempted.filter(item => item.state === 'error').length;
      const connection = !attempted.length ? 'unknown' : failed === 0 ? 'connected' : failed === attempted.length ? 'offline' : 'degraded';
      return { rooms, devices, users, bookings, connection };
    },
  };
}
module.exports = createAdminService;
