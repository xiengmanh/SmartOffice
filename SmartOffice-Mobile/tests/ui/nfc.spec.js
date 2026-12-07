// UI test NFC check-in ở DEMO MODE (web, Chrome). Dùng Mock NFC Adapter: KHÔNG đọc thẻ NFC thật.
// Không thay thế kiểm thử NFC thật trên điện thoại Android + Development Build (xem NFC_TEST_REPORT.md).
const { test, expect } = require('@playwright/test');
// NFC đã ra khỏi phạm vi sản phẩm (docs/architecture/PROJECT_SCOPE_CHANGE.md): bộ test này chỉ chạy với bundle web build kèm EXPO_PUBLIC_FEATURE_NFC=true
// (đặt E2E_NFC=1). Bản build mặc định không có NFC; việc đó được kiểm ở tests/ui/devices.spec.js.
test.skip(!process.env.E2E_NFC, 'NFC bị tắt theo cờ tính năng (mặc định).');

const viewports = [['412x915', { width: 412, height: 915 }], ['360x800', { width: 360, height: 800 }]];
async function login(page) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill('demo@example.com');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('demo-input');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
}
async function openNfc(page) {
  await page.getByRole('button', { name: 'Check-in bằng NFC' }).click();
  await expect(page.getByText('Sẵn sàng quét thẻ', { exact: true })).toBeVisible();
}
async function sim(page, ...labels) {
  const panel = page.getByRole('button', { name: 'Mô phỏng NFC DEMO' });
  if ((await panel.getAttribute('aria-expanded')) !== 'true') await panel.click();
  for (const label of labels) await page.getByRole('button', { name: label, exact: true }).click();
}
const btn = (page, name) => page.getByRole('button', { name, exact: true });
const scan = async page => { await btn(page, 'Bắt đầu quét').click(); await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible(); };

