// UI test quản lý thiết bị + phạm vi sản phẩm (web, Chrome) ở DEMO MODE. Dùng Mock Adapter: KHÔNG điều khiển thiết bị thật.
// Không thay thế kiểm thử ESP32/Wokwi và kiểm thử trên Android (xem docs/testing/IOT_TEST_REPORT.md).
const { test, expect } = require('@playwright/test');

const viewports = [['412x915', { width: 412, height: 915 }], ['360x800', { width: 360, height: 800 }]];
async function login(page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-input');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
}
const tab = (page, label) => page.getByRole('tab', { name: label }).click();
const btn = (page, name) => page.getByRole('button', { name, exact: true });
async function setScenario(page, label) {
  await tab(page, 'Hồ sơ');
  const panel = page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' });
  if ((await panel.getAttribute('aria-expanded')) !== 'true') await panel.click();
  await btn(page, label).click();
}
async function openAurora(page) {
  await tab(page, 'Phòng');
  await btn(page, 'Xem phòng Aurora').click();
  await expect(page.getByText('Thiết bị trong phòng', { exact: true })).toBeVisible();
  await expect(page.getByText('Đèn trần chính', { exact: true })).toBeVisible();
}
const on = page => page.getByText('Đang bật', { exact: true });
const off = page => page.getByText('Đang tắt', { exact: true });
const overflow = page => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

test.describe('NFC is out of the product scope', () => {
  test('no NFC entry, text or route anywhere in the main flow', async ({ page }) => {
    await login(page);
    await expect(page.getByText('NFC', { exact: false })).toHaveCount(0);
    await expect(page.getByText('Check-in', { exact: false })).toHaveCount(0);
    await expect(page.getByText('điểm danh', { exact: false })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /NFC/ })).toHaveCount(0);
    for (const label of ['Phòng', 'Lịch', 'Hồ sơ']) { await tab(page, label); await expect(page.getByText('NFC', { exact: false })).toHaveCount(0); }
    await tab(page, 'Hồ sơ'); await page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' }).click();
    await expect(page.getByText('NFC', { exact: false })).toHaveCount(0);
  });
});

for (const [size, viewport] of viewports) {
  test.describe(`device management ${size}`, () => {
    test.use({ viewport });

    test('dashboard shows room KPIs, DEMO device KPIs and quick access; nothing overflows', async ({ page }) => {
      await login(page);
      await expect(page.getByText('Thiết bị IoT', { exact: true })).toBeVisible();
      await expect(page.getByText('Tổng thiết bị', { exact: true })).toBeVisible();
      await expect(page.getByText('Nguồn: thiết bị DEMO mô phỏng trong ứng dụng.', { exact: true })).toBeVisible();
      await expect(page.getByText('DEMO', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Đèn đang bật', { exact: true })).toBeVisible();
      await expect(btn(page, 'Đèn phòng Aurora')).toBeVisible();
      await expect(btn(page, 'Đèn')).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/iot/${size}-01-dashboard.png` });
      await page.mouse.move(viewport.width / 2, viewport.height / 2); await page.mouse.wheel(0, 1400); await page.waitForTimeout(300);
      await page.screenshot({ path: `artifacts/iot/${size}-01b-dashboard-bottom.png` });
    });

    test('room detail: lights listed, ON is only shown after the device reports back', async ({ page }) => {
      const errors = []; page.on('pageerror', error => errors.push(error.message));
      await login(page); await openAurora(page);
      await expect(page.getByText('DEMO', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Đèn khu trình chiếu', { exact: true })).toBeVisible();
      await expect(off(page)).toHaveCount(1); await expect(on(page)).toHaveCount(1);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/iot/${size}-02-room-detail-devices.png`, fullPage: true });

      await btn(page, 'Bật đèn Đèn trần chính').click();
      // Đang chờ: chưa được hiển thị "Đang bật" cho đèn vừa bấm.
      await expect(page.getByText('Đang gửi lệnh…', { exact: true }).or(page.getByText('Đang chờ thiết bị phản hồi…', { exact: true })).first()).toBeVisible();
      await expect(on(page)).toHaveCount(1);
      await expect(btn(page, 'Bật đèn Đèn trần chính')).toHaveCount(0);
      await page.screenshot({ path: `artifacts/iot/${size}-03-pending.png`, fullPage: true });
      await expect(page.getByText('DEMO · Thiết bị đã xác nhận: đèn đã bật', { exact: true })).toBeVisible();
      await expect(on(page)).toHaveCount(2); await expect(off(page)).toHaveCount(0);
      await page.screenshot({ path: `artifacts/iot/${size}-04-confirmed.png`, fullPage: true });
      // Tắt lại.
      await btn(page, 'Tắt đèn Đèn trần chính').click();
      await expect(page.getByText('DEMO · Thiết bị đã xác nhận: đèn đã tắt', { exact: true })).toBeVisible();
      await expect(off(page)).toHaveCount(1);
      expect(errors).toEqual([]);
    });

    test('double tap sends one command and produces one result', async ({ page }) => {
      await login(page); await openAurora(page);
      await btn(page, 'Bật đèn Đèn trần chính').evaluate(button => { button.click(); button.click(); button.click(); });
      await expect(page.getByText('DEMO · Thiết bị đã xác nhận: đèn đã bật', { exact: true })).toHaveCount(1);
      await expect(page.getByText('Thiết bị đang xử lý lệnh trước', { exact: true })).toHaveCount(0);
      await expect(on(page)).toHaveCount(2);
    });

    test('offline device cannot be controlled', async ({ page }) => {
      await login(page); await tab(page, 'Phòng'); await btn(page, 'Xem phòng Nexus').click();
      await expect(page.getByText('Đèn trần phòng Nexus', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Offline', { exact: true })).toHaveCount(1);
      await expect(page.getByText('Thiết bị offline: không thể gửi lệnh.', { exact: true })).toBeVisible();
      await expect(btn(page, 'Bật đèn Đèn trần phòng Nexus')).toHaveCount(0);
      await expect(btn(page, 'Tắt đèn Đèn trần phòng Nexus')).toHaveCount(0);
      await page.screenshot({ path: `artifacts/iot/${size}-05-offline.png`, fullPage: true });
    });

    test('devices screen groups lights by room and controls them', async ({ page }) => {
      await login(page);
      await btn(page, 'Quản lý').click();
      await expect(page.getByText('Đèn trong văn phòng', { exact: true })).toBeVisible();
      for (const name of ['Aurora', 'Nexus', 'Focus']) await expect(page.getByText(name, { exact: true }).locator('visible=true').first()).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `artifacts/iot/${size}-06-devices-screen.png`, fullPage: true });
      await btn(page, 'Bật đèn Đèn bàn họp Focus').click();
      await expect(page.getByText('DEMO · Thiết bị đã xác nhận: đèn đã bật', { exact: true })).toBeVisible();
    });
  });
}

