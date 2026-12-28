import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HostingError } from '@tloncorp/api';
import {
  useLureMetadata,
  useSignupParams,
} from '@tloncorp/app/contexts/branch';
import { ScreenHeader, TlonText, View, YStack } from '@tloncorp/app/ui';
import { trackOnboardingAction } from '@tloncorp/app/utils/posthog';
import {
  AnalyticsEvent,
  AnalyticsSeverity,
  createDevLogger,
} from '@tloncorp/shared';
import { storage } from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo, useRef, useState } from 'react';

import { OTPInput } from '../../components/OnboardingInputs';
import { useOnboardingHelpers } from '../../hooks/useOnboardingHelpers';
import { useRecaptcha } from '../../hooks/useRecaptcha';
import { useOnboardingContext } from '../../lib/OnboardingContext';
import {
  clearHostingNativeCookie,
  selectRecaptchaPlatform,
} from '../../lib/hostingAuth';
import { useSignupContext } from '../../lib/signupContext';
import type { OnboardingStackParamList } from '../../types';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'CheckOTP'>;

const EMAIL_CODE_LENGTH = 6;
const PHONE_CODE_LENGTH = 6;

const logger = createDevLogger('CheckOTP', true);

export const CheckOTPScreen = ({ navigation, route: { params } }: Props) => {
  const [otp, setOtp] = useState<string[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);
  const inFlight = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [notice, setNotice] = useState(
    params.useRecentCode
      ? 'We can’t send a new code yet. Enter the most recent code you received.'
      : undefined
  );
  const { hostingApi, signUpHostedUser } = useOnboardingContext();
  const signupContext = useSignupContext();
  const signupParams = useSignupParams();
  const { handleLogin } = useOnboardingHelpers();
  const { otpMethod, mode } = params;
  const recaptcha = useRecaptcha();
  const codeLength =
    otpMethod === 'email' ? EMAIL_CODE_LENGTH : PHONE_CODE_LENGTH;
  const inviteMetadata = useLureMetadata();

  const accountCreds = useMemo(
    () => ({
      phoneNumber:
        otpMethod === 'phone'
          ? (params.phoneNumber ?? signupContext.phoneNumber!)
          : undefined,
      email:
        otpMethod === 'email'
          ? (params.email ?? signupContext.email!)
          : undefined,
    }),
    [
      otpMethod,
      params.email,
      params.phoneNumber,
      signupContext.email,
      signupContext.phoneNumber,
    ]
  );

  const handleSignup = useCallback(
    async (otp: string) => {
      try {
        const token = await recaptcha.getToken();
        if (!token) {
          setError(`We're having trouble confirming you're human. (reCAPTCHA)`);
          throw new Error('reCAPTCHA token not available');
        }
        const recaptchaInfo = {
          token,
          platform: selectRecaptchaPlatform(),
        };

        const maybeAccountIssue = await signUpHostedUser({
          otp,
          inviteId: signupParams.lureId,
          priorityToken: signupParams.priorityToken,
          recaptcha: recaptchaInfo,
          ...accountCreds,
        });

        // clear hosting cookie since we manage manually
        await clearHostingNativeCookie();

        trackOnboardingAction({
          actionName: 'Verification Submitted',
          ...accountCreds,
        });
        trackOnboardingAction({
          actionName: 'Account Created',
          lure: signupParams.lureId,
          inviteId: inviteMetadata?.id,
          inviteType: inviteMetadata?.inviteType,
          invitedGroupId: inviteMetadata?.invitedGroupId,
          invitedGroupTitle: inviteMetadata?.invitedGroupTitle,
          inviterNickname: inviteMetadata?.inviterNickname,
          inviterUserId: inviteMetadata?.inviterUserId,
          ...accountCreds,
        });

        return maybeAccountIssue;
      } catch (err) {
        logger.trackError('Error signing up user', {
          error: err,
          severity: AnalyticsSeverity.Critical,
          ...accountCreds,
        });
        throw err;
      }
    },
    [
      accountCreds,
      inviteMetadata,
      recaptcha,
      signUpHostedUser,
      signupParams.lureId,
      signupParams.priorityToken,
    ]
  );

  const handleSubmit = useCallback(
    async (code: string) => {
      inFlight.current = true;
      setIsSubmitting(true);
      try {
        await storage.eulaAgreed.setValue(true);
        if (mode === 'signup') {
          const maybeAccountIssue = await handleSignup(code);
          if (
            maybeAccountIssue === store.HostingAccountIssue.RequiresVerification
          ) {
            navigation.navigate('RequestPhoneVerify', { mode: params.mode });
            return;
          }
          if (maybeAccountIssue === store.HostingAccountIssue.NoInventory) {
            logger.trackError(AnalyticsEvent.SignupFailedInventoryCheck, {
              severity: AnalyticsSeverity.Critical,
              hadInvite: Boolean(inviteMetadata?.id),
            });
            navigation.navigate('JoinWaitList', {});
            return;
          }
          signupContext.kickOffBootSequence();
          navigation.navigate('SetNickname');
        } else {
          await handleLogin({ otp: code, ...accountCreds });
        }
      } catch (e) {
        const SIGNUP_OTP_INCORRECT_STATUS = 400;
        const LOGIN_OTP_INCORRECT_STATUS = 401;
        if (
          e instanceof HostingError &&
          [SIGNUP_OTP_INCORRECT_STATUS, LOGIN_OTP_INCORRECT_STATUS].includes(
            e.details.status ?? 0
          )
        ) {
          setError('Confirmation code is incorrect or expired.');
        } else {
          setError(e.message);
          logger.trackError(
            `Error ${mode === 'signup' ? 'Signing Up' : 'Logging In'}`,
            {
              error: e,
              details: e.details,
            }
          );
        }
      } finally {
        inFlight.current = false;
        setIsSubmitting(false);
      }
    },
    [
      accountCreds,
      handleLogin,
      handleSignup,
      mode,
      navigation,
      params.mode,
      signupContext,
      inviteMetadata?.id,
    ]
  );

  const handleCodeChanged = useCallback(
    (nextCode: string[]) => {
      // The input can fire again before React commits the disabled state.
      if (inFlight.current || nextCode.join('') === otp.join('')) {
        return;
      }
      setError(undefined);
      setNotice(undefined);
      setOtp(nextCode);
      if (nextCode.length === codeLength && nextCode.every(Boolean)) {
        void handleSubmit(nextCode.join(''));
      }
    },
    [codeLength, handleSubmit, otp]
  );

  const handleResend = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setIsResending(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const recaptchaToken = await recaptcha.getToken();
      if (!recaptchaToken) {
        setError(`We're having trouble confirming you're human. (reCAPTCHA)`);
        return;
      }
      const apiCall =
        mode === 'signup'
          ? hostingApi.requestSignupOtp
          : hostingApi.requestLoginOtp;
      await apiCall({
        ...accountCreds,
        recaptchaToken,
        platform: selectRecaptchaPlatform(),
      });
      setOtp([]);
      setNotice('A new code was sent.');
    } catch (err) {
      if (err instanceof HostingError && err.details.status === 429) {
        logger.trackEvent('OTP re-request rate limited');
        setError('Please wait before requesting another code.');
      } else {
        setError('We couldn’t send a new code. Please try again.');
        logger.trackError('Error requesting OTP resend', err);
      }
    } finally {
      inFlight.current = false;
      setIsResending(false);
    }
  };

  return (
    <View flex={1} backgroundColor="$background">
      <ScreenHeader
        title={mode === 'login' ? 'Sato Login' : 'Confirm Code'}
        loadingSubtitle={isSubmitting ? 'Loading…' : null}
        backgroundColor="$background"
        backAction={() => navigation.goBack()}
      />
      <YStack padding="$2xl" gap="$6xl">
        <OTPInput
          value={otp}
          length={codeLength}
          onChange={handleCodeChanged}
          mode={otpMethod}
          error={error}
          editable={!isSubmitting && !isResending}
        />
        {notice && (
          <TlonText.Text aria-live="polite" size="$body" textAlign="center">
            {notice}
          </TlonText.Text>
        )}
        <TlonText.Text
          accessibilityRole="button"
          disabled={isSubmitting || isResending}
          size="$label/m"
          textAlign="center"
          onPress={handleResend}
          pressStyle={{ opacity: 0.5 }}
        >
          {isResending ? 'Sending…' : 'Request a new code'}
        </TlonText.Text>
      </YStack>
    </View>
  );
};
