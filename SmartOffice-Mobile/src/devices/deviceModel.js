// Model thiết bị IoT phía Mobile và cách hiểu trạng thái từ Backend.
// Quy tắc cốt lõi: "power" (bật/tắt) và "connectivity" (online/offline) là hai thông tin KHÁC NHAU;
// powerSource cho biết ai đã xác nhận power: 'device' = chính thiết bị báo lại, 'backend' = chỉ là lệnh gần nhất Backend đã ghi.
const LIGHT = 'light';
const isLightType = type => String(type || '').trim().toLowerCase() === LIGHT;

// Loại thiết bị điều khiển được (khớp Backend: LIGHT, AC, FAN, PROJECTOR). Icon: Feather.
const DEVICE_TYPES = {
  light: { label: 'Đèn', noun: 'đèn', icon: 'sun' },
  ac: { label: 'Điều hòa', noun: 'điều hòa', icon: 'thermometer' },
  fan: { label: 'Quạt', noun: 'quạt', icon: 'wind' },
  projector: { label: 'Máy chiếu', noun: 'máy chiếu', icon: 'film' },
};
const CONTROLLABLE = Object.keys(DEVICE_TYPES);
const normType = type => String(type || '').trim().toLowerCase();
const isControllableType = type => CONTROLLABLE.includes(normType(type));
const typeMeta = type => DEVICE_TYPES[normType(type)] || { label: 'Thiết bị', noun: 'thiết bị', icon: 'cpu' };
// Cài đặt: điều hòa 16–30°C (mặc định 26), quạt 3 mức.
const AC_RANGE = { min: 16, max: 30, fallback: 26 };
const FAN_SPEEDS = [['low', 'Thấp'], ['medium', 'Trung bình'], ['high', 'Cao']];
const fanSpeedLabel = speed => (FAN_SPEEDS.find(([key]) => key === speed) || [null, 'Chưa rõ'])[1];

// Backend (commit de54948) dùng MỘT cột status trộn cả "ON/OFF" lẫn "ONLINE/OFFLINE". Giá trị lạ không được đoán nghĩa.
function parseBackendStatus(raw) {
  const value = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (value === 'ON') return { power: 'on', connectivity: 'unknown' };
  if (value === 'OFF') return { power: 'off', connectivity: 'unknown' };
  if (value === 'ONLINE') return { power: 'unknown', connectivity: 'online' };
  if (value === 'OFFLINE') return { power: 'unknown', connectivity: 'offline' };
  return { power: 'unknown', connectivity: 'unknown' };
}

// Tổng hợp cho Dashboard (mọi thiết bị điều khiển được). offline chỉ có nghĩa khi nguồn dữ liệu có kênh xác nhận thật (trusted).
function deviceStats(devices, { trusted = false } = {}) {
  const controllable = devices.filter(item => isControllableType(item.type));
  return {
    total: devices.length,
    lights: controllable.length,
    // Có kênh xác nhận thật (trusted): chỉ đếm thiết bị đang bật VÀ kết nối đã xác minh.
    on: controllable.filter(item => item.power === 'on' && (!trusted || item.connectivity === 'online')).length,
    offline: trusted ? devices.filter(item => item.connectivity === 'offline').length : null,
    trusted,
  };
}
// Nhóm thiết bị theo phòng (roomId là chuỗi; thiết bị chưa gán phòng nằm ở khóa '').
function groupByRoom(devices) {
  const groups = new Map();
  for (const device of devices) {
    const key = device.roomId ?? '';
    groups.set(key, [...(groups.get(key) || []), device]);
  }
  return groups;
}
module.exports = { LIGHT, isLightType, DEVICE_TYPES, CONTROLLABLE, isControllableType, typeMeta, AC_RANGE, FAN_SPEEDS, fanSpeedLabel, parseBackendStatus, deviceStats, groupByRoom };
