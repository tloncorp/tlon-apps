// ref: https://github.com/Bram-dc/vite-plugin-react-native-web
import type { EmojiMartData } from '@emoji-mart/data';
import type { Plugin as ESBuildPlugin } from 'esbuild';
// @ts-expect-error - flow-remove-types is not typed
import flowRemoveTypes from 'flow-remove-types';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import { createRequire } from 'node:module';
import path from 'path';
import { fileURLToPath } from 'url';
import { transformWithEsbuild } from 'vite';
import type { Plugin as VitePlugin } from 'vite';

// import type { ViteReactNativeWebOptions } from '../types'

const development = process.env.NODE_ENV === 'development';

// Reactions and the unfiltered picker need only the default glyph for each id.
const { emojis } = createRequire(import.meta.url)(
  '@emoji-mart/data'
) as EmojiMartData;
const glyphs = Object.fromEntries(
  Object.entries(emojis).map(([id, emoji]) => [id, emoji.skins[0].native])
);
const emojiSearchTerms = Object.fromEntries(
  Object.entries(emojis).map(([id, { name, keywords }]) => [
    id,
    { name, keywords },
  ])
);

const extensions = [
  '.web.mjs',
  '.mjs',
  '.web.js',
  '.js',

  '.web.mts',
  '.mts',
  '.web.ts',
  '.ts',

  '.web.jsx',
  '.jsx',

  '.web.tsx',
  '.tsx',

  '.json',
];

const loader = {
  '.js': 'jsx',
} as const;

const filter = /\.(js|flow)$/;
const nativeFilter = /\.native\.(js|jsx|ts|tsx)$/;

const esbuildPlugin = (): ESBuildPlugin => ({
  name: 'react-native-web',
  setup: (build) => {
    build.onLoad({ filter }, async ({ path }) => {
      const src = await fs.readFile(path, 'utf-8');
      return {
        contents: flowRemoveTypes(src).toString(),
        loader: loader['.js'],
      };
    });
  },
});

const contactCache = fileURLToPath(
  new URL('../../packages/shared/src/store/cachedData', import.meta.url)
);

const reactNativeWeb = ({ desktop = false } = {}): VitePlugin => ({
  enforce: 'pre',
  name: 'react-native-web',

  config: () => ({
    define: {
      // this is necessary for sqlocal and @tamagui/animations-moti to work
      global: 'globalThis',
      __DEV__: JSON.stringify(development),
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV),
    },
    resolve: {
      extensions,
      alias: [
        { find: 'react-native', replacement: 'react-native-web' },
        {
          find: '@react-native-firebase/crashlytics',
          replacement: fileURLToPath(
            new URL(
              './src/mocks/react-native-firebase-crashlytics.js',
              import.meta.url
            )
          ),
        },
        {
          find: 'react-native-webview',
          replacement: '@10play/react-native-web-webview',
        },
        {
          find: 'react-native/Libraries/Utilities/codegenNativeComponent',
          replacement: '@10play/react-native-web-webview/shim',
        },
        {
          find: 'react-native-gesture-handler/ReanimatedSwipeable',
          replacement: fileURLToPath(
            new URL(
              './src/mocks/react-native-gesture-handler.js',
              import.meta.url
            )
          ),
        },
      ],
    },
    optimizeDeps: {
      esbuildOptions: {
        plugins: [esbuildPlugin()],
        resolveExtensions: extensions,
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'react-native-web': ['react-native-web'],
            'react-native-reanimated': ['react-native-reanimated'],
            'react-native-gesture-handler': ['react-native-gesture-handler'],
            'react-native-screens': ['react-native-screens'],
            'react-native-safe-area-context': [
              'react-native-safe-area-context',
            ],
            '@react-navigation/native': ['@react-navigation/native'],
            '@react-navigation/drawer': ['@react-navigation/drawer'],
          },
        },
      },
    },
  }),

  // Ensure .web.* index files are preferred for directory imports.
  // Vite's resolve.extensions works for file imports but not for
  // directory/index resolution inside node_modules, which causes
  // issues with packages like expo-modules-core that have both
  // index.ts (noop) and index.web.ts (web polyfill) files.
  resolveId: {
    order: 'pre' as const,
    handler(source, importer) {
      if (!importer) return null;

      // Only handle relative imports
      if (!source.startsWith('.')) {
        return null;
      }

      const dir = path.dirname(importer);
      const resolved = path.resolve(dir, source);

      // Desktop persists SQLite. The browser snapshot shares one origin
      // across all desktop accounts and would import the last ship's contacts.
      if (desktop && resolved === contactCache) return `${resolved}.ts`;

      // Check if the resolved path is a directory with web-specific index files
      const webExtensions = ['.web.tsx', '.web.ts', '.web.jsx', '.web.js'];
      for (const ext of webExtensions) {
        const webIndex = path.join(resolved, `index${ext}`);
        if (existsSync(webIndex)) {
          return { id: webIndex, moduleSideEffects: true };
        }
      }

      return null;
    },
  },

  async transform(code, id) {
    // Vite sends global defines to every dev client. Inline these only in
    // the modules that use them so opening the picker loads the vocabulary.
    if (id.endsWith('.web.ts') && code.includes('__TLON_EMOJI_')) {
      return transformWithEsbuild(code, id, {
        define: {
          __TLON_EMOJI_GLYPHS__: JSON.stringify(glyphs),
          __TLON_EMOJI_TERMS__: JSON.stringify(emojiSearchTerms),
        },
      });
    }

    // Returning the code string would tell Rollup the module was transformed without a map and drop its mapping.
    if (!filter.test(id)) return null;

    if (nativeFilter.test(id)) {
      return null;
    }

    if (code.includes('@flow')) code = flowRemoveTypes(code).toString();

    const transformed = await transformWithEsbuild(code, id, {
      loader: loader['.js'],
      tsconfigRaw: {
        compilerOptions: {
          jsx: 'react-jsx',
        },
      },
    });

    return {
      code: transformed.code,
      map: transformed.map ?? null,
    };
  },
});

export default reactNativeWeb;
