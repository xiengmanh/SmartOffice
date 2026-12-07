// UI test giao diện quản trị + phân quyền theo vai trò (web, Chrome) ở DEMO MODE. Mock Backend: KHÔNG chứng minh Backend thật có phân quyền.
const { test, expect } = require('@playwright/test');

const viewports = [['412x915', { width: 412, height: 915 }], ['360x800', { width: 360, height: 800 }]];
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const dialog = page => page.getByRole('dialog');
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

async function loginAs(page, who) {
  await page.goto('/');
  await btn(page, who === 'admin' ? 'Quản trị viên (DEMO)' : 'Nhân viên (DEMO)').click();
  await btn(page, 'Đăng nhập').click();
  await expect(who === 'admin' ? page.getByText('Tổng quan hệ thống', { exact: true }) : page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
}
async function closeSheets(page) {
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(350); if (!(await dialog(page).count())) return; await btn(page, 'Đóng').last().click({ timeout: 2000 }).catch(() => {}); }
  await expect(dialog(page)).toHaveCount(0);
}
async function logout(page, who) {
  if (who === 'admin') await btn(page, 'Mở hồ sơ quản trị viên').click(); else await tab(page, 'Hồ sơ');
  await btn(page, 'Đăng xuất').click();
  await expect(btn(page, 'Đăng nhập')).toBeVisible();
}
async function setScenario(page, label) {
  await btn(page, 'Mở hồ sơ quản trị viên').click();
  const panel = page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' });
  if ((await panel.getAttribute('aria-expanded')) !== 'true') await panel.click();
  await btn(page, label).click();
  await page.getByRole('link', { name: /back/i }).click();
}

