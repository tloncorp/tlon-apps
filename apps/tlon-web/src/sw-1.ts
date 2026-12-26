/* eslint-env serviceworker, browser */

/* global workbox */

/* eslint no-underscore-dangle: off */
import {
  PrecacheController,
  addPlugins,
  cleanupOutdatedCaches,
  precacheAndRoute,
} from 'workbox-precaching';

import { isCacheablePrecacheResponse } from './swWasmGuard';

declare let self: ServiceWorkerGlobalScope;

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

addPlugins([
  {
    cacheWillUpdate: async ({ request, response }) =>
      (await isCacheablePrecacheResponse(request, response)) ? response : null,
  },
]);
cleanupOutdatedCaches();

const manifest = self.__WB_MANIFEST;
const isSplashImage = (entry: (typeof manifest)[number]) =>
  /^(app-screens|plant-light|(bot|garden-party-invite|sourdough-starter|tlon-ids)(-dark)?)\.png$/.test(
    typeof entry === 'string' ? entry : entry.url
  );
precacheAndRoute(manifest.filter((entry) => !isSplashImage(entry)));

// Keep Workbox's revision keys and upgrade cleanup for SplashSequence artwork
// without downloading both themes for every user during installation.
const splash = new PrecacheController({
  cacheName: `tlon-splash-${self.registration.scope}`,
});
splash.addToCacheList(manifest.filter(isSplashImage));
self.addEventListener('activate', splash.activate);
self.addEventListener('fetch', (event) => {
  const key = splash.getURLsToCacheKeys().get(event.request.url);
  if (key && event.request.method === 'GET') {
    event.respondWith(loadSplashImage(event, key));
  }
});

async function loadSplashImage(event: FetchEvent, key: string) {
  const cache = await caches.open(splash.strategy.cacheName);
  const cached = await cache.match(key);
  if (cached) return cached;

  const response = await fetch(event.request, { cache: 'reload' });
  // A missing glob path can return the HTML shell with a 200.
  if (
    response.status === 200 &&
    response.headers.get('content-type')?.startsWith('image/')
  ) {
    event.waitUntil(
      cache.put(key, response.clone()).catch((error) => {
        console.warn('Could not cache splash image', error);
      })
    );
  }
  return response;
}
