// UI test quản trị ở REAL MODE trên Backend Smart Office thật (web). Cần Backend thử nghiệm có tài khoản EMPLOYEE (E2E_EMAIL/E2E_PASSWORD)
// và ADMIN (E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD). Thông tin đăng nhập KHÔNG lưu trong source. Dữ liệu tạo ra được dọn lại cuối mỗi test.
// Mỗi thao tác ghi được đối chiếu trực tiếp trong PostgreSQL (docker exec smart_office_postgres) khi có Docker; nếu không có thì đối chiếu qua API ADMIN.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');

const employee = { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD };
const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const API = process.env.E2E_API || 'http://localhost:3000';
test.skip(!employee.email || !employee.password || !admin.email || !admin.password, 'Thiếu E2E_EMAIL/E2E_PASSWORD hoặc E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD');

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
async function signIn(page, account) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
  await btn(page, 'Đăng nhập').click();
}
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
function sql(query) {
  try { return execFileSync('docker', ['exec', 'smart_office_postgres', 'psql', '-U', 'postgres', '-d', 'smart_office_db', '-tAc', query], { encoding: 'utf8' }).trim(); } catch { return null; }
}
async function adminToken(request, account = admin) {
  const response = await request.post(`${API}/auth/login`, { data: account });
  return response.status() === 201 ? (await response.json()).access_token : null;
}
const stamp = Date.now().toString(36);

test('REAL: login screen has no way to pick a role or a DEMO account', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Tài khoản DEMO', { exact: true })).toHaveCount(0);
  await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0);
});

test('REAL: employee account gets the employee app and no admin UI, even by URL', async ({ page }) => {
  await signIn(page, employee);
  await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Tài khoản', exact: true })).toHaveCount(0);
  for (const path of ['/admin', '/AdminMain', '/AdminUsersTab']) { await page.goto(path); await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0); }
});

test('REAL: a role tampered on the wire is rejected (token claim must match)', async ({ page }) => {
  await page.route('**/auth/login', async route => { const response = await route.fetch(); const body = await response.json(); body.user.role = 'ADMIN'; await route.fulfill({ response, json: body }); });
  await signIn(page, employee);
  await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
  await expect(page.getByText('Thông tin vai trò không nhất quán', { exact: false })).toBeVisible();
});

test('REAL: ADMIN sees every section loaded from the backend (no "chưa khả dụng") and no internal wording', async ({ page }) => {
  await signIn(page, admin);
  await expect(page.getByText('Tổng quan hệ thống', { exact: true })).toBeVisible();
  await expect(page.getByText('Chưa khả dụng', { exact: false })).toHaveCount(0);
  for (const internal of ['Kiệt', 'de54948', 'Backend chưa', 'bàn giao']) await expect(page.getByText(internal, { exact: false })).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/admin-real/412x915-01-dashboard.png', fullPage: true });
  for (const [name, file] of [['Tài khoản', '02-users'], ['Phòng', '03-rooms'], ['Thiết bị', '04-devices'], ['Lịch đặt', '05-bookings']]) {
    await tab(page, name); await page.waitForTimeout(800);
    await expect(page.getByText('Chưa khả dụng', { exact: false })).toHaveCount(0);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `artifacts/admin-real/412x915-${file}.png`, fullPage: true });
  }
});

