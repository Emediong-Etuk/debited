import { defineConfig, devices } from '@playwright/test';

const PORT = 4174;
// Firefox gets its own server without Cross-Origin-Opener-Policy. With COOP, Firefox moves the page to a new
// process on navigation, and the automation driver sometimes never sees 'load' although the page loaded
// (readyState complete, no pending requests): https://bugzilla.mozilla.org/show_bug.cgi?id=1706353.
// That hung 1–2 Firefox tests in most CI runs. Production still sends COOP; npm run verify checks it.
const FIREFOX_PORT = 4175;
const serve = (port: number, env: Record<string, string> = {}) => ({
  command: `node scripts/serve.mjs ${process.env.E2E_DIST ?? 'dist'}`,
  env: { PORT: String(port), ...env },
  port,
  reuseExistingServer: false,
});
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  fullyParallel: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'reports/e2e.json' }]],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off' },
  webServer: [serve(PORT), serve(FIREFOX_PORT, { DROP_HEADERS: 'Cross-Origin-Opener-Policy' })],
  projects: [
    { name: 'chromium-360', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 } } },
    { name: 'webkit-360', use: { ...devices['Desktop Safari'], viewport: { width: 360, height: 800 } } },
    { name: 'firefox-360', use: { ...devices['Desktop Firefox'], viewport: { width: 360, height: 800 }, baseURL: `http://localhost:${FIREFOX_PORT}` } },
  ],
});
