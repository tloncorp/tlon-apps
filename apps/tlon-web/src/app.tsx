// Copyright 2025, Tlon Corporation
import {
  NavigationContainer,
  NavigationContainerRef,
  NavigationContainerRefWithCurrent,
  NavigationState,
  PartialState,
  useNavigation,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { RootErrorBoundary } from '@tloncorp/app/RootErrorBoundary';
import {
  ENABLED_LOGGERS,
  MOBILE_VIEWPORT_QUERY,
} from '@tloncorp/app/constants';
import { DeskOutdatedScreen } from '@tloncorp/app/features/DeskOutdatedScreen';
import useBrowserNotifications from '@tloncorp/app/hooks/useBrowserNotifications';
import { useConfigureUrbitClient } from '@tloncorp/app/hooks/useConfigureUrbitClient';
import { useCurrentUserId } from '@tloncorp/app/hooks/useCurrentUser';
import useDesktopNotifications from '@tloncorp/app/hooks/useDesktopNotifications';
import { useBucketUploadRecovery } from '@tloncorp/app/hooks/useBucketUploadRecovery';
import { useFindSuggestedContacts } from '@tloncorp/app/hooks/useFindSuggestedContacts';
import { useHandleLogout } from '@tloncorp/app/hooks/useHandleLogout';
import { useNavigationLogging } from '@tloncorp/app/hooks/useNavigationLogger';
import { useRenderCount } from '@tloncorp/app/hooks/useRenderCount';
import { useResetDb } from '@tloncorp/app/hooks/useResetDb';
import { useTelemetry } from '@tloncorp/app/hooks/useTelemetry';
import {
  SplashScreenTask,
  splashScreenProgress,
} from '@tloncorp/app/lib/splashscreen';
import {
  BasePathNavigator,
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
} from '@tloncorp/app/navigation/BasePathNavigator';
import {
  getNavigationIntentFromState,
  getStateFromNavigationIntent,
} from '@tloncorp/app/navigation/intent';
import {
  getDesktopLinkingConfig,
  getMobileLinkingConfig,
  isBasePath,
} from '@tloncorp/app/navigation/linking';
import {
  ChannelScreenParamList,
  CombinedParamList,
} from '@tloncorp/app/navigation/types';
import { useAppNavigationTheme } from '@tloncorp/app/navigation/useAppNavigationTheme';
import { AppDataProvider } from '@tloncorp/app/provider/AppDataProvider';
import { BaseProviderStack } from '@tloncorp/app/provider/BaseProviderStack';
import {
  ForwardPostSheetProvider,
  LoadingSpinner,
  Text,
  View,
} from '@tloncorp/app/ui';
import {
  AnalyticsEvent,
  AnalyticsSeverity,
  QueryClientProvider,
  createDevLogger,
  getAuthInfo,
  queryClient,
} from '@tloncorp/shared';
import { sync } from '@tloncorp/shared';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useEventEmitter } from '@tloncorp/shared/utils';
import cookies from 'browser-cookies';
import { PostHogProvider, usePostHog } from 'posthog-js/react';
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Helmet } from 'react-helmet';

import { analyticsClient } from '@/logic/analytics';
import useAppUpdates from '@/logic/useAppUpdates';
import useErrorHandler from '@/logic/useErrorHandler';
import useIsStandaloneMode from '@/logic/useIsStandaloneMode';
import { useIsDark } from '@/logic/useMedia';
import { preSig } from '@/logic/utils';
import { toggleDevTools, useLocalState, useShowDevTools } from '@/state/local';
import { useTheme } from '@/state/settings';

import { DesktopLoginScreen } from './components/DesktopLoginScreen';
import { checkDb, useMigrations } from './database';
import { isElectron } from './electron-bridge';

const logger = createDevLogger('app', false);

const ReactQueryDevtoolsProduction = React.lazy(() =>
  import('@tanstack/react-query-devtools/production').then((d) => ({
    default: d.ReactQueryDevtools,
  }))
);

function authRedirect() {
  document.location = `${document.location.protocol}//${document.location.host}`;
}

