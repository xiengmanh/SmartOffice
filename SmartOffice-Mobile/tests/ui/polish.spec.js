// Kiểm tra hành vi cho vòng polish: validation thời gian, chip lọc responsive, Profile/ngôn ngữ.
// Chạy trên web (Chrome). Hộp thoại chọn ngày/giờ native của Android KHÔNG được kiểm ở đây: xem docs/testing/LAB2_TEST_REPORT.md.
const { test, expect } = require('@playwright/test');

const FIXED_NOW = new Date('2026-11-23T03:20:00Z'); // 10:20 giờ văn phòng
async function login(page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-input');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
}
const tab = (page, label) => page.getByRole('tab', { name: label }).click();
async function openBooking(page) {
  await tab(page, 'Phòng');
  await page.getByRole('button', { name: 'Xem phòng Aurora' }).click();
  await page.getByRole('button', { name: 'Đặt phòng này' }).click();
  await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
}
const start = page => page.getByLabel('Giờ bắt đầu (HH:mm)', { exact: true });
const end = page => page.getByLabel('Giờ kết thúc (HH:mm)', { exact: true });
const date = page => page.getByLabel('Ngày họp (YYYY-MM-DD)', { exact: true });
const submit = page => page.getByRole('button', { name: 'Xác nhận đặt phòng' });
const PAST_START = 'Giờ bắt đầu đã qua. Chọn giờ từ bây giờ trở đi.';

