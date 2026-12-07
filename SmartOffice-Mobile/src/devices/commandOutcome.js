// Kết quả của MỘT lệnh bật/tắt và cách hiển thị. Hàm thuần để unit test.
// Phân biệt rõ: lệnh được Backend nhận (sent_unconfirmed) ≠ thiết bị đã thực hiện (confirmed).
const UNCERTAIN = ['unknown', 'invalid', 'busy'];

function classifyError(error) {
  const code = error?.code; const status = Number(error?.status) || 0;
  const message = typeof error?.message === 'string' ? error.message : '';
  if (code === 'DUPLICATE_COMMAND') return { kind: 'busy', message };
  if (code === 'DEVICE_OFFLINE') return { kind: 'offline', message };
  if (code === 'COMMAND_REJECTED') return { kind: 'rejected', message };
  if (code === 'ACK_TIMEOUT') return { kind: 'unknown', message, sent: true };
  if (code === 'TIMEOUT' || code === 'NETWORK' || status >= 500) return { kind: 'unknown', message };
  if (code === 'SCHEMA') return { kind: 'invalid', message };
  if (code === 'UNSUPPORTED' || code === 'CONFIG') return { kind: 'unavailable', message };
  if (status === 401) return { kind: 'unauthorized', message };
  return { kind: 'failed', message };
}
const { typeMeta, fanSpeedLabel } = require('./deviceModel');
// "đã bật · 24°C" / "đã bật · mức Cao": nói rõ cài đặt mà THIẾT BỊ đã báo lại (không phải giá trị vừa bấm).
const settingsText = settings => !settings ? '' : [Number.isInteger(settings.temperature) ? `${settings.temperature}°C` : null, settings.speed ? `mức ${fanSpeedLabel(settings.speed)}` : null].filter(Boolean).map(t => ` · ${t}`).join('');
const word = power => (power === 'on' ? 'bật' : power === 'off' ? 'tắt' : 'chưa rõ');

// → { tone, icon, title, message } cho InlineAlert. demo=true thêm nhãn DEMO để không nhầm với dữ liệu thật.
function describeOutcome(result, { demo = false } = {}) {
  const tag = demo ? 'DEMO · ' : '';
  const desired = word(result.desired);
  const noun = typeMeta(result.type || 'light').noun;
  switch (result.kind) {
    case 'confirmed': return { tone: 'success', icon: 'check-circle', title: `${tag}Thiết bị đã xác nhận: ${noun} đã ${desired}${settingsText(result.reportedSettings)}`, message: demo ? 'Phản hồi trạng thái mô phỏng từ thiết bị DEMO.' : 'Trạng thái do chính thiết bị báo lại.' };
    case 'sent_unconfirmed': return { tone: 'warning', icon: 'clock', title: `Đã gửi lệnh ${desired} · chưa xác nhận`, message: `Hệ thống đã gửi lệnh. Chưa có phản hồi từ thiết bị nên chưa thể khẳng định ${noun} đã thực sự ${desired}.` };
    case 'offline': return { tone: 'danger', icon: 'wifi-off', title: `${tag}Thiết bị đang offline`, message: result.message || 'Lệnh không được thực hiện.' };
    case 'rejected': return { tone: 'danger', icon: 'x-circle', title: `${tag}Lệnh bị từ chối`, message: result.message || 'Lệnh không được chấp nhận.' };
    case 'unknown': return { tone: 'warning', icon: 'help-circle', title: `${tag}Chưa xác định kết quả`, message: `${result.sent ? 'Lệnh đã gửi nhưng thiết bị chưa phản hồi kịp.' : 'Không biết hệ thống đã xử lý lệnh hay chưa.'} Ứng dụng không tự gửi lại; hãy làm mới trạng thái trước.` };
    case 'invalid': return { tone: 'warning', icon: 'alert-triangle', title: `${tag}Phản hồi trạng thái không hợp lệ`, message: 'Không thể xác nhận thiết bị đã thực hiện lệnh. Hãy làm mới trạng thái trước khi thử lại.' };
    case 'mismatch': return { tone: 'danger', icon: 'alert-octagon', title: `${tag}Thiết bị báo trạng thái khác lệnh`, message: result.message ? `${result.message} Thiết bị báo: ${word(result.reported)}${settingsText(result.reportedSettings)}.` : `Thiết bị báo đang ${word(result.reported)}, không khớp lệnh ${desired}.` };
    case 'no_network': return { tone: 'danger', icon: 'wifi-off', title: 'Chưa gửi lệnh', message: 'Không có kết nối mạng nên lệnh chưa được gửi đi.' };
    case 'busy': return { tone: 'warning', icon: 'loader', title: 'Thiết bị đang xử lý lệnh trước', message: 'Đợi lệnh trước hoàn tất rồi làm mới trạng thái.' };
    case 'unavailable': return { tone: 'neutral', icon: 'slash', title: 'Chưa khả dụng', message: result.message || 'Điều khiển thiết bị chưa được kết nối.' };
    default: return { tone: 'danger', icon: 'alert-circle', title: `${tag}Không gửi được lệnh`, message: result.message || 'Đã xảy ra lỗi.' };
  }
}
// Kết quả buộc người dùng làm mới trạng thái trước khi gửi lệnh mới (không rõ lệnh trước đã thực hiện chưa).
const needsRefresh = result => !!result && UNCERTAIN.includes(result.kind);
module.exports = { classifyError, describeOutcome, needsRefresh };