function checkIfLoggedIn() {
  if (!('ship' in window)) {
    authRedirect();
  }

  const session = cookies.get(`urbauth-~${window.ship}`);
  if (!session) {
    fetch('/~/name')
      .then((res) => res.text())
      .then((name) => {
        if (name !== preSig(window.ship)) {
          authRedirect();
        }
      })
      .catch(() => {
        authRedirect();
      });
  }
}

function getFriendlyName(routeName: string) {
  const friendlyNames: Record<string, string> = {
    ChatList: 'Home',
    GroupSettings: 'Workspace Settings',
    GroupChannels: 'Workspace Channels',
    GroupMeta: 'Workspace Info',
    GroupMembers: 'Workspace Members',
    GroupRoles: 'Workspace Roles',
    ChannelSearch: 'Search',
    ChatDetails: 'Chat Details',
    UserProfile: 'Profile',
    AppSettings: 'Settings',
    ManageAccount: 'Account',
    BlockedUsers: 'Blocked Users',
    FeatureFlags: 'Features',
    PushNotificationSettings: 'Notifications',
  };

  return (
    friendlyNames[routeName] || routeName.replace(/([A-Z])/g, ' $1').trim()
  );
}

// Keep title subscriptions below the container. A channel or workspace
// refresh should not render the entire navigation tree again.
function DocumentTitle({ isMobile }: { isMobile: boolean }) {
  const navigation =
    useNavigation<
      NavigationContainerRef<CombinedParamList & ChannelScreenParamList>
    >();
  const [route, setRoute] = useState(navigation.getCurrentRoute);
  useEffect(() => {
    const update = () => setRoute(navigation.getCurrentRoute());
    update();
    return navigation.addListener('state', update);
  }, [navigation]);

  const params = route?.params;
  const isChannel = route?.name === 'Channel' || route?.name === 'ChannelRoot';
  const isDm = route?.name === 'DM';
  const { data: channel } = store.useChannel({
    id:
      (isChannel || isDm || (isMobile && route?.name === 'GroupDM')) &&
      params &&
      'channelId' in params
        ? params.channelId
        : undefined,
  });
  const { data: group } = store.useGroup({
    id:
      (isChannel || (isMobile && route?.name === 'GroupChannels')) &&
      params &&
      'groupId' in params
        ? params.groupId
        : undefined,
  });

  let title = route?.name ? getFriendlyName(route.name) : 'Sato';
  if (isMobile && route?.name === 'GroupChannels') {
    title = group?.title || 'Workspace Channels';
  } else if (isMobile && route?.name === 'GroupDM') {
    title = channel?.title ?? 'Group DM';
  } else if (isChannel && channel?.title && group?.title) {
    title = `${channel.title} - ${group.title}`;
  } else if (isDm || (isChannel && !isMobile)) {
    title =
      channel?.title ||
      channel?.contact?.peerNickname ||
      channel?.contact?.customNickname ||
      channel?.contactId ||
      'Chat';
  }

  return <Helmet title={title} />;
}

// Mobile notifications can mount directly under the NavigationContainer.
// Desktop mounts the hook from TopLevelDrawer, below GlobalSearchProvider, so
// notification clicks retain the user's last Home/Messages tab.
function MobileBrowserNotifications() {
  useBrowserNotifications();
  return null;
}

