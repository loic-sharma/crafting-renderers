import { defineConfig } from '@playwright/test';
import astroConfig from './astro.config.mjs';
import { SOFTWARE_WEBGPU_FLAGS } from './scripts/browser-flags.mjs';

const SITE_URL = `http://localhost:4321${astroConfig.base}/`;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  use: {
    baseURL: SITE_URL,
    launchOptions: { args: SOFTWARE_WEBGPU_FLAGS },
  },
  // The renderer tests import source modules, which only the dev server serves.
  webServer: { command: 'npm run dev', url: SITE_URL, reuseExistingServer: true },
});
