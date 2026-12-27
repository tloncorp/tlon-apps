import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import { configureUrbitClient } from '@tloncorp/app/hooks/useConfigureUrbitClient';
import {
  abandonDbInit,
  ensureDbReadyForBackgroundSync,
} from '@tloncorp/app/lib/nativeDb';
import { discoverContactsAndNotify } from '@tloncorp/app/lib/notifications';
import { getShipDirectory } from '@tloncorp/app/lib/shipProfiles';
import { createDevLogger, syncSince } from '@tloncorp/shared';
import { storage, type ShipInfo } from '@tloncorp/shared/db';
import * as TaskManager from 'expo-task-manager';

import {
  DB_READY_TIMEOUT_MS,
  initializeBackgroundSync,
} from '../lib/backgroundSync';
import { refreshHostingAuth } from '../lib/hostingAuth';

jest.mock('@tloncorp/app/lib/shipProfiles', () => ({
  getShipDirectory: jest.fn(),
}));

jest.mock('@tloncorp/app/hooks/useConfigureUrbitClient', () => ({
  configureUrbitClient: jest.fn(),
}));
jest.mock('@tloncorp/app/lib/nativeDb', () => ({
  ensureDbReadyForBackgroundSync: jest.fn(async () => true),
  abandonDbInit: jest.fn(() => 'abandoned'),
}));
jest.mock('@tloncorp/app/lib/notifications', () => ({
  discoverContactsAndNotify: jest.fn(async () => ({
    newMatchCount: 0,
    didSucceed: true,
  })),
}));
jest.mock('@tloncorp/shared', () => {
  const logger = { trackEvent: jest.fn(), trackError: jest.fn() };
  return {
    SyncPriority: { High: 1 },
    createDevLogger: () => logger,
    flushErrorLogger: async () => {},
    syncSince: jest.fn(async () => 'success'),
  };
});
jest.mock('@tloncorp/shared/db', () => ({
  storage: {
    shipInfo: { getValue: jest.fn() },
    hostingAuthToken: { getValue: jest.fn() },
  },
}));
jest.mock('expo-background-fetch', () => ({}));
jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 'success', Failed: 'failed' },
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('uuid', () => ({ v4: () => 'test-task' }));
jest.mock('../lib/hostingAuth', () => ({ refreshHostingAuth: jest.fn() }));

const logger = createDevLogger('test', false);
const originalShip: ShipInfo = {
  ship: '~zod',
  shipUrl: 'https://zod.tlon.network',
  authType: 'hosted',
  authCookie: 'ship-cookie',
};

function runTask() {
  initializeBackgroundSync();
  const [taskName, execute] = jest
    .mocked(TaskManager.defineTask)
    .mock.calls.at(-1)!;
  return execute({
    data: {},
    error: null,
    executionInfo: { eventId: 'test-task', taskName, appState: 'background' },
  });
}

describe('background sync session ownership', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    jest
      .mocked(storage.shipInfo.getValue)
      .mockReset()
      .mockResolvedValue(originalShip);
    jest
      .mocked(storage.hostingAuthToken.getValue)
      .mockReset()
      .mockResolvedValue('session-old');
    jest.mocked(refreshHostingAuth).mockReset().mockResolvedValue('ok');
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not open a database while the ship Keychain is locked', async () => {
    jest
      .mocked(getShipDirectory)
      .mockReturnValueOnce({ active: 'locked', profiles: [] });
    expect(await runTask()).toBe('success');
    expect(ensureDbReadyForBackgroundSync).not.toHaveBeenCalled();
    expect(syncSince).not.toHaveBeenCalled();
  });

  it.each([
    { change: 'logout', ship: null, token: '' },
    {
      change: 'account switch',
      ship: { ...originalShip, ship: '~nec' },
      token: 'session-new',
    },
    { change: 'token renewal', ship: originalShip, token: 'session-new' },
    {
      change: 'ship credential replacement',
      ship: { ...originalShip, authCookie: 'new-cookie' },
      token: 'session-old',
    },
  ])(
    'skips stale work after $change during the heartbeat',
    async ({ ship, token }) => {
      let finishHeartbeat!: (result: 'unknown') => void;
      let heartbeatStarted!: () => void;
      const started = new Promise<void>((resolve) => {
        heartbeatStarted = resolve;
      });
      jest.mocked(refreshHostingAuth).mockImplementationOnce(() => {
        heartbeatStarted();
        return new Promise((resolve) => {
          finishHeartbeat = resolve;
        });
      });
      const pending = runTask();
      await started;
      jest.mocked(storage.shipInfo.getValue).mockResolvedValue(ship);
      jest.mocked(storage.hostingAuthToken.getValue).mockResolvedValue(token);
      finishHeartbeat('unknown');
      expect(await pending).toBe('success');
      expect(logger.trackEvent).toHaveBeenCalledWith(
        'Background sync timing',
        expect.objectContaining({ result: 'skipped', didSucceed: false })
      );
      expect(logger.trackEvent).not.toHaveBeenCalledWith(
        'Background sync complete',
        expect.anything()
      );
      expect(configureUrbitClient).not.toHaveBeenCalled();
      expect(syncSince).not.toHaveBeenCalled();
      expect(discoverContactsAndNotify).not.toHaveBeenCalled();
      expect(storage.shipInfo.getValue).toHaveBeenLastCalledWith(true);
      expect(storage.hostingAuthToken.getValue).toHaveBeenLastCalledWith(true);
    }
  );

  it.each(['ok', 'unknown', 'skipped'] as const)(
    'still syncs an unchanged session after a %s auth check',
    async (status) => {
      jest.mocked(refreshHostingAuth).mockResolvedValue(status);
      expect(await runTask()).toBe('success');
      expect(configureUrbitClient).toHaveBeenCalledWith({
        ship: originalShip.ship,
        shipUrl: originalShip.shipUrl,
        authType: originalShip.authType,
      });
      expect(syncSince).toHaveBeenCalledTimes(1);
      expect(discoverContactsAndNotify).toHaveBeenCalledTimes(1);
    }
  );

  it('skips an expired session', async () => {
    jest.mocked(refreshHostingAuth).mockResolvedValue('expired');
    expect(await runTask()).toBe('success');
    expect(logger.trackEvent).toHaveBeenCalledWith(
      'Background sync timing',
      expect.objectContaining({ result: 'skipped', didSucceed: false })
    );
    expect(logger.trackEvent).not.toHaveBeenCalledWith(
      'Background sync complete',
      expect.anything()
    );
    expect(configureUrbitClient).not.toHaveBeenCalled();
    expect(syncSince).not.toHaveBeenCalled();
  });
});