const failures = [
  ['Đèn: thiết bị offline', 'DEMO · Thiết bị đang offline', null],
  ['Đèn: Backend từ chối', 'DEMO · Lệnh bị từ chối', null],
  ['Đèn: gửi lệnh timeout', 'DEMO · Chưa xác định kết quả', 'Không biết hệ thống đã xử lý lệnh hay chưa.'],
  ['Đèn: không có xác nhận', 'DEMO · Chưa xác định kết quả', 'Lệnh đã gửi nhưng thiết bị chưa phản hồi kịp.'],
  ['Đèn: phản hồi sai', 'DEMO · Phản hồi trạng thái không hợp lệ', null],
];
for (const [label, title, detail] of failures) {
  test(`failure scenario "${label}": no success shown, state unchanged, no auto retry`, async ({ page }) => {
    await login(page); await setScenario(page, label); await openAurora(page);
    await btn(page, 'Bật đèn Đèn trần chính').click();
    await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 8000 });
    if (detail) await expect(page.getByText(detail, { exact: false })).toBeVisible();
    await expect(page.getByText('Thiết bị đã xác nhận', { exact: false })).toHaveCount(0);
    await expect(on(page)).toHaveCount(1); // chỉ đèn khu trình chiếu vốn đã bật
    if (/timeout|xác nhận|sai/.test(label)) {
      // Kết quả không chắc chắn: khóa lệnh mới, chỉ cho phép làm mới trạng thái.
      await expect(btn(page, 'Làm mới trạng thái Đèn trần chính')).toBeVisible();
      await expect(btn(page, 'Bật đèn Đèn trần chính')).toHaveCount(0);
      await expect(page.getByText('Chưa xác định', { exact: true })).toBeVisible();
      await page.screenshot({ path: `artifacts/iot/${label.replace(/\W+/g, '-')}.png`, fullPage: true });
    } else {
      await expect(btn(page, 'Bật đèn Đèn trần chính')).toBeVisible(); // lệnh bị từ chối rõ ràng: có thể thử lại thủ công
      await page.screenshot({ path: `artifacts/iot/${label.replace(/\W+/g, '-')}.png`, fullPage: true });
    }
  });
}
test('unknown outcome: "Làm mới trạng thái" clears the lock after a successful reload', async ({ page }) => {
  await login(page); await setScenario(page, 'Đèn: gửi lệnh timeout'); await openAurora(page);
  await btn(page, 'Bật đèn Đèn trần chính').click();
  await expect(btn(page, 'Làm mới trạng thái Đèn trần chính')).toBeVisible({ timeout: 8000 });
  await btn(page, 'Làm mới trạng thái Đèn trần chính').click();
  await expect(btn(page, 'Bật đèn Đèn trần chính')).toBeVisible();
  await expect(page.getByText('Chưa xác định kết quả', { exact: false })).toHaveCount(0);
});

test('existing flows still work: rooms, booking entry and profile (regression)', async ({ page }) => {
  await login(page);
  await tab(page, 'Phòng'); await expect(btn(page, 'Xem phòng Aurora')).toBeVisible();
  await btn(page, 'Xem phòng Aurora').click(); await btn(page, 'Đặt phòng này').click();
  await expect(page.getByLabel('Tên cuộc họp', { exact: true })).toBeVisible();
  await tab(page, 'Lịch'); await expect(page.getByText('Planning · Smart Office', { exact: true })).toBeVisible();
  await tab(page, 'Hồ sơ'); await expect(btn(page, 'Đăng xuất')).toBeVisible();
});
