// Seed du lieu thu nghiem cuc bo cho Backend (CHI THEM neu thieu; KHONG ghi de, KHONG doi mat khau/ten/role cua du lieu hien co).
// Dung cho moi truong MOI. Tren DB da co du lieu, script chi bo sung phan con thieu va khong sua gi.
//   1) Dat trong smart-office-backend\.env: BOOTSTRAP_ADMIN_EMAIL=admin@smartoffice.test, BOOTSTRAP_ADMIN_PASSWORD=<mat-khau>  (chi co tac dung khi chua co ADMIN nao)
//   2) Khoi dong Backend, roi:  node seed.cjs <mat-khau-admin>
// Du lieu nay la DU LIEU KIEM THU CUC BO, khong thuoc Backend goc cua Kiet (Backend goc khong co seed nao).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.API || 'http://localhost:3000';
const credFile = path.join(__dirname, 'CREDENTIALS.local.txt');
const saved = {};
if (fs.existsSync(credFile)) for (const line of fs.readFileSync(credFile, 'utf8').split(/\r?\n/)) { const m = line.match(/^(ADMIN|EMPLOYEE)_(EMAIL|PASSWORD)=(.+)$/); if (m) saved[`${m[1]}_${m[2]}`.toLowerCase()] = m[3]; }
const adminEmail = saved.admin_email || 'admin@smartoffice.test';
const adminPassword = process.argv[2] || saved.admin_password;
if (!adminPassword) { console.error('Thieu mat khau admin: node seed.cjs <mat-khau-admin> (hoac co CREDENTIALS.local.txt).'); process.exit(1); }

async function api(method, route, body, token) {
  const res = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

(async () => {
  const login = await api('POST', '/auth/login', { email: adminEmail, password: adminPassword });
  if (login.status !== 201) throw new Error(`Khong dang nhap duoc admin (${login.status}). Khong seed gi ca.`);
  const token = login.data.access_token;
  const users = (await api('GET', '/users', null, token)).data;
  const employeeEmail = saved.employee_email || 'nhanvien@smartoffice.test';
  let employeePassword = saved.employee_password;
  if (!users.some(u => u.email.toLowerCase() === employeeEmail)) {
    employeePassword = `${crypto.randomBytes(9).toString('base64url')}#1a`;
    const r = await api('POST', '/users', { email: employeeEmail, password: employeePassword, fullName: 'Nhân viên Thử nghiệm', role: 'EMPLOYEE' }, token);
    console.log('tao nhan vien thu nghiem:', r.status);
  }
  const rooms = (await api('GET', '/rooms', null, token)).data;
  for (const [name, capacity] of [['Phòng họp Aurora', 8], ['Phòng họp Nexus', 12], ['Phòng Focus', 4], ['Phòng Studio', 6]]) {
    if (!rooms.some(r => r.name.toLowerCase() === name.toLowerCase())) console.log('tao phong', name, (await api('POST', '/rooms', { name, capacity }, token)).status);
  }
  const allRooms = (await api('GET', '/rooms', null, token)).data;
  const devices = (await api('GET', '/devices', null, token)).data;
  for (const [deviceCode, name, room] of [['LIGHT-AUR-01', 'Đèn trần chính Aurora', 'Phòng họp Aurora'], ['LIGHT-AUR-02', 'Đèn khu trình chiếu Aurora', 'Phòng họp Aurora'], ['LIGHT-NEX-01', 'Đèn trần Nexus', 'Phòng họp Nexus'], ['LIGHT-FOC-01', 'Đèn bàn Focus', 'Phòng Focus'], ['LIGHT-STU-01', 'Đèn Studio', 'Phòng Studio']]) {
    if (!devices.some(d => d.deviceCode === deviceCode)) console.log('tao thiet bi', deviceCode, (await api('POST', '/devices', { deviceCode, name, type: 'LIGHT', roomId: allRooms.find(r => r.name === room).id }, token)).status);
  }
  if (employeePassword && !saved.employee_password) {
    fs.writeFileSync(credFile, ['# Tai khoan thu nghiem Smart Office (CUC BO, KHONG dua len Git). Du lieu thu nghiem rieng, khong phai nguoi dung that.',
      `ADMIN_EMAIL=${adminEmail}`, `ADMIN_PASSWORD=${adminPassword}`, `EMPLOYEE_EMAIL=${employeeEmail}`, `EMPLOYEE_PASSWORD=${employeePassword}`, ''].join('\n'));
  }
  console.log('Seed xong (chi them cai con thieu).');
})().catch(e => { console.error(e.message); process.exit(1); });
