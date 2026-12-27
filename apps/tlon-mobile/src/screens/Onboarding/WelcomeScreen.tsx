import { RECAPTCHA_SITE_KEY } from '@tloncorp/app/constants';
import { shipProfiles } from '@tloncorp/app/lib/shipProfiles';
import { useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useLureMetadata } from '@tloncorp/app/contexts/branch';
import { useShip } from '@tloncorp/app/contexts/ship';
import {
  ActionSheet,
  BrushFlower,
  Button,
  LineSheet,
  OnboardingButton,
  OnboardingInviteBlock,
  Pressable,
  SATO_FLOWER_RISE,
  SATO_FLOWER_SIZE,
  SatoFlowerSpot,
  TlonText,
  View,
  XStack,
  YStack,
  useKeepLoadingFlower,
} from '@tloncorp/app/ui';
import { trackOnboardingAction } from '@tloncorp/app/utils/posthog';
import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import { finishingSelfHostedLogin as selfHostedLoginStatus } from '@tloncorp/shared/db';
import { useCallback, useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCheckAppInstalled } from '../../hooks/analytics';
import type { OnboardingStackParamList } from '../../types';

export const Text = TlonText.Text;

const TAGLINE_GAP = 28;
const TAGLINE_HEIGHT = 28;

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Welcome'>;
export const WelcomeScreen = ({ navigation }: Props) => {
  const lureMeta = useLureMetadata();
  const { bottom } = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const [screenHeight, setScreenHeight] = useState(0);
  const [actionsHeight, setActionsHeight] = useState(0);
  const passwordLogin = !!shipProfiles && !RECAPTCHA_SITE_KEY;
  const [open, setOpen] = useState(false);
  const [signupOpen, setSignupOpen] = useState(false);
  const { isAuthenticated } = useShip();
  const finishingSelfHostedLogin = selfHostedLoginStatus.useValue();

  useCheckAppInstalled();
  useKeepLoadingFlower();

  // The flower stays where launch left it, unless an invite on a small phone
  // needs the room.
  const taglineBottom =
    screenHeight / 2 -
    SATO_FLOWER_RISE +
    SATO_FLOWER_SIZE / 2 +
    TAGLINE_GAP +
    TAGLINE_HEIGHT;
  const lift =
    screenHeight === 0
      ? 0
      : Math.max(
          0,
          taglineBottom + TAGLINE_GAP - (screenHeight - actionsHeight)
        );

  const handlePressSignup = useCallback(
    (method?: 'email' | 'phone') => {
      trackEvent(AnalyticsEvent.OnboardingPathSelected, {
        path: 'signup',
      });
      setSignupOpen(false);
      navigation.navigate('Signup', method ? { method } : undefined);
    },
    [navigation]
  );

  const handlePressInvite = useCallback(() => {
    trackEvent(AnalyticsEvent.OnboardingPathSelected, {
      path: 'invite',
    });
    setSignupOpen(false);
    navigation.navigate('PasteInviteLink');
  }, [navigation]);

  useEffect(() => {
    if (lureMeta) {
      trackOnboardingAction({
        actionName: 'Invite Link Added',
        lure: lureMeta.id,
        inviteType:
          lureMeta.inviteType && lureMeta.inviteType === 'user'
            ? 'user'
            : 'group',
      });
    }
  }, [lureMeta]);

  useEffect(() => {
    if (isAuthenticated && finishingSelfHostedLogin) {
      navigation.navigate('SetTelemetry');
    }
  });

  return (
    <View
      flex={1}
      backgroundColor="$background"
      justifyContent="flex-end"
      onLayout={(e) => setScreenHeight(e.nativeEvent.layout.height)}
    >
      <View
        position="absolute"
        top={-lift}
        left={0}
        right={0}
        height="100%"
        alignItems="center"
      >
        <SatoFlowerSpot>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel="Sato"
            testID="welcome-mark"
          >
            <BrushFlower paused={!isFocused} settles />
          </View>
        </SatoFlowerSpot>
        <TlonText.Text
          position="absolute"
          top="50%"
          marginTop={SATO_FLOWER_SIZE / 2 + TAGLINE_GAP - SATO_FLOWER_RISE}
          fontSize={20}
          lineHeight={TAGLINE_HEIGHT}
          letterSpacing={-0.3}
          color="$primaryText"
        >
          It’s yours.
        </TlonText.Text>
      </View>
      <View
        onLayout={(e) => setActionsHeight(e.nativeEvent.layout.height)}
        paddingBottom={Math.max(bottom, 14) - 4}
        justifyContent={'flex-end'}
        alignItems={'center'}
      >
        <YStack gap={4} paddingHorizontal="$2xl" width={'100%'}>
          <YStack gap="$2xl">
            {lureMeta ? (
              <Pressable
                borderRadius="$2xl"
                pressStyle={{
                  opacity: 0.5,
                }}
                onPress={() => handlePressSignup()}
              >
                <YStack
                  alignItems="stretch"
                  gap="$2xl"
                  padding="$3xl"
                  borderRadius="$2xl"
                  backgroundColor="$shadow"
                  borderColor="$shadow"
                  borderWidth={1}
                >
                  <OnboardingInviteBlock metadata={lureMeta} />
                  <OnboardingButton
                    onPress={() => handlePressSignup()}
                    label="Join with new account"
                  />
                </YStack>
              </Pressable>
            ) : (
              <OnboardingButton
                onPress={() => setSignupOpen(true)}
                label="Create account"
                testID="welcome-create-account"
              />
            )}
          </YStack>
          <XStack justifyContent="center" height={44} alignItems="center">
            <Pressable
              pressStyle={{
                backgroundColor: '$transparent',
              }}
              onPress={() => setOpen(true)}
            >
              <TlonText.Text
                fontSize={17}
                lineHeight={24}
                letterSpacing={-0.2}
                color="$primaryText"
              >
                Have an account? Log in
              </TlonText.Text>
            </Pressable>
          </XStack>
        </YStack>
      </View>
      <LineSheet
        open={signupOpen}
        onOpenChange={setSignupOpen}
        title="Create an account"
      >
        <YStack gap={10} paddingHorizontal={24} paddingTop={24}>
          <OnboardingButton
            onPress={() => handlePressSignup('email')}
            label="Use email"
            testID="signup-with-email"
          />
          <Button
            preset="hero"
            size="medium"
            labelSize="$label/xl"
            fill="outline"
            width="100%"
            // The solid button's height, and its border outside that.
            height={58}
            borderWidth={1}
            borderColor="$border"
            onPress={() => handlePressSignup('phone')}
            label="Use phone number"
            testID="signup-with-phone"
          />
          <Pressable onPress={handlePressInvite} testID="signup-with-invite">
            <XStack height={44} justifyContent="center" alignItems="center">
              <TlonText.Text
                fontSize={17}
                lineHeight={24}
                letterSpacing={-0.2}
                color="$secondaryText"
              >
                I have an invite link
              </TlonText.Text>
            </XStack>
          </Pressable>
          <XStack justifyContent="center" flexWrap="wrap">
            <TlonText.Text fontSize={13} lineHeight={18} color="$secondaryText">
              By signing up you agree to the{' '}
            </TlonText.Text>
            <Pressable
              onPress={() => {
                setSignupOpen(false);
                navigation.navigate('EULA');
              }}
            >
              <TlonText.Text
                fontSize={13}
                lineHeight={18}
                color="$secondaryText"
                textDecorationLine="underline"
              >
                Terms of Service
              </TlonText.Text>
            </Pressable>
            <TlonText.Text fontSize={13} lineHeight={18} color="$secondaryText">
              .
            </TlonText.Text>
          </XStack>
        </YStack>
      </LineSheet>
      <LineSheet open={open} onOpenChange={setOpen} title="Log in">
        <ActionSheet.ActionGroup accent="neutral">
          {passwordLogin ? (
            <ActionSheet.Action
              testID="log-in-with-password"
              action={{
                title: 'Tlon Hosting · Email and password',
                action: () => {
                  setOpen(false);
                  navigation.navigate('TlonLoginLegacy');
                },
              }}
            />
          ) : (
            <>
              <ActionSheet.Action
                action={{
                  title: 'Log in with phone number',
                  action: () => {
                    trackEvent(AnalyticsEvent.OnboardingPathSelected, {
                      path: 'login',
                    });
                    setOpen(false);
                    navigation.navigate('TlonLogin', {
                      initialLoginMethod: 'phone',
                    });
                  },
                }}
              />
              <ActionSheet.Action
                testID="log-in-with-email"
                action={{
                  title: 'Log in with email',
                  action: () => {
                    trackEvent(AnalyticsEvent.OnboardingPathSelected, {
                      path: 'login',
                    });
                    setOpen(false);
                    navigation.navigate('TlonLogin', {
                      initialLoginMethod: 'email',
                    });
                  },
                }}
              />
            </>
          )}
        </ActionSheet.ActionGroup>
        <ActionSheet.ContentBlock alignItems="center">
          <Pressable
            onPress={() => {
              trackEvent(AnalyticsEvent.OnboardingPathSelected, {
                path: 'connect_ship',
              });
              setOpen(false);
              navigation.navigate('ShipLogin');
            }}
          >
            <TlonText.Text
              color="$secondaryText"
              textDecorationLine="underline"
              textDecorationDistance={10}
            >
              Or configure self hosted
            </TlonText.Text>
          </Pressable>
        </ActionSheet.ContentBlock>
      </LineSheet>
    </View>
  );
};
