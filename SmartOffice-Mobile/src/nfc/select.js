// Chọn adapter NFC. Hàm thuần để unit test.
//   nfcMode: 'auto' | 'mock' | 'native'  (EXPO_PUBLIC_NFC_MODE)
//   appMode: 'demo' | 'real'              (EXPO_PUBLIC_APP_MODE)
//   nativeAvailable: runtime có mô-đun NFC thật (Development Build trên Android)
// Quy tắc an toàn: thẻ GIẢ chỉ được dùng khi app ở DEMO (check-in đi vào Mock Backend). Ở chế độ real, không bao giờ dùng
// thẻ giả để gửi check-in tới Backend thật; nếu không có NFC thật, trả 'native' để adapter báo "chưa khả dụng".
function normalizeNfcMode(value) { return ['auto', 'mock', 'native'].includes(value) ? value : 'auto'; }
function chooseNfcKind({ nfcMode = 'auto', appMode = 'demo', nativeAvailable = false }) {
  const mode = normalizeNfcMode(nfcMode);
  if (mode === 'native') return 'native';
  if (mode === 'mock') return appMode === 'demo' ? 'mock' : 'native';
  if (nativeAvailable) return 'native';
  return appMode === 'demo' ? 'mock' : 'native';
}
module.exports = { chooseNfcKind, normalizeNfcMode };
