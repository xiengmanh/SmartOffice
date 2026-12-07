// Theo dõi kết nối tới Backend (REAL MODE). Hàm/đối tượng thuần: không phụ thuộc React hay Redux, có unit test.
//
// Các pha (phase):
//   connecting   – chưa có kết quả kiểm tra đầu tiên
//   connected    – Backend trả lời HTTP (mọi mã < 500; 401/404 vẫn chứng tỏ máy chủ đang chạy)
//   lost         – không nhận được phản hồi (mạng lỗi/hết giờ) sau khi trước đó đã kết nối
//   retrying     – đang tự thử lại sau khi mất kết nối (hoặc lần đầu chưa kết nối được)
//   unavailable  – Backend trả mã 5xx: máy chủ có chạy nhưng dịch vụ chưa sẵn sàng
//
// QUAN TRỌNG: "connected" CHỈ có nghĩa là Backend HTTP trả lời. Nó KHÔNG nói gì về MQTT broker hay thiết bị ESP32 —
// trạng thái thiết bị luôn hiển thị riêng (online/offline, đã xác nhận/chưa xác nhận) ở màn Thiết bị.
// Mất kết nối KHÔNG BAO GIỜ tự chuyển ứng dụng sang DEMO.
const PHASES = ['connecting', 'connected', 'lost', 'retrying', 'unavailable'];

function createConnectivity({
  baseUrl, fetchImpl = fetch, onChange = () => {}, timeoutMs = 4000, healthyIntervalMs = 20000, retryDelaysMs = [3000, 6000, 12000, 20000],
  setTimer = setTimeout, clearTimer = clearTimeout,
} = {}) {
  let phase = 'connecting';
  let stopped = true;
  let timer = null;
  let attempts = 0;
  let inflight = null;
  let everConnected = false;

  const set = next => { if (next !== phase) { phase = next; onChange(phase); } };
  const schedule = ms => { clearTimer(timer); if (!stopped) timer = setTimer(() => { check(); }, ms); };

  async function probe() {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const abort = setTimer(() => controller?.abort(), timeoutMs);
    try {
      const response = await fetchImpl(`${String(baseUrl).replace(/\/$/, '')}/`, { method: 'GET', cache: 'no-store', ...(controller ? { signal: controller.signal } : {}) });
      return response.status >= 500 ? 'unavailable' : 'connected';
    } catch { return 'lost'; } finally { clearTimer(abort); }
  }

  // Kiểm tra ngay (gộp các lời gọi đồng thời). Trả về pha sau khi kiểm tra.
  function check() {
    if (inflight) return inflight;
    if (phase === 'lost' || phase === 'unavailable') set('retrying');
    inflight = (async () => {
      const result = await probe();
      inflight = null;
      if (stopped) return phase;
      if (result === 'connected') { attempts = 0; everConnected = true; set('connected'); schedule(healthyIntervalMs); }
      else {
        // Lần đầu chưa kết nối được: vẫn gọi là "đang thử lại" thay vì "mất kết nối" (chưa từng có kết nối để mất).
        set(result === 'unavailable' ? 'unavailable' : everConnected ? 'lost' : 'retrying');
        schedule(retryDelaysMs[Math.min(attempts, retryDelaysMs.length - 1)]); attempts++;
      }
      return phase;
    })();
    return inflight;
  }

  return {
    get phase() { return phase; },
    start() { if (!stopped) return; stopped = false; return check(); },
    stop() { stopped = true; clearTimer(timer); timer = null; },
    check,
    // Một request API đã nhận được phản hồi HTTP thật → coi như đang kết nối (không cần chờ chu kỳ kiểm tra).
    reportReachable() { if (!stopped && phase !== 'connected') { attempts = 0; everConnected = true; set('connected'); schedule(healthyIntervalMs); } },
    // Một request API thất bại vì mạng/hết giờ → kiểm tra ngay để cập nhật trạng thái.
    reportFailure() { if (!stopped && phase === 'connected') check(); },
  };
}

module.exports = { createConnectivity, PHASES };
