// Quyết định hiển thị một thiết bị: trạng thái nào, nút nào, khi nào khóa. Hàm thuần để unit test.
// Không bao giờ hiển thị "đèn đang bật/tắt" như sự thật nếu chỉ là lệnh Backend ghi nhận chưa có xác nhận từ thiết bị.
const { needsRefresh } = require('./commandOutcome');
const { typeMeta } = require('./deviceModel');

function powerPill(device, command) {
  if (command?.phase === 'sending') return { tone: 'info', icon: 'send', label: 'Đang gửi lệnh…' };
  if (command?.phase === 'waiting') return { tone: 'info', icon: 'clock', label: 'Đang chờ thiết bị phản hồi…' };
  if (needsRefresh(command?.result)) return { tone: 'warning', icon: 'help-circle', label: 'Chưa xác định' };
  if (device.power === 'unknown') return { tone: 'neutral', icon: 'help-circle', label: 'Chưa rõ bật/tắt' };
  if (device.powerSource === 'device') {
    // "Đang bật/tắt" chỉ khi kết nối đã được xác minh. Offline/chưa rõ kết nối: đây là trạng thái thiết bị BÁO CUỐI, không phải hiện tại.
    if (device.connectivity !== 'online') return { tone: 'neutral', icon: 'clock', label: `Báo cuối: ${device.power === 'on' ? 'bật' : 'tắt'}` };
    return device.power === 'on' ? { tone: 'success', icon: 'sun', label: 'Đang bật' } : { tone: 'neutral', icon: 'moon', label: 'Đang tắt' };
  }
  // Nguồn 'backend': chỉ là lệnh gần nhất đã ghi, chưa phải bằng chứng thiết bị đang ở trạng thái đó.
  return { tone: 'info', icon: 'server', label: `Lệnh gần nhất: ${device.power === 'on' ? 'bật' : 'tắt'} · chưa xác nhận` };
}
function connectionPill(device) {
  if (device.connectivity === 'online') return { tone: 'success', icon: 'wifi', label: 'Online' };
  if (device.connectivity === 'offline') return { tone: 'danger', icon: 'wifi-off', label: 'Offline' };
  return { tone: 'neutral', icon: 'help-circle', label: 'Chưa rõ kết nối' };
}
// controlAvailable: dịch vụ cho phép điều khiển (REAL: contract; DEMO: luôn). online: mạng của điện thoại.
function deviceView(device, command, { controlAvailable = true, online = true } = {}) {
  const busy = command?.phase === 'sending' || command?.phase === 'waiting';
  let blocked = null;
  if (!controlAvailable) blocked = 'Điều khiển thiết bị chưa khả dụng.';
  else if (device.connectivity === 'offline') blocked = 'Thiết bị offline: không thể gửi lệnh.';
  else if (!online) blocked = 'Mất kết nối: thao tác gửi lệnh tạm khóa.';
  const refreshOnly = needsRefresh(command?.result);
  const noun = typeMeta(device.type || 'light').noun;
  const on = { desired: 'on', title: `Bật ${noun}` }; const off = { desired: 'off', title: `Tắt ${noun}` };
  const actions = blocked || refreshOnly ? [] : device.power === 'on' ? [off] : device.power === 'off' ? [on] : [on, off];
  // Cài đặt (nhiệt độ/tốc độ) chỉ chỉnh được khi không bị khóa và không có lệnh đang chạy.
  const settingsLocked = !!blocked || refreshOnly || busy;
  return { busy, blocked, refreshOnly, actions, settingsLocked, power: powerPill(device, command), connection: connectionPill(device) };
}
module.exports = { deviceView, powerPill, connectionPill };
