// UI test DEMO cho đợt hoàn thiện cuối: Admin tạo lịch hộ, nhân viên sửa/hủy lịch của mình, đổi mật khẩu, banner kết nối.
// DEMO dùng Mock Backend: chỉ chứng minh logic/giao diện Mobile. Hành vi Backend thật nằm ở tests/real/real-polish.spec.js.
const { test, expect } = require('@playwright/test');

const btn = (page, name) => page.getByRole('button', { name, exact: true });
const tab = (page, name) => page.getByRole('tab', { name, exact: true }).click();
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
const futureDate = days => new Date(Date.now() + 7 * 3600000 + days * 86400000).toISOString().slice(0, 10);

async function loginAs(page, who) {
  await page.goto('/');
  await btn(page, who === 'admin' ? 'Quản trị viên (DEMO)' : 'Nhân viên (DEMO)').click();
  await btn(page, 'Đăng nhập').click();
  await expect(who === 'admin' ? page.getByText('Tổng quan hệ thống', { exact: true }) : page.getByText('Tổng quan phòng họp', { exact: true })).toBeVisible();
}
async function fill(page, label, value) { const field = page.getByLabel(label, { exact: true }); await field.fill(''); await field.fill(value); }

test('DEMO banner stays DEMO and never claims a Backend connection', async ({ page }) => {
  await loginAs(page, 'employee');
  await expect(page.getByTestId('connection-banner')).toContainText('DEMO');
  await expect(page.getByText('Đã kết nối Backend')).toHaveCount(0);
});

