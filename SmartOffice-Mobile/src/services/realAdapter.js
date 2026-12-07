const { AppError } = require('./apiClient');
const { realCaps } = require('../admin/capabilities');

// Real Adapter cho Backend Smart Office (docs/architecture/API_CONTRACT.md). Chuyển phản hồi Backend → model nội bộ của Mobile.
// Dữ liệu sai kiểu/thiếu trường bị từ chối bằng AppError('SCHEMA'), không bao giờ trở thành "thành công giả".
// Phân quyền (ADMIN/EMPLOYEE) do Backend thực thi; adapter không tự suy diễn quyền.
const schema = message => new AppError('SCHEMA', message);
const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
const isId = value => (Number.isSafeInteger(value) && value > 0) || (typeof value === 'string' && value.length > 0);
const isText = value => typeof value === 'string' && value.length > 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const toNumericId = value => { const number = Number(value); return Number.isSafeInteger(number) && number > 0 ? number : null; };
const fill = (path, values) => Object.entries(values).reduce((text, [key, value]) => text.replace(`:${key}`, encodeURIComponent(String(value))), path);

function object(value, fields) {
  if (!isObject(value) || fields.some(field => value[field] === undefined || value[field] === null)) throw schema('Dữ liệu API thiếu trường bắt buộc; cần kiểm tra contract.');
  return value;
}
function array(value, what) {
  if (!Array.isArray(value)) throw schema(`Danh sách ${what} từ API không đúng định dạng mảng đã xác minh.`);
  return value;
}
function strings(value, fields) {
  if (fields.some(field => !isText(value[field]))) throw schema('Kiểu dữ liệu API không khớp model Mobile.');
  return value;
}

// Backend: { id:number, email, fullName, role:'ADMIN'|'EMPLOYEE', locked, createdAt }. role giữ nguyên để resolveRole đối chiếu JWT.
function user(value) {
  object(value, ['id', 'fullName']);
  if (!isId(value.id) || !isText(value.fullName)) throw schema('Thông tin người dùng không hợp lệ.');
  return { id: String(value.id), fullName: value.fullName, email: isText(value.email) ? value.email : undefined, role: isText(value.role) ? value.role : undefined };
}
// Dạng dùng cho màn quản trị: vai trò chữ thường, cờ khóa, ngày tạo.
function adminUser(value) {
  const base = user(value);
  const role = typeof value.role === 'string' ? value.role.trim().toLowerCase() : '';
  if (role !== 'admin' && role !== 'employee') throw schema('Vai trò người dùng không hợp lệ.');
  return { ...base, role, locked: value.locked === true, createdAt: isText(value.createdAt) ? value.createdAt : undefined };
}
// Trạng thái phòng: AVAILABLE → trống, BUSY → đang dùng; giá trị khác hiển thị "chưa rõ", không đoán nghĩa.
const ROOM_STATUS = { AVAILABLE: 'available', BUSY: 'busy' };
function room(value) {
  object(value, ['id', 'name', 'capacity']);
  if (!isId(value.id) || !isText(value.name) || !Number.isInteger(value.capacity) || value.capacity < 1) throw schema('Dữ liệu phòng không hợp lệ theo adapter Mobile.');
  const raw = typeof value.status === 'string' ? value.status : '';
  return { id: String(value.id), name: value.name, capacity: value.capacity, status: ROOM_STATUS[raw.toUpperCase()] || 'unknown', rawStatus: raw || undefined };
}
const BOOKING_STATUS = { CONFIRMED: 'confirmed', CANCELLED: 'cancelled', COMPLETED: 'completed' };
function booking(value, roomNames = {}) {
  object(value, ['id', 'roomId', 'startTime', 'endTime', 'status']);
  const startAt = Date.parse(value.startTime); const endAt = Date.parse(value.endTime);
  if (!isId(value.id) || !isId(value.roomId) || !isText(value.status) || !Number.isFinite(startAt) || !Number.isFinite(endAt) || startAt >= endAt) throw schema('Dữ liệu booking không hợp lệ.');
  const roomId = String(value.roomId);
  return {
    id: String(value.id), roomId, roomName: isText(value.roomName) ? value.roomName : roomNames[roomId],
    startAt: new Date(startAt).toISOString(), endAt: new Date(endAt).toISOString(),
    status: BOOKING_STATUS[value.status.toUpperCase()] || value.status.toLowerCase(),
    ...(isText(value.title) ? { title: value.title } : {}),
    ...(Number.isInteger(value.attendeeCount) ? { attendeeCount: value.attendeeCount } : {}),
    ...(value.userId != null ? { userId: String(value.userId) } : {}), ...(isText(value.userName) ? { userName: value.userName } : {}),
  };
}

