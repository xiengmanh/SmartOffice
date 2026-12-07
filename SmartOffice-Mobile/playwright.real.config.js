// Playwright cho REAL API: bundle web build với EXPO_PUBLIC_APP_MODE=real (dist-real), chạy với Backend thật.
// Cần: E2E_EMAIL, E2E_PASSWORD (tài khoản THỬ NGHIỆM trên Backend thử nghiệm). Không lưu trong source.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/real', workers: 1, timeout: 45000,
  use: { baseURL: 'http://localhost:8088', viewport: { width: 412, height: 915 }, launchOptions: { channel: 'chrome' }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  reporter: [['list']],
  webServer: { command: 'node scripts/serve-web.cjs', url: 'http://127.0.0.1:8088', reuseExistingServer: false, env: { WEB_DIST_DIR: 'dist-real', WEB_PORT: '8088' } },
});
