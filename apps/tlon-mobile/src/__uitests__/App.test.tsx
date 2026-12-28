import '@tloncorp/ui/config';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { setupDb } from '@tloncorp/app/lib/nativeDb';
import fetchMock from 'jest-fetch-mock';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { act } from 'react-test-renderer';

import App from '../App.main';

// These bridges don't have a native implementation in the Jest app shell.
jest.mock('@react-native-cookies/cookies', () => ({
  clearAll: jest.fn(),
  get: jest.fn(),
}));
jest.mock('@shopify/react-native-skia', () => ({}));
jest.mock('react-native-keyboard-controller', () =>
  require('react-native-keyboard-controller/jest')
);
jest.mock('react-native-transformer-text-input', () => ({
  TransformerTextInput: require('react-native').TextInput,
}));
jest.mock(
  '@mattermost/react-native-paste-input',
  () => require('react-native').TextInput
);
jest.mock('expo-blob', () => ({ Blob: globalThis.Blob }));
jest.mock('@tloncorp/app/ui/components/BrushFlower', () => ({
  BrushFlower: () => null,
}));
jest.mock('expo-audio', () => {
  const player = {
    addListener: () => ({ remove: jest.fn() }),
    pause: jest.fn(),
    replace: jest.fn(),
  };
  return { useAudioPlayer: () => player, setIsAudioActiveAsync: jest.fn() };
});
jest.mock('expo-contacts', () => ({}));
jest.mock('expo-speech-recognition', () => ({}));

describe('App', () => {
  beforeAll(() => {
    setupDb();
  });

  beforeEach(() => {
    jest.useFakeTimers();
    fetchMock.resetMocks();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('renders', async () => {
    fetchMock.enableMocks();

    const user = userEvent.setup();

    const app = await waitFor(() => {
      return render(
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <App />
        </SafeAreaProvider>
      );
    });

    await user.press(await app.findByText('Have an account? Log in'));
    await user.press(await app.findByText('Or configure self hosted'));

    await user.type(
      screen.getByTestId('textInput shipUrl'),
      'http://localhost'
    );
    await user.type(
      screen.getByTestId('textInput accessCode'),
      'sicben-tocdep-shanem-gillis'
    );

    fetchMock.once(async (req) => {
      expect(req.url).toBe('http://localhost/~/login');
      return {
        status: 200,
        headers: {
          'set-cookie': 'urbauth-~botnul-banpex-ravseg-nosduc=',
        },
      };
    });

    await user.press(screen.getByText('Connect'));

    // Wait for animations to complete
    await act(async () => {
      await jest.runAllTimersAsync();
    });

    const telemetry = await screen.findByLabelText(
      'Enable anonymous usage stats'
    );
    expect(telemetry.props.value).toBe(false);
    await user.press(screen.getByText('Next'));
    await act(async () => {
      await jest.runAllTimersAsync();
    });

    // See mock of `AuthenticatedApp` in `jestSetup.tsx`
    expect(screen.queryByText('AuthenticatedApp')).not.toBeNull();
  });
});
