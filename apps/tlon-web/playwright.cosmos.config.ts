import { defineConfig } from '@playwright/test';

import { hostname, port } from './cosmos.config.json';

const baseURL = `http://${hostname}:${port}`;

// The ship-backed web app opens bot settings on an external site. Exercise
// the shared screen in Cosmos without a hosting account or a test-only route.
export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.cosmos.ts',
  use: { baseURL },
  webServer: {
    command: 'pnpm run cosmos',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
