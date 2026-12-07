// Kiểm tra API THIẾT BỊ trên Backend Smart Office thật bằng đúng apiClient + realAdapter + deviceService của Mobile.
// Dùng: LIVE_API_URL=http://<ip-lan>:3000 LIVE_EMAIL=<ADMIN> LIVE_PASSWORD=... node scripts/live-device-check.cjs
// Cần tài khoản ADMIN thử nghiệm (ADMIN điều khiển được mọi đèn) và Backend/DB THỬ NGHIỆM có tối thiểu 1 đèn gắn phòng.
// Script gửi lệnh bật/tắt thật (ghi DB và phát MQTT!). Kết quả "confirmed" chỉ xảy ra nếu có thiết bị MQTT trả lời: dùng thiết bị MÔ PHỎNG
// (smart-office-env/start-system.ps1 -Simulator) thì đó KHÔNG chứng minh ESP32 thật; không có thiết bị nào → lệnh hết hạn (ACK_TIMEOUT), cũng được chấp nhận.
const { createApiClient, AppError } = require('../src/services/apiClient');
const { createRealAdapter } = require('../src/services/realAdapter');
const createDeviceService = require('../src/services/deviceService');
const { classifyError } = require('../src/devices/commandOutcome');
const contract = require('../src/config/backendContract');

const baseUrl = process.env.LIVE_API_URL; const email = process.env.LIVE_EMAIL; const password = process.env.LIVE_PASSWORD;
if (!baseUrl || !email || !password) { console.error('Thiếu LIVE_API_URL / LIVE_EMAIL / LIVE_PASSWORD'); process.exit(2); }
const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const code = async fn => { try { await fn(); return 'ok'; } catch (error) { return error instanceof AppError ? `${error.code}/${error.status}` : `lỗi:${error.message}`; } };

(async () => {
  let token = null; let user = null; let expired = 0; const requests = [];
  const config = { baseUrl, timeoutMs: 12000, contract };
  const fetchImpl = (url, init) => { requests.push(`${init?.method || 'GET'} ${url.replace(baseUrl, '')}`); return fetch(url, init); };
  const adapter = createRealAdapter(createApiClient({ config, fetchImpl, getToken: () => token, onUnauthorized: () => { expired++; } }), contract);
  const service = createDeviceService(adapter, { ackTimeoutMs: 20000 });
  check('contract: có API thiết bị và kênh xác nhận từ thiết bị', service.support.list && service.support.control && service.support.ack === true, JSON.stringify(service.support));

  const noAuth = createDeviceService(createRealAdapter(createApiClient({ config, getToken: () => null }), contract));
  check('không có token → GET /devices bị từ chối 401', (await code(() => noAuth.list())) === 'UNAUTHORIZED/401');

  const login = await adapter.login({ email, password }); token = login.accessToken; user = login.user;
  const all = await service.list();
  check('GET /devices → model Mobile', Array.isArray(all) && all.every(item => ['on', 'off', 'unknown'].includes(item.power) && ['device', 'backend'].includes(item.powerSource)), `${all.length} thiết bị`);
  const lights = await service.lights();
  check('chỉ lọc ra đèn (LIGHT)', lights.length > 0 && lights.every(item => item.type === 'light'), `${lights.length} đèn`);
  const target = lights.find(item => item.connectivity !== 'offline' && item.roomId);
  if (!target) { console.error('Backend chưa có đèn nào gắn phòng và không offline.'); process.exit(1); }
  const inRoom = await service.listByRoom(target.roomId);
  check('lọc đèn theo phòng', inRoom.some(item => item.id === target.id) && inRoom.every(item => item.roomId === target.roomId), `phòng ${target.roomId}`);

  const desired = target.power === 'on' ? 'off' : 'on';
  const before = requests.length;
  const [first, second] = await Promise.allSettled([service.command(target, desired), service.command(target, desired)]);
  const sent = requests.slice(before).filter(item => item.startsWith('PATCH'));
  check('bấm đúp đồng thời → chỉ MỘT lệnh PATCH được gửi', sent.length === 1 && [first, second].filter(item => item.status === 'fulfilled').length + [first, second].filter(item => item.status === 'rejected' && item.reason.code === 'ACK_TIMEOUT').length === 1 && [first, second].some(item => item.status === 'rejected' && item.reason.code === 'DUPLICATE_COMMAND'), sent.join(', '));
  const winner = [first, second].find(item => !(item.status === 'rejected' && item.reason.code === 'DUPLICATE_COMMAND'));
  const outcome = winner.status === 'fulfilled' ? winner.value.kind : winner.reason.code;
  check('kết quả lệnh chỉ là "confirmed" khi thiết bị báo đúng; không có phản hồi → ACK_TIMEOUT (không bao giờ báo thành công giả)', ['confirmed', 'ACK_TIMEOUT'].includes(outcome), `kết quả=${outcome}`);
  const after = (await service.lights()).find(item => item.id === target.id);
  check('trạng thái hiển thị: "device" chỉ khi thiết bị đã báo; ngược lại chỉ là lệnh gần nhất (backend)', outcome === 'confirmed' ? after.powerSource === 'device' && after.power === desired : after.powerSource === 'backend' || after.powerSource === 'device');

  const offline = lights.find(item => item.connectivity === 'offline');
  if (offline) {
    const count = requests.length;
    check('thiết bị báo OFFLINE → bị chặn phía Mobile, không gửi request', (await code(() => service.command(offline, 'on'))) === 'DEVICE_OFFLINE/0' && requests.length === count);
  } else console.log('SKIP  thiết bị offline: không có đèn báo offline');

  const ghost = await adapter.sendDeviceCommand({ deviceId: '99999999', desired: 'on' }).catch(error => error);
  check('thiết bị không tồn tại → 404 bị từ chối rõ ràng (COMMAND_REJECTED)', classifyError(ghost).kind === 'rejected' && ghost.status === 404, `${ghost.code}/${ghost.status}`);
  check('không có phiên hết hạn bất thường', expired === 0);

  const failed = results.filter(ok => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} PASS`);
  process.exit(failed ? 1 : 0);
})().catch(error => { console.error('LỖI', error.message); process.exit(1); });