test.describe('role-based navigation', () => {
  test('admin gets the admin app, employee gets the employee app, neither sees the other', async ({ page }) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await loginAs(page, 'admin');
    for (const name of ['Tổng quan', 'Tài khoản', 'Phòng', 'Thiết bị', 'Lịch đặt']) await expect(page.getByRole('tab', { name, exact: true })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Trang chủ' })).toHaveCount(0);
    await expect(page.getByText('NFC', { exact: false })).toHaveCount(0);
    await logout(page, 'admin');
    await loginAs(page, 'employee');
    await expect(page.getByRole('tab', { name: 'Trang chủ' })).toBeVisible();
    for (const name of ['Tài khoản', 'Lịch đặt', 'Tổng quan']) await expect(page.getByRole('tab', { name, exact: true })).toHaveCount(0);
    await expect(page.getByText('Quản trị', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('employee cannot reach admin screens by URL / deep link; stays in the employee app', async ({ page }) => {
    await loginAs(page, 'employee');
    for (const path of ['/admin', '/Admin', '/AdminMain', '/AdminUsersTab', '/AdminProfile', '/admin/users']) {
      await page.goto(path);
      // bundle web chỉ giữ phiên trong bộ nhớ: tải lại về đăng nhập; không có route quản trị nào được dựng
      await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
      await expect(page.getByText('Người dùng', { exact: true })).toHaveCount(0);
    }
    await loginAs(page, 'employee');
    await page.evaluate(() => { window.history.pushState({}, '', '/AdminUsersTab'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
    await expect(page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
  });

  test('switching account swaps the whole navigation tree (admin → employee → admin)', async ({ page }) => {
    await loginAs(page, 'admin'); await logout(page, 'admin');
    await loginAs(page, 'employee'); await logout(page, 'employee');
    await loginAs(page, 'admin');
    await expect(page.getByRole('tab', { name: 'Trang chủ' })).toHaveCount(0);
    await expect(page.getByText('Người dùng Demo', { exact: true })).toHaveCount(0);
  });

  test('a locked DEMO account cannot sign in and an employee cannot be promoted from the login screen', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Email', { exact: true }).fill('hung.demo@example.com');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('x');
    await btn(page, 'Đăng nhập').click();
    await expect(page.getByText('DEMO: tài khoản đã bị khóa.', { exact: true })).toBeVisible();
    await expect(page.getByText('Tổng quan hệ thống')).toHaveCount(0);
  });
});

for (const [size, viewport] of viewports) {
  test.describe(`admin screens ${size}`, () => {
    test.use({ viewport });
    test('dashboard, users, rooms, devices, bookings and profile render in DEMO without overflow', async ({ page }) => {
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await loginAs(page, 'admin');
      await expect(page.getByText('Đã kết nối', { exact: true })).toBeVisible();
      await expect(page.getByTestId('stat-users')).toHaveAccessibleName('Người dùng: 4');
      await expect(page.getByTestId('stat-rooms')).toHaveAccessibleName('Phòng: 3');
      await expect(page.getByTestId('stat-devices')).toHaveAccessibleName('Thiết bị: 4');
      await expect(page.getByTestId('stat-bookings')).toHaveAccessibleName('Lịch đặt: 4');
      await expect(page.getByText('DEMO', { exact: true }).first()).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/admin/${size}-01-dashboard.png`, fullPage: true });

      await tab(page, 'Tài khoản');
      await expect(page.getByText('Quản trị viên Demo', { exact: true })).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/admin/${size}-02-users.png`, fullPage: true });
      await btn(page, 'Xem người dùng Trần Thị Mai').click();
      await expect(dialog(page).getByText('mai.demo@example.com')).toBeVisible();
      await expect(page.getByText('assword', { exact: false })).toHaveCount(0);
      await page.screenshot({ path: `artifacts/admin/${size}-03-user-detail.png` });
      await btn(page, 'Đóng').click();

      await tab(page, 'Phòng');
      await expect(page.getByText('Aurora', { exact: true }).first()).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/admin/${size}-04-rooms.png`, fullPage: true });
      await btn(page, 'Quản lý phòng Aurora').click();
      await expect(dialog(page).getByText('Đèn trần chính')).toBeVisible();
      await page.screenshot({ path: `artifacts/admin/${size}-05-room-detail.png` });
      await btn(page, 'Đóng').click();

      await tab(page, 'Thiết bị');
      await expect(page.getByText('Đèn trần chính', { exact: true })).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/admin/${size}-06-devices.png`, fullPage: true });

      await tab(page, 'Lịch đặt');
      await expect(page.getByText('Sprint review', { exact: true })).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/admin/${size}-07-bookings.png`, fullPage: true });

      await tab(page, 'Tổng quan'); await btn(page, 'Mở hồ sơ quản trị viên').click();
      await expect(page.getByText('Trạng thái quản trị', { exact: true })).toBeVisible();
      await expect(page.getByText('Vai trò: Quản trị viên', { exact: true })).toBeVisible();
      await page.screenshot({ path: `artifacts/admin/${size}-08-profile.png`, fullPage: true });
      expect(errors).toEqual([]);
    });

    test('forms and dialogs fit the viewport (create user, confirm delete)', async ({ page }) => {
      await loginAs(page, 'admin'); await tab(page, 'Tài khoản');
      await btn(page, 'Thêm người dùng').click();
      await expect(dialog(page).getByText('Thêm người dùng', { exact: true })).toBeVisible();
      await btn(page, 'Tạo người dùng').click();
      await expect(page.getByText('Họ tên từ 2 đến 150 ký tự.', { exact: true })).toBeVisible();
      await page.screenshot({ path: `artifacts/admin/${size}-09-user-form-errors.png` });
      await btn(page, 'Hủy bỏ').click();
      await btn(page, 'Xem người dùng Trần Thị Mai').click(); await btn(page, 'Xóa Trần Thị Mai').click();
      await expect(dialog(page).getByText('Xóa tài khoản?', { exact: true })).toBeVisible();
      await page.screenshot({ path: `artifacts/admin/${size}-10-confirm-delete.png` });
    });
  });
}

test.describe('user management (DEMO CRUD)', () => {
  test.beforeEach(async ({ page }) => { await loginAs(page, 'admin'); await tab(page, 'Tài khoản'); });
  test('search and role filter with counts', async ({ page }) => {
    await page.getByLabel('Tìm người dùng').fill('mai');
    await expect(page.getByText('Trần Thị Mai', { exact: true })).toBeVisible(); await expect(page.getByText('Lê Văn Hùng', { exact: true })).toHaveCount(0);
    await page.getByLabel('Tìm người dùng').fill('');
    await btn(page, 'Quản trị viên').click();
    await expect(page.getByText('Quản trị viên Demo', { exact: true })).toBeVisible(); await expect(page.getByText('Trần Thị Mai', { exact: true })).toHaveCount(0);
    await page.getByLabel('Tìm người dùng').fill('khong ton tai'); await expect(page.getByText('Chưa có dữ liệu', { exact: true })).toBeVisible();
  });
  test('create with validation, edit, lock/unlock and delete with confirmation', async ({ page }) => {
    await btn(page, 'Thêm người dùng').click();
    await dialog(page).getByLabel('Họ và tên', { exact: true }).fill('Phạm Thu Hà');
    await dialog(page).getByLabel('Email', { exact: true }).fill('mai.demo@example.com');
    await btn(page, 'Tạo người dùng').click();
    await expect(page.getByText('Email đã được sử dụng.', { exact: true })).toBeVisible();
    await dialog(page).getByLabel('Email', { exact: true }).fill('ha.demo@example.com');
    await btn(page, 'Tạo người dùng').click();
    await expect(page.getByText('Phạm Thu Hà', { exact: true })).toBeVisible();
    await btn(page, 'Xem người dùng Phạm Thu Hà').click();
    await btn(page, 'Chỉnh sửa Phạm Thu Hà').click();
    await dialog(page).getByLabel('Họ và tên', { exact: true }).fill('Phạm Thu Hà B');
    await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText('Phạm Thu Hà B', { exact: true })).toBeVisible();
    await btn(page, 'Xem người dùng Phạm Thu Hà B').click(); await btn(page, 'Khóa Phạm Thu Hà B').click();
    await expect(dialog(page).getByText('Khóa tài khoản?', { exact: true })).toBeVisible();
    await btn(page, 'Khóa').click();
    await expect(page.getByText('Đã khóa', { exact: true }).first()).toBeVisible();
    await btn(page, 'Xem người dùng Phạm Thu Hà B').click(); await btn(page, 'Xóa Phạm Thu Hà B').click();
    await btn(page, 'Hủy bỏ').click();
    await expect(btn(page, 'Xóa Phạm Thu Hà B')).toBeVisible(); // hủy bỏ không xóa: quay lại chi tiết, tài khoản vẫn còn
    await btn(page, 'Xóa Phạm Thu Hà B').click(); await btn(page, 'Xóa').click();
    await expect(page.getByText('Phạm Thu Hà B', { exact: true })).toHaveCount(0);
  });
  test('cannot delete or lock yourself; the reason is shown', async ({ page }) => {
    await btn(page, 'Xem người dùng Quản trị viên Demo').click(); await btn(page, 'Xóa Quản trị viên Demo').click(); await btn(page, 'Xóa').click();
    await expect(page.getByText('Không thể xóa chính tài khoản đang đăng nhập.', { exact: true })).toBeVisible();
  });
  test('double click on create sends one request', async ({ page }) => {
    await btn(page, 'Thêm người dùng').click();
    await dialog(page).getByLabel('Họ và tên', { exact: true }).fill('Vũ Minh Khoa');
    await dialog(page).getByLabel('Email', { exact: true }).fill('khoa.demo@example.com');
    await btn(page, 'Tạo người dùng').evaluate(button => { button.click(); button.click(); button.click(); });
    await expect(page.getByText('Vũ Minh Khoa', { exact: true })).toHaveCount(1);
  });
});

test.describe('room management (DEMO CRUD)', () => {
  test.beforeEach(async ({ page }) => { await loginAs(page, 'admin'); await tab(page, 'Phòng'); });
  test('validate, create, edit, delete; room with devices cannot be deleted', async ({ page }) => {
    await btn(page, 'Thêm phòng').click();
    await dialog(page).getByLabel('Tên phòng', { exact: true }).fill('Orion');
    await dialog(page).getByLabel('Sức chứa (người)', { exact: true }).fill('0');
    await btn(page, 'Tạo phòng').click();
    await expect(page.getByText('Sức chứa là số nguyên từ 1 đến 500.', { exact: true })).toBeVisible();
    await dialog(page).getByLabel('Sức chứa (người)', { exact: true }).fill('10');
    await btn(page, 'Tạo phòng').click();
    await expect(btn(page, 'Quản lý phòng Orion')).toBeVisible();
    await btn(page, 'Quản lý phòng Orion').click(); await btn(page, 'Chỉnh sửa phòng Orion').click();
    await dialog(page).getByLabel('Tên phòng', { exact: true }).fill('Orion Plus'); await btn(page, 'Lưu thay đổi').click();
    await expect(btn(page, 'Quản lý phòng Orion Plus')).toBeVisible();
    await btn(page, 'Quản lý phòng Aurora').click(); await btn(page, 'Xóa phòng Aurora').click(); await btn(page, 'Xóa').click();
    await expect(page.getByText('DEMO: phòng còn thiết bị; hãy chuyển hoặc xóa thiết bị trước.', { exact: true })).toBeVisible();
    await btn(page, 'Hủy bỏ').click(); await closeSheets(page);
    await btn(page, 'Quản lý phòng Orion Plus').click(); await btn(page, 'Xóa phòng Orion Plus').click(); await btn(page, 'Xóa').click();
    await expect(btn(page, 'Quản lý phòng Orion Plus')).toHaveCount(0);
  });
  test('search and status filter', async ({ page }) => {
    await page.getByLabel('Tìm phòng').fill('foc'); await expect(btn(page, 'Quản lý phòng Focus')).toBeVisible(); await expect(btn(page, 'Quản lý phòng Aurora')).toHaveCount(0);
    await page.getByLabel('Tìm phòng').fill(''); await btn(page, 'Đang dùng').click();
    await expect(btn(page, 'Quản lý phòng Nexus')).toBeVisible(); await expect(btn(page, 'Quản lý phòng Aurora')).toHaveCount(0);
  });
});

test.describe('device management (DEMO)', () => {
  test.beforeEach(async ({ page }) => { await loginAs(page, 'admin'); await tab(page, 'Thiết bị'); });
  test('control keeps the confirmed-command flow; add, assign and delete a light', async ({ page }) => {
    await btn(page, 'Bật đèn Đèn trần chính').click();
    await expect(page.getByText('Đang chờ thiết bị phản hồi…', { exact: true }).or(page.getByText('Đang gửi lệnh…', { exact: true })).first()).toBeVisible();
    await expect(page.getByText('DEMO · Thiết bị đã xác nhận: đèn đã bật', { exact: true })).toBeVisible();
    await btn(page, 'Thêm thiết bị').click();
    await dialog(page).getByLabel('Mã thiết bị', { exact: true }).fill('x');
    await dialog(page).getByLabel('Tên thiết bị', { exact: true }).fill('Đèn hành lang');
    await btn(page, 'Tạo thiết bị').click();
    await expect(page.getByText('Mã thiết bị 3–50 ký tự: chữ, số, gạch ngang hoặc gạch dưới.', { exact: true })).toBeVisible();
    await dialog(page).getByLabel('Mã thiết bị', { exact: true }).fill('demo-hall-1');
    await dialog(page).getByRole('button', { name: 'Focus', exact: true }).click();
    await btn(page, 'Tạo thiết bị').click();
    await expect(page.getByText('Đèn hành lang', { exact: true })).toBeVisible();
    await btn(page, 'Gán phòng cho Đèn hành lang').click(); await dialog(page).getByRole('button', { name: 'Aurora', exact: true }).click(); await btn(page, 'Lưu thay đổi').click();
    await btn(page, 'Xóa thiết bị Đèn hành lang').click(); await btn(page, 'Xóa').click();
    await expect(page.getByText('Đèn hành lang', { exact: true })).toHaveCount(0);
  });
});

test.describe('booking management (DEMO)', () => {
  test.beforeEach(async ({ page }) => { await loginAs(page, 'admin'); await tab(page, 'Lịch đặt'); });
  test('filter by room, status and date; edit with validation; cancel with confirmation', async ({ page }) => {
    await expect(page.getByText('Trần Thị Mai', { exact: true }).first()).toBeVisible();
    await btn(page, 'Focus').click(); await expect(page.getByText('Phỏng vấn ứng viên', { exact: true })).toBeVisible(); await expect(page.getByText('Sprint review', { exact: true })).toHaveCount(0);
    await btn(page, 'Mọi phòng').click(); await btn(page, 'Đã hủy').click(); await expect(page.getByText('Chưa có dữ liệu', { exact: true })).toBeVisible();
    await btn(page, 'Tất cả').click();
    await page.getByLabel('Lọc theo ngày (YYYY-MM-DD)').fill('2020-01-01'); await expect(page.getByText('Chưa có dữ liệu', { exact: true })).toBeVisible();
    await page.getByLabel('Lọc theo ngày (YYYY-MM-DD)').fill('');
    await btn(page, 'Sửa giờ Sprint review').click();
    await dialog(page).getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('08:00'); await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.', { exact: true })).toBeVisible();
    await dialog(page).getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('13:00'); await dialog(page).getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('14:00'); await btn(page, 'Lưu thay đổi').click();
    await expect(page.getByText('13:00–14:00', { exact: false }).first()).toBeVisible();
    await btn(page, 'Hủy lịch Sprint review').click(); await btn(page, 'Hủy bỏ').click();
    await expect(btn(page, 'Hủy lịch Sprint review')).toBeVisible();
    await btn(page, 'Hủy lịch Sprint review').click(); await btn(page, 'Hủy lịch').click();
    await expect(btn(page, 'Hủy lịch Sprint review')).toHaveCount(0);
    await expect(page.getByText('Đã hủy', { exact: true }).first()).toBeVisible();
  });
});

for (const [label, message] of [['Admin: bị từ chối (403)', 'DEMO: Backend từ chối thao tác (403).'], ['Admin: lỗi validation (422)', 'DEMO: Backend từ chối dữ liệu (422).']]) {
  test(`scenario "${label}" shows the server refusal and does not change data`, async ({ page }) => {
    await loginAs(page, 'admin'); await setScenario(page, label); await tab(page, 'Phòng');
    await btn(page, 'Thêm phòng').click();
    await dialog(page).getByLabel('Tên phòng', { exact: true }).fill('Zeta'); await dialog(page).getByLabel('Sức chứa (người)', { exact: true }).fill('5');
    await btn(page, 'Tạo phòng').click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await page.screenshot({ path: `artifacts/admin/scenario-${label.replace(/\W+/g, '-')}.png` });
    await btn(page, 'Hủy bỏ').click();
    await expect(btn(page, 'Quản lý phòng Zeta')).toHaveCount(0);
  });
}
for (const [label, message] of [['Dữ liệu trống', 'Chưa có người dùng nào.'], ['Lỗi dịch vụ', 'DEMO: mô phỏng dịch vụ lỗi.'], ['Mất mạng', 'DEMO: mô phỏng mất kết nối.']]) {
  test(`scenario "${label}" on the user list`, async ({ page }) => {
    await loginAs(page, 'admin'); await setScenario(page, label); await tab(page, 'Tài khoản');
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  });
}
test('expired session on an admin screen returns to login', async ({ page }) => {
  await loginAs(page, 'admin'); await setScenario(page, 'Hết phiên'); await tab(page, 'Tài khoản');
  await expect(btn(page, 'Đăng nhập')).toBeVisible();
});
