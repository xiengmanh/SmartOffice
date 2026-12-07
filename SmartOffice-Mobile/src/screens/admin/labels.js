// Nhãn ngắn cho trạng thái thiết bị trong danh sách quản trị. Nhãn nói rõ nguồn: Backend chỉ ghi "lệnh gần nhất", không phải xác nhận.
export function deviceViewLabel(device) {
  if (device.connectivity === 'offline') return 'Offline';
  if (device.power === 'unknown') return 'Chưa rõ';
  const verb = device.power === 'on' ? 'bật' : 'tắt';
  if (device.powerSource !== 'device') return `Lệnh gần nhất: ${verb}`;
  return device.connectivity === 'online' ? `Đang ${verb}` : `Báo cuối: ${verb}`;
}
