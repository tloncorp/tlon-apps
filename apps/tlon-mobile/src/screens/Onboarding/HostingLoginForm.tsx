import { HostingError, type HostingLogin } from '@tloncorp/api';
import {
  DEFAULT_TLON_LOGIN_EMAIL,
  DEFAULT_TLON_LOGIN_PASSWORD,
  EMAIL_REGEX,
  RECAPTCHA_SITE_KEY,
} from '@tloncorp/app/constants';
import { shipProfiles } from '@tloncorp/app/lib/shipProfiles';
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
import { AnalyticsEvent, createDevLogger } from '@tloncorp/shared';
import { storage } from '@tloncorp/shared/db';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';

type FormData = {
  email: string;
  password: string;
};

const logger = createDevLogger('TlonLoginScreen', true);

type LoginProps = {
  onLogin: (login: HostingLogin) => Promise<void>;
} & (
  | {
      reconnect?: false;
      back: () => void;
      showTerms: () => void;
      forgotPassword: (email: string) => void;
    }
  | { reconnect: true; ship: string; logout: () => void | Promise<void> }
);

export function HostingLoginForm(props: LoginProps) {
  const [useCode, setUseCode] = useState(false);
  return (
    <Credentials
      key={useCode ? 'code' : 'password'}
      {...props}
      useCode={useCode}
      toggle={() => setUseCode(!useCode)}
    />
  );
}