const power = raw => { const text = typeof raw === 'string' ? raw.trim().toUpperCase() : ''; return text === 'ON' ? 'on' : text === 'OFF' ? 'off' : null; };
// Thiết bị Backend: { id, deviceCode, name, type, roomId|null, desiredState, reportedState, online, lastSeenAt }.
//  - reportedState có giá trị = CHÍNH thiết bị đã báo lại (powerSource 'device').
//  - chưa có reportedState: chỉ biết lệnh gần nhất đã phát (desiredState) → powerSource 'backend' ("chưa xác nhận").
function device(value) {
  object(value, ['id', 'deviceCode', 'name', 'type']);
  if (!isId(value.id) || !isText(value.deviceCode) || !isText(value.name) || !isText(value.type)) throw schema('Dữ liệu thiết bị không hợp lệ theo adapter Mobile.');
  if (value.roomId !== null && value.roomId !== undefined && !isId(value.roomId)) throw schema('roomId của thiết bị không hợp lệ.');
  const reported = power(value.reportedState);
  // Backend (05/12/2026) trả `connectivity` đã kiểm chứng: ONLINE | OFFLINE | UNKNOWN (bằng chứng cũ/hết hạn, hoặc Backend mất broker).
  const fromBackend = typeof value.connectivity === 'string' ? value.connectivity.trim().toLowerCase() : '';
  const connectivity = ['online', 'offline', 'unknown'].includes(fromBackend) ? fromBackend
    : value.online === true ? 'online' : value.online === false ? 'offline' : 'unknown';
  return {
    id: String(value.id), code: value.deviceCode, name: value.name, type: value.type.trim().toLowerCase(), roomId: value.roomId == null ? null : String(value.roomId),
    power: reported || power(value.desiredState) || 'unknown', connectivity, powerSource: reported ? 'device' : 'backend',
    rawStatus: reported ? reported.toUpperCase() : undefined, updatedAt: isText(value.lastSeenAt) ? value.lastSeenAt : null,
    // Cài đặt (AC: temperature, FAN: speed): ưu tiên giá trị thiết bị đã báo; nếu chưa có thì là cài đặt của lệnh gần nhất (chưa xác nhận).
    settings: settingsOf(value.reportedSettings) || settingsOf(value.desiredSettings), settingsSource: settingsOf(value.reportedSettings) ? 'device' : settingsOf(value.desiredSettings) ? 'backend' : null,
    // Cảm biến: giá trị đo mới nhất do thiết bị gửi.
    ...(isObject(value.telemetry) && typeof value.telemetry.temperature === 'number' ? { telemetry: { temperature: value.telemetry.temperature, humidity: value.telemetry.humidity, recordedAt: value.telemetry.recordedAt } } : {}),
  };
}
// Cài đặt thiết bị từ Backend → { temperature?: number, speed?: 'low'|'medium'|'high' } hoặc null. Giá trị lạ bị bỏ.
function settingsOf(raw) {
  if (!isObject(raw)) return null;
  const out = {};
  if (Number.isInteger(raw.temperature) && raw.temperature >= 16 && raw.temperature <= 30) out.temperature = raw.temperature;
  const speed = typeof raw.speed === 'string' ? raw.speed.trim().toLowerCase() : '';
  if (['low', 'medium', 'high'].includes(speed)) out.speed = speed;
  return Object.keys(out).length ? out : null;
}
// Môi trường phòng: { roomId, temperature, humidity, recordedAt, stale }. Số liệu sai kiểu bị từ chối, không đoán.
function environmentOf(value) {
  object(value, ['roomId', 'temperature', 'humidity', 'recordedAt']);
  if (!isId(value.roomId) || typeof value.temperature !== 'number' || typeof value.humidity !== 'number' || !isText(value.recordedAt)) throw schema('Dữ liệu môi trường không hợp lệ.');
  return { roomId: String(value.roomId), temperature: value.temperature, humidity: value.humidity, recordedAt: value.recordedAt, stale: value.stale === true };
}

