import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import NetInfo from '@react-native-community/netinfo';
import { getHostingHeartBeat } from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';

import { prepareLoginHeartbeat, refreshHostingAuth } from '../lib/hostingAuth';

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { fetch: jest.fn() },
}));

jest.mock('@react-native-cookies/cookies', () => ({
  __esModule: true,
  default: {},
}));

jest.mock(
  '@tloncorp/api',
  () => ({
    getHostingHeartBeat: jest.fn(),
  }),
  { virtual: true }
);

jest.mock('@tloncorp/shared', () => ({
  createDevLogger: () => ({
    crumb: jest.fn(),
    error: jest.fn(),
    log: jest.fn(),
    trackEvent: jest.fn(),
  }),
}));

jest.mock('@tloncorp/shared/db', () => ({
  hostingAuthToken: {
    getValue: jest.fn(),
  },
  hostingAuthExpired: {
    getValue: jest.fn(),
    setValue: jest.fn(),
  },
  hostingLastAuthCheck: {
    getValue: jest.fn(),
    setValue: jest.fn(),
  },
  shipInfo: {
    getValue: jest.fn(),
  },
}));

jest.mock('@tloncorp/shared/domain', () => ({
  getConstants: jest.fn(),
}));

const originalDev = __DEV__;
const runtimeGlobal = globalThis as typeof globalThis & { __DEV__: boolean };

