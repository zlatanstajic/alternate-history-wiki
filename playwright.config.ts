import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4175/alternate-history-wiki/';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.spec.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 2,
  reporter: 'list',
  use: {
    baseURL,
    timezoneId: 'UTC',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4175 --strictPort --base /alternate-history-wiki/',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
