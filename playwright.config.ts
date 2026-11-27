import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4321/',
    timeout: 180 * 1000,
    reuseExistingServer: false,
  },
  use: { baseURL: 'http://localhost:4321/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
