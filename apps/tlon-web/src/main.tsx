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
import { captureException } from '@sentry/react';
import { connectWebDb } from '@tloncorp/app/lib/webDbConnection';
import { createRoot } from 'react-dom/client';

import { isElectron } from './electron-bridge';
import './styles/index.css';

window.regeneratorRuntime = regeneratorRuntime;

// Strict mode breaks react-navigation on web.
const root = createRoot(document.getElementById('app')!);

async function start() {
  // Start the SQLite download before evaluating the store and screens.
  const connection =
    !isElectron() && typeof Worker !== 'undefined'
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

  window.our = `~${window.ship}`;

  root.render(<App />);
}

void start().catch((error) => {
  // The app's error boundary hasn't mounted yet. Reload the document on
  // request so the browser can fetch a previously rejected module again.
  captureException(error);
  root.render(
    <main className="startup-error">
      <h1 role="alert">Couldn’t start Tlon</h1>
      <button type="button" onClick={() => window.location.reload()}>
        Try again
      </button>
    </main>
  );
});