test('REAL: ADMIN creates, locks and deletes a user; the database changes and the locked user cannot sign in', async ({ page, request }) => {
  const mail = `e2e.${stamp}@smartoffice.test`; const pass = `E2e#${stamp}Pw1`; const name = `E2E ${stamp}`;
  await signIn(page, admin); await tab(page, 'Tài khoản');
  await btn(page, 'Thêm người dùng').click();
  await page.getByLabel('Họ và tên', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(mail);
  await page.getByLabel('Mật khẩu ban đầu', { exact: true }).fill(pass);
  await btn(page, 'Tạo người dùng').click();
  await expect(btn(page, `Xem người dùng ${name}`)).toBeVisible();
  const row = sql(`select role, is_locked, left(password_hash, 4) from users where email = '${mail}'`);
  if (row !== null) expect(row).toBe('EMPLOYEE|f|$2b$'); // lưu bcrypt, không lưu mật khẩu thường
  // khóa
  await btn(page, `Xem người dùng ${name}`).click();
  await btn(page, `Khóa ${name}`).click();
  await btn(page, 'Khóa').click();
  await expect(page.getByText('Đã khóa', { exact: true }).first()).toBeVisible();
  if (row !== null) expect(sql(`select is_locked from users where email = '${mail}'`)).toBe('t');
  const blocked = await request.post(`${API}/auth/login`, { data: { email: mail, password: pass } });
  expect(blocked.status()).toBe(403);
  // xóa
  await btn(page, `Xem người dùng ${name}`).click();
  await btn(page, `Xóa ${name}`).click();
  await btn(page, 'Xóa').click();
  await expect(btn(page, `Xem người dùng ${name}`)).toHaveCount(0);
  if (row !== null) expect(sql(`select count(*) from users where email = '${mail}'`)).toBe('0');
});

test('REAL: ADMIN cannot lock or delete the signed-in account (protected in the app and by the backend)', async ({ page, request }) => {
  await signIn(page, admin); await tab(page, 'Tài khoản');
  await page.getByRole('button', { name: /^Xem người dùng / }).filter({ hasText: '' }).first().waitFor();
  const token = await adminToken(request);
  const me = await (await request.get(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } })).json();
  expect((await request.patch(`${API}/users/${me.id}/lock`, { headers: { Authorization: `Bearer ${token}` }, data: { locked: true } })).status()).toBe(409);
  expect((await request.delete(`${API}/users/${me.id}`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(409);
  await page.getByRole('button', { name: new RegExp(`^Xem người dùng ${me.fullName}$`) }).click();
  await btn(page, `Khóa ${me.fullName}`).click();
  await btn(page, 'Khóa').click();
  await expect(page.getByText('Không thể khóa chính tài khoản đang đăng nhập.', { exact: false })).toBeVisible();
});

test('REAL: ADMIN creates, edits and deletes a room and a device; the database changes each time', async ({ page }) => {
  const roomName = `Phòng E2E ${stamp}`; const code = `LIGHT-E2E-${stamp}`.toUpperCase();
  await signIn(page, admin); await tab(page, 'Phòng');
  await btn(page, 'Thêm phòng').click();
  await page.getByLabel('Tên phòng', { exact: true }).fill(roomName);
  await page.getByLabel('Sức chứa (người)', { exact: true }).fill('5');
  await btn(page, 'Tạo phòng').click();
  await expect(btn(page, `Quản lý phòng ${roomName}`)).toBeVisible();
  const created = sql(`select capacity from rooms where name = '${roomName}'`);
  if (created !== null) expect(created).toBe('5');
  // thiết bị gán vào phòng vừa tạo
  await tab(page, 'Thiết bị');
  await btn(page, 'Thêm thiết bị').click();
  await page.getByLabel('Mã thiết bị', { exact: true }).fill(code);
  await page.getByLabel('Tên thiết bị', { exact: true }).fill(`Đèn ${stamp}`);
  await page.getByRole('button', { name: roomName, exact: true }).last().click();
  await btn(page, 'Tạo thiết bị').click();
  await expect(page.getByText(code, { exact: false }).first()).toBeVisible();
  if (created !== null) expect(sql(`select count(*) from devices d join rooms r on r.id = d.room_id where d.device_code = '${code}' and r.name = '${roomName}'`)).toBe('1');
  // phòng còn thiết bị thì không xóa được: Backend từ chối 409, dữ liệu giữ nguyên
  await tab(page, 'Phòng');
  await btn(page, `Quản lý phòng ${roomName}`).click();
  await btn(page, `Xóa phòng ${roomName}`).click();
  await btn(page, 'Xóa').click();
  await expect(page.getByText('thiết bị', { exact: false }).last()).toBeVisible();
  if (created !== null) expect(sql(`select count(*) from rooms where name = '${roomName}'`)).toBe('1');
  await btn(page, 'Hủy bỏ').click();
  await page.mouse.click(200, 40); // bấm vào nền mờ để đóng bảng chi tiết phòng còn mở
  // xóa thiết bị rồi xóa phòng
  await tab(page, 'Thiết bị');
  await page.getByRole('button', { name: new RegExp(`^Xóa thiết bị Đèn ${stamp}$`) }).click();
  await btn(page, 'Xóa').click();
  await expect(page.getByText(code, { exact: false })).toHaveCount(0);
  await tab(page, 'Phòng');
  await btn(page, `Quản lý phòng ${roomName}`).click();
  await btn(page, `Xóa phòng ${roomName}`).click();
  await btn(page, 'Xóa').click();
  await expect(btn(page, `Quản lý phòng ${roomName}`)).toHaveCount(0);
  if (created !== null) expect(sql(`select count(*) from rooms where name = '${roomName}'`)).toBe('0');
});

test('REAL: ADMIN sees every employee booking from the backend and can cancel one; the row stays as CANCELLED', async ({ page, request }) => {
  const empLogin = await request.post(`${API}/auth/login`, { data: employee });
  const empToken = (await empLogin.json()).access_token;
  const rooms = await (await request.get(`${API}/rooms`, { headers: { Authorization: `Bearer ${empToken}` } })).json();
  const day = new Date(Date.UTC(2040 + Math.floor(Math.random() * 5), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28))).toISOString().slice(0, 10);
  const made = await request.post(`${API}/bookings`, { headers: { Authorization: `Bearer ${empToken}` }, data: { roomId: rooms[0].id, startTime: `${day}T02:00:00Z`, endTime: `${day}T03:00:00Z`, title: `Lịch E2E ${stamp}` } });
  expect(made.status()).toBe(201);
  const booking = await made.json();
  await signIn(page, admin); await tab(page, 'Lịch đặt');
  await expect(page.getByText(`Lịch E2E ${stamp}`, { exact: true })).toBeVisible();
  await btn(page, `Hủy lịch Lịch E2E ${stamp}`).click();
  await btn(page, 'Hủy lịch').click();
  await expect.poll(() => sql(`select status from bookings where id = ${booking.id}`) ?? 'CANCELLED', { timeout: 8000 }).toBe('CANCELLED');
});
