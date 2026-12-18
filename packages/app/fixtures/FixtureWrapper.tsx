// tamagui-ignore
import type * as db from '@tloncorp/shared/db';
import {
  NavigationContainer,
  NavigationIndependentTree,
} from '@react-navigation/native';
import {
  configureClient,
  internalConfigureClient,
  internalRemoveClient,
} from '@tloncorp/api';
import { QueryClientProvider, queryClient } from '@tloncorp/shared';
import { type PropsWithChildren, useEffect, useState } from 'react';
import { useFixtureSelect } from 'react-cosmos/client';
import { Text as NativeText } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useChatSettingsNavigation } from '../hooks/useChatSettingsNavigation';
import type { ColorProp } from '../ui';
import {
  AppDataContextProvider,
  ChatOptionsProvider,
  NavigationProvider,
  Theme,
  ToastProvider,
  View,
} from '../ui';
import { initialContacts } from './fakeData';
import { createFixtureUrbitFetch } from './fixtureUrbitFetch';
import { NowPlayingProvider } from '../ui/contexts/nowPlaying';

export type FixtureUrbitClient = {
  shipName: string;
  shipUrl: string;
  accessCode: string;
};

type FixtureWrapperProps = PropsWithChildren<{
  fillWidth?: boolean;
  fillHeight?: boolean;
  verticalAlign?: 'top' | 'center' | 'bottom';
  horizontalAlign?: 'left' | 'center' | 'right';
  backgroundColor?: ColorProp;
  innerBackgroundColor?: ColorProp;
  safeArea?: boolean;
  currentUserId?: string;
  contacts?: db.Contact[];
  urbitClient?: FixtureUrbitClient;
}>;

function FixtureUrbitClientProvider({
  children,
  urbitClient,
}: PropsWithChildren<{ urbitClient?: FixtureUrbitClient }>) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    internalRemoveClient();
    setReady(false);
    setError(null);

    const setup = async () => {
      try {
        if (urbitClient) {
          await configureClient({
            fetchFn: createFixtureUrbitFetch(urbitClient.shipUrl),
            shipName: urbitClient.shipName,
            shipUrl: urbitClient.shipUrl,
            getCode: async () => urbitClient.accessCode,
          });
        } else {
          internalConfigureClient({
            shipName: 'zod',
            shipUrl: 'whitehouse.com',
          });
        }
        if (active) setReady(true);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : String(cause));
        }
      }
    };

    void setup();
    return () => {
      active = false;
      internalRemoveClient();
    };
  }, [urbitClient]);

  if (error) {
    return <NativeText>Could not connect to the ship: {error}</NativeText>;
  }

  return <>{ready ? children : null}</>;
}

export const FixtureWrapper = (props: FixtureWrapperProps) => {
  return (
    <ToastProvider>
      <NavigationIndependentTree>
        <NavigationContainer navigationInChildEnabled>
          <FixtureUrbitClientProvider urbitClient={props.urbitClient}>
            <InnerWrapper {...props} />
          </FixtureUrbitClientProvider>
        </NavigationContainer>
      </NavigationIndependentTree>
    </ToastProvider>
  );
};

FixtureWrapper.displayName = 'FixtureWrapper';

const InnerWrapper = ({
  fillWidth,
  fillHeight,
  verticalAlign,
  horizontalAlign,
  backgroundColor,
  innerBackgroundColor,
  safeArea,
  currentUserId = '~zod',
  contacts = initialContacts,
  children,
}: FixtureWrapperProps) => {
  const insets = useSafeAreaInsets();

  const [theme] = useFixtureSelect('themeName', {
    options: ['light', 'dark'],
  });

  return (
    <QueryClientProvider client={queryClient}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <AppDataContextProvider
          currentUserId={currentUserId}
          contacts={[...contacts]}
          branchDomain="test"
          branchKey="test"
          calmSettings={{
            disableRemoteContent: false,
            disableAvatars: false,
            disableNicknames: false,
          }}
        >
          <NavigationProvider>
            {/* As BaseProviderStack mounts it for the app: voice memos play
                through it. */}
            <NowPlayingProvider>
              <ChatOptionsProvider {...useChatSettingsNavigation()}>
                <Theme name={theme}>
                  <View
                    flex={1}
                    paddingBottom={safeArea ? insets.bottom : 0}
                    paddingTop={safeArea ? insets.top : 0}
                  >
                    <View
                      backgroundColor={
                        backgroundColor ?? '$secondaryBackground'
                      }
                      flex={1}
                      flexDirection="column"
                      width={fillWidth ? '100%' : 'unset'}
                      height={fillHeight ? '100%' : 'unset'}
                      justifyContent={
                        verticalAlign === 'top'
                          ? 'flex-start'
                          : verticalAlign === 'bottom'
                            ? 'flex-end'
                            : 'center'
                      }
                      alignItems={
                        horizontalAlign === 'left'
                          ? 'flex-start'
                          : horizontalAlign === 'right'
                            ? 'flex-end'
                            : 'center'
                      }
                    >
                      <View
                        backgroundColor={innerBackgroundColor ?? '$background'}
                        width={fillWidth ? '100%' : 'unset'}
                        height={fillHeight ? '100%' : 'unset'}
                      >
                        {children}
                      </View>
                    </View>
                  </View>
                </Theme>
              </ChatOptionsProvider>
            </NowPlayingProvider>
          </NavigationProvider>
        </AppDataContextProvider>
      </GestureHandlerRootView>
    </QueryClientProvider>
  );
};
