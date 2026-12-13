import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3211',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3211',
    url: 'http://127.0.0.1:3211',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      ...process.env,
      COURTEDGE_ACCOUNT_MODE: 'disabled',
      COURTEDGE_SUPABASE_URL: '',
      COURTEDGE_SUPABASE_PUBLISHABLE_KEY: '',
      COURTEDGE_APP_ORIGIN: '',
      COURTEDGE_HOSTED_ACCOUNTS_ENABLED: 'false',
      COURTEDGE_ACCOUNT_FIXTURES: 'false',
      COURTEDGE_GOOGLE_ENABLED: 'false',
      COURTEDGE_GOOGLE_REGISTRATION_ENABLED: 'false',
      COURTEDGE_STRIPE_TEST_ENABLED: 'false',
    },
  },
  outputDir: 'test-results',
});
