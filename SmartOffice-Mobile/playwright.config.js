const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './tests/ui', workers: 1, timeout: 30000,
  use: { baseURL: 'http://localhost:8087', viewport: { width: 412, height: 915 }, launchOptions: { channel: 'chrome' }, screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  reporter: [['list'], ['json', { outputFile: 'artifacts/ui-results.json' }]],
  webServer: { command: 'node scripts/serve-web.cjs', url: 'http://127.0.0.1:8087', reuseExistingServer: false },
});
