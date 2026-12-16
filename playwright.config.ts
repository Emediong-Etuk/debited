import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'reports/e2e.json' }]],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  webServer: { command: `node scripts/serve.mjs ${process.env.E2E_DIST ?? 'dist'}`, env: { PORT: String(PORT) }, port: PORT, reuseExistingServer: false },
  projects: [
    { name: 'chromium-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 } } },
    { name: 'webkit-360', use: { ...devices['Desktop Safari'], viewport: { width: 360, height: 800 } } },
    { name: 'firefox-360', use: { ...devices['Desktop Firefox'], viewport: { width: 360, height: 800 } } },
  ],
});
