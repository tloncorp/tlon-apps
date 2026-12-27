import { useLoginBack } from '../../hooks/useLoginBack';
import { checkShipLogin } from '@tloncorp/app/lib/shipProfiles';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getLandscapeAuthCookie } from '@tloncorp/api';
import {
  ACCESS_CODE_REGEX,
  DEFAULT_SHIP_LOGIN_ACCESS_CODE,
  DEFAULT_SHIP_LOGIN_URL,
} from '@tloncorp/app/constants';
import { useShip } from '@tloncorp/app/contexts/ship';
import {
  Field,
  OnboardingKeyboardScrollView,
  OnboardingTextBlock,
  ScreenHeader,
  TextInput,
  TlonText,
  View,
  YStack,
} from '@tloncorp/app/ui';
import { getShipFromCookie } from '@tloncorp/app/utils/ship';
import { transformShipURL } from '@tloncorp/app/utils/string';
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import { storage } from '@tloncorp/shared/db';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

import type { OnboardingStackParamList } from '../../types';

const logger = createDevLogger('ShipLoginScreen', true);

type Props = NativeStackScreenProps<OnboardingStackParamList, 'ShipLogin'>;

type FormData = {
  shipUrl: string;
  accessCode: string;
  eulaAgreed: boolean;
};

export const ShipLoginScreen = ({ navigation }: Props) => {
  const loginBack = useLoginBack(navigation);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formattedShipUrl, setFormattedShipUrl] = useState<
    string | undefined
  >();
  const [remoteError, setRemoteError] = useState<string | undefined>();
  const {
    control,
    setFocus,
    handleSubmit,
    formState: { errors, isValid },
    setValue,
    trigger,
  } = useForm<FormData>({
    defaultValues: {
      shipUrl: DEFAULT_SHIP_LOGIN_URL,
      accessCode: DEFAULT_SHIP_LOGIN_ACCESS_CODE,
      eulaAgreed: false,
    },
  });
  const { setShip } = useShip();
  const { setValue: setFinishingSelfHostedLogin } =
    storage.finishingSelfHostedLogin.useStorageItem();

  const [codevisible, setCodeVisible] = useState(false);

  const isValidUrl = useCallback((url: string) => {
    const urlPattern =
      /^(https?:\/\/)?(localhost|(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})|[\w.-]+\.([a-z]{2,}))(:\d+)?$/i;
    const hostedPattern = /tlon\.network/i;
    if (!urlPattern.test(url)) {
      return false;
    }
    // dev helper: allow logging in to hosted ships with their access code
    if (hostedPattern.test(url) && !__DEV__) {
      return 'hosted';
    }
    return true;
  }, []);

  const handlePressEula = useCallback(() => {
    navigation.navigate('EULA');
  }, [navigation]);

  const onSubmit = handleSubmit(async (params) => {
    const { shipUrl: rawShipUrl, accessCode } = params;
    setIsSubmitting(true);

    storage.eulaAgreed.setValue(true);

    const shipUrl = transformShipURL(rawShipUrl);
    setFormattedShipUrl(shipUrl);
    try {
      const authCookie = await getLandscapeAuthCookie(
        shipUrl,
        accessCode.trim()
      );
      if (authCookie) {
        const shipId = getShipFromCookie(authCookie);
        checkShipLogin(shipId, 'self');
        await setFinishingSelfHostedLogin(true);

        navigation.navigate('SetTelemetry');

        // Delay to allow the transition to telemetry screen via Onboarding navigator to complete
        // before setting auth and potentially triggering a re-render of app.main (which might change nav prop to Root navigator)
        await new Promise((resolve) => setTimeout(resolve, 100));

        setShip({
          ship: shipId,
          shipUrl,
          authCookie,
          authType: 'self',
        });

        const hasSignedUp = await storage.didSignUp.getValue();
        if (!hasSignedUp) {
          logger.trackEvent(AnalyticsEvent.LoggedInBeforeSignup);
        }
      } else {
        setRemoteError(
          "Sorry, we couldn't log in to your ship. It may be busy or offline."
        );
      }
    } catch (err) {
      setRemoteError((err as Error).message);
    }

    setIsSubmitting(false);
  });

  useEffect(() => {
    if (errors.shipUrl && formattedShipUrl) {
      setFocus('shipUrl');
      setValue('shipUrl', formattedShipUrl);
    }
  }, [errors.shipUrl, formattedShipUrl, setFocus, setValue]);

  // dev helper: validate the env-prefilled credentials up front so Connect is
  // enabled without having to visit each field first
  useEffect(() => {
    if (__DEV__ && DEFAULT_SHIP_LOGIN_URL && DEFAULT_SHIP_LOGIN_ACCESS_CODE) {
      trigger();
    }
  }, [trigger]);

  return (
    <View flex={1} backgroundColor="$background">
      <ScreenHeader
        backgroundColor="$background"
        title="Connect Ship"
        loadingSubtitle={isSubmitting ? 'Loading…' : null}
        backAction={loginBack}
        rightControls={
          <ScreenHeader.TextButton
            disabled={!isValid || isSubmitting}
            onPress={onSubmit}
          >
            Connect
          </ScreenHeader.TextButton>
        }
      />
      <OnboardingKeyboardScrollView>
        <YStack gap="$m" paddingHorizontal="$2xl">
          <OnboardingTextBlock>
            <TlonText.Text size="$body" color="$primaryText">
              Connect a self-hosted ship by entering its URL and access code.
            </TlonText.Text>
            {remoteError ? (
              <TlonText.Text size="$body" color="$negativeActionText">
                {remoteError}
              </TlonText.Text>
            ) : null}
          </OnboardingTextBlock>
          <YStack gap="$2xl">
            <Controller
              control={control}
              name="shipUrl"
              rules={{
                required: 'Please enter a valid URL.',
                validate: (value) => {
                  const urlValidation = isValidUrl(value);
                  if (urlValidation === false) {
                    return 'Please enter a valid URL.';
                  }
                  if (urlValidation === 'hosted') {
                    return 'Please log in to your hosted Tlon ship using email and password.';
                  }
                  return true;
                },
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field
                  label="Ship URL"
                  error={errors.shipUrl?.message}
                  paddingTop="$m"
                >
                  <TextInput
                    testID="textInput shipUrl"
                    placeholder="https://sampel-palnet.arvo.network"
                    onBlur={() => {
                      onBlur();
                      trigger('shipUrl');
                    }}
                    onChangeText={onChange}
                    onSubmitEditing={() => setFocus('accessCode')}
                    value={value}
                    keyboardType="url"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    enablesReturnKeyAutomatically
                  />
                </Field>
              )}
            />
            <Controller
              control={control}
              name="accessCode"
              rules={{
                required: 'Please enter a valid access code.',
                pattern: {
                  value: ACCESS_CODE_REGEX,
                  message: 'Please enter a valid access code.',
                },
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field label="Access Code" error={errors.accessCode?.message}>
                  <TextInput
                    testID="textInput accessCode"
                    placeholder="xxxxxx-xxxxxx-xxxxxx-xxxxxx"
                    onBlur={() => {
                      onBlur();
                      trigger('accessCode');
                    }}
                    onChangeText={onChange}
                    onSubmitEditing={() => onSubmit()}
                    value={value}
                    secureTextEntry={!codevisible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="send"
                    enablesReturnKeyAutomatically
                    rightControls={
                      <TextInput.InnerButton
                        label={codevisible ? 'Hide' : 'Show'}
                        onPress={() => setCodeVisible(!codevisible)}
                      />
                    }
                  />
                </Field>
              )}
            />
          </YStack>
          <View padding="$xl">
            <TlonText.Text size="$label/s" color="$tertiaryText">
              By logging in you agree to Tlon&rsquo;s{' '}
              <TlonText.RawText
                pressStyle={{
                  opacity: 0.5,
                }}
                textDecorationLine="underline"
                textDecorationDistance={10}
                onPress={handlePressEula}
              >
                Terms of Service
              </TlonText.RawText>
            </TlonText.Text>
          </View>
        </YStack>
      </OnboardingKeyboardScrollView>
    </View>
  );
};
