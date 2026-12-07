// UI test REAL cho đợt hoàn thiện cuối, chạy trên Backend Smart Office thật (web): Admin tạo lịch hộ, nhân viên sửa/hủy lịch của mình,
// đổi mật khẩu bằng tài khoản thử RIÊNG (E2E_TESTER_EMAIL/E2E_TESTER_PASSWORD, không phải hai tài khoản chính), banner kết nối.
// Thông tin đăng nhập KHÔNG lưu trong source. Mọi thay đổi được đối chiếu qua API và dọn lại (lịch được hủy; mật khẩu thử được trả về như cũ).
const { test, expect } = require('@playwright/test');

const employee = { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD };
const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const tester = { email: process.env.E2E_TESTER_EMAIL, password: process.env.E2E_TESTER_PASSWORD };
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
async function fill(page, label, value) { const field = page.getByLabel(label, { exact: true }); await field.fill(''); await field.fill(value); }
async function token(request, account) {
  const response = await request.post(`${API}/auth/login`, { data: account });
  expect(response.status()).toBe(201);
  return (await response.json()).access_token;
}
const auth = jwt => ({ Authorization: `Bearer ${jwt}` });
const stamp = Date.now().toString(36);
// Ngày xa trong tương lai theo mỗi lần chạy, tránh va chạm với lịch thật (#1,#2,#3,#6) và lần chạy trước.
const day = (() => { const offset = 200 + (Date.now() % 150); return new Date(Date.now() + 7 * 3600000 + offset * 86400000).toISOString().slice(0, 10); })();
const iso = (date, time) => `${date}T${time}:00+07:00`;

test('REAL: connection banner reports the Backend state (not a static label)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('connection-banner')).toContainText('Đã kết nối Backend');
  await expect(page.getByText('DEMO', { exact: false })).toHaveCount(0);
});

test('REAL: admin creates a booking for an employee (list + dashboard refresh, conflict is refused by the Backend)', async ({ page, request }) => {
  const adminJwt = await token(request, admin);
  const title = `Admin đặt hộ ${stamp}`;
  const created = [];
  try {
    await signIn(page, admin);
    await expect(page.getByText('Tổng quan hệ thống', { exact: true })).toBeVisible();
    const total = async () => Number((await page.getByLabel(/^Lịch đặt: \d+/).first().getAttribute('aria-label')).match(/\d+/)[0]);
    const start = await total();
    await tab(page, 'Lịch đặt');
    await btn(page, 'Thêm lịch đặt phòng').click();
    await btn(page, 'Tạo lịch').click();
    await expect(page.getByText('Chưa chọn phòng.')).toBeVisible();
    await expect(page.getByText('Chọn người đặt.')).toBeVisible();
    await page.getByRole('button', { name: /^Phòng Studio · [0-9]+ chỗ/ }).click();
    await page.getByRole('button', { name: 'Nhân viên Thử nghiệm', exact: true }).click();
    await fill(page, 'Tên cuộc họp', title);
    await fill(page, 'Ngày (YYYY-MM-DD)', day);
    await fill(page, 'Giờ bắt đầu (HH:mm)', '09:00');
    await fill(page, 'Giờ kết thúc (HH:mm)', '10:00');
    await fill(page, 'Số người tham gia', '99');
    await btn(page, 'Tạo lịch').click();
    await expect(page.getByText(/Phòng có tối đa \d+ người\./)).toBeVisible();   // kiểm tra sức chứa ở Mobile trước khi gọi Backend
    await fill(page, 'Số người tham gia', '3');
    await btn(page, 'Tạo lịch').click();
    await expect(page.getByText('Đã tạo lịch đặt', { exact: true })).toBeVisible();
    await expect(page.getByText(title).first()).toBeVisible();

    const list = await (await request.get(`${API}/bookings`, { headers: auth(adminJwt) })).json();
    const row = list.find(item => item.title === title);
    expect(row).toBeTruthy(); created.push(row.id);
    expect(row.status).toBe('CONFIRMED'); expect(row.userName).toBe('Nhân viên Thử nghiệm'); expect(row.roomName).toBe('Phòng Studio');

    // Trùng giờ: Backend từ chối (409), form giữ lại dữ liệu và báo lỗi.
    await btn(page, 'Thêm lịch đặt phòng').click();
    await page.getByRole('button', { name: /^Phòng Studio · [0-9]+ chỗ/ }).click();
    await page.getByRole('button', { name: 'Nhân viên Thử nghiệm', exact: true }).click();
    await fill(page, 'Tên cuộc họp', `${title} trùng`);
    await fill(page, 'Ngày (YYYY-MM-DD)', day);
    await fill(page, 'Giờ bắt đầu (HH:mm)', '09:30');
    await fill(page, 'Giờ kết thúc (HH:mm)', '10:30');
    await fill(page, 'Số người tham gia', '2');
    await btn(page, 'Tạo lịch').click();
    await expect(page.getByText('Khung giờ này đã có người đặt trước!')).toBeVisible();
    await btn(page, 'Hủy bỏ').click();

    await tab(page, 'Tổng quan');
    await expect.poll(total).toBe(start + 1);
  } finally {
    for (const id of created) await request.delete(`${API}/bookings/${id}`, { headers: auth(adminJwt) });
  }
});

