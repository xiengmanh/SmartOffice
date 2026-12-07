// Chụp ảnh từng màn hình để review thị giác (web, viewport kích thước điện thoại Android).
// Đồng hồ trình duyệt cố định ở 2026-11-23 10:20 (giờ văn phòng) để ảnh lặp lại được và so sánh trước/sau.
// Không thay thế kiểm thử trên Android Emulator/thiết bị thật. Bộ ảnh gốc trước vòng polish nằm ở artifacts/redesign/.
const { test, expect } = require('@playwright/test');

const viewports = [['412x915', { width: 412, height: 915 }], ['360x800', { width: 360, height: 800 }]];
const dir = name => `artifacts/polish/${name}`;
const FIXED_NOW = new Date('2026-11-23T03:20:00Z');

async function login(page) {
  await page.getByLabel('Email', { exact: true }).fill('demo@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-input');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
}
const tab = (page, label) => page.getByRole('tab', { name: label }).click();

for (const [size, viewport] of viewports) {
  test.describe(`screens ${size}`, () => {
    test.use({ viewport });
    test('capture all Lab 2 screens', async ({ page }) => {
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(FIXED_NOW);
      const shot = name => page.screenshot({ path: dir(`${size}-${name}.png`) });
      const scrolled = async name => { await page.mouse.move(viewport.width / 2, viewport.height / 2); await page.mouse.wheel(0, 2000); await page.waitForTimeout(400); await shot(name); };
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
      await page.waitForTimeout(300);
      await shot('01-login');
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await expect(page.getByText('Nhập email hợp lệ.')).toBeVisible();
      await shot('02-login-error');
      await login(page);
      await shot('03-dashboard');
      await scrolled('03b-dashboard-bottom');
      await tab(page, 'Phòng');
      await expect(page.getByRole('button', { name: 'Xem phòng Aurora' })).toBeVisible();
      await page.waitForTimeout(200);
      await shot('04-rooms');
      await page.getByRole('button', { name: 'Đang dùng', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Xem phòng Nexus' })).toBeVisible();
      await shot('04b-rooms-filter-busy');
      await page.getByRole('button', { name: 'Tất cả', exact: true }).click();
      await page.getByRole('button', { name: 'Xem phòng Aurora' }).click();
      await expect(page.getByRole('button', { name: 'Đặt phòng này' })).toBeVisible();
      await shot('05-room-detail');
      await page.getByRole('button', { name: 'Đặt phòng này' }).click();
      await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
      await shot('06-booking');
      // Giờ bắt đầu trong quá khứ: phải bị chặn tại ô liên quan, không gửi request.
      await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Review thiết kế Mobile');
      await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('09:00');
      await page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true }).fill('10:00');
      await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
      await expect(page.getByText('Giờ bắt đầu đã qua. Chọn giờ từ bây giờ trở đi.')).toBeVisible();
      await page.waitForTimeout(600);
      await shot('06b-booking-past-time-error');
      await page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true }).fill('13:00');
      await page.getByRole('button', { name: '1,5 giờ' }).click();
      await expect(page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true })).toHaveValue('14:30');
      await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).scrollIntoViewIfNeeded();
      await shot('07-booking-filled');
      await page.getByRole('button', { name: 'Xác nhận đặt phòng' }).click();
      await expect(page.getByText('DEMO · Đặt phòng thành công')).toBeVisible();
      await page.getByText('DEMO · Đặt phòng thành công').scrollIntoViewIfNeeded();
      await shot('08-booking-success');
      await page.getByRole('button', { name: 'Xem lịch vừa đặt' }).click();
      await expect(page.getByText('Review thiết kế Mobile', { exact: true })).toBeVisible();
      await shot('09-my-bookings');
      await tab(page, 'Hồ sơ');
      await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
      await shot('10-profile');
      await scrolled('10b-profile-bottom');
      await page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' }).click();
      await scrolled('10c-profile-tools-open');
      await page.getByRole('button', { name: 'Lỗi dịch vụ', exact: true }).click();
      await tab(page, 'Phòng');
      await page.getByRole('button', { name: 'Thử tải lại' }).last().waitFor();
      await shot('11-rooms-error');
      await tab(page, 'Hồ sơ'); await page.getByRole('button', { name: 'Dữ liệu trống', exact: true }).click();
      await shot('10d-profile-scenario-active');
      await tab(page, 'Lịch');
      await expect(page.getByText('Bạn chưa có lịch họp nào', { exact: false })).toBeVisible();
      await shot('12-bookings-empty');
      expect(errors).toEqual([]);
    });
  });
}

test('dashboard quick action applies available filter', async ({ page }) => {
  await page.goto('/'); await login(page);
  await page.getByRole('button', { name: 'Phòng trống' }).click();
  await expect(page.getByRole('button', { name: 'Xem phòng Aurora' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem phòng Nexus' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Đang trống' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'false');
});
