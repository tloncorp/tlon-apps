import { beforeEach, expect, it, jest } from '@jest/globals';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { HostingError } from '@tloncorp/api';
import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import type { PressableProps } from 'react-native';

import { CheckOTPScreen } from '../screens/Onboarding/CheckOTPScreen';
import { RequestPhoneVerifyScreen } from '../screens/Onboarding/RequestPhoneVerifyScreen';
import { TlonLoginScreen } from '../screens/Onboarding/TlonLogin';

const mockRequestCode = jest.fn<() => Promise<void>>();
const mockPhoneVerify = jest.fn<(phone: string) => Promise<void>>();
const mockVerify = jest.fn<() => Promise<void>>();
const navigate = jest.fn();

jest.mock('../lib/OnboardingContext', () => ({
  useOnboardingContext: () => ({
    hostingApi: { requestLoginOtp: mockRequestCode },
    requestPhoneVerify: mockPhoneVerify,
  }),
}));
jest.mock('../lib/signupContext', () => ({ useSignupContext: () => ({}) }));
jest.mock('../lib/hostingAuth', () => ({
  selectRecaptchaPlatform: () => 'ios_test',
}));
jest.mock('../hooks/useRecaptcha', () => ({
  useRecaptcha: () => ({ getToken: async () => 'token' }),
}));
jest.mock('../hooks/useOnboardingHelpers', () => ({
  useOnboardingHelpers: () => ({ handleLogin: mockVerify }),
}));
jest.mock('@tloncorp/app/contexts/branch', () => ({
  useLureMetadata: () => undefined,
  useSignupParams: () => ({}),
}));
jest.mock('@tloncorp/app/utils/posthog', () => ({
  trackOnboardingAction: jest.fn(),
}));
jest.mock('@tloncorp/app/constants', () => ({ EMAIL_REGEX: /.+@.+/ }));
jest.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({ trackEvent: jest.fn(), trackError: jest.fn() }),
}));
jest.mock('@tloncorp/shared/db', () => ({
  storage: { eulaAgreed: { setValue: jest.fn() } },
}));
jest.mock('@tloncorp/shared/store', () => ({ HostingAccountIssue: {} }));
jest.mock(
  '@tloncorp/api',
  () => ({
    HostingError: class extends Error {
      details: { status: number };
      constructor(message: string, details: { status: number }) {
        super(message);
        this.details = details;
      }
    },
  }),
  { virtual: true }
);

jest.mock('expo-localization', () => ({
  getLocales: () => [{ regionCode: 'US' }],
}));
jest.mock('react-native-country-codes-picker', () => ({
  CountryPicker: () => null,
}));
jest.mock('react-native-transformer-text-input', () => ({
  TransformerTextInput: require('react-native').TextInput,
}));
jest.mock('@tamagui/core', () => ({
  _withStableStyle: (component: unknown) => component,
}));
jest.mock('tamagui', () => {
  const { View, Text } = require('react-native');
  const color = { val: '#000' };
  return {
    View,
    Text,
    XStack: View,
    YStack: View,
    useTheme: () => ({
      border: color,
      background: color,
      primaryText: color,
      secondaryText: color,
    }),
  };
});
jest.mock('@tloncorp/app/ui/components/Form/Field', () => {
  const { View, Text } = require('react-native');
  return {
    Field: ({ children, error }: PropsWithChildren<{ error?: string }>) => (
      <View>
        {children}
        {error && <Text>{error}</Text>}
      </View>
    ),
  };
});
jest.mock('@tloncorp/app/ui', () => {
  const { View, Text, TextInput, Pressable } = require('react-native');
  const ScreenHeader = ({ rightControls }: { rightControls: ReactNode }) => (
    <View>{rightControls}</View>
  );
  ScreenHeader.TextButton = Text;
  return {
    View,
    YStack: View,
    TextInput,
    Pressable,
    ScreenHeader,
    TlonText: { Text, RawText: Text },
    Field: View,
    OnboardingKeyboardScrollView: View,
    OnboardingTextBlock: View,
  };
});
jest.mock('@tloncorp/ui', () => {
  const { Pressable, Text } = require('react-native');
  return {
    Button: ({ label, ...props }: PressableProps & { label: string }) => (
      <Pressable accessibilityRole="button" {...props}>
        <Text>{label}</Text>
      </Pressable>
    ),
  };
});

const number = '+12025550123';
const loginProps = {
  navigation: { navigate },
  route: {},
} as unknown as ComponentProps<typeof TlonLoginScreen>;
const codeProps = {
  navigation: { navigate },
  route: { params: { mode: 'login', otpMethod: 'phone', phoneNumber: number } },
} as unknown as ComponentProps<typeof CheckOTPScreen>;
const send = (disabled = false) =>
  screen.getByRole('button', { name: 'Send code to log in', disabled });
const phone = () => screen.getByLabelText('Phone number');
const code = () => screen.getByLabelText(/confirmation code/);
const failure = (status: number) =>
  new HostingError('Request failed', {
    status,
    method: 'POST',
    path: '/v1/request-otp',
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockPhoneVerify.mockReset();
  mockVerify.mockReset();
  mockRequestCode.mockReset();
});

