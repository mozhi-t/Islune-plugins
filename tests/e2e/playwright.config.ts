import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

mkdirSync(fileURLToPath(new URL('../../.test-runtime/', import.meta.url)), { recursive: true });

export default defineConfig({
  testDir: './browser',
  outputDir: '../../.test-runtime/results',
  forbidOnly: Boolean(process.env.CI),
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost',
    viewport: { width: 1440, height: 1000 },
    trace: 'retain-on-failure',
  },
});
