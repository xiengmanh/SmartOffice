// Mã lỗi NFC dùng chung giữa adapter, ánh xạ thẻ và flow. UI chỉ đọc `code`/`message`.
//   UNSUPPORTED  thiết bị không có NFC
//   DISABLED     NFC đang tắt
//   UNAVAILABLE  runtime không có mô-đun NFC (Expo Go, bản build thiếu mô-đun, nền tảng chưa hỗ trợ)
//   CANCELLED    người dùng/ứng dụng chủ động hủy quét
//   TIMEOUT      hết thời gian chờ thẻ
//   INVALID_TAG  đọc được thẻ nhưng không phải thẻ check-in Smart Office hợp lệ
//   READ_FAILED  lỗi khi đọc thẻ (mất kết nối với thẻ, thẻ không có NDEF, ...)
class NfcError extends Error {
  constructor(code, message) { super(message); this.name = 'NfcError'; this.code = code; }
}
module.exports = { NfcError };
