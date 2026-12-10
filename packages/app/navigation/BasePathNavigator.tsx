import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { memo } from 'react';

import { BrowserCredentialHandoffProvider } from '../features/browser/BrowserCredentialHandoffProvider';
import { BrowserWalletScreen } from '../features/browser/BrowserWalletScreen';
import { useRenderCount } from '../hooks/useRenderCount';
import { RootStack } from './RootStack';
import { TopLevelDrawer } from './desktop/TopLevelDrawer';
import { InitialBotClaimContext } from './initialBotClaim';
import {
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
} from './types';

export type {
  DesktopBasePathStackParamList,
  MobileBasePathStackParamList,
} from './types';

const MobileBasePathStackNavigator =
  createNativeStackNavigator<MobileBasePathStackParamList>();
const DesktopBasePathStackNavigator =
  createNativeStackNavigator<DesktopBasePathStackParamList>();

/**
 * On web, this is necessary for navigation to work properly when the base URL
 * is something other than `/`, eg `/apps/groups/`
 */
export const BasePathNavigator = memo(
  ({
    isMobile,
    allowInitialBotClaim = true,
  }: {
    isMobile: boolean;
    allowInitialBotClaim?: boolean;
  }) => {
    useRenderCount('BasePathNavigator');

    if (isMobile) {
      return (
        <InitialBotClaimContext.Provider value={allowInitialBotClaim}>
          <MobileBasePathStackNavigator.Navigator
            screenOptions={{ headerShown: false }}
          >
            <MobileBasePathStackNavigator.Screen
              name="Root"
              component={RootStack}
            />
          </MobileBasePathStackNavigator.Navigator>
        </InitialBotClaimContext.Provider>
      );
    }

    return (
      <InitialBotClaimContext.Provider value={allowInitialBotClaim}>
        <BrowserCredentialHandoffProvider>
          <DesktopBasePathStackNavigator.Navigator
            screenOptions={{ headerShown: false }}
          >
            <DesktopBasePathStackNavigator.Screen
              name="Root"
              component={TopLevelDrawer}
            />
            <DesktopBasePathStackNavigator.Screen
              name="BrowserWallet"
              component={BrowserWalletScreen}
              options={{ presentation: 'modal' }}
            />
          </DesktopBasePathStackNavigator.Navigator>
        </BrowserCredentialHandoffProvider>
      </InitialBotClaimContext.Provider>
    );
  }
);

BasePathNavigator.displayName = 'BasePathNavigator';
