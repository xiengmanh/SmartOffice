// Hành trình kiểm thử trực tiếp trên Chrome ở REAL MODE (Expo Web + Backend thật + PostgreSQL + Mosquitto cục bộ).
// Ngoài giao diện còn đối chiếu: dữ liệu thật trong PostgreSQL, lệnh MQTT thật (mosquitto_sub), request/JWT, lỗi Console.
// Screenshot KHÔNG chứa mật khẩu hay token (mật khẩu ở ô nhập luôn bị che; không chụp trang có token). Không có xác nhận từ ESP32.
const { test, expect } = require('@playwright/test');
const { execFileSync, spawn } = require('node:child_process');

const employee = { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD };
const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
test.skip(!employee.email || !admin.email, 'Thiếu E2E_EMAIL/E2E_PASSWORD/E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD');
const SHOTS = 'artifacts/browser-real';
const VIEWPORTS = [['360x800', 360, 800], ['390x844', 390, 844], ['412x915', 412, 915], ['desktop', 1366, 768]];

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
const psql = sql => execFileSync('docker', ['exec', 'smart_office_postgres', 'psql', '-U', 'postgres', '-d', 'smart_office_db', '-tA', '-c', sql]).toString().trim();
async function signIn(page, account) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
  await btn(page, 'Đăng nhập').click();
}
// Giám sát: lỗi JS, request thất bại, và mọi request tới Backend (không ghi token).
function watch(page) {
  const state = { jsErrors: [], requests: [], failed: [], noAuth: [] };
  page.on('pageerror', error => state.jsErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !/favicon|DOM\] Password field|Failed to load resource/.test(message.text())) state.jsErrors.push(`console: ${message.text().slice(0, 160)}`); });
  page.on('requestfailed', request => { if (/:3000\//.test(request.url())) state.failed.push(`${request.method()} ${new URL(request.url()).pathname}`); });
  page.on('request', request => {
    if (!/:3000\//.test(request.url())) return;
    const path = new URL(request.url()).pathname; state.requests.push(`${request.method()} ${path}`);
    // Ngoại lệ: /auth/login và phép thử kết nối GET / (src/services/connectivity.js, không gửi token/dữ liệu).
    if (!/^\/auth\/login$/.test(path) && !(request.method() === 'GET' && path === '/') && !/^Bearer .{20,}/.test(request.headers().authorization || '')) state.noAuth.push(`${request.method()} ${path}`);
  });
  return state;
}
// Broker bắt buộc đăng nhập (từ 30/11/2026): dùng tài khoản CHỈ ĐỌC "monitor" (ACL: read office/#), mật khẩu đọc từ file cục bộ.
const mqttCreds = (() => {
  try {
    const text = require('node:fs').readFileSync(require('node:path').resolve(process.cwd(), '../smart-office-env/mqtt/MQTT_CREDENTIALS.local.txt'), 'utf8');
    const line = text.split(/\r?\n/).find(l => l.startsWith('monitor='));
    return line ? ['-u', 'monitor', '-P', line.slice('monitor='.length).trim()] : [];
  } catch { return []; }
})();
// MQTT: lắng nghe tại Broker thật trong container, thu mọi message office/#.
function listenMqtt() {
  const messages = []; const child = spawn('docker', ['exec', 'smart_office_mqtt', 'mosquitto_sub', ...mqttCreds, '-t', 'office/#', '-v', '-W', '120']);
  child.stdout.on('data', chunk => messages.push(...chunk.toString().split('\n').filter(Boolean)));
  return { messages, stop: () => child.kill() };
}
const farDate = () => { const d = new Date(Date.UTC(2032 + Math.floor(Math.random() * 6), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28))); return d.toISOString().slice(0, 10); };

test.describe.configure({ mode: 'serial' });

test('0. Backend, Swagger, PostgreSQL, MQTT sẵn sàng', async ({ request }) => {
  const api = new URL(process.env.API_BASE_URL || 'http://localhost:3000');
  expect((await request.get(`${api.origin}/api`)).status()).toBe(200);
  expect((await request.get(`${api.origin}/rooms`)).status()).toBe(401); // cần JWT
  expect(Number(psql('select count(*) from rooms'))).toBeGreaterThan(0);
  // Broker sống + bắt buộc xác thực: tài khoản monitor đọc được trạng thái kết nối (retained) của thiết bị.
  expect(execFileSync('docker', ['exec', 'smart_office_mqtt', 'mosquitto_sub', ...mqttCreds, '-t', 'office/devices/+/availability', '-C', '1', '-W', '5']).toString()).toMatch(/online|offline/);
});

for (const [name, width, height] of VIEWPORTS) {
  test(`1. đăng nhập và bố cục chính ở ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const watched = watch(page);
    await page.goto('/');
    await expect(btn(page, 'Đăng nhập')).toBeVisible();
    await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0); // REAL: không có chữ DEMO/tài khoản DEMO
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${name}-01-login.png` });
    // Employee
    await signIn(page, employee);
    await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
    await expect(page.getByText('Thiết bị IoT', { exact: true })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${name}-02-employee-dashboard.png`, fullPage: true });
    await tab(page, 'Phòng'); await expect(btn(page, 'Xem phòng Phòng họp Aurora')).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${name}-03-employee-rooms.png`, fullPage: true });
    await btn(page, 'Xem phòng Phòng họp Aurora').click();
    await expect(page.getByText('Thiết bị trong phòng', { exact: true })).toBeVisible(); await expect(page.getByText('Đèn trần chính Aurora', { exact: true })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${name}-04-employee-room-detail.png`, fullPage: true });
    await tab(page, 'Lịch'); await expect(page.getByText('Cuộc họp', { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${name}-05-employee-bookings.png`, fullPage: true });
    await tab(page, 'Hồ sơ'); await expect(page.getByText('Vai trò: Nhân viên', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${name}-06-employee-profile.png`, fullPage: true });
    await btn(page, 'Đăng xuất').click(); await expect(btn(page, 'Đăng nhập')).toBeVisible();
    // Admin
    await signIn(page, admin);
    await expect(page.getByText('Tổng quan hệ thống', { exact: true })).toBeVisible();
    await expect(page.getByText('Đã kết nối', { exact: true })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `${SHOTS}/${name}-10-admin-dashboard.png`, fullPage: true });
    for (const [label, file] of [['Tài khoản', '11-admin-users-blocked'], ['Phòng', '12-admin-rooms'], ['Thiết bị', '13-admin-devices'], ['Lịch đặt', '14-admin-bookings-blocked']]) {
      await tab(page, label); await page.waitForTimeout(1200);
      expect(await overflow(page), `${label} tràn ngang`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/${name}-${file}.png`, fullPage: true });
    }
    await tab(page, 'Tổng quan'); await btn(page, 'Mở hồ sơ quản trị viên').click();
    await expect(page.getByText('Vai trò: Quản trị viên', { exact: true })).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${name}-15-admin-profile.png`, fullPage: true });
    await btn(page, 'Đăng xuất').click(); await expect(btn(page, 'Đăng nhập')).toBeVisible();
    expect(watched.jsErrors).toEqual([]); expect(watched.failed).toEqual([]); expect(watched.noAuth).toEqual([]);
  });
}

test('2. đăng nhập sai mật khẩu và Backend không phản hồi', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(employee.email); await page.getByLabel('Mật khẩu', { exact: true }).fill('sai-mat-khau');
  await btn(page, 'Đăng nhập').click();
  await expect(page.getByText('Email hoặc mật khẩu không đúng.', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/412x915-20-login-wrong-password.png` });
  await page.route('**/auth/login', route => route.abort('connectionrefused'));
  await page.getByLabel('Mật khẩu', { exact: true }).fill(employee.password); await btn(page, 'Đăng nhập').click();
  await expect(page.getByText('Không kết nối được dịch vụ.', { exact: false })).toBeVisible();
  await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0); // không tự chuyển sang DEMO
  await page.screenshot({ path: `${SHOTS}/412x915-21-login-backend-down.png` });
});

