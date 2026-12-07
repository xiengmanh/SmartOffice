const { AppError } = require('./apiClient');
const { isControllableType } = require('../devices/deviceModel');

// Dịch vụ thiết bị: lớp trên adapter (mock hoặc real). Chịu trách nhiệm:
//  - khóa chống gửi trùng lệnh theo thiết bị (không tự retry, không có idempotency phía Backend);
//  - phân biệt "Backend đã nhận lệnh" (sent_unconfirmed) với "thiết bị đã thực hiện" (confirmed);
//  - xác thực phản hồi trạng thái: sai kiểu / sai commandId / sai deviceId / quá cũ → KHÔNG xác nhận.
// Không bao giờ trả về "confirmed" nếu không có phản hồi hợp lệ từ kênh xác nhận của thiết bị.
const STALE_MS = 30000;
const STATES = { ON: 'on', OFF: 'off' };
const unsupported = what => new AppError('UNSUPPORTED', `${what} chưa khả dụng: nguồn dữ liệu chưa hỗ trợ.`);
const newCommandId = () => `cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function validateReport(report, { deviceId, commandId, sentAt, now }) {
  const bad = why => new AppError('SCHEMA', `Phản hồi trạng thái thiết bị không hợp lệ (${why}).`);
  if (!report || typeof report !== 'object' || Array.isArray(report)) throw bad('không phải đối tượng');
  const state = STATES[typeof report.state === 'string' ? report.state.trim().toUpperCase() : ''];
  if (!state) throw bad('state không phải ON/OFF');
  if (typeof report.online !== 'boolean') throw bad('thiếu online');
  if (report.commandId !== commandId) throw bad('commandId không khớp');
  if (String(report.deviceId) !== String(deviceId)) throw bad('deviceId không khớp');
  const at = Date.parse(report.timestamp);
  if (!Number.isFinite(at)) throw bad('timestamp sai');
  if (at < sentAt - STALE_MS || at > now() + STALE_MS) throw bad('timestamp quá cũ hoặc lệch giờ');
  return { state, online: report.online, at: new Date(at).toISOString() };
}

function createDeviceService(adapter, { ackTimeoutMs = 10000, now = Date.now } = {}) {
  const support = { list: false, control: false, ack: false, ...(adapter.deviceSupport?.() || {}) };
  const inflight = new Set();
  const list = async () => {
    if (!support.list) throw unsupported('Danh sách thiết bị');
    return adapter.devices();
  };
  return {
    support,
    list,
    // Thiết bị điều khiển được: đèn, điều hòa, quạt, máy chiếu (cảm biến hiển thị riêng ở phần môi trường).
    async lights() { return (await list()).filter(item => isControllableType(item.type)); },
    async listByRoom(roomId) { return (await list()).filter(item => isControllableType(item.type) && item.roomId === String(roomId)); },
    // Môi trường phòng (cảm biến). Không có API → mảng rỗng / null, KHÔNG tự sinh số liệu.
    async environment() { return adapter.environment ? adapter.environment() : []; },
    async roomEnvironment(roomId, hours = 24) { return adapter.roomEnvironment ? adapter.roomEnvironment(roomId, hours) : null; },
    isBusy: deviceId => inflight.has(String(deviceId)),
    // onPhase('sending' | 'waiting'). Trả { kind, ... } hoặc ném AppError (hook phân loại bằng classifyError).
    // settings: { temperature } (điều hòa) | { speed } (quạt). Thiết bị phải báo lại đúng cả cài đặt mới tính là xác nhận.
    async command(device, desired, { onPhase = () => {}, settings = null } = {}) {
      if (!support.control) throw unsupported('Điều khiển thiết bị');
      if (desired !== 'on' && desired !== 'off') throw new AppError('INVALID', 'Lệnh phải là bật hoặc tắt.');
      if (device.connectivity === 'offline') throw new AppError('DEVICE_OFFLINE', 'Thiết bị đang offline nên chưa thể gửi lệnh.');
      const key = String(device.id);
      if (inflight.has(key)) throw new AppError('DUPLICATE_COMMAND', 'Thiết bị đang xử lý lệnh trước đó.');
      inflight.add(key);
      try {
        const commandId = newCommandId();
        const sentAt = now();
        onPhase('sending');
        const sent = await adapter.sendDeviceCommand({ deviceId: device.id, desired, commandId, settings });
        if (!sent || sent.accepted !== true) throw new AppError('SCHEMA', 'Backend không xác nhận đã nhận lệnh.');
        if (!support.ack) return { kind: 'sent_unconfirmed', desired, recorded: sent.recordedPower ?? null, at: new Date(now()).toISOString() };
        onPhase('waiting');
        let timer;
        const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new AppError('ACK_TIMEOUT', 'Thiết bị chưa phản hồi trạng thái.')), ackTimeoutMs); });
        let report;
        try { report = await Promise.race([adapter.awaitDeviceState({ deviceId: device.id, commandId, desired, settings }), timeout]); } finally { clearTimeout(timer); }
        const state = validateReport(report, { deviceId: device.id, commandId, sentAt, now });
        if (!state.online) throw new AppError('DEVICE_OFFLINE', 'Thiết bị báo đã offline.');
        const reportedSettings = report.settings || null;
        if (state.state !== desired) return { kind: 'mismatch', desired, reported: state.state, at: state.at, settings, reportedSettings };
        // Backend là nơi phán quyết: trạng thái khớp nhưng cài đặt sai/không báo lại → FAILED.
        if (report.failed || (settings && Object.entries(settings).some(([key, value]) => reportedSettings?.[key] !== value))) {
          return { kind: 'mismatch', desired, reported: state.state, at: state.at, settings, reportedSettings, message: report.error || 'Thiết bị báo cài đặt khác với lệnh.' };
        }
        return { kind: 'confirmed', desired, reported: state.state, at: state.at, settings, reportedSettings };
      } finally { inflight.delete(key); }
    },
  };
}
module.exports = createDeviceService;
module.exports.validateReport = validateReport;