test.describe('NFC check-in (DEMO, Mock NFC Adapter)', () => {
  test.beforeEach(async ({ page }) => { await login(page); await openNfc(page); });

  test('entry from Dashboard is clearly DEMO, has a header with back, and leaves the tab flow intact', async ({ page }) => {
    await expect(page.getByText('Chế độ DEMO · thẻ NFC giả lập', { exact: true })).toBeVisible();
    await expect(page.getByText('Ứng dụng không đọc thẻ NFC thật', { exact: false })).toBeVisible();
    await expect(page.getByText('Check-in NFC', { exact: true })).toBeVisible(); // tiêu đề header stack
    await expect(page.getByRole('tab', { name: 'Phòng' })).toHaveCount(0); // toàn màn hình, không thêm tab
    await page.getByRole('link', { name: /back/i }).click(); // nút Back của header (không dùng lịch sử trình duyệt)
    await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
    for (const tab of ['Phòng', 'Lịch', 'Hồ sơ', 'Trang chủ']) await page.getByRole('tab', { name: tab }).click();
  });

  test('successful flow: scan, read location, confirm once, success is labelled DEMO', async ({ page }) => {
    await btn(page, 'Bắt đầu quét').click();
    await expect(page.getByText('Đang chờ thẻ…', { exact: true })).toBeVisible();
    await expect(btn(page, 'Hủy quét')).toBeVisible();
    await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible();
    await expect(page.getByText('Aurora', { exact: true })).toBeVisible();
    await expect(page.getByText('ROOM-301', { exact: true })).toBeVisible();
    await expect(page.getByText('Phòng họp', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO · Check-in thành công')).toHaveCount(0); // chưa xác nhận thì chưa có thành công
    await btn(page, 'Xác nhận check-in').evaluate(button => { button.click(); button.click(); button.click(); });
    await expect(page.getByText('DEMO · Check-in thành công', { exact: true })).toBeVisible();
    await expect(page.getByText('không phải check-in thật', { exact: false })).toBeVisible();
    await expect(page.getByText('Mã check-in', { exact: true })).toHaveCount(1);
    await expect(btn(page, 'Xác nhận check-in')).toHaveCount(0);
    await btn(page, 'Xong').click();
    await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
  });

  test('office tag shows an office location and can check in again', async ({ page }) => {
    await sim(page, 'Khu làm việc chung');
    await scan(page);
    await expect(page.getByText('Khu vực văn phòng', { exact: true })).toBeVisible();
    await expect(page.getByText('OFFICE-F3', { exact: true })).toBeVisible();
    await btn(page, 'Xác nhận check-in').click();
    await expect(page.getByText('DEMO · Check-in thành công', { exact: true })).toBeVisible();
    await btn(page, 'Check-in khác').click();
    await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible();
  });

  test('cancelling the scan shows a cancelled state and rescan works', async ({ page }) => {
    await btn(page, 'Bắt đầu quét').click();
    await btn(page, 'Hủy quét').click();
    await expect(page.getByText('Đã hủy quét', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO · Check-in thành công')).toHaveCount(0);
    await page.waitForTimeout(1200); // thẻ giả đến muộn sau khi hủy phải bị bỏ qua
    await expect(page.getByText('Đã hủy quét', { exact: true })).toBeVisible();
    await btn(page, 'Quét lại').click();
    await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible();
  });

  test('no card within the time limit shows a timeout with a rescan option', async ({ page }) => {
    await sim(page, 'Không có thẻ');
    await btn(page, 'Bắt đầu quét').click();
    await expect(page.getByText('Hết thời gian chờ thẻ', { exact: true })).toBeVisible({ timeout: 10000 });
    await expect(btn(page, 'Quét lại')).toBeVisible();
  });

  test('an invalid card is rejected before any check-in is offered', async ({ page }) => {
    await sim(page, 'Thẻ không hợp lệ');
    await btn(page, 'Bắt đầu quét').click();
    await expect(page.getByText('Thẻ này không dùng được để check-in Smart Office.', { exact: true })).toBeVisible();
    await expect(page.getByText('không phải thẻ check-in Smart Office hợp lệ', { exact: false })).toBeVisible();
    await expect(btn(page, 'Xác nhận check-in')).toHaveCount(0);
  });

  test('a valid-format card for an unknown location is refused by the (mock) server', async ({ page }) => {
    await sim(page, 'Vị trí lạ');
    await btn(page, 'Bắt đầu quét').click();
    await expect(page.getByText('Check-in bị từ chối', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO: thẻ không thuộc hệ thống Smart Office.', { exact: true })).toBeVisible();
    await expect(btn(page, 'Xác nhận check-in')).toHaveCount(0);
  });

  test('device without NFC support blocks scanning', async ({ page }) => {
    await sim(page, 'Không hỗ trợ NFC');
    await expect(page.getByText('Thiết bị không hỗ trợ NFC', { exact: true })).toBeVisible();
    await expect(btn(page, 'Bắt đầu quét')).toHaveCount(0);
    await btn(page, 'Quay lại').click();
    await expect(page.getByText('Tổng quan phòng họp')).toBeVisible();
  });

  test('NFC turned off prompts the user, and enabling it makes scanning available again', async ({ page }) => {
    await sim(page, 'NFC tắt');
    await expect(page.getByText('NFC đang tắt', { exact: true })).toBeVisible();
    await expect(btn(page, 'Bắt đầu quét')).toHaveCount(0);
    await btn(page, 'Mở cài đặt NFC').click(); // DEMO: mô phỏng người dùng bật NFC rồi quay lại
    await expect(page.getByText('Sẵn sàng quét thẻ', { exact: true })).toBeVisible();
    await expect(btn(page, 'Bắt đầu quét')).toBeVisible();
  });

  test('server refusal is final and clearly not a success; the next scan can succeed', async ({ page }) => {
    await sim(page, 'Bị từ chối');
    await scan(page);
    await btn(page, 'Xác nhận check-in').click();
    await expect(page.getByText('Check-in bị từ chối', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO: bạn chưa có lịch họp tại phòng này nên chưa thể check-in.', { exact: true })).toBeVisible();
    await expect(page.getByText('DEMO · Check-in thành công')).toHaveCount(0);
    await sim(page, 'Thành công');
    await btn(page, 'Quét lại').click();
    await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible();
    await btn(page, 'Xác nhận check-in').click();
    await expect(page.getByText('DEMO · Check-in thành công', { exact: true })).toBeVisible();
  });

  test('server error leaves the outcome uncertain and offers no re-submit', async ({ page }) => {
    await sim(page, 'Lỗi dịch vụ');
    await scan(page);
    await btn(page, 'Xác nhận check-in').click();
    await expect(page.getByText('Chưa xác định kết quả', { exact: true })).toBeVisible();
    await expect(page.getByText('không tự gửi lại', { exact: false })).toBeVisible();
    await expect(btn(page, 'Xác nhận check-in')).toHaveCount(0);
    await expect(page.getByText('DEMO · Check-in thành công')).toHaveCount(0);
  });
});

test('offline scenario blocks identification and shows a clear message', async ({ page }) => {
  await login(page);
  await page.getByRole('tab', { name: 'Hồ sơ' }).click();
  await page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' }).click();
  await page.getByRole('button', { name: 'Mất mạng', exact: true }).click();
  await page.getByRole('tab', { name: 'Trang chủ' }).click();
  await page.getByRole('button', { name: 'Check-in bằng NFC' }).click();
  await expect(page.getByText('Sẵn sàng quét thẻ', { exact: true })).toBeVisible();
  await btn(page, 'Bắt đầu quét').click();
  await expect(page.getByText('Không thực hiện được', { exact: true })).toBeVisible();
  await expect(page.getByText('Đang mất kết nối nên chưa thể nhận diện vị trí.', { exact: false })).toBeVisible();
});

test('expired session during check-in returns to login', async ({ page }) => {
  await login(page);
  await page.getByRole('tab', { name: 'Hồ sơ' }).click();
  await page.getByRole('button', { name: 'Công cụ kiểm thử DEMO' }).click();
  await page.getByRole('button', { name: 'Hết phiên', exact: true }).click();
  await page.getByRole('tab', { name: 'Trang chủ' }).click();
  await page.getByRole('button', { name: 'Check-in bằng NFC' }).click();
  await btn(page, 'Bắt đầu quét').click();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible({ timeout: 10000 });
});

for (const [size, viewport] of viewports) {
  test(`screenshots ${size}`, async ({ page }) => {
    test.setTimeout(60000);
    await page.setViewportSize(viewport);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    const shot = name => page.screenshot({ path: `artifacts/nfc/${size}-${name}.png` });
    await login(page);
    await shot('01-dashboard');
    await page.mouse.move(viewport.width / 2, viewport.height / 2); await page.mouse.wheel(0, 300); await page.waitForTimeout(300); await shot('01b-dashboard-nfc-card');
    await page.mouse.wheel(0, -600);
    await openNfc(page); await page.waitForTimeout(300); await shot('02-ready');
    await btn(page, 'Bắt đầu quét').click(); await expect(page.getByText('Đang chờ thẻ…', { exact: true })).toBeVisible(); await page.waitForTimeout(300); await shot('03-scanning');
    await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible(); await shot('04-read');
    await btn(page, 'Xác nhận check-in').click(); await expect(page.getByText('DEMO · Check-in thành công', { exact: true })).toBeVisible(); await shot('05-success');
    await btn(page, 'Check-in khác').click(); await expect(page.getByText('Đã đọc thẻ', { exact: true })).toBeVisible();
    await sim(page, 'Bị từ chối'); await btn(page, 'Xác nhận check-in').click(); await expect(page.getByText('Check-in bị từ chối', { exact: true })).toBeVisible(); await shot('06-rejected');
    await sim(page, 'Thẻ không hợp lệ', 'Thành công'); await btn(page, 'Quét lại').click(); await expect(page.getByText('Thẻ này không dùng được để check-in Smart Office.', { exact: true })).toBeVisible(); await shot('07-invalid-card');
    await sim(page, 'Không hỗ trợ NFC'); await expect(page.getByText('Thiết bị không hỗ trợ NFC', { exact: true })).toBeVisible(); await shot('08-unsupported');
    await sim(page, 'NFC tắt'); await expect(page.getByText('NFC đang tắt', { exact: true })).toBeVisible(); await shot('09-disabled');
    await page.mouse.move(viewport.width / 2, viewport.height / 2); await page.mouse.wheel(0, 2000); await page.waitForTimeout(300); await shot('09b-demo-panel');
    await sim(page, 'Sẵn sàng', 'Phòng Aurora', 'Lỗi dịch vụ'); await expect(page.getByText('Sẵn sàng quét thẻ', { exact: true })).toBeVisible();
    await page.mouse.wheel(0, -2000); await scan(page); await btn(page, 'Xác nhận check-in').click(); await expect(page.getByText('Chưa xác định kết quả', { exact: true })).toBeVisible(); await shot('10-uncertain');
    expect(errors).toEqual([]);
  });
}
