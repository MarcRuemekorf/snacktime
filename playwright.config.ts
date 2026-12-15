import { defineConfig, devices } from '@playwright/test'

// Flow tests: a real browser at phone size, clicking through the mock preview
// (fake backend, sample data). Run with `npm test`.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5199',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, colorScheme: 'dark' },
    },
  ],
  webServer: {
    command: 'npm run preview:mock',
    url: 'http://localhost:5199',
    reuseExistingServer: !process.env.CI,
  },
})
