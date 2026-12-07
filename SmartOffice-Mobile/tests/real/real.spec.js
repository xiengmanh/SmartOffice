// UI test REAL MODE trên web với Backend Smart Office thật (bundle dist-real, APP_MODE=real).
// Chạy: đặt E2E_EMAIL / E2E_PASSWORD (tài khoản EMPLOYEE THỬ NGHIỆM) rồi `npm run export:web:real` (kèm EXPO_PUBLIC_API_BASE_URL) và `npm run test:real`.
// Test ghi dữ liệu thật (đặt phòng ở ngày xa trong tương lai, sau đó hủy qua API bằng tài khoản ADMIN nếu có E2E_ADMIN_*).
// Đây là web, KHÔNG thay thế kiểm thử trên điện thoại Android.
const { test, expect } = require('@playwright/test');

const email = process.env.E2E_EMAIL; const password = process.env.E2E_PASSWORD;
const API = process.env.E2E_API || 'http://localhost:3000';
test.skip(!email || !password, 'Thiếu E2E_EMAIL / E2E_PASSWORD');

async function login(page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
}
const tab = (page, label) => page.getByRole('tab', { name: label }).click();
// Ngày xa trong tương lai, khác nhau mỗi lần chạy, để không đụng lịch đã có.
const farDate = () => { const d = new Date(Date.UTC(2031 + Math.floor(Math.random() * 8), Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 28))); return d.toISOString().slice(0, 10); };
async function openBooking(page) {
  await tab(page, 'Phòng');
  await page.getByRole('button', { name: /^Xem phòng / }).first().click();
  await page.getByRole('button', { name: 'Đặt phòng này' }).click();
  await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
}
async function fillSlot(page, date, title = 'Kiem thu REAL API') {
  await page.getByLabel('Tên cuộc họp', { exact: true }).fill(title);
  await page.getByLabel('Ngày họp (YYYY-MM-DD)', { exact: true }).fill(date);
  await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('09:00');
  await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('10:00');
  await page.getByLabel('Số người tham gia', { exact: true }).fill('2');
}
// Dọn lịch thử qua API (chỉ khi có tài khoản ADMIN thử nghiệm): hủy mềm các lịch có tiêu đề kiểm thử ở ngày xa.
async function cleanup(request) {
  const adminEmail = process.env.E2E_ADMIN_EMAIL; const adminPassword = process.env.E2E_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) return;
  const login = await request.post(`${API}/auth/login`, { data: { email: adminEmail, password: adminPassword } });
  if (login.status() !== 201) return;
  const headers = { Authorization: `Bearer ${(await login.json()).access_token}` };
  for (const booking of await (await request.get(`${API}/bookings`, { headers })).json()) {
    if (booking.title === 'Kiem thu REAL API' && booking.status === 'CONFIRMED') await request.delete(`${API}/bookings/${booking.id}`, { headers });
  }
}
test.afterAll(async ({ request }) => { await cleanup(request); });

test('REAL: wrong password shows the credential error and stays on login', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(`${password}-sai`);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Email hoặc mật khẩu không đúng.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
});

