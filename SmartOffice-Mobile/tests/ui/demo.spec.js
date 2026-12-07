const { test, expect } = require('@playwright/test');
async function login(page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-input');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
  await expect(page.getByText('Nguồn: bộ phòng DEMO đầy đủ trong ứng dụng.', { exact: false })).toBeVisible();
}
async function tab(page, label) { await page.getByRole('tab', { name: label }).click(); }
// Ngày YYYY-MM-DD giờ văn phòng (UTC+7), cách hôm nay `days` ngày, để test không phụ thuộc ngày chạy.
const officeDay = days => new Date(Date.now() + 7 * 3600000 + days * 86400000).toISOString().slice(0, 10);
async function setScenario(page, label) {
  await tab(page, 'Hồ sơ');
  await page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' }).click();
  await page.getByRole('button', { name: label, exact: true }).click();
}
async function openBooking(page) {
  await tab(page, 'Phòng');
  await page.getByRole('button', { name: 'Xem phòng Aurora' }).click();
  await page.getByRole('button', { name: 'Đặt phòng này' }).click();
  await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
}
test('login validation and complete demo booking/navigation/logout', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Nhập email hợp lệ.')).toBeVisible();
  await login(page);
  await page.screenshot({ path: 'artifacts/dashboard.png', fullPage: true });
  await openBooking(page);
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Nhập tên cuộc họp.')).toBeVisible();
  await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Review Mobile Lab 2');
  await page.getByLabel('Ngày họp (YYYY-MM-DD)', { exact: true }).fill(officeDay(3));
  await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('09:00');
  await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('08:00');
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
  await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.')).toBeVisible();
  await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('10:00');
  await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).evaluate(button => { button.click(); button.click(); });
  await expect(page.getByText('DEMO · Đặt phòng thành công')).toBeVisible();
  await page.screenshot({ path: 'artifacts/booking-success.png', fullPage: true });
  await page.getByRole('button', { name: 'Xem lịch vừa đặt' }).click();
  await expect(page.getByText('Review Mobile Lab 2', { exact: true })).toHaveCount(1);
  await tab(page, 'Hồ sơ'); await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
test('search filters loaded demo rooms', async ({ page }) => {
  await login(page); await tab(page, 'Phòng');
  await page.getByLabel('Tìm phòng trong danh sách đã tải').fill('không tồn tại');
  await expect(page.getByText('Chưa có dữ liệu', { exact: true })).toBeVisible();
  await page.getByLabel('Tìm phòng trong danh sách đã tải').fill('Aurora');
  await expect(page.getByRole('button', { name: 'Xem phòng Aurora' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem phòng Nexus' })).toHaveCount(0);
});
for (const [label, message] of [['Dữ liệu trống', 'Chưa có dữ liệu'], ['Lỗi dịch vụ', 'DEMO: mô phỏng dịch vụ lỗi.'], ['Mất mạng', 'DEMO: mô phỏng mất kết nối.']]) {
  test(`demo scenario: ${label}`, async ({ page }) => {
    await login(page); await setScenario(page, label); await tab(page, 'Phòng');
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  });
}
test('expired demo session returns to login', async ({ page }) => {
  await login(page); await setScenario(page, 'Hết phiên'); await tab(page, 'Phòng');
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
});
for (const label of ['Trùng lịch', 'Timeout đặt phòng']) {
  test(`booking scenario: ${label}`, async ({ page }) => {
    await login(page); await setScenario(page, label);
    await openBooking(page); await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Booking test');
    await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
    if (label === 'Trùng lịch') await expect(page.getByText('DEMO: khung giờ đã có lịch đặt.')).toBeVisible();
    else { await expect(page.getByRole('button', { name: 'Kiểm tra Lịch của tôi' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Xác nhận đặt phòng' })).toBeDisabled(); }
    await expect(page.getByText('DEMO · Đặt phòng thành công')).toHaveCount(0);
  });
}
