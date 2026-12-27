import { useLoginBack } from '../../hooks/useLoginBack';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HostingError } from '@tloncorp/api';
import {
  DEFAULT_ONBOARDING_PHONE_NUMBER,
  DEFAULT_TLON_LOGIN_EMAIL,
  DEFAULT_TLON_LOGIN_PASSWORD,
  EMAIL_REGEX,
} from '@tloncorp/app/constants';
import {
  Field,
  OnboardingKeyboardScrollView,
  OnboardingTextBlock,
  Pressable,
  ScreenHeader,
  TextInput,
  TlonText,
  View,
  YStack,
} from '@tloncorp/app/ui';
import { createDevLogger } from '@tloncorp/shared';
import { Button } from '@tloncorp/ui';
import { useCallback, useEffect, useState } from 'react';
import { Controller, useForm, useFormState } from 'react-hook-form';

import { PhoneNumberInput } from '../../components/OnboardingInputs';
import { useRecaptcha } from '../../hooks/useRecaptcha';
import { useOnboardingContext } from '../../lib/OnboardingContext';
import { selectRecaptchaPlatform } from '../../lib/hostingAuth';
import { useSignupContext } from '../../lib/signupContext';
import type { OnboardingStackParamList } from '../../types';

const logger = createDevLogger('TlonLoginScreen', true);

type Props = NativeStackScreenProps<OnboardingStackParamList, 'TlonLogin'>;

type PhoneFormData = {
  phoneNumber: string;
};

type EmailFormData = {
  email: string;
};

