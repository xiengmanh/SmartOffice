// Ảnh chụp giao diện Employee ở REAL MODE trên viewport 360×800 (web, Backend thật): mọi tab không tràn ngang. Xem real.spec.js cho 412×915.
const { test, expect } = require('@playwright/test');

const email = process.env.E2E_EMAIL; const password = process.env.E2E_PASSWORD;
test.skip(!email || !password, 'Thiếu E2E_EMAIL / E2E_PASSWORD');
test.use({ viewport: { width: 360, height: 800 } });

const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
test('REAL 360×800: employee tabs, room detail with devices and booking form fit without horizontal overflow', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Thiết bị IoT', { exact: true })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'artifacts/real/360x800-20-dashboard.png' });
  for (const [name, file] of [['Phòng', '21-rooms'], ['Lịch', '22-bookings'], ['Hồ sơ', '23-profile']]) {
    await page.getByRole('tab', { name, exact: true }).click(); await page.waitForTimeout(700);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `artifacts/real/360x800-${file}.png`, fullPage: true });
  }
  await page.getByRole('tab', { name: 'Phòng', exact: true }).click();
  await page.getByRole('button', { name: /^Xem phòng / }).first().click();
  await expect(page.getByText('Thiết bị trong phòng', { exact: true })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'artifacts/real/360x800-24-room-devices.png', fullPage: true });
  await page.getByRole('button', { name: 'Đặt phòng này' }).click();
  await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'artifacts/real/360x800-25-booking-form.png', fullPage: true });
});
