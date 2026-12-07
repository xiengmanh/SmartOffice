// Ảnh chụp giao diện quản trị REAL MODE ở 360×800 (web, Backend thật). Xem real-admin.spec.js cho 412×915.
const { test, expect } = require('@playwright/test');

const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
test.skip(!admin.email || !admin.password, 'Thiếu E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD');
test.use({ viewport: { width: 360, height: 800 } });

const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
test('REAL 360×800: every admin tab fits without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(admin.email); await page.getByLabel('Mật khẩu', { exact: true }).fill(admin.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan hệ thống', { exact: true })).toBeVisible();
  const shots = [['Tổng quan', '01-dashboard'], ['Tài khoản', '02-users'], ['Phòng', '03-rooms'], ['Thiết bị', '04-devices'], ['Lịch đặt', '05-bookings']];
  for (const [name, file] of shots) {
    await page.getByRole('tab', { name, exact: true }).click(); await page.waitForTimeout(900);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `artifacts/admin-real/360x800-${file}.png`, fullPage: true });
  }
});