// Dọn dẹp (05/12/2026): hủy qua Backend (DELETE /bookings/:id, chuyển CANCELLED, không xóa bản ghi) đúng những lịch do CHÍNH lượt test này tạo
// (đúng người dùng thử, Phòng Studio, tiêu đề test, đúng ngày ngẫu nhiên của lượt chạy). Chạy cả khi test lỗi giữa chừng. Không đụng lịch khác.
async function cancelOwnTestBookings(request, date) {
  const apiBase = new URL(process.env.API_BASE_URL || 'http://localhost:3000').origin;
  const login = await request.post(`${apiBase}/auth/login`, { data: { email: employee.email, password: employee.password } });
  const token = (await login.json()).access_token;
  const ids = psql(`select b.id from bookings b join users u on u.id=b.user_id join rooms r on r.id=b.room_id where u.email='${employee.email}' and r.name='Phòng Studio' and b.title='Kiem thu trinh duyet REAL' and b.status='CONFIRMED' and to_char(b.start_time,'YYYY-MM-DD')='${date}'`).split(/\r?\n/).filter(Boolean);
  for (const id of ids) await request.delete(`${apiBase}/bookings/${id}`, { headers: { Authorization: `Bearer ${token}` } });
}
test('3. Employee: đặt phòng được lưu thật vào PostgreSQL, hiện ở Lịch của tôi, trùng lịch bị Backend từ chối', async ({ page, request }) => {
  const date = farDate();
  try { await bookingJourney(page, date); } finally { await cancelOwnTestBookings(request, date); }
  expect(psql(`select count(*) from bookings where title='Kiem thu trinh duyet REAL' and status='CONFIRMED' and to_char(start_time,'YYYY-MM-DD')='${date}'`)).toBe('0');
});
async function bookingJourney(page, date) {
  const watched = watch(page); const before = Number(psql('select count(*) from bookings'));
  await signIn(page, employee); await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
  const open = async () => { await tab(page, 'Phòng'); await btn(page, 'Xem phòng Phòng Studio').click(); await btn(page, 'Đặt phòng này').click(); await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible(); };
  const fill = async () => { await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Kiem thu trinh duyet REAL'); await page.getByLabel('Ngày họp (YYYY-MM-DD)', { exact: true }).fill(date); await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('09:00'); await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('10:00'); await page.getByLabel('Số người tham gia', { exact: true }).fill('2'); };
  await open(); await fill();
  await page.screenshot({ path: `${SHOTS}/412x915-30-booking-form.png`, fullPage: true });
  await btn(page, 'Xác nhận đặt phòng').evaluate(button => { button.click(); button.click(); });
  await expect(page.getByText('Đặt phòng thành công', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/412x915-31-booking-success.png`, fullPage: true });
  // PostgreSQL: đúng 1 dòng mới (bấm đúp không tạo 2), đúng người, đúng phòng
  expect(Number(psql('select count(*) from bookings'))).toBe(before + 1);
  const row = psql(`select u.email, r.name, b.status, to_char(b.start_time,'YYYY-MM-DD') from bookings b join users u on u.id=b.user_id join rooms r on r.id=b.room_id where to_char(b.start_time,'YYYY-MM-DD')='${date}'`);
  expect(row).toBe(`${employee.email}|Phòng Studio|CONFIRMED|${date}`);
  await btn(page, 'Xem lịch vừa đặt').click();
  await expect(page.getByText('Phòng Studio', { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/412x915-32-my-bookings.png`, fullPage: true });
  await open(); await fill(); await btn(page, 'Xác nhận đặt phòng').click();
  await expect(page.getByText('Khung giờ đã có lịch', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/412x915-33-booking-conflict.png`, fullPage: true });
  expect(Number(psql('select count(*) from bookings'))).toBe(before + 1);
  expect(watched.jsErrors).toEqual([]); expect(watched.noAuth).toEqual([]);
  expect(watched.requests.filter(item => item === 'POST /bookings').length).toBe(2);
}

for (const who of ['employee', 'admin']) {
  // Cập nhật 05/12/2026 theo hợp đồng hiện tại: lệnh có kênh xác nhận (CONFIRMED/FAILED/TIMEOUT), RBAC theo lịch đặt, kết nối đã kiểm chứng.
  // Đèn Aurora KHÔNG có thiết bị/mô phỏng nào đang chạy; trạng thái báo cuối (30/11) phải hiện là "Báo cuối", kết nối "Chưa rõ".
  test(`4. ${who}: đèn không có thiết bị sống → giao diện KHÔNG khẳng định bật/tắt; ${who === 'admin' ? 'lệnh tới MQTT thật nhưng không ai xác nhận → TIMEOUT' : 'không có lịch hiệu lực → Backend từ chối, không phát MQTT'}`, async ({ page }) => {
    test.setTimeout(90000);
    const watched = watch(page); const mqtt = listenMqtt(); await page.waitForTimeout(1500);
    const before = psql(`select coalesce(desired_state,'') || '|' || coalesce(reported_state,'') from devices where device_code='LIGHT-AUR-01'`);
    await signIn(page, who === 'admin' ? admin : employee);
    if (who === 'admin') { await tab(page, 'Thiết bị'); } else { await tab(page, 'Phòng'); await btn(page, 'Xem phòng Phòng họp Aurora').click(); }
    await expect(page.getByText('Đèn trần chính Aurora', { exact: true })).toBeVisible();
    // Chỉ xét thẻ của đèn Aurora (danh sách còn có thiết bị Wokwi/đèn khác đang hoạt động thật).
    const card = page.getByText('Đèn trần chính Aurora', { exact: true }).locator('xpath=ancestor::div[.//*[starts-with(@aria-label,"Bật đèn") or starts-with(@aria-label,"Tắt đèn")]][1]');
    await expect(card.getByText('Đang bật', { exact: true })).toHaveCount(0); await expect(card.getByText('Đang tắt', { exact: true })).toHaveCount(0);
    await expect(card.getByText('Chưa rõ kết nối', { exact: true })).toBeVisible();
    await expect(card.getByText(/^Báo cuối: (bật|tắt)$/)).toBeVisible();
    const control = page.getByRole('button', { name: /^(Bật|Tắt) đèn Đèn trần chính Aurora$/ }).first();
    const label = await control.getAttribute('aria-label'); const want = label.startsWith('Bật') ? 'ON' : 'OFF';
    await control.evaluate(button => { button.click(); button.click(); }); // bấm đúp: chỉ 1 request
    if (who === 'employee') {
      await expect(card.getByText('Lệnh bị từ chối', { exact: true })).toBeVisible();
    } else {
      await expect(card.getByText(/Chưa xác định kết quả$/)).toBeVisible({ timeout: 30000 });
    }
    await expect(page.getByText('Thiết bị đã xác nhận', { exact: false })).toHaveCount(0);
    await expect(card.getByText('Đang bật', { exact: true })).toHaveCount(0); await expect(card.getByText('Đang tắt', { exact: true })).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/412x915-4${who === 'admin' ? 2 : 1}-${who}-light-command.png`, fullPage: true });
    await page.waitForTimeout(1500);
    expect(watched.requests.filter(item => /^PATCH \/devices\/\d+\/control$/.test(item)).length).toBe(1);
    const controlMessages = mqtt.messages.filter(line => line.includes('office/devices/LIGHT-AUR-01/control'));
    const reported = psql(`select coalesce(reported_state,'') from devices where device_code='LIGHT-AUR-01'`);
    expect(reported).toBe(before.split('|')[1]); // không ai được tự ghi đè trạng thái báo cuối
    if (who === 'employee') {
      expect(controlMessages.length).toBe(0); // bị từ chối trước khi phát MQTT
      expect(psql(`select coalesce(desired_state,'') || '|' || coalesce(reported_state,'') from devices where device_code='LIGHT-AUR-01'`)).toBe(before);
    } else {
      expect(controlMessages.filter(line => line.includes(`"status":"${want}"`)).length).toBe(1);
      expect(psql(`select desired_state from devices where device_code='LIGHT-AUR-01'`)).toBe(want); // lệnh gần nhất (không phải xác nhận)
      // App ngừng chờ trước khi Backend hết hạn lệnh (15 s); DB phải về TIMEOUT, không bao giờ CONFIRMED.
      await expect.poll(() => psql(`select c.status from device_commands c join devices d on d.id = c.device_id where d.device_code='LIGHT-AUR-01' order by c.requested_at desc limit 1`), { timeout: 25000 }).toBe('TIMEOUT');
    }
    mqtt.stop(); expect(watched.jsErrors).toEqual([]); expect(watched.noAuth).toEqual([]);
  });
}

