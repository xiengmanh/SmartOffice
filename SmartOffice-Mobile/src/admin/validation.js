// Validation form quản trị. Trả { errors } (rỗng nếu hợp lệ) hoặc { data } đã chuẩn hóa. Hàm thuần.
const { parseOfficeDateTime, validateBooking } = require('../utils/validation');
const trim = value => (typeof value === 'string' ? value.trim() : '');
const ROOM_STATUSES = ['available', 'busy'];

function result(errors, data) { return Object.keys(errors).length ? { errors } : { data, errors: {} }; }

function validateUser(form, { takenEmails = [], requirePassword = false } = {}) {
  const errors = {}; const fullName = trim(form.fullName); const email = trim(form.email).toLowerCase();
  if (fullName.length < 2 || fullName.length > 150) errors.fullName = 'Họ tên từ 2 đến 150 ký tự.';
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 150) errors.email = 'Nhập email hợp lệ.';
  else if (takenEmails.map(item => item.toLowerCase()).includes(email)) errors.email = 'Email đã được sử dụng.';
  if (!['employee', 'admin'].includes(form.role)) errors.role = 'Chọn vai trò hợp lệ.';
  const password = typeof form.password === 'string' ? form.password : '';
  if (requirePassword && (password.length < 8 || password.length > 72)) errors.password = 'Mật khẩu ban đầu từ 8 đến 72 ký tự.';
  return result(errors, { fullName, email, role: form.role, ...(requirePassword ? { password } : {}) });
}
function validateRoom(form) {
  const errors = {}; const name = trim(form.name); const capacity = Number(String(form.capacity).trim());
  if (name.length < 2 || name.length > 100) errors.name = 'Tên phòng từ 2 đến 100 ký tự.';
  if (!/^\d+$/.test(String(form.capacity).trim()) || !Number.isSafeInteger(capacity) || capacity < 1 || capacity > 500) errors.capacity = 'Sức chứa là số nguyên từ 1 đến 500.';
  if (!ROOM_STATUSES.includes(form.status)) errors.status = 'Chọn trạng thái hợp lệ.';
  return result(errors, { name, capacity, status: form.status });
}
function validateDevice(form, { takenCodes = [] } = {}) {
  const errors = {}; const code = trim(form.code).toUpperCase(); const name = trim(form.name);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,49}$/.test(code)) errors.code = 'Mã thiết bị 3–50 ký tự: chữ, số, gạch ngang hoặc gạch dưới.';
  else if (takenCodes.map(item => item.toUpperCase()).includes(code)) errors.code = 'Mã thiết bị đã tồn tại.';
  if (name.length < 2 || name.length > 100) errors.name = 'Tên thiết bị từ 2 đến 100 ký tự.';
  const type = form.type || 'light';
  if (!['light', 'ac', 'fan', 'projector'].includes(type)) errors.type = 'Chọn loại thiết bị hợp lệ.';
  return result(errors, { code, name, roomId: form.roomId || null, type });
}
function validateBookingTime(form) {
  const errors = {}; const startAt = parseOfficeDateTime(trim(form.date), trim(form.startTime)); const endAt = parseOfficeDateTime(trim(form.date), trim(form.endTime));
  if (!parseOfficeDateTime(trim(form.date), '00:00')) errors.date = 'Nhập ngày hợp lệ (YYYY-MM-DD).';
  if (!startAt && !errors.date) errors.startTime = 'Nhập giờ bắt đầu hợp lệ (HH:mm).';
  if (!endAt && !errors.date) errors.endTime = 'Nhập giờ kết thúc hợp lệ (HH:mm).';
  if (startAt && endAt && Date.parse(endAt) <= Date.parse(startAt)) errors.endTime = 'Giờ kết thúc phải sau giờ bắt đầu.';
  return result(errors, { startAt, endAt });
}
// Admin đặt hộ: cần người đặt (đang hoạt động) + toàn bộ quy tắc đặt phòng thường. rooms/users là danh sách đã tải từ Backend.
function validateAdminBooking(form, { rooms = [], users = [], now } = {}) {
  const room = rooms.find(item => item.id === form.roomId);
  const check = validateBooking({ roomId: form.roomId || '', title: form.title || '', date: trim(form.date), startTime: trim(form.startTime), endTime: trim(form.endTime), attendeeCount: trim(String(form.attendeeCount ?? '')) }, room?.capacity, now);
  const errors = { ...(check.errors || {}) };
  const user = users.find(item => item.id === form.userId);
  if (!form.userId) errors.userId = 'Chọn người đặt.';
  else if (!user) errors.userId = 'Người đặt không hợp lệ.';
  else if (user.locked) errors.userId = 'Tài khoản này đang bị khóa, không thể đặt hộ.';
  if (form.roomId && !room) errors.roomId = 'Phòng không hợp lệ.';
  if (Object.keys(errors).length) return { errors };
  return { data: { ...check.data, userId: user.id }, errors: {} };
}
module.exports = { validateAdminBooking, ROOM_STATUSES, validateUser, validateRoom, validateDevice, validateBookingTime };