it('discards errors and the hidden phone number when switching methods', async () => {
  mockRequestCode.mockRejectedValueOnce(failure(404));
  render(<TlonLoginScreen {...loginProps} />);
  fireEvent.changeText(phone(), number);
  await waitFor(() => expect(send()).toBeTruthy());
  fireEvent.press(send());
  await screen.findByText(/no phone number/);
  fireEvent.press(screen.getByText(/Normally log in/));
  expect(screen.queryByText(/no phone number/)).toBeNull();
  fireEvent.press(screen.getByText(/phone number instead/));
  await waitFor(() => expect(send(true)).toBeTruthy());
  expect(phone().props.defaultValue).toBe('+1 ');
  expect(navigate).not.toHaveBeenCalled();
});

it.each(['phone', 'email'])(
  'accepts a recent code on a rate-limited %s login',
  async (method) => {
    mockRequestCode.mockRejectedValueOnce(failure(429));
    render(<TlonLoginScreen {...loginProps} />);
    if (method === 'email')
      fireEvent.press(screen.getByText(/Normally log in/));
    const email = 'test@example.com';
    fireEvent.changeText(
      method === 'email' ? screen.getByTestId('email-input') : phone(),
      method === 'email' ? email : number
    );
    await waitFor(() => expect(send()).toBeTruthy());
    fireEvent.press(send());
    await waitFor(() =>
      expect(navigate).toHaveBeenCalledWith('CheckOTP', {
        mode: 'login',
        otpMethod: method,
        useRecentCode: true,
        ...(method === 'email' ? { email } : { phoneNumber: number }),
      })
    );
    expect(mockRequestCode).toHaveBeenCalledTimes(1);
  }
);

it('verifies once per completed code and accepts a correction after failure', async () => {
  let reject!: (error: Error) => void;
  mockVerify.mockImplementationOnce(
    () =>
      new Promise<void>((_, fail) => {
        reject = fail;
      })
  );
  render(<CheckOTPScreen {...codeProps} />);
  await act(async () => {
    fireEvent.changeText(code(), '123456');
    fireEvent.changeText(code(), '1234567');
  });
  expect(mockVerify).toHaveBeenCalledTimes(1);
  await act(async () => reject(failure(401)));
  expect(screen.getByText(/incorrect or expired/)).toBeTruthy();
  fireEvent.changeText(code(), '12345');
  expect(screen.queryByText(/incorrect or expired/)).toBeNull();
  fireEvent.changeText(code(), '123457');
  await waitFor(() =>
    expect(mockVerify).toHaveBeenLastCalledWith(
      expect.objectContaining({ otp: '123457' })
    )
  );
});

it.each([
  ['123456', '123456'],
  ['123456123456', '123456'],
  ['123456654321', '654321'],
])(
  'accepts a pasted code after a temporary verification failure (%s)',
  async (input, expected) => {
    mockVerify.mockRejectedValueOnce(failure(503));
    render(<CheckOTPScreen {...codeProps} />);
    fireEvent.changeText(code(), '123456');
    await screen.findByText('Request failed');
    fireEvent.changeText(code(), '1234567');
    expect(mockVerify).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Request failed')).toBeTruthy();
    fireEvent.changeText(code(), input);
    await waitFor(() => expect(mockVerify).toHaveBeenCalledTimes(2));
    expect(mockVerify).toHaveBeenLastCalledWith(
      expect.objectContaining({ otp: expected })
    );
    expect(screen.queryByText('Request failed')).toBeNull();
  }
);

it('only clears the input after a successful resend', async () => {
  mockRequestCode
    .mockRejectedValueOnce(failure(503))
    .mockResolvedValueOnce(undefined);
  render(<CheckOTPScreen {...codeProps} />);
  fireEvent.changeText(code(), '9');
  fireEvent.press(screen.getByText('Request a new code'));
  await screen.findByText(/couldn’t send/);
  expect(screen.getByText('9')).toBeTruthy();
  fireEvent.press(screen.getByText('Request a new code'));
  await screen.findByText(/new code was sent/);
  expect(screen.queryByText('9')).toBeNull();
});

it('explains incomplete phone numbers when requesting verification', async () => {
  const props = {
    navigation: { navigate },
    route: { params: { mode: 'login' } },
  } as unknown as ComponentProps<typeof RequestPhoneVerifyScreen>;
  render(<RequestPhoneVerifyScreen {...props} />);
  for (const value of ['', '+1 202']) {
    await act(async () => {
      fireEvent.changeText(phone(), value);
      fireEvent.press(screen.getByText('Next'));
    });
    expect(screen.getByText('Please enter a valid phone number.')).toBeTruthy();
    expect(mockPhoneVerify).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  }
  fireEvent.changeText(phone(), number);
  fireEvent.press(screen.getByText('Next'));
  await waitFor(() =>
    expect(navigate).toHaveBeenCalledWith('CheckVerify', {
      phoneNumber: number,
      mode: 'login',
    })
  );
  expect(mockPhoneVerify).toHaveBeenCalledTimes(1);
  expect(mockPhoneVerify).toHaveBeenCalledWith(number);
});