test('REAL: employee edits then cancels their own booking; a cancelled booking stays in "Đã hủy"; others\' bookings are unreachable', async ({ page, request }) => {
  const empJwt = await token(request, employee);
  const adminJwt = await token(request, admin);
  const title = `NV tự sửa ${stamp}`;
  const date = new Date(Date.parse(`${day}T00:00:00+07:00`) + 86400000).toISOString().slice(0, 10);
  const made = await (await request.post(`${API}/bookings`, { headers: auth(empJwt), data: { roomId: 4, title, attendeeCount: 2, startTime: iso(date, '13:00'), endTime: iso(date, '14:00') } })).json();
  expect(made.status).toBe('CONFIRMED');
  try {
    await signIn(page, employee);
    await tab(page, 'Lịch');
    await expect(page.getByText(title).first()).toBeVisible();

    await btn(page, `Sửa lịch ${title}`).click();
    await fill(page, 'Giờ kết thúc (HH:mm)', '12:00');
    await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.').first()).toBeVisible();
    await fill(page, 'Giờ kết thúc (HH:mm)', '15:00');
    await fill(page, 'Số người tham gia', '99');
    await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText(/sức chứa tối đa|Phòng có tối đa/).first()).toBeVisible();      // Backend/Mobile từ chối vượt sức chứa
    await fill(page, 'Số người tham gia', '2');
    await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText('Đã cập nhật lịch đặt.')).toBeVisible();
    const after = await (await request.get(`${API}/bookings/${made.id}`, { headers: auth(empJwt) })).json();
    expect(new Date(after.endTime).toISOString()).toBe(new Date(iso(date, '15:00')).toISOString());

    await btn(page, `Hủy lịch ${title}`).click();
    await expect(page.getByText('Hủy lịch đặt?')).toBeVisible();
    await btn(page, 'Hủy bỏ').last().click();
    expect((await (await request.get(`${API}/bookings/${made.id}`, { headers: auth(empJwt) })).json()).status).toBe('CONFIRMED');
    await btn(page, `Hủy lịch ${title}`).click();
    await page.getByRole('button', { name: 'Hủy lịch', exact: true }).last().click();
    await expect(page.getByText('Đã hủy lịch đặt.', { exact: false })).toBeVisible();
    await expect(page.getByText('Đã hủy', { exact: true }).first()).toBeVisible();
    await expect(btn(page, `Sửa lịch ${title}`)).toHaveCount(0);
    expect((await (await request.get(`${API}/bookings/${made.id}`, { headers: auth(adminJwt) })).json()).status).toBe('CANCELLED');
  } finally {
    await request.delete(`${API}/bookings/${made.id}`, { headers: auth(adminJwt) });
  }
});

test('REAL: employee cannot read, edit or cancel an admin-owned booking (Backend answers 404)', async ({ request }) => {
  const empJwt = await token(request, employee);
  const adminJwt = await token(request, admin);
  const date = new Date(Date.parse(`${day}T00:00:00+07:00`) + 2 * 86400000).toISOString().slice(0, 10);
  const made = await (await request.post(`${API}/bookings`, { headers: auth(adminJwt), data: { roomId: 4, title: `Của admin ${stamp}`, attendeeCount: 2, startTime: iso(date, '09:00'), endTime: iso(date, '10:00') } })).json();
  try {
    expect((await request.patch(`${API}/bookings/${made.id}`, { headers: auth(empJwt), data: { title: 'x' } })).status()).toBe(404);
    expect((await request.delete(`${API}/bookings/${made.id}`, { headers: auth(empJwt) })).status()).toBe(404);
    expect((await request.get(`${API}/bookings/${made.id}`, { headers: auth(empJwt) })).status()).toBe(404);
    expect((await (await request.get(`${API}/bookings/${made.id}`, { headers: auth(adminJwt) })).json()).status).toBe('CONFIRMED');
  } finally { await request.delete(`${API}/bookings/${made.id}`, { headers: auth(adminJwt) }); }
});