// LỖI THỜI (05/12/2026): kiểm tra giai đoạn Admin chỉ đọc (28/11). Sau đó Admin đã có quản lý tài khoản/phòng/thiết bị/lịch đầy đủ
// (xem docs/testing/ADMIN_TEST_REPORT.md, tests/admin.test.js), nên các khẳng định "chưa khả dụng" không còn đúng. Giữ lại để tham chiếu, không chạy.
test.skip('5. Admin: các chức năng bị chặn không gửi request không an toàn; chức năng khả dụng chỉ đọc', async ({ page }) => {
  const watched = watch(page); await signIn(page, admin);
  await expect(page.getByText('Tổng quan hệ thống', { exact: true })).toBeVisible();
  await tab(page, 'Tài khoản'); await expect(page.getByText('Danh sách người dùng chưa khả dụng', { exact: true })).toBeVisible(); await expect(btn(page, 'Thêm người dùng')).toHaveCount(0);
  await tab(page, 'Phòng'); await expect(btn(page, 'Quản lý phòng Phòng họp Nexus')).toBeVisible(); await expect(btn(page, 'Thêm phòng')).toHaveCount(0);
  await btn(page, 'Quản lý phòng Phòng họp Nexus').click(); await expect(btn(page, 'Xóa phòng Phòng họp Nexus')).toBeDisabled();
  await page.screenshot({ path: `${SHOTS}/412x915-50-admin-room-readonly.png` }); await btn(page, 'Đóng').last().click();
  await tab(page, 'Thiết bị'); await expect(btn(page, 'Thêm thiết bị')).toHaveCount(0); await expect(btn(page, 'Xóa thiết bị Đèn Studio')).toBeDisabled();
  await tab(page, 'Lịch đặt'); await expect(page.getByText('Lịch đặt toàn hệ thống chưa khả dụng', { exact: true })).toBeVisible();
  const unsafe = watched.requests.filter(item => /^GET \/(users|bookings)\b/.test(item) || /^(POST|PUT|PATCH|DELETE) \/(users|rooms|bookings|desks)\b/.test(item) || item === 'POST /devices');
  expect(unsafe).toEqual([]);
  expect(watched.jsErrors).toEqual([]); expect(watched.noAuth).toEqual([]);
});

