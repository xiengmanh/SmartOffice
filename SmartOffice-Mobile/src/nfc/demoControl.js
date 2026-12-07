// Trạng thái mô phỏng DEMO cho NFC, dùng chung bởi Mock NFC Adapter (thiết bị + thẻ) và Mock Backend (kết quả check-in).
// Chỉ tồn tại trong bộ nhớ, không đi vào Redux; tự reset khi đăng xuất.
const DEVICE = ['ready', 'disabled', 'unsupported'];
const TAG = ['room-aurora', 'room-nexus', 'office', 'unknown-location', 'invalid', 'none'];
const SERVER = ['success', 'rejected', 'error'];
const INITIAL = Object.freeze({ device: 'ready', tag: 'room-aurora', server: 'success' });

function createDemoNfcControl() {
  let state = INITIAL;
  const listeners = new Set();
  const emit = () => listeners.forEach(listener => listener());
  return {
    get: () => state,
    set(patch) {
      const next = { ...state, ...patch };
      if (!DEVICE.includes(next.device) || !TAG.includes(next.tag) || !SERVER.includes(next.server)) throw new Error('Giá trị mô phỏng NFC không hợp lệ.');
      state = Object.freeze(next); emit();
    },
    reset() { state = INITIAL; emit(); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
module.exports = { createDemoNfcControl, DEVICE, TAG, SERVER };
