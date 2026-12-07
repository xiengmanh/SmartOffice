// MÔ PHỎNG thiết bị đèn qua MQTT — KHÔNG phải ESP32 thật và KHÔNG chứng minh tương thích firmware.
// Mục đích: kiểm thử luồng lệnh -> xác nhận của Backend theo SmartOffice-Mobile/docs/architecture/IOT_MQTT_CONTRACT.md trong môi trường cục bộ.
//   node simulate-esp32.cjs            (đọc MQTT_URL, MQTT_TOPIC_PREFIX từ smart-office-backend\.env nếu có)
// Hành vi: nhận lệnh trên <prefix>/devices/<code>/control, sau ~600ms báo trạng thái trên <prefix>/devices/<code>/state
// kèm commandId; phát availability "online". Biến SIM_MODE=silent để không phản hồi (thử timeout), SIM_MODE=wrong để báo ngược.
const fs = require('fs');
const path = require('path');
const mqtt = require(path.resolve(__dirname, '..', 'smart-office-backend', 'node_modules', 'mqtt'));

const envFile = path.resolve(__dirname, '..', 'smart-office-backend', '.env');
if (fs.existsSync(envFile)) for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
  if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
}
// Tài khoản MQTT riêng "simulator" (ACL cấm LIGHT-WOKWI-*), không dùng tài khoản của Backend.
const credFile = path.resolve(__dirname, 'mqtt', 'MQTT_CREDENTIALS.local.txt');
if (fs.existsSync(credFile)) {
  const creds = Object.fromEntries(fs.readFileSync(credFile, 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
  if (creds.simulator) { process.env.SIM_MQTT_USERNAME = process.env.SIM_MQTT_USERNAME || 'simulator'; process.env.SIM_MQTT_PASSWORD = process.env.SIM_MQTT_PASSWORD || creds.simulator; }
}
// Thiết bị có firmware thật/Wokwi KHÔNG bao giờ được mô phỏng trả lời thay (thêm lớp chặn ngoài ACL).
const exclude = new RegExp(process.env.SIM_EXCLUDE || '-WOKWI-');
const url = process.env.MQTT_URL || 'mqtt://127.0.0.1:1883';
const prefix = (process.env.MQTT_TOPIC_PREFIX || 'office').replace(/\/+$/, '');
const mode = process.env.SIM_MODE || 'ack';
const delay = Number(process.env.SIM_DELAY_MS || 600);
const known = new Set();

const client = mqtt.connect(url, { username: process.env.SIM_MQTT_USERNAME || undefined, password: process.env.SIM_MQTT_PASSWORD || undefined, reconnectPeriod: 3000 });
client.on('connect', () => { console.log(`[simulator] kết nối ${url}, prefix=${prefix}, mode=${mode}, loại trừ ${exclude} (MÔ PHỎNG, không phải ESP32 thật)`); client.subscribe(`${prefix}/devices/+/control`, { qos: 1 }); });
client.on('error', e => console.error('[simulator]', e.message));
// Heartbeat theo hợp đồng (availability "online" mỗi 30 s) cho các thiết bị đang mô phỏng. Dừng mô phỏng → hết heartbeat →
// Backend chuyển kết nối sang UNKNOWN sau DEVICE_PRESENCE_TTL_MS (không còn "Online" giả). Mô phỏng dùng một kết nối cho nhiều
// thiết bị nên không có Last Will riêng từng thiết bị.
setInterval(() => { if (client.connected) for (const code of known) client.publish(`${prefix}/devices/${code}/availability`, JSON.stringify({ online: true }), { qos: 1 }); }, Number(process.env.SIM_HEARTBEAT_MS || 30000));
client.on('message', (topic, payload) => {
  const code = topic.split('/')[2];
  if (exclude.test(code)) return; // thiết bị thật/Wokwi: không mô phỏng
  let msg; try { msg = JSON.parse(payload.toString()); } catch { return; }
  if (!known.has(code)) { known.add(code); client.publish(`${prefix}/devices/${code}/availability`, JSON.stringify({ online: true }), { qos: 1 }); }
  console.log(`[simulator] ${code} nhận lệnh ${msg.status} (commandId=${msg.commandId})`);
  if (mode === 'silent') return;
  const state = mode === 'wrong' ? (msg.status === 'ON' ? 'OFF' : 'ON') : msg.status;
  setTimeout(() => client.publish(`${prefix}/devices/${code}/state`, JSON.stringify({ state, commandId: msg.commandId, online: true, timestamp: new Date().toISOString() }), { qos: 1 }), delay);
});
