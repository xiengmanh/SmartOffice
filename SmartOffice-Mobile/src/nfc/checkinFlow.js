// Máy trạng thái NFC check-in. Không phụ thuộc React/React Native → unit test được; UI chỉ subscribe và hiển thị.
//
//   idle → checking → ready | disabled | unsupported | unavailable
//   ready → scanning → resolving → read → submitting → success | rejected | failed | uncertain
//   scanning → cancelled | timeout | invalid | failed     (người dùng hủy / hết giờ / thẻ sai)
//
// Bảo vệ:
//  - Mọi kết quả bất đồng bộ cũ (quét đã hủy, màn hình đã đóng) bị bỏ qua nhờ bộ đếm `generation`.
//  - confirm() chỉ hợp lệ ở trạng thái `read`, có khóa đồng bộ chống bấm đúp, và mỗi lần quét có MỘT requestId cố định.
//  - Không bao giờ tự gửi lại. Kết quả không xác định (mất mạng/timeout/5xx/phản hồi sai) → `uncertain`, khóa gửi lại.
//  - Backend vẫn là nơi quyết định cuối cùng; chống phát lại/chép thẻ phải do Backend thực hiện (xem NFC_CHECKIN_API_DRAFT.md).
const { parseCheckinTag } = require('./tagMapping');

const REJECT_STATUSES = [403, 404, 409, 422];
const MESSAGES = {
  uncertain: 'Chưa xác định check-in đã được ghi nhận hay chưa. Ứng dụng không tự gửi lại; hãy báo quản trị viên nếu cần xác nhận trước khi quét lại.',
  offline: 'Đang mất kết nối nên chưa thể check-in. Dữ liệu thẻ vẫn được giữ; hãy kết nối mạng rồi xác nhận lại.',
  offlineResolve: 'Đang mất kết nối nên chưa thể nhận diện vị trí. Hãy kết nối mạng rồi quét lại.',
};
const defaultId = () => {
  const crypto = globalThis.crypto;
  if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
};
const BLANK = { error: null, errorCode: null, tag: null, location: null, result: null, requestId: null, scannedAt: null, source: null, reason: null };