test('6. phân quyền và phiên: Employee không vào được Admin; vai trò bị sửa bị từ chối; hết phiên → đăng nhập lại; mất kết nối Backend hiển thị lỗi, không dữ liệu giả', async ({ page }) => {
  await signIn(page, employee); await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
  for (const path of ['/admin', '/AdminMain', '/AdminUsersTab']) { await page.goto(path); await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0); }
  await page.route('**/auth/login', async route => { const response = await route.fetch(); const body = await response.json(); body.user.role = 'ADMIN'; await route.fulfill({ response, json: body }); });
  await signIn(page, employee);
  await expect(page.getByText('Thông tin vai trò không nhất quán', { exact: false })).toBeVisible();
  await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/412x915-60-role-tampered-refused.png` });
  await page.unroute('**/auth/login');
  await signIn(page, employee); await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
  await page.route('**/rooms', route => route.abort('connectionrefused'));
  await tab(page, 'Phòng');
  await expect(page.getByText('Không kết nối được dịch vụ', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/412x915-61-backend-unreachable.png` });
  await page.unroute('**/rooms');
  await page.route('**/rooms', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Unauthorized","statusCode":401}' }));
  await btn(page, 'Thử tải lại').click();
  await expect(btn(page, 'Đăng nhập')).toBeVisible({ timeout: 15000 });
  await page.screenshot({ path: `${SHOTS}/412x915-62-session-expired.png` });
});