it('skips the heartbeat while cache recovery needs foreground initialization', async () => {
  jest.clearAllMocks();
  jest.mocked(ensureDbReadyForBackgroundSync).mockResolvedValueOnce(false);
  expect(await runTask()).toBe('success');
  expect(refreshHostingAuth).not.toHaveBeenCalled();
  expect(syncSince).not.toHaveBeenCalled();
  expect(discoverContactsAndNotify).not.toHaveBeenCalled();
  expect(logger.trackEvent).toHaveBeenCalledWith('Skipping background sync', {
    context: 'cache recovery requires foreground',
  });
});

describe('background sync database readiness bound', () => {
  // The module mock's flushErrorLogger is a plain function; spy on it here so
  // these tests can observe it without changing the shared mock.
  const shared = jest.requireMock<{ flushErrorLogger: () => Promise<void> }>(
    '@tloncorp/shared'
  );
  let flushErrorLogger: ReturnType<typeof jest.spyOn>;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    flushErrorLogger = jest.spyOn(shared, 'flushErrorLogger');
    jest
      .mocked(storage.shipInfo.getValue)
      .mockReset()
      .mockResolvedValue(originalShip);
    jest
      .mocked(storage.hostingAuthToken.getValue)
      .mockReset()
      .mockResolvedValue('session-old');
    jest.mocked(refreshHostingAuth).mockReset().mockResolvedValue('ok');
  });
  afterEach(() => {
    flushErrorLogger.mockRestore();
    jest.useRealTimers();
  });

  it('fails the task when readiness never settles', async () => {
    // Foreground-only migration timeouts never fire while backgrounded.
    jest
      .mocked(ensureDbReadyForBackgroundSync)
      .mockImplementationOnce(() => new Promise<boolean>(() => {}));
    jest.mocked(abandonDbInit).mockReturnValueOnce('setup-owns-connection');
    const order: string[] = [];
    flushErrorLogger.mockImplementationOnce(async () => {
      order.push('flush');
    });

    let outcome: unknown = 'pending';
    void runTask().then((result) => {
      outcome = result;
      order.push(`resolved:${result}`);
    });

    await jest.advanceTimersByTimeAsync(DB_READY_TIMEOUT_MS - 1);
    expect(outcome).toBe('pending');
    expect(abandonDbInit).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(outcome).toBe('failed');
    // The failure must reach telemetry before the OS can suspend the task.
    expect(order).toEqual(['flush', 'resolved:failed']);
    expect(abandonDbInit).toHaveBeenCalledTimes(1);
    expect(logger.trackError).toHaveBeenCalledWith('Background sync failed', {
      context: 'db readiness timed out',
      timeoutMs: DB_READY_TIMEOUT_MS,
      abandonOutcome: 'setup-owns-connection',
    });
    expect(refreshHostingAuth).not.toHaveBeenCalled();
    expect(syncSince).not.toHaveBeenCalled();
    // Only the telemetry flush's 500 ms cap may outlive the task.
    await jest.advanceTimersByTimeAsync(500);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('syncs as before when readiness resolves, and clears the bound', async () => {
    jest.mocked(ensureDbReadyForBackgroundSync).mockResolvedValueOnce(true);

    expect(await runTask()).toBe('success');
    expect(syncSince).toHaveBeenCalledTimes(1);
    expect(logger.trackError).not.toHaveBeenCalled();
    expect(abandonDbInit).not.toHaveBeenCalled();
    expect(flushErrorLogger).toHaveBeenCalledTimes(1);
    // Only the telemetry flush's 500 ms cap may outlive the task.
    await jest.advanceTimersByTimeAsync(500);
    expect(jest.getTimerCount()).toBe(0);
  });
});
