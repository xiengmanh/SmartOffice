// Định dạng hiển thị theo giờ văn phòng Việt Nam (UTC+07, không có DST), không phụ thuộc Intl của engine.
const { parseOfficeDateTime } = require('./validation');
const OFFSET = 7 * 3600000;
const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const SHORT_WEEKDAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const pad = value => String(value).padStart(2, '0');

function officeParts(value) {
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(time)) return null;
  const d = new Date(time + OFFSET);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), time };
}
function greeting(now = new Date()) {
  const hour = officeParts(now).hour;
  return hour < 11 ? 'Chào buổi sáng' : hour < 13 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
}
function dayLabel(value, { long = true } = {}) {
  const p = officeParts(value);
  if (!p) return 'Chưa có ngày';
  return `${(long ? WEEKDAYS : SHORT_WEEKDAYS)[p.weekday]}, ${pad(p.day)}/${pad(p.month)}${long ? `/${p.year}` : ''}`;
}
function clock(value) { const p = officeParts(value); return p ? `${pad(p.hour)}:${pad(p.minute)}` : '--:--'; }
function shortWeekday(value) { const p = officeParts(value); return p ? SHORT_WEEKDAYS[p.weekday] : ''; }
function dayMonth(value) { const p = officeParts(value); return p ? { day: pad(p.day), month: `Th${p.month}` } : { day: '--', month: '' }; }
function shortDate(value) { const p = officeParts(value); return p ? `${SHORT_WEEKDAYS[p.weekday]} ${pad(p.day)}/${pad(p.month)}` : ''; }
function dateKey(value) { const p = officeParts(value); return p ? `${p.year}-${pad(p.month)}-${pad(p.day)}` : ''; }
function durationLabel(startAt, endAt) {
  const minutes = Math.round((Date.parse(endAt) - Date.parse(startAt)) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60); const m = minutes % 60;
  return h && m ? `${h} giờ ${m} phút` : h ? `${h} giờ` : `${m} phút`;
}
// Cộng phút vào chuỗi HH:mm, trả null nếu vượt quá ngày hoặc đầu vào sai.
function addMinutes(hhmm, minutes) {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (h > 23 || m > 59) return null;
  const total = h * 60 + m + minutes;
  if (total >= 24 * 60) return null;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}
// 'YYYY-MM-DD' → 'Thứ Hai, 23/11/2026'; null nếu không phải ngày có thật.
function friendlyDate(dateString) {
  const iso = parseOfficeDateTime(dateString, '12:00');
  return iso ? dayLabel(iso) : null;
}
// Khung giờ gợi ý cho form: giờ tròn kế tiếp, 1 tiếng, luôn nằm sau `now`.
// Trước 08:00 gợi ý 08:00; từ 21:00 trở đi gợi ý 09:00 ngày mai. Chỉ là gợi ý, không phải giờ làm việc đã được duyệt.
function defaultSlot(now = new Date()) {
  let hour = officeParts(now).hour + 1;
  let shift = 0;
  if (hour < 8) hour = 8;
  if (hour > 20) { shift = 1; hour = 9; }
  return { date: dateKey(new Date(now.getTime() + shift * 86400000)), startTime: `${pad(hour)}:00`, endTime: `${pad(hour + 1)}:00` };
}
module.exports = { friendlyDate, defaultSlot, officeParts, greeting, dayLabel, clock, shortWeekday, dayMonth, shortDate, dateKey, durationLabel, addMinutes };