function AppRoutes() {
  useFindSuggestedContacts();
  useBucketUploadRecovery();
  const { needsUpdate, triggerUpdate } = useAppUpdates();
  const navigationRef = useNavigationContainerRef<
    MobileBasePathStackParamList | DesktopBasePathStackParamList
  >();

  const {
    isMobile,
    initialState,
    hasSwitchedNavigator,
    onNavigationStateChange,
  } = useNavigationLayout();
  const theme = useAppNavigationTheme();

  useRenderCount('AppRoutes');

  const mobileLinkingConfig = useMemo(() => getMobileLinkingConfig(), []);

  const desktopLinkingConfig = useMemo(() => getDesktopLinkingConfig(), []);

  // Only the bare app URL opens on the bot DM; a bookmarked route such as
  // /Home keeps the destination it names.
  const [openedAtBasePath] = useState(() =>
    isBasePath(window.location.pathname)
  );
  const allowInitialBotClaim = openedAtBasePath && !hasSwitchedNavigator;

  const navigationLogging = useNavigationLogging();

  const handleNavigationReady = useCallback(() => {
    const state = navigationRef.current?.getState();
    navigationLogging.onReady(state);
  }, [navigationLogging, navigationRef]);

  const combinedStateChangeHandler = useCallback(
    (state: NavigationState | undefined) => {
      // NavigationContainer types onStateChange against ParamListBase, but both
      // containers here are built from CombinedParamList, so the concrete state
      // always matches. Narrow once at the boundary.
      const combinedState = state as
        | NavigationState<CombinedParamList>
        | undefined;
      onNavigationStateChange(combinedState);
      navigationLogging.onStateChange(combinedState);
    },
    [onNavigationStateChange, navigationLogging]
  );

  return (
    <AppDataProvider
      webAppNeedsUpdate={needsUpdate}
      triggerWebAppUpdate={triggerUpdate}
    >
      {isMobile ? (
        <NavigationContainer<MobileBasePathStackParamList>
          key="mobile"
          ref={
            navigationRef as NavigationContainerRefWithCurrent<MobileBasePathStackParamList>
          }
          initialState={initialState}
          linking={mobileLinkingConfig}
          theme={theme}
          onReady={handleNavigationReady}
          onStateChange={combinedStateChangeHandler}
          documentTitle={{ enabled: false }}
          navigationInChildEnabled
        >
          <DocumentTitle isMobile={isMobile} />
          <ForwardPostSheetProvider>
            <MobileBrowserNotifications />
            <BasePathNavigator
              isMobile={true}
              allowInitialBotClaim={allowInitialBotClaim}
            />
          </ForwardPostSheetProvider>
        </NavigationContainer>
      ) : (
        <NavigationContainer<DesktopBasePathStackParamList>
          key="desktop"
          ref={
            navigationRef as NavigationContainerRefWithCurrent<DesktopBasePathStackParamList>
          }
          initialState={initialState}
          linking={desktopLinkingConfig}
          theme={theme}
          onReady={handleNavigationReady}
          onStateChange={combinedStateChangeHandler}
          documentTitle={{ enabled: false }}
          navigationInChildEnabled
        >
          <DocumentTitle isMobile={isMobile} />
          <ForwardPostSheetProvider>
            <BasePathNavigator
              isMobile={false}
              allowInitialBotClaim={allowInitialBotClaim}
            />
          </ForwardPostSheetProvider>
        </NavigationContainer>
      )}
    </AppDataProvider>
  );
}

// This client can be pointed at any ship — a dev server, Electron, or a cached
// build that outlived the ship's desk — so the notice belongs on web too. It
// takes precedence over the loading states below: a gated start never sets
// session.startTime, so the splash screen would otherwise wait forever.
function DeskOutdatedNotice({
  deskCompat,
  shipName,
  onLogout,
}: {
  deskCompat: store.DeskGate;
  shipName?: string;
  onLogout?: () => void | Promise<void>;
}) {
  const handleRetry = useCallback(() => {
    sync
      .retryDeskCompatibility({
        // The single syncStart below already resolved as a gated no-op, so its
        // post-start work has to be run again on a successful retry.
        onRecovered: () => sync.syncInitialPosts({ syncSize: 'light' }),
      })
      .catch(() => {});
  }, []);

  return (
    <DeskOutdatedScreen
      currentVersion={deskCompat.current}
      minimumVersion={deskCompat.minimum}
      shipName={shipName}
      isProbing={deskCompat.status === 'probing'}
      onRetry={handleRetry}
      onLogout={onLogout}
    />
  );
}

