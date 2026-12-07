// Cầu nối giữa chuỗi form ('YYYY-MM-DD', 'HH:mm') và hộp thoại chọn ngày/giờ native của Android.
// Hộp thoại làm việc theo thành phần "đồng hồ treo tường" (local) của Date: ta dựng Date từ các thành phần
// rồi đọc lại bằng chính các getter local, nên kết quả không đổi theo múi giờ máy. Không dùng timeZoneOffsetInMinutes
// (thư viện cảnh báo prop này có lỗi trên Android và sẽ bị gỡ). Hàm `open` được truyền vào để test bằng bản giả.
const { parseOfficeDateTime } = require('./validation');
const pad = value => String(value).padStart(2, '0');

function toPickerDate(date, time, fallback = new Date()) {
  if (!parseOfficeDateTime(date, time)) return new Date(fallback.getTime());
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}
function fromPickerDate(value) {
  return { date: `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`, time: `${pad(value.getHours())}:${pad(value.getMinutes())}` };
}
// mode 'date' → onPick('YYYY-MM-DD'); mode 'time' → onPick('HH:mm'). Hủy hộp thoại thì không gọi onPick.
// Chế độ giờ không cần ngày (hộp thoại chỉ hiện giờ); giá trị sai định dạng thì mở ở thời điểm `now`.
function openNativePicker(open, { mode, date, time, minDate, onPick, now = new Date() }) {
  const fallback = new Date(now.getTime());
  open({
    mode, is24Hour: true,
    value: mode === 'date' ? toPickerDate(date, '12:00', fallback) : toPickerDate(fromPickerDate(fallback).date, time, fallback),
    ...(mode === 'date' && minDate ? { minimumDate: toPickerDate(minDate, '00:00', fallback) } : null),
    onValueChange: (_event, picked) => {
      if (!(picked instanceof Date) || !Number.isFinite(picked.getTime())) return;
      const parts = fromPickerDate(picked);
      onPick(mode === 'date' ? parts.date : parts.time);
    },
  });
}
module.exports = { toPickerDate, fromPickerDate, openNativePicker };
