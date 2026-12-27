import { defineConfig } from '@playwright/test';
import { SOFTWARE_WEBGPU_FLAGS } from './scripts/browser-flags.mjs';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:4321',
    launchOptions: { args: SOFTWARE_WEBGPU_FLAGS },
  },
  // The renderer tests import source modules, which only the dev server serves.
  webServer: { command: 'npm run dev', url: 'http://localhost:4321', reuseExistingServer: true },
});
