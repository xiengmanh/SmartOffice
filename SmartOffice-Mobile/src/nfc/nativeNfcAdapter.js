// Native NFC Adapter: đọc thẻ NFC/NDEF thật bằng react-native-nfc-manager (v4, TurboModule, New Architecture).
// CHỈ chạy trong Expo Development Build / bản build có mô-đun native. Trong Expo Go thư viện KHÔNG nạp được.
//
// QUAN TRỌNG: import react-native-nfc-manager ném lỗi ngay khi nạp nếu thiếu native module, nên thư viện chỉ được
// require() lười, bên trong try/catch, và chỉ khi adapter này thực sự được gọi. Không bao giờ import ở đầu file.
const { NfcError } = require('./errors');

function loadLibrary() {
  const lib = require('react-native-nfc-manager');
  if (!lib || !lib.default || !lib.NfcTech) throw new Error('Thư viện NFC không hợp lệ.');
  return lib;
}

// `load` và `platform` được truyền vào để unit test bằng thư viện giả.
function createNativeNfcAdapter({ load = loadLibrary, platform = 'android' } = {}) {
  let lib = null;
  let started = false;
  let cancelRequested = false;

  function manager() {
    if (platform !== 'android') throw new NfcError('UNAVAILABLE', 'NFC thật mới được hỗ trợ trên Android trong phạm vi Lab 2.');
    if (!lib) {
      try { lib = load(); } catch {
        throw new NfcError('UNAVAILABLE', 'Không có mô-đun NFC trong bản ứng dụng này (ví dụ đang chạy Expo Go). Cần Development Build.');
      }
    }
    return lib;
  }
  async function ensureStarted(nfc) { if (!started) { await nfc.start(); started = true; } }

  return {
    kind: 'native',
    async getStatus() {
      let nfc;
      try { nfc = manager().default; } catch (error) { return { state: 'unavailable', reason: error.message }; }
      try {
        if (!(await nfc.isSupported())) return { state: 'unsupported' };
        await ensureStarted(nfc);
        return { state: (await nfc.isEnabled()) ? 'ready' : 'disabled' };
      } catch (error) {
        return { state: 'unavailable', reason: `Không khởi tạo được NFC: ${error?.message || 'lỗi không xác định'}` };
      }
    },
    async scan() {
      const { default: nfc, NfcTech } = manager();
      cancelRequested = false;
      let tag;
      try {
        await ensureStarted(nfc);
        await nfc.requestTechnology(NfcTech.Ndef);
        tag = await nfc.getTag();
      } catch {
        // Hủy do chính adapter.cancel() → CANCELLED (không dựa vào tên lớp lỗi vì có thể bị minify).
        if (cancelRequested) throw new NfcError('CANCELLED', 'Đã hủy quét.');
        throw new NfcError('READ_FAILED', 'Không đọc được thẻ. Giữ mặt sau điện thoại sát thẻ và thử lại.');
      } finally {
        try { await nfc.cancelTechnologyRequest(); } catch { /* không có phiên để đóng */ }
      }
      if (cancelRequested) throw new NfcError('CANCELLED', 'Đã hủy quét.');
      const records = (tag && Array.isArray(tag.ndefMessage) ? tag.ndefMessage : []).map(record => ({ tnf: record.tnf, type: record.type, payload: record.payload }));
      // Chỉ trả bản ghi NDEF; UID/`id` của thẻ cố ý không được đọc ra hay gửi đi.
      return { source: 'native', records };
    },
    cancel() {
      cancelRequested = true;
      if (!lib) return;
      try { Promise.resolve(lib.default.cancelTechnologyRequest()).catch(() => {}); } catch { /* bỏ qua */ }
    },
    async openSettings() {
      try { return Boolean(await manager().default.goToNfcSetting()); } catch { return false; }
    },
  };
}
module.exports = { createNativeNfcAdapter };