test('REAL: banner is not DEMO, no internal wording, data comes from the backend', async ({ page }) => {
  await login(page);
  await expect(page.getByText('Đã kết nối Backend', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Người dùng Demo')).toHaveCount(0);
  for (const internal of ['Kiệt', 'de54948', 'bàn giao', 'Chờ Workup', 'Backend chưa']) await expect(page.getByText(internal, { exact: false })).toHaveCount(0);
  await tab(page, 'Hồ sơ');
  await expect(page.getByText('Hệ thống Smart Office', { exact: true })).toBeVisible();
  await expect(page.getByText('Công cụ kiểm thử')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/real/01-profile-real.png' });
});

test('REAL: rooms list, filters and detail come from GET /rooms', async ({ page }) => {
  await login(page); await tab(page, 'Phòng');
  const cards = page.getByRole('button', { name: /^Xem phòng / });
  await expect(cards.first()).toBeVisible();
  expect(await cards.count()).toBeGreaterThan(0);
  await page.screenshot({ path: 'artifacts/real/02-rooms-real.png' });
  await cards.first().click();
  await expect(page.getByRole('button', { name: 'Đặt phòng này' })).toBeVisible();
  await page.screenshot({ path: 'artifacts/real/03-room-detail-real.png' });
});

test('REAL: booking is stored by the backend with its title, listed under my bookings, and a duplicate slot is a conflict', async ({ page }) => {
  await login(page); await openBooking(page);
  const date = farDate(); await fillSlot(page, date);
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Đặt phòng thành công', { exact: true })).toBeVisible();
  await expect(page.getByText('Kết quả dưới đây lấy từ phản hồi của hệ thống.', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/real/04-booking-success-real.png' });
  await page.getByRole('button', { name: 'Xem lịch vừa đặt' }).click();
  await expect(page.getByText('Kiem thu REAL API', { exact: true }).first()).toBeVisible(); // tên cuộc họp được Backend lưu
  await page.screenshot({ path: 'artifacts/real/05-my-bookings-real.png' });
  // Đặt lại đúng khung giờ → 409 BOOKING_CONFLICT.
  await openBooking(page); await fillSlot(page, date);
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Khung giờ đã có lịch', { exact: true })).toBeVisible();
  await expect(page.getByText('Khung giờ này đã có người đặt trước!', { exact: false })).toBeVisible();
  await expect(page.getByText('Đặt phòng thành công', { exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/real/06-booking-conflict-real.png' });
  // Đổi giờ thì banner trùng lịch biến mất (không còn thông báo cũ).
  await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('11:00');
  await expect(page.getByText('Khung giờ đã có lịch', { exact: true })).toHaveCount(0);
});

test('REAL: past date and end-before-start are refused before any request is sent', async ({ page }) => {
  let posts = 0; page.on('request', request => { if (request.method() === 'POST' && /\/bookings$/.test(request.url())) posts++; });
  await login(page); await openBooking(page);
  await fillSlot(page, '2020-01-01');
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Ngày đã qua. Chọn hôm nay hoặc ngày sau.', { exact: true })).toBeVisible();
  await page.getByLabel('Ngày họp (YYYY-MM-DD)', { exact: true }).fill(farDate());
  await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('16:00');
  await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('15:00');
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.', { exact: true })).toBeVisible();
  expect(posts).toBe(0);
});

test('REAL: a 500 on booking is uncertain, locks re-submission and is never retried', async ({ page }) => {
  let posts = 0;
  await page.route('**/bookings', async route => { if (route.request().method() === 'POST') { posts++; await route.fulfill({ status: 500, contentType: 'application/json', body: '{"statusCode":500,"message":"Internal server error"}' }); } else await route.continue(); });
  await login(page); await openBooking(page); await fillSlot(page, farDate());
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Chưa xác định kết quả', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xác nhận đặt phòng' })).toBeDisabled();
  await expect(page.getByText('Đặt phòng thành công', { exact: true })).toHaveCount(0);
  await page.waitForTimeout(1500); expect(posts).toBe(1);
});

test('REAL: network failure on booking is uncertain and does not claim success', async ({ page }) => {
  await page.route('**/bookings', route => route.request().method() === 'POST' ? route.abort('connectionrefused') : route.continue());
  await login(page); await openBooking(page); await fillSlot(page, farDate());
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Chưa xác định kết quả', { exact: true })).toBeVisible();
  await expect(page.getByText('Đặt phòng thành công', { exact: true })).toHaveCount(0);
});

test('REAL: an invalid response is rejected instead of shown, and an expired token (401) returns to login', async ({ page }) => {
  await login(page);
  await page.route('**/rooms', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"items":[{"id":1}]}' }));
  await tab(page, 'Phòng');
  await expect(page.getByText('Danh sách phòng từ API không đúng định dạng', { exact: false })).toBeVisible();
  await page.unroute('**/rooms');
  await page.route('**/rooms', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"Unauthorized","statusCode":401}' }));
  await tab(page, 'Trang chủ');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible({ timeout: 10000 });
});

test('REAL: a 403 from the server shows the server message', async ({ page }) => {
  await login(page);
  await page.route('**/rooms', route => route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"Bạn không có quyền thực hiện thao tác này.","statusCode":403,"error":{"code":"FORBIDDEN"}}' }));
  await tab(page, 'Phòng');
  await expect(page.getByText('Bạn không có quyền thực hiện thao tác này.', { exact: true })).toBeVisible();
});

test('REAL: employee controlling a light without an active booking is rejected by the BACKEND with its own message', async ({ page, request }) => {
  const token = (await (await request.post(`${API}/auth/login`, { data: { email, password } })).json()).access_token;
  const headers = { Authorization: `Bearer ${token}` };
  const devices = await (await request.get(`${API}/devices`, { headers })).json();
  const light = devices.find(item => item.type === 'LIGHT');
  test.skip(!light, 'Backend thử nghiệm không có đèn');
  // phân quyền thật ở Backend (không phụ thuộc giao diện): không có lịch hiệu lực → 403
  const direct = await request.patch(`${API}/devices/${light.id}/control`, { headers, data: { status: 'ON' } });
  expect(direct.status()).toBe(403);
  expect((await direct.json()).error.code).toBe('DEVICE_NOT_ALLOWED');
  await login(page); await tab(page, 'Phòng');
  await page.getByRole('button', { name: /^Xem phòng / }).first().click();
  const send = page.getByRole('button', { name: /^(Bật|Tắt) đèn / }).first();
  await expect(send).toBeVisible();
  await send.click();
  await expect(page.getByText('Lệnh bị từ chối', { exact: false })).toBeVisible();
  await expect(page.getByText('Bạn chỉ điều khiển được thiết bị của phòng mà bạn đang có lịch đặt hiệu lực.', { exact: false })).toBeVisible();
  await expect(page.getByText(/Thiết bị đã xác nhận/)).toHaveCount(0);
});

test('REAL: employee cannot use admin APIs (403) and sees no admin UI', async ({ page, request }) => {
  const token = (await (await request.post(`${API}/auth/login`, { data: { email, password } })).json()).access_token;
  const headers = { Authorization: `Bearer ${token}` };
  for (const [method, path, data] of [['get', '/users'], ['post', '/rooms', { name: 'X room', capacity: 3 }], ['post', '/devices', { deviceCode: 'LIGHT-HACK', name: 'Hack', type: 'LIGHT' }]]) {
    const response = await request[method](`${API}${path}`, { headers, ...(data ? { data } : {}) });
    expect(response.status(), `${method} ${path}`).toBe(403);
  }
  expect((await request.get(`${API}/bookings`)).status()).toBe(401);
  await login(page);
  await expect(page.getByRole('tab', { name: 'Tài khoản', exact: true })).toHaveCount(0);
  await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
});

test('REAL: NFC is out of scope: no entry, no check-in text and no check-in request', async ({ page }) => {
  let calls = 0; await page.route(/checkin|check-in/i, route => { calls++; route.abort(); });
  await login(page);
  await expect(page.getByText('NFC', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /NFC/ })).toHaveCount(0);
  expect(calls).toBe(0);
});

test('REAL: logout clears the session', async ({ page }) => {
  await login(page); await tab(page, 'Hồ sơ');
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
});