describe('refreshHostingAuth', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    runtimeGlobal.__DEV__ = false;
    jest.clearAllMocks();
    jest.mocked(db.shipInfo.getValue).mockResolvedValue({
      authType: 'hosted',
      ship: '~zod',
      shipUrl: 'https://zod.tlon.network',
      authCookie: 'urbauth',
    });
    jest.mocked(db.hostingAuthExpired.getValue).mockResolvedValue(false);
    jest.mocked(db.hostingAuthToken.getValue).mockResolvedValue('session-old');
    jest.mocked(db.hostingLastAuthCheck.getValue).mockResolvedValue(0);
    jest.mocked(db.hostingAuthExpired.setValue).mockResolvedValue();
    jest.mocked(db.hostingLastAuthCheck.setValue).mockResolvedValue();
    jest.mocked(NetInfo.fetch).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    } as unknown as Awaited<ReturnType<typeof NetInfo.fetch>>);
    jest.mocked(getHostingHeartBeat).mockResolvedValue('ok');
  });

  afterAll(() => {
    runtimeGlobal.__DEV__ = originalDev;
  });

  describe('login heartbeat', () => {
    const checkAtStartup = () =>
      refreshHostingAuth({ authType: 'hosted', force: true });

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('checks again if the screen mounted too late', async () => {
      prepareLoginHeartbeat()?.();
      jest.advanceTimersByTime(10_001);
      await expect(checkAtStartup()).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
    });

    it('ignores a request from an unsuccessful ship login', async () => {
      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('expired');
      prepareLoginHeartbeat();
      await expect(checkAtStartup()).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
    });

    it('joins the login heartbeat once and checks again on reconnect', async () => {
      let finish!: (result: 'ok') => void;
      jest.mocked(getHostingHeartBeat).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      const publish = prepareLoginHeartbeat();
      await Promise.resolve();
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(1);
      publish?.();
      const check = checkAtStartup();
      finish('ok');
      await expect(check).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(1);
      await checkAtStartup();
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
    });

    it('applies an expired login heartbeat before starting sync', async () => {
      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('expired');
      prepareLoginHeartbeat()?.();
      await expect(checkAtStartup()).resolves.toBe('expired');
      expect(db.hostingAuthExpired.setValue).toHaveBeenCalledWith(true);
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(1);
    });

    it('checks the new session when the login changed before mount', async () => {
      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('expired');
      const publish = prepareLoginHeartbeat();
      await Promise.resolve();
      jest
        .mocked(db.hostingAuthToken.getValue)
        .mockResolvedValue('replacement');
      publish?.();
      await expect(checkAtStartup()).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
      expect(db.hostingAuthExpired.setValue).not.toHaveBeenCalled();
    });

    it('retries an inconclusive login heartbeat at the gate', async () => {
      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('unknown');
      prepareLoginHeartbeat()?.();
      await expect(checkAtStartup()).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
    });

    it('discards the prepared check if startup is offline', async () => {
      prepareLoginHeartbeat()?.();
      jest.mocked(NetInfo.fetch).mockResolvedValueOnce({
        isConnected: false,
        isInternetReachable: false,
      } as Awaited<ReturnType<typeof NetInfo.fetch>>);
      await expect(checkAtStartup()).resolves.toBe('unknown');
      await expect(checkAtStartup()).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
    });
  });

  it('skips Hosting for self-hosted sessions', async () => {
    await expect(
      refreshHostingAuth({ authType: 'self', force: true })
    ).resolves.toBe('skipped');

    expect(db.hostingAuthExpired.getValue).not.toHaveBeenCalled();
    expect(getHostingHeartBeat).not.toHaveBeenCalled();
  });

  it('returns a previously detected expiration without making a request', async () => {
    runtimeGlobal.__DEV__ = true;
    jest.mocked(db.hostingAuthExpired.getValue).mockResolvedValue(true);

    await expect(refreshHostingAuth({ authType: 'hosted' })).resolves.toBe(
      'expired'
    );

    expect(getHostingHeartBeat).not.toHaveBeenCalled();
  });

  it('persists a newly expired Hosting session', async () => {
    jest.mocked(getHostingHeartBeat).mockResolvedValue('expired');
    jest.spyOn(Date, 'now').mockReturnValue(1234);

    await expect(
      refreshHostingAuth({ authType: 'hosted', force: true })
    ).resolves.toBe('expired');

    expect(db.hostingAuthExpired.setValue).toHaveBeenCalledWith(true);
    expect(db.hostingLastAuthCheck.setValue).toHaveBeenCalledWith(1234);
  });

  it('records a successful refresh', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(5678);

    await expect(
      refreshHostingAuth({ authType: 'hosted', force: true })
    ).resolves.toBe('ok');

    expect(db.hostingAuthExpired.setValue).not.toHaveBeenCalled();
    expect(db.hostingLastAuthCheck.setValue).toHaveBeenCalledWith(5678);
  });

  it.each([
    { result: 'expired' as const, nextToken: 'session-renewed' },
    { result: 'ok' as const, nextToken: '' },
  ])(
    'ignores a stale $result heartbeat after the stored session changes',
    async ({ result, nextToken }) => {
      let finishHeartbeat!: (result: 'expired' | 'ok') => void;
      let startedHeartbeat!: () => void;
      const heartbeatStarted = new Promise<void>((resolve) => {
        startedHeartbeat = resolve;
      });
      jest.mocked(getHostingHeartBeat).mockImplementationOnce(() => {
        startedHeartbeat();
        return new Promise((resolve) => {
          finishHeartbeat = resolve;
        });
      });
      const backgroundCheck = refreshHostingAuth({
        authType: 'hosted',
        force: true,
      });
      await heartbeatStarted;

      jest.mocked(db.hostingAuthToken.getValue).mockResolvedValue(nextToken);
      finishHeartbeat(result);
      await expect(backgroundCheck).resolves.toBe('unknown');
      expect(db.hostingAuthExpired.setValue).not.toHaveBeenCalled();
      expect(db.hostingLastAuthCheck.setValue).not.toHaveBeenCalled();

      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('ok');
      await expect(
        refreshHostingAuth({ authType: 'hosted', force: true })
      ).resolves.toBe('ok');
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
      expect(db.hostingAuthExpired.setValue).not.toHaveBeenCalled();
    }
  );

  it.each(['unknown', 'rejected'])(
    'retries on foreground after an indeterminate background check (%s)',
    async (failure) => {
      let lastCheck = 0;
      jest
        .mocked(db.hostingLastAuthCheck.getValue)
        .mockImplementation(async () => lastCheck);
      jest
        .mocked(db.hostingLastAuthCheck.setValue)
        .mockImplementation(async (value) => {
          lastCheck = typeof value === 'function' ? value(lastCheck) : value;
        });
      jest.spyOn(Date, 'now').mockReturnValue(100_000_000);
      if (failure === 'unknown') {
        jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('unknown');
      } else {
        jest
          .mocked(getHostingHeartBeat)
          .mockRejectedValueOnce(new Error('Timeout'));
      }

      await expect(refreshHostingAuth({ authType: 'hosted' })).resolves.toBe(
        'unknown'
      );
      expect(db.hostingLastAuthCheck.setValue).not.toHaveBeenCalled();
      jest.mocked(getHostingHeartBeat).mockResolvedValueOnce('expired');
      await expect(refreshHostingAuth({ authType: 'hosted' })).resolves.toBe(
        'expired'
      );
      expect(getHostingHeartBeat).toHaveBeenCalledTimes(2);
      expect(db.hostingAuthExpired.setValue).toHaveBeenCalledWith(true);
    }
  );
});
