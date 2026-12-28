import '@tloncorp/ui/config';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import {
  cleanup,
  render,
  screen,
  userEvent,
  waitFor,
} from '@testing-library/react-native';
import { setupDb } from '@tloncorp/app/lib/nativeDb';
import { queryClient } from '@tloncorp/shared/db';
import fetchMock from 'jest-fetch-mock';
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from 'react-native-safe-area-context';
import { act } from 'react-test-renderer';

// These bridges don't have a native implementation in the Jest app shell.
jest.mock('../lib/backgroundSync', () => ({
  registerBackgroundSyncTask: jest.fn(),
}));
jest.mock('@sentry/react-native', () => ({
  withScope: jest.fn(),
  captureException: jest.fn(),
  captureEvent: jest.fn(),
  setUser: jest.fn(),
}));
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

// The splash screen starts its fallback timer during module initialization.
jest.useFakeTimers();
const { default: App } =
  jest.requireActual<typeof import('../App.main')>('../App.main');

describe('App', () => {
  beforeAll(() => {
    setupDb();
  });

  beforeEach(() => {
    fetchMock.resetMocks();
  });

  afterEach(() => {
    // Unmount before restoring real timers so query cleanup cannot keep Jest alive.
    cleanup();
    queryClient.clear();
    jest.clearAllTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('signs in to a self-hosted account with anonymous stats off by default', async () => {
    fetchMock.enableMocks();

    const user = userEvent.setup();

    const app = await waitFor(() => {
      return render(
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <App />
        </SafeAreaProvider>
      );
    });

    await user.press(
      await app.findByRole('button', { name: 'Have an account? Log in' })
    );
    await user.press(
      await app.findByRole('button', { name: 'Or configure self hosted' })
    );

    await user.type(screen.getByLabelText('Ship URL'), 'http://localhost');
    expect(screen.getByRole('button', { name: 'Show' })).toBeTruthy();
    await user.type(
      screen.getByLabelText('Access code'),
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

    await user.press(screen.getByRole('button', { name: 'Connect' }));

    // Wait for animations to complete
    await act(async () => {
      await jest.runAllTimersAsync();
    });

    const telemetry = await screen.findByLabelText(
      'Enable anonymous usage stats'
    );
    expect(telemetry.props.value).toBe(false);
    await user.press(screen.getByRole('button', { name: 'Next' }));
    await act(async () => {
      await jest.runAllTimersAsync();
    });

    // See mock of `AuthenticatedApp` in `jestSetup.tsx`
    expect(screen.queryByText('AuthenticatedApp')).not.toBeNull();
  });
});