function Credentials(
  props: LoginProps & { useCode: boolean; toggle: () => void }
) {
  const { useCode } = props;
  const identifier = useCode ? 'Email or phone with country code' : 'Email';
  const secret = useCode ? 'Login code' : 'Password';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [remoteError, setRemoteError] = useState<string | undefined>();
  const {
    control,
    setFocus,
    handleSubmit,
    formState: { errors, isValid },
    getValues,
    trigger,
  } = useForm<FormData>({
    defaultValues: {
      email: props.reconnect ? '' : DEFAULT_TLON_LOGIN_EMAIL,
      password: useCode || props.reconnect ? '' : DEFAULT_TLON_LOGIN_PASSWORD,
    },
    mode: 'onChange',
  });
  const [passwordVisible, setPasswordVisible] = useState(false);

  const onSubmit = handleSubmit(async ({ email, password }) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setRemoteError(undefined);
    try {
      if (!props.reconnect) await storage.eulaAgreed.setValue(true);
      await props.onLogin(
        useCode
          ? {
              ...(email.startsWith('+') ? { phoneNumber: email } : { email }),
              otp: password,
            }
          : { email, password }
      );
    } catch (err) {
      logger.trackError(AnalyticsEvent.LoginAnomaly, {
        error: err,
        context: 'Failed legacy login',
      });
      if (err instanceof HostingError && err.details.status === 401) {
        setRemoteError(
          useCode
            ? 'The code is incorrect or expired.'
            : 'Incorrect email or password.'
        );
      } else {
        logger.trackError(`Error Logging In`, {
          error: err,
          details: err.details,
        });
        setRemoteError(err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  });

  return (
    <View flex={1} backgroundColor="$background">
      <ScreenHeader
        title={props.reconnect ? 'Reconnect' : 'Tlon Hosting'}
        loadingSubtitle={isSubmitting ? 'Loading…' : null}
        backgroundColor="$background"
        backAction={props.reconnect ? undefined : props.back}
        leftControls={
          props.reconnect ? (
            <ScreenHeader.TextButton
              disabled={isSubmitting}
              onPress={props.logout}
            >
              Log out
            </ScreenHeader.TextButton>
          ) : undefined
        }
        rightControls={
          <ScreenHeader.TextButton
            disabled={isSubmitting || !isValid}
            onPress={onSubmit}
          >
            Submit
          </ScreenHeader.TextButton>
        }
      />
      <OnboardingKeyboardScrollView>
        <YStack gap="$m" paddingHorizontal="$2xl">
          <OnboardingTextBlock>
            <TlonText.Text size="$body" color="$primaryText">
              {props.reconnect && `Sign back in to ${props.ship}. `}
              {useCode
                ? 'Enter a six-digit login code you requested from Tlon for this account. This preview can verify a code but can’t send one.'
                : 'Enter the email and password for your Tlon Hosting account.'}
            </TlonText.Text>
            <TlonText.Text size="$body" color="$negativeActionText">
              {remoteError}
            </TlonText.Text>
          </OnboardingTextBlock>

          <YStack gap="$2xl">
            <Controller
              control={control}
              rules={{
                required: 'Enter your account details.',
                validate: (value) =>
                  EMAIL_REGEX.test(value) ||
                  (useCode && /^\+[1-9]\d{6,14}$/.test(value)) ||
                  (useCode
                    ? 'Enter an email or a phone number with the country code.'
                    : 'Please enter a valid email address.'),
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field
                  label={identifier}
                  error={errors.email?.message}
                  paddingTop="$m"
                >
                  <TextInput
                    testID="email-input-legacy"
                    placeholder={useCode ? 'Email or +1…' : 'Email Address'}
                    onBlur={() => {
                      onBlur();
                      trigger('email');
                    }}
                    onChangeText={onChange}
                    onSubmitEditing={() => setFocus('password')}
                    value={value}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="next"
                    enablesReturnKeyAutomatically
                  />
                </Field>
              )}
              name="email"
            />
            <Controller
              control={control}
              rules={{
                required: useCode
                  ? 'Enter your code.'
                  : 'Please enter a password.',
                validate: (value) =>
                  !useCode ||
                  /^\d{6}$/.test(value) ||
                  'Enter a six-digit login code.',
              }}
              render={({ field: { onChange, onBlur, value } }) => (
                <Field label={secret} error={errors.password?.message}>
                  <TextInput
                    testID="password-input-legacy"
                    placeholder={secret}
                    keyboardType={useCode ? 'number-pad' : 'default'}
                    autoComplete={
                      useCode ? 'one-time-code' : 'current-password'
                    }
                    onBlur={() => {
                      onBlur();
                      trigger('password');
                    }}
                    onChangeText={onChange}
                    onSubmitEditing={() => onSubmit()}
                    value={value}
                    secureTextEntry={!passwordVisible}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="send"
                    enablesReturnKeyAutomatically
                    rightControls={
                      <TextInput.InnerButton
                        label={passwordVisible ? 'Hide' : 'Show'}
                        onPress={() => setPasswordVisible(!passwordVisible)}
                      />
                    }
                  />
                </Field>
              )}
              name="password"
            />
            {!props.reconnect && (
              <View paddingBottom="$m">
                <TlonText.Text
                  size="$label/s"
                  color="$tertiaryText"
                  textAlign="center"
                >
                  By logging in you agree to Tlon&rsquo;s{' '}
                  <TlonText.RawText
                    pressStyle={{
                      opacity: 0.5,
                    }}
                    textDecorationLine="underline"
                    textDecorationDistance={10}
                    onPress={props.showTerms}
                  >
                    Terms of Service
                  </TlonText.RawText>
                </TlonText.Text>
              </View>
            )}
            {shipProfiles && !RECAPTCHA_SITE_KEY && (
              <TlonText.Text
                size="$label/m"
                color="$primaryText"
                textAlign="center"
                onPress={isSubmitting ? undefined : props.toggle}
                accessibilityRole="button"
              >
                {useCode ? 'Use a password' : 'I already have a login code'}
              </TlonText.Text>
            )}
            {!props.reconnect && !useCode && (
              <TlonText.Text
                size="$label/m"
                color="$secondaryText"
                textAlign="center"
                onPress={() => props.forgotPassword(getValues('email'))}
              >
                Forgot password?
              </TlonText.Text>
            )}
          </YStack>
        </YStack>
      </OnboardingKeyboardScrollView>
    </View>
  );
}