function createCheckinFlow({ nfc, checkin, isOnline = () => true, onUnauthorized = () => {}, scanTimeoutMs = 30000, newId = defaultId, now = () => new Date() }) {
  let state = { status: 'idle', ...BLANK, scanTimeoutMs };
  let generation = 0;
  let timer = null;
  let submitLock = false;
  let disposed = false;
  const listeners = new Set();

  const set = patch => { if (disposed) return; state = { ...state, ...patch }; listeners.forEach(listener => listener()); };
  const clearTimer = () => { if (timer) { clearTimeout(timer); timer = null; } };
  const settle = (status, patch = {}) => set({ status, ...BLANK, ...patch });

  // Lỗi từ dịch vụ check-in → trạng thái hiển thị. `write` = thao tác ghi (kết quả có thể không xác định).
  function failureFrom(error, write) {
    if (error?.status === 401) { onUnauthorized(); return { status: 'failed', error: 'Phiên đăng nhập đã hết hạn.', errorCode: 'UNAUTHORIZED' }; }
    if (REJECT_STATUSES.includes(error?.status)) return { status: 'rejected', error: error.message, errorCode: error.code || 'REJECTED' };
    const unknownOutcome = ['NETWORK', 'TIMEOUT', 'SCHEMA'].includes(error?.code) || error?.status >= 500;
    if (write && unknownOutcome) return { status: 'uncertain', error: MESSAGES.uncertain, errorCode: error.code || 'UNCERTAIN' };
    return { status: 'failed', error: error?.message || 'Có lỗi xảy ra. Vui lòng thử lại.', errorCode: error?.code || 'ERROR' };
  }

  const flow = {
    getState: () => state,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },

    async checkDevice() {
      if (disposed) return;
      const g = ++generation;
      clearTimer();
      settle('checking');
      try {
        const result = await nfc.getStatus();
        if (g !== generation) return;
        settle(result.state, { reason: result.reason || null });
      } catch (error) {
        if (g === generation) settle('unavailable', { reason: error?.message || 'Không kiểm tra được NFC.' });
      }
    },

    async startScan() {
      if (disposed) return;
      if (['checking', 'scanning', 'resolving', 'submitting'].includes(state.status) || state.status === 'idle') return;
      if (['unsupported', 'disabled', 'unavailable'].includes(state.status)) return;
      const g = ++generation;
      clearTimer();
      settle('scanning');
      timer = setTimeout(() => {
        if (g !== generation || state.status !== 'scanning') return;
        generation++; nfc.cancel?.();
        settle('timeout', { error: 'Không nhận được thẻ trong thời gian chờ. Hãy thử lại và giữ thẻ sát mặt sau điện thoại.', errorCode: 'TIMEOUT' });
      }, scanTimeoutMs);
      let tag;
      try { tag = await nfc.scan({ timeoutMs: scanTimeoutMs }); } catch (error) {
        if (g !== generation) return;
        clearTimer();
        const code = error?.code;
        const map = { CANCELLED: 'cancelled', TIMEOUT: 'timeout', DISABLED: 'disabled', UNSUPPORTED: 'unsupported', UNAVAILABLE: 'unavailable', INVALID_TAG: 'invalid' };
        settle(map[code] || 'failed', { error: error?.message || 'Không đọc được thẻ.', errorCode: code || 'READ_FAILED' });
        return;
      }
      if (g !== generation) return;
      clearTimer();
      let parsed;
      try { parsed = parseCheckinTag(tag.records); } catch (error) {
        settle('invalid', { error: error.message, errorCode: error.code || 'INVALID_TAG', source: tag.source }); return;
      }
      settle('resolving', { tag: { type: parsed.type, code: parsed.code, token: parsed.token }, source: tag.source, requestId: newId(), scannedAt: now().toISOString() });
      if (!isOnline()) { settle('failed', { error: MESSAGES.offlineResolve, errorCode: 'OFFLINE', source: tag.source }); return; }
      try {
        const location = await checkin.resolve({ type: parsed.type, code: parsed.code, token: parsed.token });
        if (g !== generation) return;
        set({ status: 'read', location });
      } catch (error) {
        if (g !== generation) return;
        const failure = failureFrom(error, false);
        settle(failure.status, { ...failure, source: tag.source });
      }
    },

    // Người dùng hủy: đang quét / đang nhận diện vị trí. Kết quả đến muộn sẽ bị bỏ qua.
    cancel() {
      if (disposed || !['scanning', 'resolving'].includes(state.status)) return;
      generation++; clearTimer(); nfc.cancel?.();
      settle('cancelled', { error: 'Bạn đã hủy quét.', errorCode: 'CANCELLED' });
    },

    async confirm() {
      if (disposed || state.status !== 'read' || submitLock) return;
      if (!isOnline()) { set({ error: MESSAGES.offline, errorCode: 'OFFLINE' }); return; }
      submitLock = true;
      const g = generation;
      const { tag, requestId, scannedAt } = state;
      set({ status: 'submitting', error: null, errorCode: null });
      try {
        const result = await checkin.submit({ requestId, type: tag.type, code: tag.code, token: tag.token, scannedAt });
        if (g === generation) set({ status: 'success', result });
      } catch (error) {
        if (g === generation) set({ ...failureFrom(error, true) });
      } finally { submitLock = false; }
    },

    // Về trạng thái sẵn sàng để quét thẻ khác (sau thành công hoặc lỗi).
    reset() { generation++; clearTimer(); return flow.checkDevice(); },

    dispose() {
      generation++; clearTimer();
      if (['scanning', 'resolving'].includes(state.status)) nfc.cancel?.();
      disposed = true; listeners.clear();
    },
  };
  return flow;
}
module.exports = { createCheckinFlow, MESSAGES };
