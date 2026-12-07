function validateLogin(email, password) {
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) return 'Nhập email hợp lệ.';
  if (!password) return 'Vui lòng nhập mật khẩu.';
  return null;
}

function parseOfficeDateTime(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 ||
    check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return `${date}T${time}:00+07:00`;
}

// Trả về { data } nếu hợp lệ, ngược lại { error, field, errors }:
//  - errors: { [field]: message } — mỗi trường tối đa một lỗi, dùng để hiện ngay dưới ô nhập.
//  - error/field: lỗi đầu tiên theo thứ tự form (roomId, title, date, startTime, endTime, attendeeCount).
// `now` được truyền vào để test với đồng hồ cố định; mặc định là thời điểm hiện tại.
// Mọi so sánh thời gian dùng mốc epoch (parse ISO có offset +07:00), không so chuỗi.
// "Quá khứ" tính theo phút: bắt đầu trong chính phút hiện tại vẫn hợp lệ. Quy tắc đặt quá khứ cuối cùng do Backend quyết định (D05).
const FIELD_ORDER = ['roomId', 'title', 'date', 'startTime', 'endTime', 'attendeeCount'];
function validateBooking(form, capacity, now = new Date()) {
  const errors = {};
  const add = (field, message) => { if (!errors[field]) errors[field] = message; };
  const nowMinute = Math.floor(now.getTime() / 60000) * 60000;
  if (!form.roomId) add('roomId', 'Chưa chọn phòng.');
  if (!form.title.trim()) add('title', 'Nhập tên cuộc họp.');

  const dayStart = parseOfficeDateTime(form.date, '00:00');
  let datePast = false;
  if (!dayStart) add('date', 'Ngày phải đúng định dạng YYYY-MM-DD và là ngày có thật.');
  else if (Date.parse(parseOfficeDateTime(form.date, '23:59')) < nowMinute) { datePast = true; add('date', 'Ngày đã qua. Chọn hôm nay hoặc ngày sau.'); }

  // Dùng ngày cố định chỉ để kiểm tra định dạng và thứ tự giờ trong ngày, độc lập với trường ngày.
  const startClock = parseOfficeDateTime('2000-01-01', form.startTime);
  const endClock = parseOfficeDateTime('2000-01-01', form.endTime);
  if (!startClock) add('startTime', 'Giờ bắt đầu phải đúng định dạng HH:mm.');
  if (!endClock) add('endTime', 'Giờ kết thúc phải đúng định dạng HH:mm.');
  if (startClock && endClock && Date.parse(endClock) <= Date.parse(startClock)) add('endTime', 'Giờ kết thúc phải sau giờ bắt đầu.');

  const startAt = parseOfficeDateTime(form.date, form.startTime);
  const endAt = parseOfficeDateTime(form.date, form.endTime);
  if (startAt && !datePast && Date.parse(startAt) < nowMinute) add('startTime', 'Giờ bắt đầu đã qua. Chọn giờ từ bây giờ trở đi.');

  const count = Number(form.attendeeCount);
  if (!/^\d+$/.test(form.attendeeCount) || !Number.isSafeInteger(count) || count < 1) add('attendeeCount', 'Số người phải là số nguyên dương.');
  else if (Number.isFinite(capacity) && count > capacity) add('attendeeCount', `Phòng có tối đa ${capacity} người.`);

  const field = FIELD_ORDER.find(name => errors[name]);
  if (field) return { error: errors[field], field, errors };
  return { data: { roomId: form.roomId, title: form.title.trim(), startAt, endAt, attendeeCount: count } };
}

// Đổi mật khẩu. Mật khẩu chỉ nằm trong tham số hàm: không ghi log, không đưa vào thông báo lỗi.
function validatePasswordChange(form) {
  const errors = {};
  const current = typeof form.currentPassword === 'string' ? form.currentPassword : '';
  const next = typeof form.newPassword === 'string' ? form.newPassword : '';
  const confirm = typeof form.confirmPassword === 'string' ? form.confirmPassword : '';
  if (!current) errors.currentPassword = 'Nhập mật khẩu hiện tại.';
  if (next.length < 8) errors.newPassword = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
  else if (next.length > 72) errors.newPassword = 'Mật khẩu mới tối đa 72 ký tự.';
  else if (current && next === current) errors.newPassword = 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  if (!confirm) errors.confirmPassword = 'Nhập lại mật khẩu mới.';
  else if (confirm !== next) errors.confirmPassword = 'Mật khẩu nhập lại không khớp.';
  const field = ['currentPassword', 'newPassword', 'confirmPassword'].find(name => errors[name]);
  return field ? { error: errors[field], field, errors } : { data: { currentPassword: current, newPassword: next } };
}

function officeDate(value = new Date()) {
  const shifted = new Date(value.getTime() + 7 * 3600000);
  return shifted.toISOString().slice(0, 10);
}
function formatTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Chưa có thời gian';
  return date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}
module.exports = { validatePasswordChange, validateLogin, parseOfficeDateTime, validateBooking, officeDate, formatTime };