// ── NFC check-in: đã ra khỏi phạm vi sản phẩm; luôn bị chặn (không có đường dẫn trong contract). ──
function checkInPaths(contract) {
  const config = contract.checkIn;
  const paths = config?.paths || {};
  if (!config?.confirmed || !paths.resolve || !paths.submit) throw new AppError('CONFIG', 'Tính năng check-in NFC hiện không khả dụng.');
  if ([paths.resolve, paths.submit].some(path => !path.startsWith('/') || path.startsWith('//'))) throw new AppError('CONFIG', 'Đường dẫn check-in phải là đường dẫn tương đối bắt đầu bằng /.');
  return paths;
}
const CHECKIN_MESSAGES = { 403: 'Bạn chưa được phép check-in tại vị trí này.', 404: 'Thẻ không thuộc hệ thống Smart Office.', 409: 'Bạn đã check-in tại vị trí này.', 422: 'Thẻ không hợp lệ hoặc đã hết hạn.' };
async function checkinRequest(request, path, body) {
  try { return await request(path, { method: 'POST', body }); } catch (error) {
    if (error instanceof AppError && CHECKIN_MESSAGES[error.status]) throw new AppError(error.code, CHECKIN_MESSAGES[error.status], error.status);
    throw error;
  }
}
function location(value) {
  strings(object(value, ['id', 'type', 'name']), ['id', 'type', 'name']);
  if (!['room', 'office'].includes(value.type)) throw new AppError('SCHEMA', 'Loại vị trí check-in không hợp lệ.');
  return value;
}

