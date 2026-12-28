// sort-imports-ignore
// MUST be the first import. Sets up globalThis.expo before any expo modules
// load. ES module execution order follows the dependency graph depth-first,
// so this import has to be first in the source to guarantee its side effect
// runs before any transitive expo-modules-core consumer.
// See expo-polyfill.ts for details on why this is needed.
import './expo-polyfill';
import './sentry-init';

// if (import.meta.env.VITE_ENABLE_WDYR) {
//   import.meta.glob('./wdyr.ts', { eager: true });
// }

/* eslint-disable */
// At some point recently, we started getting a "regeneratorRuntime is not defined" error
// when running the app in development mode. This is a workaround for that issue.
// This is a temporary fix until we can figure out why this is happening.
// This was most likely caused by a recent dependency change.
import regeneratorRuntime from '@babel/runtime/regenerator';
import { isTauri } from '@tauri-apps/api/core';
import { connectWebDb } from '@tloncorp/app/lib/webDbConnection';
import { createRoot } from 'react-dom/client';

import './styles/index.css';

window.regeneratorRuntime = regeneratorRuntime;

async function start() {
  // Start the SQLite download before evaluating the store and screens.
  const connection =
    !isTauri() && typeof Worker !== 'undefined'
      ? connectWebDb(true)
      : undefined;
  const { setupDb } = await import('./bootstrap');
  const [, { default: App }] = await Promise.all([
    setupDb(connection),
    import('./app'),
  ]);

  const IS_MOCK =
    import.meta.env.MODE === 'mock' || import.meta.env.MODE === 'staging';

  if (IS_MOCK) {
    window.ship = 'finned-palmer';
    window.our = '~finned-palmer';
  }

  if (!isTauri()) window.our = `~${window.ship}`;

  const container = document.getElementById('app') as HTMLElement;
  // Strict mode breaks react-navigation on web.
  createRoot(container).render(<App />);
}

void start();
