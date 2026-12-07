// Ma trận năng lực quản trị: thao tác nào được phép gọi ở từng chế độ. Hàm thuần, có unit test.
// REAL MODE: Backend thực thi phân quyền ADMIN cho mọi thao tác quản trị. Khi contract tắt năng lực admin (capabilities.admin=false)
// thì các thao tác ghi và đọc dữ liệu toàn hệ thống bị khóa và KHÔNG gọi mạng. Đây chỉ là lớp bảo vệ giao diện.
const GROUPS = {
  users: ['list', 'create', 'update', 'lock', 'remove'],
  rooms: ['list', 'create', 'update', 'remove'],
  devices: ['list', 'create', 'update', 'assign', 'remove', 'control'],
  bookings: ['list', 'create', 'cancel', 'update'],
};
const ok = (note) => ({ ok: true, ...(note ? { note } : {}) });
const blocked = reason => ({ ok: false, reason });

const NO_ENDPOINT = 'Tính năng này hiện chưa được bật trong cấu hình hệ thống.';
const NO_ROLE_GUARD = 'Thao tác quản trị đang bị khóa trong cấu hình hệ thống.';
const NO_ROLE_GUARD_READ = 'Dữ liệu quản trị đang bị khóa trong cấu hình hệ thống.';

const allCaps = () => Object.fromEntries(Object.entries(GROUPS).map(([group, ops]) => [group, Object.fromEntries(ops.map(op => [op, ok()]))]));

// REAL: năng lực lấy từ contract. admin=true: Backend phân quyền ADMIN nên mở đủ thao tác quản trị.
function realCaps({ deviceList = true, deviceControl = true, admin = false, ack = false } = {}) {
  if (admin) {
    const full = allCaps();
    if (!deviceList) full.devices.list = blocked('Danh sách thiết bị đang bị khóa trong cấu hình hệ thống.');
    full.devices.control = deviceControl ? ok(ack ? 'Kết quả hiển thị theo phản hồi của thiết bị.' : 'Kết quả luôn là "đã gửi lệnh, chưa xác nhận từ thiết bị".') : blocked('Điều khiển thiết bị đang bị khóa trong cấu hình hệ thống.');
    return full;
  }
  return {
    users: { list: blocked(NO_ROLE_GUARD_READ), create: blocked(NO_ROLE_GUARD), update: blocked(NO_ENDPOINT), lock: blocked(NO_ENDPOINT), remove: blocked(NO_ENDPOINT) },
    rooms: { list: ok(), create: blocked(NO_ROLE_GUARD), update: blocked(NO_ENDPOINT), remove: blocked(NO_ENDPOINT) },
    devices: {
      list: deviceList ? ok() : blocked('API thiết bị chưa được bật trong contract.'),
      create: blocked(NO_ROLE_GUARD), update: blocked(NO_ENDPOINT), assign: blocked(NO_ENDPOINT), remove: blocked(NO_ENDPOINT),
      control: deviceControl ? ok('Kết quả luôn là "đã gửi lệnh, chưa xác nhận từ thiết bị".') : blocked('Điều khiển thiết bị đã bị khóa trong contract.'),
    },
    bookings: { list: blocked(NO_ROLE_GUARD_READ), create: blocked(NO_ROLE_GUARD), cancel: blocked(NO_ENDPOINT), update: blocked(NO_ENDPOINT) },
  };
}
const capability = (caps, group, op) => caps?.[group]?.[op] || blocked('Thao tác không được hỗ trợ.');
module.exports = { GROUPS, allCaps, realCaps, capability, NO_ENDPOINT, NO_ROLE_GUARD };
