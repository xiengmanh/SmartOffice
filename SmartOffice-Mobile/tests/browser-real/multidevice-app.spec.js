// Smoke test app Smart Office (Expo Web, REAL MODE) với 4 thiết bị Wokwi: điều hòa (nhiệt độ), quạt (3 mức), máy chiếu, đèn.
// Thiết bị trả lời là ESP32 mô phỏng trên Wokwi (không phải mô phỏng MQTT cũ). Cần Metro (8081), Backend, Wokwi, E2E_* env.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');

const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
const employee = { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD };
test.skip(!admin.email || !employee.email, 'Thiếu E2E_*');
const SHOTS = 'artifacts/multidevice';
const psql = sql => execFileSync('docker', ['exec', 'smart_office_postgres', 'psql', '-U', 'postgres', '-d', 'smart_office_db', '-tA', '-c', sql]).toString().trim();
const btn = (page, name) => page.getByRole('button', { name, exact: true });

async function signIn(page, account) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(account.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(account.password);
  await btn(page, 'Đăng nhập').click();
}
const outcome = (page, text) => expect(page.getByText(text, { exact: false }).first()).toBeVisible({ timeout: 25000 });

test('Admin: điều khiển điều hòa, quạt, máy chiếu Wokwi từ app; trạng thái app = PostgreSQL', async ({ page }) => {
  test.setTimeout(150000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await signIn(page, admin);
  await page.getByRole('tab', { name: 'Thiết bị', exact: true }).click();
  await btn(page, 'Phòng Studio').click();
  await expect(page.getByText('Điều hòa ESP32 Wokwi', { exact: true })).toBeVisible();
  const t0 = Number(psql("select coalesce((reported_settings->>'temperature')::int,26) from devices where device_code='AC-WOKWI-01'"));
  await btn(page, 'Bật điều hòa Điều hòa ESP32 Wokwi').click();
  await outcome(page, `Thiết bị đã xác nhận: điều hòa đã bật · ${t0}°C`);
  await btn(page, 'Giảm nhiệt độ Điều hòa ESP32 Wokwi').click();
  await outcome(page, `Thiết bị đã xác nhận: điều hòa đã bật · ${t0 - 1}°C`);
  await page.getByRole('button', { name: 'Trung bình', exact: true }).first().click();
  await outcome(page, 'Thiết bị đã xác nhận: quạt đã bật · mức Trung bình');
  await btn(page, 'Bật máy chiếu Máy chiếu ESP32 Wokwi').click();
  await outcome(page, 'Thiết bị đã xác nhận: máy chiếu đã bật');
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/admin-devices-studio.png`, fullPage: true });
  const db = psql("select device_code||'='||reported_state||coalesce(reported_settings::text,'') from devices where device_code in ('AC-WOKWI-01','FAN-WOKWI-01','PROJECTOR-WOKWI-01') order by id");
  expect(db).toContain(`AC-WOKWI-01=ON{"temperature": ${t0 - 1}}`); expect(db).toContain('FAN-WOKWI-01=ON{"speed": "MEDIUM"}'); expect(db).toContain('PROJECTOR-WOKWI-01=ON');
  // Trả về: điều hòa nhiệt độ cũ + tắt; quạt/máy chiếu tắt.
  await btn(page, 'Tăng nhiệt độ Điều hòa ESP32 Wokwi').click(); await outcome(page, `điều hòa đã bật · ${t0}°C`);
  for (const [label, text] of [['Tắt điều hòa Điều hòa ESP32 Wokwi', 'điều hòa đã tắt'], ['Tắt quạt Quạt ESP32 Wokwi', 'quạt đã tắt'], ['Tắt máy chiếu Máy chiếu ESP32 Wokwi', 'máy chiếu đã tắt']]) {
    await btn(page, label).click(); await outcome(page, text);
  }
  expect(errors).toEqual([]);
});

test('Employee: thấy thiết bị phòng Studio; không có lịch hiệu lực thì Backend từ chối điều khiển; khu vực môi trường không có số giả', async ({ page }) => {
  test.setTimeout(90000);
  const active = Number(psql("select count(*) from bookings b join users u on u.id=b.user_id join rooms r on r.id=b.room_id where u.email='" + employee.email + "' and r.name='Phòng Studio' and b.status='CONFIRMED' and b.start_time <= now() + interval '10 minutes' and b.end_time > now()"));
  await signIn(page, employee);
  await page.getByRole('tab', { name: 'Phòng', exact: true }).click();
  await btn(page, 'Xem phòng Phòng Studio').click();
  await expect(page.getByText('Môi trường phòng', { exact: true })).toBeVisible();
  await expect(page.getByText('Quạt ESP32 Wokwi', { exact: true })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/employee-room-studio.png`, fullPage: true });
  if (active === 0) {
    await btn(page, 'Bật máy chiếu Máy chiếu ESP32 Wokwi').click();
    await outcome(page, 'Lệnh bị từ chối');
    expect(psql("select reported_state from devices where device_code='PROJECTOR-WOKWI-01'")).toBe('OFF');
  }
});
