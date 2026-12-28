/// <reference types="vitest" />
import { sentryVitePlugin } from '@sentry/vite-plugin';
import { tamaguiPlugin } from '@tamagui/vite-plugin';
import { urbitPlugin } from '@urbit/vite-plugin-urbit';
import basicSsl from '@vitejs/plugin-basic-ssl';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import dns from 'node:dns';
import analyze from 'rollup-plugin-analyzer';
import { visualizer } from 'rollup-plugin-visualizer';
import { fileURLToPath } from 'url';
import {
  BuildOptions,
  ConfigEnv,
  Plugin,
  PluginOption,
  ProxyOptions,
  defineConfig,
  loadEnv,
} from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import svgr from 'vite-plugin-svgr';

import expo52PatchPlugin from './expo52PatchPlugin';
import packageJson from './package.json';
import reactNativeWeb from './reactNativeWebPlugin';
import manifest from './src/manifest';

dns.setDefaultResultOrder('verbatim');

// https://vitejs.dev/config/
export default async ({ command, mode }: ConfigEnv) => {
  process.env.VITE_STORAGE_VERSION =
    mode === 'dev' ? Date.now().toString() : packageJson.version;

  Object.assign(process.env, loadEnv(mode, process.cwd()));
  const SHIP_URL =
    process.env.SHIP_URL ||
    process.env.VITE_SHIP_URL ||
    'http://localhost:8080';
  console.log(SHIP_URL);
  const SHIP_URL2 =
    process.env.SHIP_URL2 ||
    process.env.VITE_SHIP_URL2 ||
    'http://localhost:8080';
  console.log(SHIP_URL2);
  // Proxy to a literal loopback address, not `localhost`: Node resolves
  // `localhost` to both ::1 and 127.0.0.1 and races them with a 250ms
  // per-address connect timer, which can fire while the dev server's event
  // loop is busy transforming modules (seen as `AggregateError [ETIMEDOUT]`).
  const shipUrl = mode === 'dev2' ? SHIP_URL2 : SHIP_URL;
  const shipOrigin = new URL(shipUrl);
  const targetShipUrl = shipUrl.replace(
    /^(https?:\/\/)localhost(?=[:/]|$)/,
    '$1127.0.0.1'
  );

  // translate localhost hostname into corresponding (sub)domain of shipUrl
  const upstreamForLocalHost = (host: string | undefined) => {
    const hostname = host?.toLowerCase().replace(/:\d+$/, '');

    if (!hostname) {
      return null;
    }

    if (hostname === 'localhost') {
      return shipOrigin;
    }

    const localSuffix = '.localhost';
    if (!hostname.endsWith(localSuffix)) {
      return null;
    }

    const desk = hostname.slice(0, -localSuffix.length);
    if (!desk || desk.includes('.')) {
      return null;
    }

    const upstream = new URL(shipOrigin);
    upstream.hostname = `${desk}.${shipOrigin.hostname}`;
    return upstream;
  };

  // translate root and desk hostnames back into localhost hosts
  const localHostForUpstream = (upstream: URL) => {
    if (
      upstream.protocol !== shipOrigin.protocol ||
      upstream.port !== shipOrigin.port
    ) {
      return null;
    }

    if (upstream.hostname === shipOrigin.hostname) {
      return 'localhost';
    }

    const shipSuffix = `.${shipOrigin.hostname}`;
    if (!upstream.hostname.endsWith(shipSuffix)) {
      return null;
    }

    const desk = upstream.hostname.slice(0, -shipSuffix.length);
    if (!desk || desk.includes('.')) {
      return null;
    }

    return `${desk}.localhost`;
  };

  // ask eyre for /apps/groups/ canonical location.
  // old eyres will attempt to serve, new eyre will redirect to a subdomain
  const discoverHostname = async () => {
    const appUrl = new URL('/apps/groups/', shipOrigin);
    let response: Response;

    try {
      response = await fetch(appUrl, {
        redirect: 'manual',
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      console.error(
        `failed to discover hostname from ${appUrl.href}: ${error instanceof Error ? error.message : String(error)}`
      );
      return 'localhost'; // fail safe
    }

    // non-redirect means root is canonical
    const location = response.headers.get('location');
    await response.body?.cancel();
    if (!location) {
      return 'localhost';
    }

    // attempt to parse canonical domain from redirect target
    const appHostname = localHostForUpstream(new URL(location, shipOrigin));
    if (!appHostname) {
      console.error(
        `cannot derive local host for ${location} under ${shipOrigin.origin}`
      );
      return 'localhost'; // fail safe
    }

    return appHostname;
  };

  // Builds, tests, mock mode, and Electron should not acquire a network
  // dependency merely from loading the Vite configuration.
  const shouldDiscoverHostname =
    command === 'serve' &&
    !['mock', 'staging', 'electron', 'test'].includes(mode);

  const devHostname = shouldDiscoverHostname
    ? await discoverHostname()
    : 'groups.localhost';

  if (shouldDiscoverHostname) {
    console.log(`Serving groups development files on ${devHostname}`);
  }

  const translateLocalUrl = (value: string) => {
    try {
      const translated = new URL(value);
      const upstream = upstreamForLocalHost(translated.host);

      if (!upstream) {
        return null;
      }

      translated.protocol = upstream.protocol;
      translated.hostname = upstream.hostname;
      translated.port = upstream.port;
      return translated;
    } catch {
      return null;
    }
  };

  type ProxyServer = Parameters<NonNullable<ProxyOptions['configure']>>[0];

  const configureEyreProxy = (proxy: ProxyServer) => {
    // rewrite host, origin, referer and sec-fetch-site headers
    // to reflect the ship's hostname
    proxy.on('proxyReq', (proxyReq, req) => {
      // restore empty path segments first, now that we're past node-http-proxy
      proxyReq.path = proxyReq.path.replaceAll('/@@@/', '//');

      const upstream = upstreamForLocalHost(req.headers.host);

      if (!upstream) {
        return;
      }

      proxyReq.setHeader('host', upstream.host);

      const origin = req.headers.origin;
      const translatedOrigin =
        typeof origin === 'string' ? translateLocalUrl(origin) : null;

      if (translatedOrigin) {
        proxyReq.setHeader('origin', translatedOrigin.origin);
      }

      const referer = req.headers.referer;
      const translatedReferer =
        typeof referer === 'string' ? translateLocalUrl(referer) : null;

      if (translatedReferer) {
        proxyReq.setHeader('referer', translatedReferer.href);
      }

      // foo.localhost <-> bar.localhost is considered cross-site,
      // but the real-world foo.examp.le <-> bar.examp.le is usually same-site.
      // recalculate the sec-fetch-site header to accurately simulate non-
      // dev server behavior.
      // if no origin was provided, use referer for this instead.
      const provenance =
        typeof origin === 'string' ? translatedOrigin : translatedReferer;

      const fetchSite = req.headers['sec-fetch-site'];

      if (fetchSite === 'same-origin') {
        // one-to-one hostname translation always preserves same-origin
        proxyReq.setHeader('sec-fetch-site', 'same-origin');
      } else if (provenance && typeof fetchSite === 'string') {
        // different localhost origins become different origins under ship site
        proxyReq.setHeader(
          'sec-fetch-site',
          provenance.origin === upstream.origin ? 'same-origin' : 'same-site'
        );
      }
    });

    // rewrite location headers
    // to reflect the local dev server hostname
    proxy.on('proxyRes', (proxyRes, req) => {
      const location = proxyRes.headers.location;

      // relative redirects already return through vite
      if (typeof location !== 'string' || !/^(?:https?:)?\/\//.test(location)) {
        return;
      }

      const upstream = new URL(location, shipOrigin);
      const localHostname = localHostForUpstream(upstream);

      if (!localHostname) {
        return;
      }

      const localPort = req.headers.host?.match(/:(\d+)$/)?.[1];
      const localAuthority = localHostname + (localPort ? `:${localPort}` : '');

      proxyRes.headers.location =
        `//${localAuthority}` +
        `${upstream.pathname}${upstream.search}${upstream.hash}`;
    });
  };

  const eyreProxy = {
    target: targetShipUrl,
    changeOrigin: true,
    secure: false,
    rewrite: (path: string) => path.replaceAll('//', '/@@@/'), // protect from node-http-proxy
    configure: configureEyreProxy,
  } satisfies ProxyOptions;
  const shouldUploadSourcemaps =
    process.env.CI === 'true' && Boolean(process.env.SENTRY_AUTH_TOKEN);

  // why-did-you-render's jsx runtime wraps every createElement call and pulls
  // the library into the bundle, so only opt in when WDYR is actually enabled
  // (see src/wdyr.ts) rather than in every production build
  const wdyrJsxImportSource =
    process.env.VITE_ENABLE_WDYR === 'true'
      ? '@welldone-software/why-did-you-render'
      : undefined;

  // eslint-disable-next-line
  const base = (mode: string) => {
    console.log('mode', mode);

    if (mode === 'mock' || mode === 'staging') {
      return '';
    }

    if (mode === 'electron') {
      return './';
    }

    return '/apps/groups/';
  };

  // eslint-disable-next-line
  const basePath = base(mode);
  const plugins = (mode: string): PluginOption[] => {
    if (mode === 'mock' || mode === 'staging') {
      return [
        basicSsl() as Plugin,
        react({
          babel: {
            plugins: ['babel-plugin-react-compiler'],
          },
          jsxImportSource: wdyrJsxImportSource,
        }) as PluginOption[],
      ];
    }

    if (mode === 'electron') {
      return [
        exportingRawText(/\.sql$/),
        expo52PatchPlugin(), // Fix Expo 52 static name assignments
        react({
          babel: {
            plugins: [
              'babel-plugin-react-compiler',
              '@babel/plugin-proposal-export-namespace-from',
              'react-native-worklets/plugin',
            ],
          },
          jsxImportSource: wdyrJsxImportSource,
        }) as PluginOption[],
        svgr({
          include: '**/*.svg',
        }) as Plugin,
        reactNativeWeb(),
        tamaguiPlugin({
          config: './tamagui.config.ts',
          platform: 'web',
        }) as Plugin,
      ];
    }

    return [
      process.env.SSL === 'true' ? (basicSsl() as PluginOption) : null,
      exportingRawText(/\.sql$/),
      {
        name: 'tentap-editor-html',
        enforce: 'pre',
        // TenTap generates a String.raw wrapper next to each editor's HTML.
        // Transpiling it embeds both the raw and cooked strings. Vite can
        // import the same HTML directly, once per editor.
        load(id) {
          if (
            /(?:packages\/editor\/dist|tentap-editor\/lib\/module\/simpleWebEditor\/build)\/editorHtml\.[jt]s$/.test(
              id
            )
          ) {
            return "export { default as editorHtml } from './index.html?raw';";
          }
        },
      },
      expo52PatchPlugin(), // Fix Expo 52 static name assignments
      urbitPlugin({
        base: 'groups',
        ...eyreProxy,
      }) as PluginOption[],
      {
        name: 'preload-app',
        apply: 'build',
        // Queue these downloads after the parser-blocking Urbit scripts.
        // main.tsx evaluates the store and screens in separate stages.
        transformIndexHtml(html, { bundle, chunk }) {
          if (!bundle || !chunk) return;
          const files = chunk.dynamicImports
            .map((file) => bundle[file])
            .flatMap((module) =>
              module?.type === 'chunk' &&
              (module.name === 'bootstrap' || module.name === 'app')
                ? [
                    module.fileName,
                    ...module.imports,
                    ...(module.viteMetadata?.importedCss ?? []),
                  ]
                : []
            );
          return [...new Set(files)]
            .filter((file) => !html.includes(basePath + file))
            .map((file) => ({
              tag: 'link',
              injectTo: 'head' as const,
              attrs: {
                rel: file.endsWith('.css') ? 'stylesheet' : 'modulepreload',
                href: basePath + file,
                crossorigin: true,
              },
            }));
        },
      },
      react({
        babel: {
          // adding these per instructions here:
          // https://docs.swmansion.com/react-native-reanimated/docs/guides/web-support/
          plugins: [
            'babel-plugin-react-compiler',
            '@babel/plugin-proposal-export-namespace-from',
            'react-native-worklets/plugin',
          ],
        },
        jsxImportSource: wdyrJsxImportSource,
      }) as PluginOption[],
      svgr({
        include: '**/*.svg',
      }) as Plugin,
      reactNativeWeb(),
      tamaguiPlugin({
        config: './tamagui.config.ts',
        platform: 'web',
      }) as Plugin,
      VitePWA({
        base: '/apps/groups/',
        manifest,
        injectRegister: 'inline',
        registerType: 'prompt',
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw-1.ts',
        useCredentials: true,
        devOptions: {
          enabled: mode === 'sw',
          type: 'module',
        },
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
          // MSW's public dev worker is copied verbatim and never ships in Clay.
          globIgnores: ['**/mockServiceWorker.js'],
          maximumFileSizeToCacheInBytes: 100000000,
          plugins: [reactNativeWeb()],
        },
      }),
      // Sentry source map upload - only enabled in CI
      sentryVitePlugin({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_WEB_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        disable: !shouldUploadSourcemaps,
        release: process.env.VITE_GIT_HASH
          ? { name: process.env.VITE_GIT_HASH }
          : undefined,
        sourcemaps: {
          filesToDeleteAfterUpload: ['**/*.map'],
        },
      }),
    ];
  };

  // Vere skips files whose names are not valid @ta when importing the
  // web build into Clay. Let Rollup name chunks and assets before it writes
  // references to them, including CSS, dynamic imports and the DB worker.
  const shipAssetNames = {
    hashCharacters: 'base36' as const,
    sanitizeFileName: (name: string) =>
      name.toLowerCase().replace(/[^a-z0-9_.~/-]/g, '_'),
  };

  const rollupOptions = {
    external:
      mode === 'mock' || mode === 'staging' || mode === 'electron'
        ? ['react-native-device-info']
        : ['@urbit/sigil-js/dist/core', 'react-native-device-info'],
    output: {
      ...shipAssetNames,
      manualChunks: {
        // The server branch of Expo's UUID helper uses direct eval, which
        // prevents esbuild from minifying names throughout its entire chunk.
        'expo-uuid': [
          fileURLToPath(
            new URL(
              '../../node_modules/expo-modules-core/build/uuid/index.web.js',
              import.meta.url
            )
          ),
        ],
        lodash: ['lodash'],
        'lodash/fp': ['lodash/fp'],
        'urbit/api': ['@urbit/api'],
        'urbit/sigil-js': ['@urbit/sigil-js'],
        'any-ascii': ['any-ascii'],
        'tiptap/core': ['@tiptap/core'],
        'tiptap/extension-placeholder': ['@tiptap/extension-placeholder'],
        'tiptap/extension-link': ['@tiptap/extension-link'],
        'aws-sdk': ['@tloncorp/api/client/s3'],
        'urbit-ob': ['urbit-ob'],
      },
    },
  };

  const port =
    process.env.E2E_PORT_3001 === 'true'
      ? 3001
      : process.env.VITE_PORT
        ? parseInt(process.env.VITE_PORT)
        : 3000;
  const urbitProxy: Record<string, ProxyOptions> = {
    '^/~/': {
      ...eyreProxy,
    },
    '/apps/groups/~/metagrab/': {
      ...eyreProxy,
      configure: (proxy) => {
        configureEyreProxy(proxy);

        proxy.on('proxyReq', (proxyReq) => {
          // Log the path for debugging
          console.log('Proxying request to:', proxyReq.path);
        });
        proxy.on('proxyRes', (proxyRes, req) => {
          console.log(
            'Proxy response for:',
            req.url,
            'Status:',
            proxyRes.statusCode
          );
        });
        proxy.on('error', (err, req) => {
          console.error('Proxy error:', err, 'for request:', req.url);
        });
      },
    },

    '^/apps/groups/desk.js': {
      ...eyreProxy,
    },

    // serve dev files only on the discovered hostname,
    // eyre will redirect matching paths on other hosts to it
    '^/apps/groups(?:/|$)': {
      ...eyreProxy,

      bypass: (req) => {
        const host = req.headers.host?.toLowerCase();
        const hostname = host?.replace(/:\d+$/, '');

        if (hostname === devHostname) {
          // resumes vite's normal local file handling
          return req.url;
        }

        // proxy to eyre
        return undefined;
      },
    },

    '^((?!/apps/groups/).)*$': {
      ...eyreProxy,
    },
  };

  return defineConfig({
    // @tamagui/vite-plugin overrides envPrefix to ["TAMAGUI_"], blocking VITE_* env vars.
    // Explicitly set both prefixes so VITE_* vars remain available in import.meta.env.
    envPrefix: ['VITE_', 'TAMAGUI_'],
    // expo 56's runtime (expo/src/async-require/setupHMR) reads process.env.EXPO_OS
    // to resolve the platform. Metro inlines it via babel-preset-expo; the vite web
    // build must define it explicitly or expo throws "Missing required parameter
    // `platform`" at boot.
    define: {
      'process.env.EXPO_OS': JSON.stringify('web'),
      // Explicit local-build opt-in. Empty in ordinary production builds.
      'process.env.TLON_BROWSER_VIEWER_DEV_ORIGIN': JSON.stringify(
        process.env.TLON_BROWSER_VIEWER_DEV_ORIGIN ??
          process.env.VITE_BROWSER_VIEWER_DEV_ORIGIN ??
          ''
      ),
      // Nothing else reaches the browser through process.env -- envPrefix only
      // exposes VITE_* via import.meta.env -- so without this the storage
      // broker override is inert on web and uploads silently go to production
      // while the host pushes read grants somewhere else.
      //
      // Both spellings, for the same reason SHIP_URL takes both above: only
      // VITE_* names survive loadEnv into an .env file, while the shell can
      // set the bare name.
      'process.env.TLON_MEMEX_URL': JSON.stringify(
        process.env.TLON_MEMEX_URL ?? process.env.VITE_TLON_MEMEX_URL ?? ''
      ),
    },
    base: basePath,
    server: {
      host: 'localhost',
      port,
      //NOTE  the proxy used by vite is written poorly, and ends up removing
      //      empty path segments from urls: http-party/node-http-proxy#1420.
      //      as a workaround for this, we rewrite the path going into the
      //      proxy to "hide" the empty path segments, and then rewrite the
      //      path coming "out" of the proxy to obtain the original path.
      proxy: urbitProxy,
    },
    preview: {
      proxy: urbitProxy,
    },
    build:
      mode !== 'profile'
        ? {
            // Generate sourcemaps only when CI can upload them to Sentry.
            sourcemap: shouldUploadSourcemaps ? 'hidden' : false,
            rollupOptions,
            target: 'esnext',
          }
        : ({
            rollupOptions: {
              ...rollupOptions,
              plugins: [
                analyze({
                  limit: 20,
                }),
                visualizer(),
              ],
            },
          } as BuildOptions),
    worker: {
      format: 'es',
      rollupOptions: {
        output: {
          ...shipAssetNames,
        },
      },
    },
    plugins: plugins(mode),
    resolve: {
      conditions: ['tlon-source'],
      dedupe: ['@tanstack/react-query'],
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        // The root pnpm override pins the version; this keeps Vite from resolving
        // a stale nested copy before the patched top-level package.
        'react-native-reanimated': fileURLToPath(
          new URL('../../node_modules/react-native-reanimated', import.meta.url)
        ),
        '@react-navigation/elements': fileURLToPath(
          new URL(
            '../../node_modules/@react-navigation/elements',
            import.meta.url
          )
        ),
        ...(mode === 'electron'
          ? {
              'virtual:pwa-register/react': fileURLToPath(
                new URL('./src/logic/useAppUpdatesStub.ts', import.meta.url)
              ),
              '@react-native-firebase/crashlytics': fileURLToPath(
                new URL('./src/crashlytics-stub.ts', import.meta.url)
              ),
              'expo-notifications': fileURLToPath(
                new URL('./src/notifications-stub.ts', import.meta.url)
              ),
            }
          : {}),
      },
    },
    optimizeDeps: {
      exclude: [
        'sqlocal',
        ...(mode === 'electron' ? ['virtual:pwa-register/react'] : []),
      ],
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './test/setup.ts',
      deps: {},
      include: ['**/*.test.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
      server: {
        deps: {
          inline: ['react-tweet'],
        },
      },
    },
  });
};

/** Transforms matching files into ES modules that export the file's content as a string */
function exportingRawText(matchId: RegExp): Plugin {
  return {
    name: 'inline sql',
    enforce: 'pre',
    transform(_code, id) {
      if (matchId.test(id)) {
        const sql = fs.readFileSync(id, 'utf-8');
        return `export default ${JSON.stringify(sql)}`;
      }
    },
  };
}
