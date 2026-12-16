import { syncSince } from '@tloncorp/shared';
import { queryClient } from '@tloncorp/shared';
import Constants from 'expo-constants';
import { registerDevMenuItems } from 'expo-dev-menu';
import { Alert, DevSettings } from 'react-native';
import * as DeviceInfo from 'react-native-device-info';

import { getDbPath, purgeDb } from './nativeDb';
import { discoverContactsAndNotify } from './notifications';

const metroBundlerURL = Constants.expoConfig?.hostUri;

type ExpoDevMenuItem = Parameters<typeof registerDevMenuItems>[0][0];

const simulatorOnlyMenuItems: ExpoDevMenuItem[] = [
  {
    name: 'Drizzle studio',
    callback: async () => {
      const path = (await getDbPath()) ?? '';
      sendBundlerRequest('open-sqlite', { path });
    },
  },
  {
    name: 'Dump SQLite',
    callback: async () => {
      const outputPath = process.env.SQLITE_DUMP_PATH ?? 'dump.sqlite3';
      const databaseSourcePath = (await getDbPath()) ?? '';

      sendBundlerRequest('dump-sqlite', { databaseSourcePath, outputPath });
    },
  },
  {
    name: 'Background sync',
    callback: async () => {
      await syncSince();
    },
  },
  {
    name: 'Background sync (since 24 hours ago)',
    callback: async () => {
      await syncSince({
        since: Date.now() - 24 * 60 * 60 * 1000,
      });
    },
  },
  {
    name: 'Restore SQLite',
    callback: async () => {
      const sourcePath = process.env.SQLITE_RESTORE_PATH ?? 'restore.sqlite3';
      const localDatabasePath = await getDbPath();
      if (localDatabasePath == null) {
        Alert.alert('Could not find database path');
        return;
      }

      const overwriteDatabase = async () => {
        await sendBundlerRequest('restore-sqlite', {
          sourcePath,
          targetPath: localDatabasePath,
        });
      };

      Alert.alert(
        'Overwrite local database?',
        `This will overwrite your local database with the file on the Metro host at ${sourcePath}.`,
        [
          {
            text: 'Overwrite and restart app',
            onPress: async () => {
              await overwriteDatabase();
              DevSettings.reload('Restoring SQLite database');
            },
          },
          {
            text: 'Overwrite and reset queries (faster, may cause issues)',
            onPress: async () => {
              await overwriteDatabase();
              queryClient.resetQueries();
            },
          },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    },
  },
];

function getDevMenuItems(isEmulator: boolean): ExpoDevMenuItem[] {
  return [
    {
      name: 'Delete local database',
      callback: () => purgeDb(),
    },
    {
      name: 'Run contact discovery',
      callback: async () => {
        const { newMatchCount } = await discoverContactsAndNotify({
          context: { source: 'devMenu' },
        });
        Alert.alert(
          'Contact discovery complete',
          `${newMatchCount} new match${newMatchCount === 1 ? '' : 'es'}.`
        );
      },
    },
    ...(['sse', 'websocket'] as const).map((transport) => ({
      name: `Write confirmation eval (${transport})`,
      callback: async () => {
        const { startWriteConfirmationEval } =
          await import('./writeConfirmationEval.native');
        startWriteConfirmationEval(transport);
      },
    })),
    ...(isEmulator ? simulatorOnlyMenuItems : []),
  ];
}

async function sendBundlerRequest(
  path: string,
  params: Record<string, string>
) {
  if (!metroBundlerURL) {
    console.warn('no metroBundlerURL');
    return;
  }

  const formattedUrl = `http://${metroBundlerURL}/`;

  const url =
    formattedUrl + path + '?' + new URLSearchParams(params).toString();
  console.log('sending request to metro bundler:', url);
  try {
    await fetch(url);
  } catch (e) {
    console.log(e);
  }
}

// expo-dev-menu's native module is only linked into development builds. In
// release builds registerDevMenuItems rejects with "Cannot read property
// 'addDevMenuCallbacks' of null" on every launch (Sentry REACT-NATIVE-3), so
// never touch it outside __DEV__.
if (__DEV__) {
  DeviceInfo.isEmulator().then((isEmulator) =>
    registerDevMenuItems(getDevMenuItems(isEmulator))
  );
}