test('admin creates a booking for an employee; list refreshes; conflict and validation are reported', async ({ page }) => {
  await loginAs(page, 'admin');
  await tab(page, 'Lịch đặt');
  const before = await page.getByText(/\d+\/\d+ lịch/).first().textContent();
  await btn(page, 'Thêm lịch đặt phòng').click();
  await btn(page, 'Tạo lịch').click();
  await expect(page.getByText('Chưa chọn phòng.')).toBeVisible();
  await expect(page.getByText('Chọn người đặt.')).toBeVisible();
  await expect(page.getByText('Nhập tên cuộc họp.')).toBeVisible();
  await page.getByRole('button', { name: /^Aurora · [0-9]+ chỗ/ }).click();
  await page.getByRole('button', { name: 'Người dùng Demo', exact: true }).click();
  await fill(page, 'Tên cuộc họp', 'Họp do Admin đặt hộ');
  await fill(page, 'Ngày (YYYY-MM-DD)', futureDate(9));
  await fill(page, 'Giờ bắt đầu (HH:mm)', '09:00');
  await fill(page, 'Giờ kết thúc (HH:mm)', '10:00');
  await fill(page, 'Số người tham gia', '4');
  await btn(page, 'Tạo lịch').click();
  await expect(page.getByText('Đã tạo lịch đặt', { exact: true })).toBeVisible();
  await expect(page.getByText(before, { exact: true })).toHaveCount(0);
  await expect(page.getByText('Họp do Admin đặt hộ').first()).toBeVisible();

  // Trùng khung giờ với lịch vừa tạo → Backend (mock) báo trùng lịch, form giữ nguyên dữ liệu.
  await btn(page, 'Thêm lịch đặt phòng').click();
  await page.getByRole('button', { name: /^Aurora · [0-9]+ chỗ/ }).click();
  await page.getByRole('button', { name: 'Người dùng Demo', exact: true }).click();
  await fill(page, 'Tên cuộc họp', 'Trùng giờ');
  await fill(page, 'Ngày (YYYY-MM-DD)', futureDate(9));
  await fill(page, 'Giờ bắt đầu (HH:mm)', '09:30');
  await fill(page, 'Giờ kết thúc (HH:mm)', '10:30');
  await fill(page, 'Số người tham gia', '2');
  await btn(page, 'Tạo lịch').click();
  await expect(page.getByText('khung giờ đã có lịch đặt', { exact: false })).toBeVisible();
  await btn(page, 'Hủy bỏ').click();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('admin dashboard booking count follows a new booking', async ({ page }) => {
  await loginAs(page, 'admin');
  const total = async () => Number((await page.getByLabel(/^Lịch đặt: \d+/).first().getAttribute('aria-label')).match(/\d+/)[0]);
  const start = await total();
  await tab(page, 'Lịch đặt');
  await btn(page, 'Thêm lịch đặt phòng').click();
  await page.getByRole('button', { name: /^Focus · [0-9]+ chỗ/ }).click();
  await page.getByRole('button', { name: 'Trần Thị Mai', exact: true }).click();
  await fill(page, 'Tên cuộc họp', 'Cập nhật Dashboard');
  await fill(page, 'Ngày (YYYY-MM-DD)', futureDate(12));
  await fill(page, 'Giờ bắt đầu (HH:mm)', '14:00');
  await fill(page, 'Giờ kết thúc (HH:mm)', '15:00');
  await fill(page, 'Số người tham gia', '2');
  await btn(page, 'Tạo lịch').click();
  await expect(page.getByText('Đã tạo lịch đặt', { exact: true })).toBeVisible();
  await tab(page, 'Tổng quan');
  await expect.poll(total).toBe(start + 1);
});

test('employee edits then cancels their own booking; cancelled moves to "Đã hủy" and cannot be edited', async ({ page }) => {
  await loginAs(page, 'employee');
  await tab(page, 'Phòng');
  await page.getByRole('button', { name: /^Xem phòng Aurora/ }).click();
  await btn(page, 'Đặt phòng này').click();
  await fill(page, 'Tên cuộc họp', 'Lịch sẽ sửa rồi hủy');
  await fill(page, 'Số người tham gia', '3');
  await fill(page, 'Ngày họp (YYYY-MM-DD)', futureDate(15));
  await fill(page, 'Giờ bắt đầu (HH:mm)', '09:00');
  await btn(page, '1 giờ').click();
  await btn(page, 'Xác nhận đặt phòng').click();
  await tab(page, 'Lịch');
  await expect(page.getByText('Lịch sẽ sửa rồi hủy').first()).toBeVisible();

  await btn(page, 'Sửa lịch Lịch sẽ sửa rồi hủy').click();
  await fill(page, 'Giờ kết thúc (HH:mm)', '08:00');
  await btn(page, 'Lưu thay đổi').click();
  await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.').first()).toBeVisible();
  await fill(page, 'Tên cuộc họp', 'Lịch đã sửa tên');
  await fill(page, 'Giờ kết thúc (HH:mm)', '11:00');
  await btn(page, 'Lưu thay đổi').click();
  await expect(page.getByText('Đã cập nhật lịch đặt.')).toBeVisible();
  await expect(page.getByText('09:00 – 11:00', { exact: false }).first()).toBeVisible();

  await btn(page, 'Hủy lịch Lịch đã sửa tên').click();
  await expect(page.getByText('Hủy lịch đặt?')).toBeVisible();
  await btn(page, 'Hủy bỏ').click();                       // đóng hộp thoại: chưa hủy
  await expect(page.getByText('Hủy lịch đặt?')).toHaveCount(0);
  await expect(btn(page, 'Sửa lịch Lịch đã sửa tên')).toBeVisible();
  await btn(page, 'Hủy lịch Lịch đã sửa tên').click();
  await page.getByRole('button', { name: 'Hủy lịch', exact: true }).last().click();
  await expect(page.getByText('Đã hủy', { exact: true }).first()).toBeVisible();
  await expect(btn(page, 'Sửa lịch Lịch đã sửa tên')).toHaveCount(0);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test('change password: validation, mismatch, show/hide, success ends the session with a notice', async ({ page }) => {
  for (const who of ['employee', 'admin']) {
    await loginAs(page, who);
    if (who === 'admin') await btn(page, 'Mở hồ sơ quản trị viên').click(); else await tab(page, 'Hồ sơ');
    await btn(page, 'Đổi mật khẩu').click();
    await btn(page, 'Xác nhận đổi mật khẩu').click();
    await expect(page.getByText('Nhập mật khẩu hiện tại.')).toBeVisible();
    await expect(page.getByText('Mật khẩu mới phải có ít nhất 8 ký tự.')).toBeVisible();
    await fill(page, 'Mật khẩu hiện tại', 'password-one');
    await fill(page, 'Mật khẩu mới', 'password-two-ok');
    await fill(page, 'Nhập lại mật khẩu mới', 'password-two-no');
    await btn(page, 'Xác nhận đổi mật khẩu').click();
    await expect(page.getByText('Mật khẩu nhập lại không khớp.')).toBeVisible();
    await expect(page.getByLabel('Mật khẩu mới', { exact: true })).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Hiện mật khẩu' }).first().click();
    await expect(page.getByLabel('Mật khẩu mới', { exact: true })).not.toHaveAttribute('type', 'password');
    await fill(page, 'Nhập lại mật khẩu mới', 'password-two-ok');
    await btn(page, 'Xác nhận đổi mật khẩu').click();
    await expect(page.getByText('Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.')).toBeVisible();
    await expect(btn(page, 'Đăng nhập')).toBeVisible();
  }
});

for (const [name, size] of [['360x800', { width: 360, height: 800 }], ['390x844', { width: 390, height: 844 }], ['412x915', { width: 412, height: 915 }]]) {
  test(`new forms have no horizontal overflow and keep their buttons reachable at ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await loginAs(page, 'admin');
    await tab(page, 'Lịch đặt');
    await btn(page, 'Thêm lịch đặt phòng').click();
    await btn(page, 'Tạo lịch').click();               // hiện đủ lỗi: form dài nhất
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await expect(btn(page, 'Tạo lịch')).toBeInViewport();
    await btn(page, 'Hủy bỏ').click();
    await tab(page, 'Tổng quan');
    await btn(page, 'Mở hồ sơ quản trị viên').click();
    await btn(page, 'Đổi mật khẩu').click();
    await btn(page, 'Xác nhận đổi mật khẩu').click();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
}