function ConnectedDesktopApp({
  ship,
  shipUrl,
  authCookie,
}: {
  ship: string;
  shipUrl: string;
  authCookie: string;
}) {
  const [clientReady, setClientReady] = useState(false);
  const configureClient = useConfigureUrbitClient();
  const deskCompat = store.useDeskCompatibility();
  const hasSyncedRef = React.useRef(false);
  // Same handler the desktop settings navigator uses: it clears the stored
  // Electron credentials and reloads back to the login screen, which is the
  // only way off a ship whose desk this build can't talk to.
  const resetDb = useResetDb();
  const handleLogout = useHandleLogout({ resetDb });
  useDesktopNotifications(clientReady);

  useEffect(() => {
    splashScreenProgress.emitter.on('complete', () => {
      setClientReady(true);
    });
  }, []);

  useEffect(() => {
    window.ship = ship;
    window.our = ship;

    const initializeClient = async () => {
      store.removeClient();

      configureClient({
        shipName: ship,
        shipUrl,
      });

      if (!hasSyncedRef.current) {
        try {
          await sync.syncStart(false);
          hasSyncedRef.current = true;
        } catch (e) {
          console.error('Error starting sync:', e);
          setClientReady(false);
        }
      }
    };

    initializeClient();
  }, [configureClient, ship, shipUrl, authCookie]);

  // Rendered outside AppRoutes, so there is no NavigationContainer above it.
  // Depends on TLON-6529 (dropping link support from ui/Pressable, which calls
  // useLinkProps unconditionally) landing first; this branch rebases onto it.
  if (store.shouldShowDeskNotice(deskCompat)) {
    return (
      <DeskOutdatedNotice
        deskCompat={deskCompat}
        shipName={ship}
        onLogout={handleLogout}
      />
    );
  }

  if (!clientReady) {
    return (
      <View
        height="100%"
        width="100%"
        justifyContent="center"
        alignItems="center"
        backgroundColor="$secondaryBackground"
      >
        <View
          backgroundColor="$background"
          padding="$xl"
          borderRadius="$l"
          aspectRatio={1}
          alignItems="center"
          justifyContent="center"
          borderWidth={1}
          borderColor="$border"
        >
          <LoadingSpinner color="$primaryText" />
          <Text color="$primaryText" marginTop="$xl" fontSize="$s">
            Starting up&hellip;
          </Text>
        </View>
      </View>
    );
  }

  return <AppRoutes />;
}

// The web db is rebuilt on every load, so the splash screen waits for it to
// report a nonzero size before handing over to the app.
const DB_LOAD_ATTEMPTS = 10;

