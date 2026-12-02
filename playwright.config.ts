import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4321/',
    timeout: 180 * 1000,
    reuseExistingServer: false,
    // Compiles in the `?bug=<kind>` test hook (see Bug.astro). A normal build leaves it out.
    // The build goes to dist-e2e/, never dist/, so a deploy of dist/ can't ship the hook.
    env: { PUBLIC_E2E: '1', BQ_OUT_DIR: 'dist-e2e' },
  },
  use: { baseURL: 'http://localhost:4321/' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
