// Kiểm thử mô hình văn phòng 3D trên Chrome với Backend thật + thiết bị Wokwi (ESP32 mô phỏng) đang chạy.
// Cần: scripts/serve-visualization.cjs (8090), Backend, Wokwi; E2E_ADMIN_EMAIL/PASSWORD. Không dùng mô phỏng MQTT cũ cho thiết bị Wokwi.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('node:child_process');

const admin = { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_ADMIN_PASSWORD };
test.skip(!admin.email, 'Thiếu E2E_ADMIN_EMAIL/E2E_ADMIN_PASSWORD');
test.use({ baseURL: process.env.VIS_URL || 'http://127.0.0.1:8090', viewport: { width: 1366, height: 800 } });
const SHOTS = 'artifacts/visualization';
const psql = sql => execFileSync('docker', ['exec', 'smart_office_postgres', 'psql', '-U', 'postgres', '-d', 'smart_office_db', '-tA', '-c', sql]).toString().trim();

async function login(page) {
  await page.goto('/');
  await page.locator('#email').fill(admin.email); await page.locator('#password').fill(admin.password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page.locator('#conn')).toHaveText('Đã kết nối Backend', { timeout: 15000 });
}
// Bấm sàn Phòng Studio: chiếu tâm phòng ra màn hình rồi click.
async function selectRoom(page, name) {
  const pos = await page.evaluate(n => window.__vis.project(n), name);
  await page.mouse.click(pos.x, pos.y);
  await expect(page.locator('#panel h2')).toHaveText(name);
}
async function waitConfirmed(page, deviceName, expected = /Thiết bị đã xác nhận/) {
  const card = page.locator('#panel .card', { hasText: deviceName });
  await expect(card.locator('.alert')).toContainText(expected, { timeout: 25000 });
  return (await card.locator('.alert').innerText()).trim();
}

test('mô hình 3D: tải phòng thật, điều khiển 4 thiết bị Wokwi qua Backend, hiệu ứng theo trạng thái xác nhận', async ({ page }) => {
  test.setTimeout(180000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await login(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/01-overview.png` });
  const rooms = Number(psql('select count(*) from rooms'));
  expect(await page.locator('.label3d').count()).toBe(rooms);
  await selectRoom(page, 'Phòng Studio');
  await page.screenshot({ path: `${SHOTS}/02-studio-selected.png` });

  const results = {};
  const card = name => page.locator('#panel .card', { hasText: name });
  // Đèn, máy chiếu: bật. Điều hòa: bật rồi giảm 4°C so với giá trị THIẾT BỊ đang báo (cuối bài trả về). Quạt: mức Cao.
  const t0 = Number(psql("select coalesce((reported_settings->>'temperature')::int, 26) from devices where device_code='AC-WOKWI-01'"));
  const tTarget = Math.max(16, t0 - 4); const steps = t0 - tTarget;
  await card('Đèn ESP32 Wokwi').getByRole('button', { name: 'Bật', exact: true }).click(); results.light = await waitConfirmed(page, 'Đèn ESP32 Wokwi', /xác nhận: bật/);
  await card('Máy chiếu ESP32 Wokwi').getByRole('button', { name: 'Bật', exact: true }).click(); results.projector = await waitConfirmed(page, 'Máy chiếu ESP32 Wokwi', /xác nhận: bật/);
  await card('Điều hòa ESP32 Wokwi').getByRole('button', { name: 'Bật', exact: true }).click(); results.acOn = await waitConfirmed(page, 'Điều hòa ESP32 Wokwi', /xác nhận: bật/);
  for (let i = 1; i <= steps; i++) { await card('Điều hòa ESP32 Wokwi').getByRole('button', { name: 'Giảm nhiệt độ' }).click(); results.acTemp = await waitConfirmed(page, 'Điều hòa ESP32 Wokwi', new RegExp(`xác nhận: bật · ${t0 - i}°C`)); }
  await card('Quạt ESP32 Wokwi').getByRole('button', { name: 'Cao', exact: true }).click(); results.fan = await waitConfirmed(page, 'Quạt ESP32 Wokwi', /mức Cao/);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/03-studio-all-on.png` });
  console.log(JSON.stringify(results));
  for (const value of Object.values(results)) expect(value).toMatch(/Thiết bị đã xác nhận/);
  // Đối chiếu PostgreSQL: trạng thái do THIẾT BỊ báo lại.
  const db = psql("select device_code||'='||reported_state||coalesce(reported_settings::text,'') from devices where device_code like '%-WOKWI-01' and type<>'SENSOR' order by id");
  console.log(db);
  expect(db).toContain('LIGHT-WOKWI-01=ON'); expect(db).toContain('PROJECTOR-WOKWI-01=ON');
  expect(db).toContain(`AC-WOKWI-01=ON{"temperature": ${tTarget}}`); expect(db).toMatch(/FAN-WOKWI-01=ON\{"speed": "HIGH"\}/);
  // Hiệu năng: đang có animation (quạt quay, gió điều hòa).
  const stats = await page.evaluate(() => window.__vis.stats());
  console.log('stats', JSON.stringify(stats), 'fps', await page.locator('#fps').innerText());
  expect(stats.animating).toBe(true);
  // Tắt lại tất cả để trả về trạng thái ban đầu (đã xác nhận).
  for (const name of ['Đèn ESP32 Wokwi', 'Máy chiếu ESP32 Wokwi', 'Điều hòa ESP32 Wokwi', 'Quạt ESP32 Wokwi']) {
    await card(name).getByRole('button', { name: 'Tắt', exact: true }).click(); await waitConfirmed(page, name, /đã xác nhận: tắt/);
  }
  for (let t = tTarget + 1; t <= 26; t++) { await card('Điều hòa ESP32 Wokwi').getByRole('button', { name: 'Tăng nhiệt độ' }).click(); await waitConfirmed(page, 'Điều hòa ESP32 Wokwi', new RegExp(`${t}°C`)); }
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/04-studio-all-off.png` });
  const idle = await page.evaluate(() => window.__vis.stats());
  expect(idle.animating).toBe(false);
  // Chất lượng thấp vẫn hoạt động.
  await page.locator('#quality').selectOption('low'); await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/05-low-quality.png` });
  await page.locator('#quality').selectOption('high');
  expect(errors).toEqual([]);
});
