// Ghi .env (đã gitignore) với EXPO_PUBLIC_API_BASE_URL = IPv4 LAN hiện tại của máy này. KHÔNG hard-code IP trong source.
// Dùng: node scripts/set-lan-env.cjs [port=3000]    (mode mặc định là real; đặt EXPO_PUBLIC_APP_MODE=demo để dùng DEMO)
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const port = Number(process.argv[2]) || 3000;
const virtual = /vethernet|wsl|virtualbox|vmware|docker|hyper-v|loopback|bluetooth/i;
const candidates = [];
for (const [name, list] of Object.entries(os.networkInterfaces())) {
  if (virtual.test(name)) continue;
  for (const item of list || []) if (item.family === 'IPv4' && !item.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address)) candidates.push({ name, address: item.address });
}
if (!candidates.length) { console.error('Không tìm thấy IPv4 LAN. Kết nối Wi-Fi/Ethernet rồi chạy lại.'); process.exit(1); }
const pick = candidates.find(item => /wi-?fi|wlan|ethernet/i.test(item.name)) || candidates[0];
const file = path.resolve(__dirname, '..', '.env');
const keep = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(line => line && !/^EXPO_PUBLIC_(API_BASE_URL|APP_MODE)=/.test(line)) : [];
fs.writeFileSync(file, [`EXPO_PUBLIC_APP_MODE=${process.env.EXPO_PUBLIC_APP_MODE || 'real'}`, `EXPO_PUBLIC_API_BASE_URL=http://${pick.address}:${port}`, ...keep, ''].join('\n'));
console.log(`.env: EXPO_PUBLIC_API_BASE_URL=http://${pick.address}:${port} (${pick.name})`);