function createRealAdapter(request, contract, { pollMs = 600 } = {}) {
  const paths = contract.paths;
  const caps = contract.capabilities || {};
  const adminOn = !!caps.admin;
  const roomList = async () => array(await request(paths.rooms), 'phòng').map(room);
  const adminOnly = () => { if (!adminOn) throw new AppError('UNSUPPORTED', 'Thao tác quản trị hiện bị khóa trong cấu hình hệ thống.'); };
  const write = (path, method, body) => request(path, { method, ...(body !== undefined ? { body } : {}) });
  const noValue = value => value === undefined || value === null || value === '';

  return {
    async login(input) {
      const data = object(await request(paths.login, { method: 'POST', body: input, auth: false }), ['access_token', 'user']);
      if (!isText(data.access_token)) throw schema('Access token không hợp lệ.');
      return { accessToken: data.access_token, user: user(data.user) };
    },
    // GET /auth/me: kiểm tra phiên với Backend (token còn hiệu lực, tài khoản chưa bị khóa) khi mở lại ứng dụng.
    async profile() {
      if (!paths.profile) throw new AppError('UNSUPPORTED', 'Hồ sơ người dùng chưa khả dụng.');
      return user(await request(paths.profile));
    },
    rooms: roomList,
    async room(id) {
      if (paths.roomDetail) return room(await request(fill(paths.roomDetail, { id })));
      const found = (await roomList()).find(item => item.id === String(id));
      if (!found) throw new AppError('NOT_FOUND', 'Dữ liệu không còn tồn tại.', 404);
      return found;
    },
    // Lịch của CHÍNH tôi (kể cả khi là ADMIN): Backend lọc theo JWT, không lọc ở client.
    async bookings() {
      return array(await request(paths.myBookings || paths.bookings), 'booking').filter(item => isObject(item) && item.roomId != null).map(item => booking(item));
    },
    // Danh tính lấy từ JWT ở Backend (không gửi userId). 409 BOOKING_CONFLICT = trùng lịch. Không retry.
    async createBooking(input) {
      const body = { roomId: toNumericId(input.roomId), startTime: input.startAt, endTime: input.endAt };
      if (!body.roomId) throw new AppError('VALIDATION', 'Phòng không hợp lệ.');
      if (caps.bookingDetails) { if (isText(input.title)) body.title = input.title; if (Number.isInteger(input.attendeeCount)) body.attendeeCount = input.attendeeCount; }
      return booking(await request(paths.createBooking, { method: 'POST', body }));
    },
    // Chủ lịch sửa/hủy lịch của chính mình. Backend: người khác sở hữu → 404; lịch đã hủy/đã kết thúc → 409 BOOKING_NOT_ACTIVE.
    async updateMyBooking(id, input) {
      const body = { startTime: input.startAt, endTime: input.endAt };
      if (isText(input.title)) body.title = input.title;
      if (Number.isInteger(input.attendeeCount)) body.attendeeCount = input.attendeeCount;
      return booking(await write(`${paths.bookings}/${encodeURIComponent(id)}`, 'PATCH', body));
    },
    async cancelMyBooking(id) { return booking(await write(`${paths.bookings}/${encodeURIComponent(id)}`, 'DELETE')); },
    // POST /auth/change-password: Backend KHÔNG thu hồi JWT cũ; mật khẩu không bao giờ được ghi log hay lưu.
    async changePassword({ currentPassword, newPassword }) {
      if (!paths.changePassword) throw new AppError('UNSUPPORTED', 'Đổi mật khẩu hiện chưa khả dụng.');
      object(await write(paths.changePassword, 'POST', { currentPassword, newPassword }), ['changed']);
      return { changed: true };
    },

    // ── Quản trị (Backend yêu cầu vai trò ADMIN cho mọi endpoint dưới đây) ──
    adminSupport: () => realCaps({ deviceList: !!paths.devices && !!caps.deviceList, deviceControl: !!paths.deviceControl && !!caps.deviceControl, admin: adminOn, ack: !!caps.deviceAck }),
    adminNeedsPassword: true,
    async adminUsers() { adminOnly(); return array(await request(paths.users), 'người dùng').map(adminUser); },
    async adminCreateUser(input) {
      adminOnly();
      return adminUser(await write(paths.users, 'POST', { email: input.email, password: input.password, fullName: input.fullName, role: input.role.toUpperCase() }));
    },
    async adminUpdateUser(id, patch) {
      adminOnly();
      return adminUser(await write(`${paths.users}/${encodeURIComponent(id)}`, 'PATCH', { email: patch.email, fullName: patch.fullName, role: patch.role.toUpperCase() }));
    },
    async adminSetUserLocked(id, locked) { adminOnly(); return adminUser(await write(`${paths.users}/${encodeURIComponent(id)}/lock`, 'PATCH', { locked })); },
    async adminDeleteUser(id) { adminOnly(); return write(`${paths.users}/${encodeURIComponent(id)}`, 'DELETE'); },

    async adminCreateRoom(input) { adminOnly(); return room(await write(paths.rooms, 'POST', { name: input.name, capacity: input.capacity, status: input.status.toUpperCase() })); },
    async adminUpdateRoom(id, patch) {
      adminOnly();
      return room(await write(`${paths.rooms}/${encodeURIComponent(id)}`, 'PATCH', { name: patch.name, capacity: patch.capacity, status: patch.status.toUpperCase() }));
    },
    async adminDeleteRoom(id) { adminOnly(); return write(`${paths.rooms}/${encodeURIComponent(id)}`, 'DELETE'); },

    async adminCreateDevice(input) {
      adminOnly();
      return device(await write(paths.devices, 'POST', { deviceCode: input.code, name: input.name, type: String(input.type || 'light').toUpperCase(), ...(noValue(input.roomId) ? {} : { roomId: toNumericId(input.roomId) }) }));
    },
    async adminUpdateDevice(id, patch) {
      adminOnly();
      const body = {};
      if (patch.name !== undefined) body.name = patch.name;
      if (patch.type !== undefined) body.type = String(patch.type).toUpperCase();
      if (patch.roomId !== undefined) body.roomId = noValue(patch.roomId) ? null : toNumericId(patch.roomId);
      return device(await write(`${paths.devices}/${encodeURIComponent(id)}`, 'PATCH', body));
    },
    async adminDeleteDevice(id) { adminOnly(); return write(`${paths.devices}/${encodeURIComponent(id)}`, 'DELETE'); },

    async adminBookings() { adminOnly(); return array(await request(paths.bookings), 'booking').filter(item => isObject(item) && item.roomId != null).map(item => booking(item)); },
    // Admin đặt hộ: Backend chỉ chấp nhận userId từ ADMIN (người dùng bị khóa/không tồn tại → 404).
    async adminCreateBooking(input) {
      adminOnly();
      const body = { roomId: toNumericId(input.roomId), userId: toNumericId(input.userId), startTime: input.startAt, endTime: input.endAt };
      if (!body.roomId || !body.userId) throw new AppError('VALIDATION', 'Phòng hoặc người đặt không hợp lệ.');
      if (isText(input.title)) body.title = input.title;
      if (Number.isInteger(input.attendeeCount)) body.attendeeCount = input.attendeeCount;
      return booking(await write(paths.createBooking, 'POST', body));
    },
    async adminCancelBooking(id) { adminOnly(); return booking(await write(`${paths.bookings}/${encodeURIComponent(id)}`, 'DELETE')); },
    async adminUpdateBooking(id, { startAt, endAt }) { adminOnly(); return booking(await write(`${paths.bookings}/${encodeURIComponent(id)}`, 'PATCH', { startTime: startAt, endTime: endAt })); },

    // ── Thiết bị IoT ──
    deviceSupport: () => ({ list: !!paths.devices && !!caps.deviceList, control: !!paths.deviceControl && !!caps.deviceControl, ack: !!caps.deviceAck && !!paths.deviceCommand }),
    async devices() {
      if (!paths.devices) throw new AppError('UNSUPPORTED', 'Danh sách thiết bị chưa khả dụng.');
      return array(await request(paths.devices), 'thiết bị').map(device).sort((a, b) => Number(a.id) - Number(b.id) || a.id.localeCompare(b.id));
    },
    // PATCH { status:'ON'|'OFF', commandId } → { command:{ status:'PENDING' }, device }. 200 chỉ nghĩa là lệnh đã được PHÁT tới broker (chưa phải thiết bị đã thực hiện).
    // Gửi lại cùng commandId không tạo lệnh mới (idempotent) nên được phép dò kết quả bằng awaitDeviceState.
    async sendDeviceCommand({ deviceId, desired, commandId, settings }) {
      if (!paths.deviceControl) throw new AppError('UNSUPPORTED', 'Điều khiển thiết bị chưa khả dụng.');
      if (!isId(deviceId) || (desired !== 'on' && desired !== 'off')) throw new AppError('COMMAND_REJECTED', 'Lệnh điều khiển không hợp lệ.');
      let data;
      try { data = await request(fill(paths.deviceControl, { id: deviceId }), { method: 'PATCH', body: { status: desired.toUpperCase(), ...(commandId ? { commandId } : {}), ...(Number.isInteger(settings?.temperature) ? { temperature: settings.temperature } : {}), ...(settings?.speed ? { speed: settings.speed.toUpperCase() } : {}) } }); } catch (error) {
        if (error instanceof AppError && [400, 403, 404, 409, 422, 503].includes(error.status)) throw new AppError('COMMAND_REJECTED', error.serverMessage || error.message, error.status);
        throw error;
      }
      const command = object(object(data, ['command', 'device']).command, ['commandId', 'status', 'desiredState']);
      if (!['PENDING', 'CONFIRMED'].includes(command.status)) throw schema('Backend không ghi nhận lệnh vừa gửi.');
      return { accepted: true, recordedPower: power(data.device.desiredState) };
    },
    // Dò GET /devices/:id/commands/:commandId tới khi thiết bị xác nhận / thất bại / quá hạn. Dừng khi Backend đánh dấu TIMEOUT.
    async awaitDeviceState({ deviceId, commandId }) {
      const url = fill(paths.deviceCommand, { id: deviceId, commandId });
      for (;;) {
        const c = object(await request(url), ['commandId', 'status', 'deviceId']);
        if (c.status === 'PENDING') { await sleep(pollMs); continue; }
        if (c.status === 'TIMEOUT') throw new AppError('ACK_TIMEOUT', 'Thiết bị chưa phản hồi trạng thái.');
        if (c.status === 'FAILED' && !c.reportedState) throw new AppError('COMMAND_REJECTED', c.error === 'MQTT_UNAVAILABLE' ? 'Chưa gửi được lệnh tới thiết bị. Lệnh chưa được thực hiện.' : (isText(c.error) ? c.error : 'Lệnh không thực hiện được.'));
        // CONFIRMED hoặc FAILED kèm trạng thái ngược lệnh (deviceService sẽ trả "mismatch"). timestamp = lúc Mobile nhận kết quả.
        return { state: c.reportedState, online: true, commandId: c.commandId, deviceId: String(c.deviceId), timestamp: new Date().toISOString(),
          settings: settingsOf(c.reportedSettings), failed: c.status === 'FAILED', error: isText(c.error) ? c.error : null };
      }
    },
    // Môi trường phòng (cảm biến). Không có đường dẫn trong contract → [] / null (giao diện hiển thị "chưa có dữ liệu").
    async environment() {
      if (!paths.environment) return [];
      return array(await request(paths.environment), 'môi trường').map(environmentOf);
    },
    async roomEnvironment(roomId, hours = 24) {
      if (!paths.roomEnvironment) return null;
      const data = object(await request(`${fill(paths.roomEnvironment, { roomId })}?hours=${encodeURIComponent(hours)}`), ['points']);
      const points = array(data.points, 'lịch sử').filter(p => isObject(p) && isText(p.at) && typeof p.temperature === 'number' && typeof p.humidity === 'number')
        .map(p => ({ at: p.at, temperature: p.temperature, humidity: p.humidity }));
      return { latest: data.latest ? environmentOf(data.latest) : null, points, bucketMinutes: Number(data.bucketMinutes) || null, hours: Number(data.hours) || hours };
    },
    async resolveLocation({ type, code, token }) {
      const checkIn = checkInPaths(contract);
      return location(object(await checkinRequest(request, checkIn.resolve, { type, code, ...(token ? { token } : {}) }), ['location']).location);
    },
    async checkIn({ requestId, type, code, token, scannedAt }) {
      const checkIn = checkInPaths(contract);
      const data = object(await checkinRequest(request, checkIn.submit, { requestId, type, code, ...(token ? { token } : {}), scannedAt, method: 'nfc' }), ['id', 'status']);
      strings(data, ['id', 'status']);
      if (data.status !== 'checked_in') throw new AppError('SCHEMA', 'Phản hồi check-in không xác nhận thành công.');
      return data;
    },
  };
}
module.exports = { createRealAdapter };