function ConnectedWebApp() {
  const currentUserId = useCurrentUserId();
  const [dbIsLoaded, setDbIsLoaded] = useState(false);
  const configureClient = useConfigureUrbitClient();
  const session = store.useCurrentSession();
  const deskCompat = store.useDeskCompatibility();
  const hasSyncedRef = React.useRef(false);
  const dbLoadFailureReportedRef = React.useRef(false);
  const telemetry = useTelemetry();

  const isNewSignup = useMemo(() => {
    return logic.detectWebSignup();
  }, []);

  useEffect(() => {
    configureClient({
      shipName: currentUserId,
      shipUrl: '',
    });

    const syncStart = async () => {
      // Only call sync.syncStart once during the app's lifecycle.
      // headsSyncedAt is reset by webDb.setupDb when the persisted DB doesn't
      // load (fresh start), so we don't reset it here on every reload.
      if (!hasSyncedRef.current) {
        sync
          .syncStart(false)
          .then((outcome) => {
            // A gated start stopped before the paths this prefetch needs, and
            // an abandoned one belongs to a login that's already gone. 'busy'
            // is another start holding the lock, which is no reason to skip.
            if (outcome === 'gated' || outcome === 'abandoned') {
              return;
            }
            return sync.syncInitialPosts({ syncSize: 'light' });
          })
          .catch(() => {});
        hasSyncedRef.current = true;
        telemetry.captureAppActive('web');
      }

      if (!session?.startTime) {
        return;
      }

      // we need to check the size of the database here to see if it's not zero
      // if it's not zero, set the dbIsLoaded to true
      // this is necessary because we load a fresh db on every load and we
      // can't be sure of when data has been loaded

      for (let i = 0; i < DB_LOAD_ATTEMPTS; i++) {
        if (dbIsLoaded) {
          return;
        }

        const { databaseSizeBytes } = (await checkDb()) || {
          databaseSizeBytes: 0,
        };

        if (databaseSizeBytes && databaseSizeBytes > 0) {
          setDbIsLoaded(true);
          splashScreenProgress.complete(SplashScreenTask.startDatabase);
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // Every attempt came back empty, so the splash screen is still up with no
      // database behind it and nothing retries from here. Without this the only
      // trace is whatever query happens to fail next.
      if (!dbLoadFailureReportedRef.current) {
        dbLoadFailureReportedRef.current = true;
        logger.trackEvent(AnalyticsEvent.ErrorWebDb, {
          context: 'ConnectedWebApp: database never became readable',
          attempts: DB_LOAD_ATTEMPTS,
          severity: AnalyticsSeverity.Critical,
        });
      }
    };

    syncStart();
  }, [
    dbIsLoaded,
    currentUserId,
    configureClient,
    session?.startTime,
    isNewSignup,
    telemetry,
  ]);

  useRenderCount('ConnectedWebApp');

  const hideSplashScreen = useEventEmitter(
    splashScreenProgress.emitter,
    'complete',
    useCallback(() => true, []),
    splashScreenProgress.finished
  );

  // Rendered outside AppRoutes, so there is no NavigationContainer above it.
  // Depends on TLON-6529 (dropping link support from ui/Pressable, which calls
  // useLinkProps unconditionally) landing first; this branch rebases onto it.
  // No onLogout: the app offers no logout on plain web either (Log out is
  // hidden when isWeb, ui/components/SettingsScreenView.tsx), and there the
  // handler would only clear local state and reload into the same cookie.
  if (store.shouldShowDeskNotice(deskCompat)) {
    return (
      <DeskOutdatedNotice deskCompat={deskCompat} shipName={currentUserId} />
    );
  }

  if (!hideSplashScreen) {
    return (
      <View
        height="100%"
        width="100%"
        justifyContent="center"
        alignItems="center"
        backgroundColor="$secondaryBackground"
      >
        <View
          backgroundColor="$background"
          padding="$xl"
          borderRadius="$l"
          aspectRatio={1}
          alignItems="center"
          justifyContent="center"
          borderWidth={1}
          borderColor="$border"
        >
          <LoadingSpinner color="$primaryText" />
          <Text color="$primaryText" marginTop="$xl" fontSize="$s">
            Starting up&hellip;
          </Text>
        </View>
      </View>
    );
  }

  return <AppRoutes />;
}

const App = React.memo(function AppComponent() {
  const handleError = useErrorHandler();
  const isDarkMode = useIsDark();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authParams, setAuthParams] = useState<{
    ship: string;
    shipUrl: string;
    authCookie: string;
  } | null>(null);

  // Check login for web
  useEffect(() => {
    if (!isElectron()) {
      handleError(() => {
        checkIfLoggedIn();
      })();
      setIsLoading(false);
    }
  }, [handleError]);

  useEffect(() => {
    if (isElectron()) {
      const checkStoredAuth = async () => {
        try {
          const storedAuth = await getAuthInfo();
          if (storedAuth) {
            console.log(
              'Found stored auth credentials for ship:',
              storedAuth.ship
            );
            setAuthParams(storedAuth);
            setIsAuthenticated(true);
          }
        } catch (error) {
          console.error('Error loading stored auth:', error);
        } finally {
          setIsLoading(false);
        }
      };

      checkStoredAuth();
    }
  }, []);

  const migrationState = useMigrations();

  const defaultTheme = useMemo(() => {
    return isDarkMode ? 'dark' : 'light';
  }, [isDarkMode]);

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        width: '100%',
        flexDirection: 'column',
      }}
    >
      <BaseProviderStack
        migrationState={migrationState}
        tamaguiState={{ defaultTheme }}
      >
        {isElectron() ? (
          isLoading ? (
            <View
              height="100%"
              width="100%"
              justifyContent="center"
              alignItems="center"
              backgroundColor="$secondaryBackground"
            >
              <View
                backgroundColor="$background"
                padding="$xl"
                borderRadius="$l"
                aspectRatio={1}
                alignItems="center"
                justifyContent="center"
                borderWidth={1}
                borderColor="$border"
              >
                <LoadingSpinner color="$primaryText" />
                <Text color="$primaryText" marginTop="$xl" fontSize="$s">
                  Loading saved credentials&hellip;
                </Text>
              </View>
            </View>
          ) : isAuthenticated && authParams ? (
            <ConnectedDesktopApp
              ship={authParams.ship}
              shipUrl={authParams.shipUrl}
              authCookie={authParams.authCookie}
            />
          ) : (
            <DesktopLoginScreen
              onLoginSuccess={(params) => {
                setAuthParams(params);
                setIsAuthenticated(true);
              }}
            />
          )
        ) : (
          <ConnectedWebApp />
        )}
      </BaseProviderStack>
    </div>
  );
});

