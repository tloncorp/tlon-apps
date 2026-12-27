// Installs Sentry and the composite logger before anything else evaluates, so
// a failure while loading ./src/App — or while the database gate runs — has
// somewhere to report. Must stay the first import in this file.
import './src/telemetryBootstrap';

import AsyncStorage from '@react-native-async-storage/async-storage';
// Enables native portals (react-native-teleport) so tamagui portals teleport the
// native views while keeping the React tree in place, preserving context. This
// import-time side effect configures the backend before any PortalProvider renders.
import '@tamagui/native/setup-teleport';
// Tamagui's LinearGradient draws nothing on native until expo-linear-gradient
// is registered with it.
import '@tamagui/native/setup-expo-linear-gradient';
import PlatformState from '@tloncorp/app';
import { RootErrorBoundary } from '@tloncorp/app/RootErrorBoundary';
import { ENABLED_LOGGERS } from '@tloncorp/app/constants';
// Setup custom dev menu items
import '@tloncorp/app/lib/devMenuItems';
import { initializeNotifications } from '@tloncorp/app/lib/notifications';
import { createShipFetch } from '@tloncorp/app/lib/shipFetch';
import { shipProfiles } from '@tloncorp/app/lib/shipProfiles';
import { setStorage } from '@tloncorp/app/ui';
import { addCustomEnabledLoggers, useDebugStore } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
// Runs createTamagui() before the UI barrel reads design tokens at import time.
import '@tloncorp/ui/config';
import { registerRootComponent } from 'expo';
import 'expo-dev-client';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef } from 'react';
import {
  AppState,
  Button,
  Platform,
  PlatformColor as platformColor,
  Text,
  TurboModuleRegistry,
  View,
} from 'react-native';
import 'react-native-get-random-values';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { featureFlags as screensFeatureFlags } from 'react-native-screens';
import {
  ReanimatedLogLevel,
  configureReanimatedLogger,
} from 'react-native-reanimated';

import App from './src/App';
import { useDbReady } from './src/hooks/useDbReady';
import { initializeBackgroundSync } from './src/lib/backgroundSync';
import { shouldSuppressForegroundNotification } from './src/lib/notificationPresentation';

// Keep react-native-screens from zeroing every native-stack screen's Fabric
// frame whenever the root resizes. On Android 15+ MainActivity resizes the root
// for the keyboard, and a background screen (the tab host under a channel)
// never re-reports its frame after that reset, so it ends up laid out one
// status-bar inset too short and the tab bar floats above the bottom edge.
// TLON-6443; upstream: software-mansion/react-native-screens#4551.
screensFeatureFlags.experiment.androidResetScreenShadowStateOnOrientationChangeEnabled = false;

// Extend BigInt so serialization will never crash in JSON.parse
(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};

// Install once per React host before any foreground or background sync.
if (Platform.OS === 'ios' && shipProfiles?.cookieForURL) {
  globalThis.fetch = createShipFetch(
    globalThis.fetch,
    (url) => shipProfiles?.cookieForURL?.(url) ?? ''
  );
}
addCustomEnabledLoggers(ENABLED_LOGGERS);
setStorage(db.activeProfile.scope(AsyncStorage));

// This is the default configuration
configureReanimatedLogger({
  level: ReanimatedLogLevel.warn,
  strict: false,
});

// Eager module init. Runs at the entry so it isn't deferred by inline requires.
initializeBackgroundSync();
initializeNotifications(shouldSuppressForegroundNotification);

const UrbitModule =
  Platform.OS !== 'web' ? TurboModuleRegistry.get('UrbitModule') : null;

function signalJsReady() {
  try {
    (UrbitModule as any)?.signalJsReady?.();
  } catch (e) {
    // Ignore errors
  }
}

function useJsHeartbeat(enabled: boolean) {
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    if (!enabled) return;

    signalJsReady();

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (
        appStateRef.current?.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        signalJsReady();
      }
      appStateRef.current = nextAppState;
    });

    return () => subscription.remove();
  }, [enabled]);
}

function retryUnlock() {
  shipProfiles?.retryUnlock?.();
}

function LockedShips() {
  useEffect(() => {
    void SplashScreen.hideAsync();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') retryUnlock();
    });
    return () => subscription.remove();
  }, []);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        padding: 32,
        backgroundColor: platformColor('systemBackground'),
      }}
    >
      <Text
        style={{
          color: platformColor('label'),
          textAlign: 'center',
          marginBottom: 16,
        }}
      >
        Couldn’t open your saved ships. Unlock your device and try again.
      </Text>
      <Button title="Try again" onPress={retryUnlock} />
    </View>
  );
}

function MainInner() {
  const { dbInitError, isDbReady } = useDbReady();

  if (dbInitError) {
    shipProfiles?.finishSwitch();
    throw dbInitError;
  }

  useEffect(() => {
    async function init() {
      const appInfo = await db.appInfo.getValue();
      useDebugStore.getState().initializeDebugInfo(PlatformState, appInfo);
    }

    init();
  }, []);

  useJsHeartbeat(isDbReady);

  return isDbReady ? <App /> : null;
}

function Main() {
  return (
    <RootErrorBoundary>
      <KeyboardProvider>
        {db.activeProfile.id === 'locked' ? <LockedShips /> : <MainInner />}
      </KeyboardProvider>
    </RootErrorBoundary>
  );
}

registerRootComponent(Main);
