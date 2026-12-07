// Kiểm thử trình duyệt REAL MODE: Chrome thật → Expo Web (Metro dev server) → Backend thật → PostgreSQL/MQTT cục bộ.
// Cần hệ thống đang chạy (smart-office-env/start-system.ps1 -Metro) và biến BROWSER_BASE_URL, E2E_*.
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/browser-real', workers: 1, timeout: 120000, expect: { timeout: 15000 },
  use: { baseURL: process.env.BROWSER_BASE_URL || 'http://localhost:8081', viewport: { width: 412, height: 915 }, launchOptions: { channel: 'chrome' }, screenshot: 'off', trace: 'off' },
  reporter: [['list']],
});
