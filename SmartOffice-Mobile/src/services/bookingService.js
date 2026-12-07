const { AppError } = require('./apiClient');
const { validateBooking } = require('../utils/validation');

// Lịch của chính người dùng. Validation phía Mobile chỉ để báo lỗi sớm; Backend mới là nơi quyết định quyền sở hữu, trùng lịch, quá khứ.
module.exports = adapter => {
  const inflight = new Set();
  async function once(key, fn) {
    if (inflight.has(key)) throw new AppError('DUPLICATE_REQUEST', 'Yêu cầu đang được xử lý.');
    inflight.add(key);
    try { return await fn(); } finally { inflight.delete(key); }
  }
  return {
    listMine: () => adapter.bookings(),
    create: input => adapter.createBooking(input),
    // form: { roomId, title, date, startTime, endTime, attendeeCount (chuỗi) }. Trả lại lỗi theo trường qua error.fields.
    update(id, form, { capacity, now = new Date(), originalStartAt } = {}) {
      // Cuộc họp đang diễn ra: giữ nguyên giờ bắt đầu cũ (đã qua) vẫn hợp lệ để kéo dài/rút ngắn giờ kết thúc; Backend vẫn kiểm tra lại.
      const keepsStart = originalStartAt && Date.parse(originalStartAt) < now.getTime() && form.date && form.startTime;
      const check = validateBooking(form, capacity, keepsStart ? new Date(Date.parse(originalStartAt)) : now);
      if (check.errors) {
        const error = new AppError('VALIDATION', check.error, 0); error.fields = check.errors; return Promise.reject(error);
      }
      return once(`update:${id}`, () => adapter.updateMyBooking(id, check.data));
    },
    cancel: id => once(`cancel:${id}`, () => adapter.cancelMyBooking(id)),
  };
};