function RoutedApp() {
  const [userThemeColor, setUserThemeColor] = useState('#ffffff');
  const showDevTools = useShowDevTools();
  const isStandAlone = useIsStandaloneMode();
  const posthog = usePostHog();
  const body = document.querySelector('body');
  const colorSchemeFromNative =
    window.nativeOptions?.colorScheme ?? window.colorscheme;

  const theme = useTheme();
  const isDarkMode = useIsDark();

  useEffect(() => {
    const onFocus = () => {
      useLocalState.setState({ inFocus: true });
    };
    window.addEventListener('focus', onFocus);

    const onBlur = () => {
      useLocalState.setState({ inFocus: false });
    };
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    window.toggleDevTools = () => toggleDevTools();
  }, []);

  useEffect(() => {
    if (
      (isDarkMode && theme === 'auto') ||
      theme === 'dark' ||
      colorSchemeFromNative === 'dark'
    ) {
      document.body.classList.add('dark');
      useLocalState.setState({ currentTheme: 'dark' });
      setUserThemeColor('#000000');
    } else {
      document.body.classList.remove('dark');
      useLocalState.setState({ currentTheme: 'light' });
      setUserThemeColor('#ffffff');
    }
  }, [isDarkMode, theme, colorSchemeFromNative]);

  useEffect(() => {
    if (isStandAlone) {
      // this is necessary for the desktop PWA to not have extra padding at the bottom.
      body?.style.setProperty('padding-bottom', '0px');
    }
  }, [isStandAlone, body]);

  useEffect(() => {
    if (posthog) {
      if (ENABLED_LOGGERS.includes('posthog')) {
        posthog.debug();
      }
    }
  }, [posthog, showDevTools]);

  return (
    <>
      <Helmet>
        <title>Sato</title>
        <meta name="theme-color" content={userThemeColor} />
      </Helmet>
      <App />
      {showDevTools && (
        <>
          <React.Suspense fallback={null}>
            <ReactQueryDevtoolsProduction />
          </React.Suspense>
        </>
      )}
    </>
  );
}

export default function WebApp() {
  return (
    <RootErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <PostHogProvider client={analyticsClient}>
          <RoutedApp />
        </PostHogProvider>
      </QueryClientProvider>
    </RootErrorBoundary>
  );
}

// Converting a route for the other navigator loses its history. Keep the
// original state and do the conversion only when crossing the breakpoint.
function useNavigationLayout() {
  type State = NavigationState<CombinedParamList>;
  const [query] = useState(() => window.matchMedia(MOBILE_VIEWPORT_QUERY));
  const [layout, setLayout] = useState<{
    isMobile: boolean;
    hasSwitchedNavigator: boolean;
    initialState?: State | PartialState<State>;
  }>(() => ({ isMobile: query.matches, hasSwitchedNavigator: false }));
  const type = layout.isMobile ? 'mobile' : 'desktop';
  const last = useRef<{ type: typeof type; state: State } | null>(null);

  const onNavigationStateChange = useCallback(
    (state: State | undefined) => {
      last.current = state ? { type, state } : null;
    },
    [type]
  );

  useLayoutEffect(() => {
    const switchLayout = () => {
      const isMobile = query.matches;
      const next = isMobile ? 'mobile' : 'desktop';
      const previous = last.current;
      if (!previous || previous.type === next) {
        setLayout({
          isMobile,
          hasSwitchedNavigator: true,
          initialState: previous?.state,
        });
        return;
      }

      const intent = getNavigationIntentFromState(
        previous.state,
        previous.type
      );
      setLayout({
        isMobile,
        hasSwitchedNavigator: true,
        initialState: getStateFromNavigationIntent(intent, next) ?? undefined,
      });
    };
    query.addEventListener('change', switchLayout);
    return () => query.removeEventListener('change', switchLayout);
  }, [query]);

  return { ...layout, onNavigationStateChange };
}
