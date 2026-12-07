// Mock NFC Adapter (DEMO): KHÔNG đọc thẻ thật, không cần native module → an toàn trong Expo Go và web.
// Thẻ giả được tạo thành bản ghi NDEF thật rồi đi qua cùng bộ giải mã `tagMapping` như thẻ thật.
//
// Giao diện adapter (dùng chung với native adapter):
//   kind: 'mock' | 'native'
//   getStatus(): Promise<{ state: 'ready' | 'disabled' | 'unsupported' | 'unavailable', reason? }>
//   scan({ timeoutMs }): Promise<{ source, records }>  — reject NfcError (CANCELLED/TIMEOUT/INVALID_TAG/READ_FAILED/...)
//   cancel(): void                                     — hủy lần quét đang chờ
//   openSettings(): Promise<boolean>
const { NfcError } = require('./errors');
const { uriRecord, textRecord, tagUri } = require('./tagMapping');

const DEMO_TOKEN = 'DEMO-TOKEN-KHONG-PHAI-BANG-CHUNG-XAC-THUC';
function demoRecords(tag) {
  switch (tag) {
    case 'room-aurora': return [uriRecord(tagUri({ type: 'room', code: 'ROOM-301', token: DEMO_TOKEN }))];
    case 'room-nexus': return [uriRecord(tagUri({ type: 'room', code: 'ROOM-202', token: DEMO_TOKEN }))];
    case 'office': return [uriRecord(tagUri({ type: 'office', code: 'OFFICE-F3', token: DEMO_TOKEN }))];
    case 'unknown-location': return [uriRecord(tagUri({ type: 'room', code: 'ROOM-999', token: DEMO_TOKEN }))];
    case 'invalid': return [textRecord('Đây không phải thẻ Smart Office')];
    default: return [];
  }
}

function createMockNfcAdapter({ control, latencyMs = 900, demoTimeoutMs = 3000 }) {
  let pending = null;
  return {
    kind: 'mock',
    async getStatus() { await new Promise(resolve => setTimeout(resolve, 250)); return { state: control.get().device }; },
    scan() {
      pending?.cancel();
      const { device, tag } = control.get();
      if (device === 'unsupported') return Promise.reject(new NfcError('UNSUPPORTED', 'DEMO: thiết bị giả lập không hỗ trợ NFC.'));
      if (device === 'disabled') return Promise.reject(new NfcError('DISABLED', 'DEMO: NFC giả lập đang tắt.'));
      return new Promise((resolve, reject) => {
        const finish = settle => { clearTimeout(timer); pending = null; settle(); };
        // 'none' mô phỏng việc không có thẻ nào được đưa tới: hết thời gian chờ sau vài giây thay vì 30 giây thật.
        const timer = setTimeout(() => finish(() => tag === 'none'
          ? reject(new NfcError('TIMEOUT', 'DEMO: không có thẻ nào được đưa tới.'))
          : resolve({ source: 'demo', records: demoRecords(tag) })), tag === 'none' ? demoTimeoutMs : latencyMs);
        pending = { cancel: () => finish(() => reject(new NfcError('CANCELLED', 'Đã hủy quét.'))) };
      });
    },
    cancel() { pending?.cancel(); },
    async openSettings() { control.set({ device: 'ready' }); return true; }, // mô phỏng người dùng bật NFC rồi quay lại
  };
}
module.exports = { createMockNfcAdapter, demoRecords };