test.describe('change password (dedicated tester account)', () => {
  test.skip(!tester.email || !tester.password, 'Thiếu E2E_TESTER_EMAIL/E2E_TESTER_PASSWORD');
  test('REAL: wrong current password is reported, success ends the session, old password stops working', async ({ page, request }) => {
    const adminJwt = await token(request, admin);
    const users = await (await request.get(`${API}/users`, { headers: auth(adminJwt) })).json();
    const me = users.find(item => item.email === tester.email);
    expect(me, 'tài khoản thử phải tồn tại').toBeTruthy();
    const wasLocked = me.locked;
    const changed = `${tester.password}-Z9`;
    const setLock = locked => request.patch(`${API}/users/${me.id}/lock`, { headers: auth(adminJwt), data: { locked } });
    if (wasLocked) await setLock(false);
    let current = tester.password;
    try {
      await signIn(page, tester);
      await tab(page, 'Hồ sơ');
      await btn(page, 'Đổi mật khẩu').click();
      await fill(page, 'Mật khẩu hiện tại', `${tester.password}-sai`);
      await fill(page, 'Mật khẩu mới', changed);
      await fill(page, 'Nhập lại mật khẩu mới', changed);
      await btn(page, 'Xác nhận đổi mật khẩu').click();
      await expect(page.getByText('Mật khẩu hiện tại không đúng.')).toBeVisible();
      await expect(page.getByText('Hồ sơ của bạn')).toBeVisible();                      // vẫn còn phiên

      await fill(page, 'Mật khẩu hiện tại', tester.password);
      await btn(page, 'Xác nhận đổi mật khẩu').click();
      current = changed;
      await expect(page.getByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.')).toBeVisible();
      expect((await request.post(`${API}/auth/login`, { data: { email: tester.email, password: tester.password } })).status()).toBe(401);
      expect((await request.post(`${API}/auth/login`, { data: { email: tester.email, password: changed } })).status()).toBe(201);
    } finally {
      // Trả mật khẩu về giá trị cũ rồi khóa lại như ban đầu.
      const back = await request.post(`${API}/auth/login`, { data: { email: tester.email, password: current } });
      if (back.status() === 201 && current !== tester.password) {
        await request.post(`${API}/auth/change-password`, { headers: auth((await back.json()).access_token), data: { currentPassword: current, newPassword: tester.password } });
      }
      if (wasLocked) await setLock(true);
    }
    expect((await request.post(`${API}/auth/login`, { data: { email: tester.email, password: tester.password } })).status()).toBe(wasLocked ? 403 : 201);
  });
});

test('REAL: a locked account is signed out with a clear message on its next request', async ({ page, request }) => {
  test.skip(!tester.email || !tester.password, 'Thiếu E2E_TESTER_EMAIL/E2E_TESTER_PASSWORD');
  const adminJwt = await token(request, admin);
  const users = await (await request.get(`${API}/users`, { headers: auth(adminJwt) })).json();
  const me = users.find(item => item.email === tester.email);
  const wasLocked = me.locked;
  const setLock = locked => request.patch(`${API}/users/${me.id}/lock`, { headers: auth(adminJwt), data: { locked } });
  if (wasLocked) await setLock(false);
  try {
    await signIn(page, tester);
    await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
    await setLock(true);
    await tab(page, 'Lịch');
    await expect(page.getByText('Phiên đăng nhập kết thúc')).toBeVisible();
    await expect(page.getByText('Phiên đăng nhập đã hết hạn hoặc không còn hiệu lực. Vui lòng đăng nhập lại.')).toBeVisible();
    await page.getByLabel('Email', { exact: true }).fill(tester.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(tester.password);
    await btn(page, 'Đăng nhập').click();
    await expect(page.getByText('Tài khoản đã bị khóa.', { exact: false })).toBeVisible();
  } finally { await setLock(wasLocked); }
});