export const TlonLoginScreen = ({ navigation, route }: Props) => {
  const [otpMethod, setOtpMethod] = useState<'phone' | 'email'>(
    route.params?.initialLoginMethod ?? 'phone'
  );
  const loginBack = useLoginBack(navigation);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [remoteError, setRemoteError] = useState<string | undefined>();
  const { hostingApi } = useOnboardingContext();

  const signupContext = useSignupContext();
  const recaptcha = useRecaptcha();

  const handlePressEmailSignup = useCallback(() => {
    setOtpMethod((curr) => (curr === 'phone' ? 'email' : 'phone'));
  }, []);

  const handlePressEula = useCallback(() => {
    navigation.navigate('EULA');
  }, [navigation]);

  // dev helper: if password prefill set, skip this screen
  useEffect(() => {
    if (DEFAULT_TLON_LOGIN_PASSWORD) {
      navigation.navigate('TlonLoginLegacy');
    }
  }, [navigation]);

  const phoneForm = useForm<PhoneFormData>({
    defaultValues: {
      phoneNumber: DEFAULT_ONBOARDING_PHONE_NUMBER ?? '',
    },
  });

  const emailForm = useForm<EmailFormData>({
    defaultValues: {
      email: DEFAULT_TLON_LOGIN_EMAIL ?? '',
    },
  });
  const { isValid: isPhoneValid } = useFormState({
    control: phoneForm.control,
  });
  const { errors: emailErrors, isValid: isEmailValid } = useFormState({
    control: emailForm.control,
  });

  const onSubmit = useCallback(async () => {
    setIsSubmitting(true);
    try {
      const recaptchaToken = await recaptcha.getToken();
      if (!recaptchaToken) {
        setRemoteError(
          `We're having trouble confirming you're human. (reCAPTCHA)`
        );
        return;
      }

      if (otpMethod === 'phone') {
        await phoneForm.handleSubmit(async ({ phoneNumber }) => {
          try {
            await hostingApi.requestLoginOtp({
              phoneNumber,
              recaptchaToken,
              platform: selectRecaptchaPlatform(),
            });
          } catch (err) {
            if (err instanceof HostingError) {
              if (err.details.status === 429) {
                // Rate limited, must have received one recently so proceed
              }
              if (err.details.status === 404) {
                setRemoteError(
                  `There's no phone number associated with this account.`
                );
                return;
              }
            }
            setRemoteError('Something went wrong. Please try again.');
            return;
          }

          logger.trackEvent('Initiated login', { type: 'phone', phoneNumber });
          navigation.navigate('CheckOTP', {
            mode: 'login',
            otpMethod: 'phone',
            phoneNumber,
          });
        })();
      } else {
        await emailForm.handleSubmit(async ({ email }) => {
          try {
            await hostingApi.requestLoginOtp({
              email,
              recaptchaToken,
              platform: selectRecaptchaPlatform(),
            });
          } catch (err) {
            if (err instanceof HostingError) {
              if (err.details.status === 429) {
                // Rate limited, must have received one recently so proceed
              }
              if (err.details.status === 404) {
                setRemoteError(
                  'There is no account associated with this email.'
                );
                return;
              }
            }
            setRemoteError('Something went wrong. Please try again.');
            return;
          }
          logger.trackEvent('Initiated login', { type: 'email', email });
          navigation.navigate('CheckOTP', {
            mode: 'login',
            otpMethod: 'email',
            email,
          });
        })();
      }
    } catch (err) {
      if (err instanceof HostingError) {
        if (err.details.status === 404) {
          setRemoteError(
            `Cannot log in. Are you sure you signed up with this ${otpMethod === 'phone' ? 'phone number' : 'email'}?`
          );
          return;
        }
      } else {
        logger.trackError('Error initializing Tlon login', err);
      }
      setRemoteError('Something went wrong. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  }, [emailForm, hostingApi, otpMethod, navigation, phoneForm, recaptcha]);

  const goBack = useCallback(() => {
    signupContext.clear();
    loginBack();
  }, [loginBack, signupContext]);

  return (
    <View flex={1} backgroundColor="$background">
      <ScreenHeader
        title="Sato Login"
        loadingSubtitle={isSubmitting ? 'Loading…' : null}
        backgroundColor="$background"
        backAction={goBack}
      />
      <OnboardingKeyboardScrollView>
        <YStack gap="$2xl" paddingHorizontal="$2xl" paddingVertical="$l">
          <OnboardingTextBlock>
            <TlonText.Text size="$body" color="$primaryText">
              Enter the {otpMethod === 'phone' ? 'phone number' : 'email'}{' '}
              associated with your Sato account.
            </TlonText.Text>
            <TlonText.Text size="$body" color="$negativeActionText">
              {remoteError}
            </TlonText.Text>
          </OnboardingTextBlock>
          <YStack display="flex" gap="$m">
            {otpMethod === 'phone' ? (
              <PhoneNumberInput form={phoneForm} />
            ) : (
              <Controller
                control={emailForm.control}
                rules={{
                  required: 'Please enter a valid email address.',
                  pattern: {
                    value: EMAIL_REGEX,
                    message: 'Please enter a valid email address.',
                  },
                }}
                render={({ field: { onChange, onBlur, value } }) => (
                  <Field label="Email" error={emailErrors.email?.message}>
                    <TextInput
                      placeholder="Email Address"
                      onBlur={() => {
                        onBlur();
                        emailForm.trigger('email');
                      }}
                      onChangeText={onChange}
                      value={value}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="next"
                      enablesReturnKeyAutomatically
                      onSubmitEditing={onSubmit}
                      testID="email-input"
                    />
                  </Field>
                )}
                name="email"
              />
            )}

            <Button
              onPress={onSubmit}
              loading={isSubmitting}
              disabled={
                isSubmitting ||
                (otpMethod === 'phone' ? !isPhoneValid : !isEmailValid)
              }
              label="Send code to log in"
              centered
            />

            <TlonText.Text
              textAlign="center"
              size="$label/s"
              color="$tertiaryText"
              marginTop="$m"
            >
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
          </YStack>
          <View>
            {otpMethod === 'email' ? (
              <>
                <TlonText.Text
                  color="$secondaryText"
                  marginTop="$xl"
                  textAlign="center"
                >
                  We&apos;ll email you a 6-digit code to log in.
                </TlonText.Text>
                <Pressable
                  testID="or-use-password"
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Or, log in with a password"
                  pressStyle={{
                    opacity: 0.5,
                  }}
                  onPress={() => navigation.navigate('TlonLoginLegacy')}
                  marginTop="$s"
                >
                  <TlonText.Text
                    color="$secondaryText"
                    textDecorationLine="underline"
                    textDecorationDistance={10}
                    textAlign="center"
                  >
                    Or, log in with a password
                  </TlonText.Text>
                </Pressable>
                <TlonText.Text
                  color="$secondaryText"
                  onPress={handlePressEmailSignup}
                  marginTop="$xl"
                  textDecorationLine="underline"
                  textDecorationDistance={10}
                  textAlign="center"
                >
                  Log in with phone number instead
                </TlonText.Text>
              </>
            ) : (
              <TlonText.Text
                size="$label/s"
                color="$secondaryText"
                textAlign="center"
                onPress={handlePressEmailSignup}
                marginTop="$xl"
                textDecorationLine="underline"
                textDecorationDistance={10}
              >
                Normally log in with email?
              </TlonText.Text>
            )}
          </View>
        </YStack>
      </OnboardingKeyboardScrollView>
    </View>
  );
};