test.describe('booking time validation (browser clock fixed at 2026-11-23 10:20)', () => {
  test.beforeEach(async ({ page }) => { await page.clock.setFixedTime(FIXED_NOW); await login(page); await openBooking(page); });

  test('default slot is the next full hour, not in the past, with a friendly date hint', async ({ page }) => {
    await expect(date(page)).toHaveValue('2026-11-23');
    await expect(start(page)).toHaveValue('11:00'); await expect(end(page)).toHaveValue('12:00');
    await expect(page.getByText('Thứ Hai, 23/11/2026', { exact: true }).first()).toBeVisible();
  });

  test('past start today is blocked at the start-time field; nothing is created; fixing it succeeds', async ({ page }) => {
    await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Họp quá khứ');
    await start(page).fill('09:00'); await end(page).fill('10:00');
    await submit(page).click();
    await expect(page.getByText(PAST_START, { exact: true })).toBeVisible();
    await expect(page.getByText('Kiểm tra lại thông tin', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO · Đặt phòng thành công')).toHaveCount(0);
    await expect(submit(page)).toBeEnabled();
    // Không có booking mới trong Lịch của tôi (chỉ còn lịch mẫu).
    await tab(page, 'Lịch'); await expect(page.getByText('Họp quá khứ', { exact: true })).toHaveCount(0);
    await tab(page, 'Phòng');
    // Sửa giờ bắt đầu → lỗi tại ô đó biến mất; gửi lại thành công sau phản hồi mock.
    await start(page).fill('13:00'); await end(page).fill('14:00');
    await expect(page.getByText(PAST_START, { exact: true })).toHaveCount(0);
    await submit(page).click();
    await expect(page.getByText('DEMO · Đặt phòng thành công')).toBeVisible();
  });

  test('past date is reported on the date field only; editing the date clears it', async ({ page }) => {
    await page.getByLabel('Tên cuộc họp', { exact: true }).fill('Họp ngày cũ');
    await date(page).fill('2026-11-22');
    await submit(page).click();
    await expect(page.getByText('Ngày đã qua. Chọn hôm nay hoặc ngày sau.', { exact: true })).toBeVisible();
    await expect(page.getByText(PAST_START, { exact: true })).toHaveCount(0);
    await expect(page.getByText('DEMO · Đặt phòng thành công')).toHaveCount(0);
    await date(page).fill('2026-11-24');
    await expect(page.getByText('Ngày đã qua. Chọn hôm nay hoặc ngày sau.', { exact: true })).toHaveCount(0);
    await start(page).fill('00:30'); await end(page).fill('01:30'); // ngày mai lúc 00:30 là tương lai
    await submit(page).click();
    await expect(page.getByText('DEMO · Đặt phòng thành công')).toBeVisible();
  });

  test('end not after start and several invalid fields are all marked at once', async ({ page }) => {
    await date(page).fill('2026-11-24'); await start(page).fill('09:00'); await end(page).fill('09:00');
    await page.getByLabel('Số người tham gia', { exact: true }).fill('99');
    await submit(page).click();
    await expect(page.getByText('Nhập tên cuộc họp.', { exact: true })).toBeVisible();
    await expect(page.getByText('Giờ kết thúc phải sau giờ bắt đầu.', { exact: true })).toBeVisible();
    await expect(page.getByText('Phòng có tối đa 8 người.', { exact: true })).toBeVisible();
    await expect(page.getByText('Có 3 mục chưa hợp lệ. Xem các ô được đánh dấu màu đỏ.', { exact: true })).toBeVisible();
  });
});

test.describe('rooms filter chips are always reachable', () => {
  for (const [name, width, height] of [['360x800', 360, 800], ['412x915', 412, 915]]) {
    test(`all chips inside the content area and not overlapping at ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await login(page); await tab(page, 'Phòng');
      await expect(page.getByRole('button', { name: 'Xem phòng Aurora' })).toBeVisible();
      const boxes = [];
      for (const label of ['Tất cả', 'Đang trống', 'Đang dùng']) {
        const chip = page.getByRole('button', { name: label, exact: true });
        await expect(chip).toBeVisible();
        const box = await chip.boundingBox();
        expect(box.x, `${label} left edge`).toBeGreaterThanOrEqual(19.5);
        expect(box.x + box.width, `${label} right edge`).toBeLessThanOrEqual(width - 19.5);
        expect(box.height, `${label} touch height`).toBeGreaterThanOrEqual(40);
        boxes.push(box);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]; const b = boxes[j];
        const separated = a.x + a.width <= b.x + 0.5 || b.x + b.width <= a.x + 0.5 || a.y + a.height <= b.y + 0.5 || b.y + b.height <= a.y + 0.5;
        expect(separated, `chips ${i} and ${j} overlap`).toBe(true);
      }
    });
  }
  test('last chip filters busy rooms and keeps selected state', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await login(page); await tab(page, 'Phòng');
    await page.getByRole('button', { name: 'Đang dùng', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Xem phòng Nexus' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xem phòng Aurora' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Đang dùng', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Tất cả', exact: true })).toHaveAttribute('aria-pressed', 'false');
  });
});

test.describe('profile wording and collapsed test tools', () => {
  test('role is shown in Vietnamese, test tools are collapsed and keep working', async ({ page }) => {
    await login(page); await tab(page, 'Hồ sơ');
    await expect(page.getByText('Vai trò: Nhân viên', { exact: true })).toBeVisible();
    await expect(page.getByText('employee')).toHaveCount(0);
    await expect(page.getByText('Mock Adapter', { exact: false })).toHaveCount(0);
    const tools = page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' });
    await expect(tools).toBeVisible(); await expect(tools).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: 'Lỗi dịch vụ', exact: true })).toHaveCount(0);
    await tools.click(); await expect(tools).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: 'Lỗi dịch vụ', exact: true }).click();
    await tools.click(); // thu gọn lại: tình huống đang chạy vẫn được báo ở tiêu đề
    await expect(page.getByRole('button', { name: 'Lỗi dịch vụ', exact: true })).toHaveCount(0);
    await expect(page.getByText('Đang mô phỏng: Lỗi dịch vụ', { exact: true })).toBeVisible();
    await tab(page, 'Phòng');
    await expect(page.getByText('DEMO: mô phỏng dịch vụ lỗi.', { exact: true })).toBeVisible();
  });
});
