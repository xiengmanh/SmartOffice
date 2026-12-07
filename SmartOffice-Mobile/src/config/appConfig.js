const contract = require('./backendContract');
const { normalizeNfcMode } = require('../nfc/select');
// REAL là chế độ mặc định (dùng Backend thật). DEMO chỉ khi đặt EXPO_PUBLIC_APP_MODE=demo (phát triển/kiểm thử riêng); không bao giờ tự chuyển sang DEMO khi lỗi.
const mode = process.env.EXPO_PUBLIC_APP_MODE === 'demo' ? 'demo' : 'real';
const scanTimeout = Number(process.env.EXPO_PUBLIC_NFC_SCAN_TIMEOUT_MS);
module.exports = {
  mode,
  baseUrl: process.env.EXPO_PUBLIC_API_BASE_URL || '',
  contract,
  timeoutMs: 12000,
  // Cờ tính năng. NFC check-in đã bị loại khỏi phạm vi sản phẩm (docs/architecture/PROJECT_SCOPE_CHANGE.md): mặc định TẮT, chỉ bật bằng
  // EXPO_PUBLIC_FEATURE_NFC=true khi cần thử nghiệm riêng. Mã NFC được giữ nguyên, không bị xóa.
  features: { nfcCheckin: process.env.EXPO_PUBLIC_FEATURE_NFC === 'true' },
  // Thời gian tối đa chờ ESP32 xác nhận trạng thái (chỉ dùng khi nguồn dữ liệu có kênh xác nhận).
  deviceAckTimeoutMs: 10000,
  // 'auto': NFC thật nếu bản build có mô-đun native, ngược lại thẻ giả (chỉ khi app ở DEMO). 'mock' | 'native' để ép.
  nfcMode: normalizeNfcMode(process.env.EXPO_PUBLIC_NFC_MODE),
  nfcScanTimeoutMs: Number.isFinite(scanTimeout) && scanTimeout >= 5000 ? scanTimeout : 30000,
};
