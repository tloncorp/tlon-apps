import { useIsFocused } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AppLoadingScreen, View } from '@tloncorp/app/ui';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { useEffect } from 'react';

import { useOnboardingHelpers } from '../../hooks/useOnboardingHelpers';
import { useReviveSavedOnboarding } from '../../hooks/useReviveSavedOnboarding';
import { OnboardingStackParamList } from '../../types';

type Props = NativeStackScreenProps<
  OnboardingStackParamList,
  'InitialStateCheck'
>;

const logger = createDevLogger('InitialStateCheckScreen', true);

export function InitialStateCheckScreen({ navigation }: Props) {
  const isFocused = useIsFocused();
  const reviveSignupSession = useReviveSavedOnboarding();
  const { reviveLoggedInSession } = useOnboardingHelpers();

  useEffect(() => {
    async function checkInitialState() {
      try {
        const didClearPreviousInstall =
          await db.didClearPreviousInstall.getValue();
        if (!didClearPreviousInstall) {
          logger.log('clearing previous install state');
          await db.clearAllStorageItems();
          await db.didClearPreviousInstall.setValue(true);
        }

        const signupData = await db.signupData.getValue();
        const nodeStoppedWhileLoggedIn =
          await db.nodeStoppedWhileLoggedIn.getValue();
        const hostingUserId = await db.hostingUserId.getValue();
        const hasPotentialRevivalSession =
          signupData.onboardingFlow === 'tlonbotRevival';
        const hasPotentialSignupSession =
          signupData.email ||
          signupData.phoneNumber ||
          hasPotentialRevivalSession;
        const hasPotentialLoggedInSession = !!hostingUserId;

        if (nodeStoppedWhileLoggedIn) {
          logger.log('node stopped while logged in');
          logger.trackEvent('Running Stopped Node Recovery');
          navigation.reset({
            index: 1,
            routes: [
              {
                name: 'GettingNodeReadyScreen',
                params: { waitType: 'Unknown', wasLoggedIn: true },
              },
            ],
          });
          return;
        }

        if (hasPotentialSignupSession) {
          const didNavigate = await reviveSignupSession();
          if (didNavigate) {
            return;
          }
        }

        if (hasPotentialLoggedInSession) {
          const didNavigate = await reviveLoggedInSession();
          if (didNavigate) {
            return;
          }
        }
      } catch (e) {
        db.clearSessionStorageItems();
        logger.trackEvent('Error reviving onboarding session', {
          error: e,
        });
      }

      // avoid ever getting stuck on this screen
      setTimeout(() => {
        navigation.reset({
          index: 1,
          routes: [{ name: 'Welcome' }],
        });
      }, 700);
    }

    console.log('checking initial onboarding state');
    checkInitialState();
  }, []);

  // Reviving a session can push a screen on top and leave this one mounted, and
  // `AppLoadingScreen` covers the whole app for as long as it's up.
  return isFocused ? (
    <AppLoadingScreen />
  ) : (
    <View flex={1} backgroundColor="$background" />
  );
}
