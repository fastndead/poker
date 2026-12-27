const { defineConfig } = require('@playwright/test')
const path = require('node:path')

module.exports = defineConfig({
  testDir: '.',
  testMatch: 'room-settings.browser.cjs',
  outputDir: path.resolve(__dirname, '../test-results'),
  workers: 1,
  retries: 0,
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    cwd: path.resolve(__dirname, '..'),
    command: 'node build/server/index.js',
    env: { NODE_ENV: 'production', PORT: '3100' },
    url: 'http://127.0.0.1:3100',
    reuseExistingServer: false,
  },
})
