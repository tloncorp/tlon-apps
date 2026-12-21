import * as api from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import React, { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { PlanetConnections } from './bot/PlanetConnections';
import { openOAuthUrl, type OAuthUrlOpenResult } from './openOAuthUrl';
import { useMcpConnections } from './useMcpConnections';

const mocks = vi.hoisted(() => ({
  platform: { OS: 'ios' },
  appStateListeners: new Set<(state: string) => void>(),
  urlListeners: new Set<(event: { url: string }) => void>(),
  onEvent: vi.fn(),
  usePlanetServices: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@tloncorp/api', () => ({
  startTlawnOAuth: vi.fn(async () => ({ authUrl: 'https://provider.example' })),
  getTlawnOAuthProviders: vi.fn(async () => []),
  getTlawnOAuthStatus: vi.fn(async () => ({ available: true, grants: [] })),
}));
vi.mock('@tloncorp/shared/db', () => ({
  hostingAuthToken: { getValue: async () => 'token' },
  hostingUserId: { getValue: async () => 'user' },
  queryClient: { setQueryData: vi.fn() },
}));
vi.mock('@tloncorp/shared', () => ({
  AnalyticsEvent: {},
  createDevLogger: () => ({ trackEvent: vi.fn(), trackError: vi.fn() }),
  trackEvent: vi.fn(),
}));
vi.mock('@tloncorp/shared/store', () => ({
  usePlanetServices: mocks.usePlanetServices,
}));
vi.mock('@tloncorp/ui', () => ({
  triggerHaptic: vi.fn(),
  useToast: () => mocks.toast,
  ConfirmDialog: 'ConfirmDialog',
}));
vi.mock('../../ui/components/BotSettingsScreenView', () => ({
  BotSettingsScreenView: 'Catalog',
}));
vi.mock('../../ui/components/SettingsList', () => ({
  SettingsListScreenView: 'Access',
}));
vi.mock('../../ui/components/McpProviderLogo', () => ({
  McpProviderLogo: 'Logo',
}));
vi.mock('./bot/PlanetServerEditor', () => ({ PlanetServerEditor: 'Editor' }));
vi.mock('../../hooks/useCurrentUser', () => ({
  useCurrentUserId: () => '~zod',
}));
vi.mock('../../constants', () => ({
  APP_SCHEME: 'io.tlon.groups',
  MCP_OAUTH_COMPLETION_PATH: 'mcp-oauth/complete',
}));
vi.mock('./openOAuthUrl', () => ({ openOAuthUrl: vi.fn() }));
vi.mock('react-native', () => ({
  Platform: mocks.platform,
  Linking: {
    getInitialURL: async () => null,
    addEventListener: (
      _event: string,
      listener: (event: { url: string }) => void
    ) => {
      mocks.urlListeners.add(listener);
      return { remove: () => mocks.urlListeners.delete(listener) };
    },
  },
  AppState: {
    addEventListener: (_event: string, listener: (state: string) => void) => {
      mocks.appStateListeners.add(listener);
      return { remove: () => mocks.appStateListeners.delete(listener) };
    },
  },
}));

const completion: OAuthUrlOpenResult = {
  type: 'completed',
  url: 'io.tlon.groups://mcp-oauth/complete?provider=notion&status=success',
};
let tree: ReactTestRenderer;
let connections: ReturnType<typeof useMcpConnections>;
function Harness({ planet }: { planet?: api.PlanetServiceClient } = {}) {
  const value = useMcpConnections({ onEvent: mocks.onEvent, planet });
  useEffect(() => {
    connections = value;
  }, [value]);
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  mocks.platform.OS = 'ios';
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  expect(mocks.urlListeners.size).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const calendar = {
  id: 'calendar',
  local: true,
  displayName: 'Calendar',
  scopes: 'read',
};
const live: api.TlawnOAuthGrant = {
  provider: 'calendar',
  scopes: 'read',
  connected: true,
  expired: false,
  expiresAt: null,
  tokenType: 'Bearer',
  hasRefreshToken: false,
};
function planetClient() {
  return {
    providers: vi.fn(async () => [calendar]),
    status: vi.fn(
      async (): Promise<api.TlawnOAuthStatus> => ({
        available: true,
        grants: [],
      })
    ),
    start: vi.fn(async () => ({ authUrl: 'https://provider.example/login' })),
    disconnect: vi.fn(async () => {}),
    edit: vi.fn(async () => {}),
  } satisfies api.PlanetServiceClient;
}
async function loadPlanet() {
  const planet = planetClient();
  await act(async () => {
    tree = create(<Harness planet={planet} />);
  });
  await act(async () => {
    await connections.refreshStatus();
  });
  return planet;
}

it('shows the all-bots default before sign-in and opens the confirmed grant without replaying it', async () => {
  vi.useFakeTimers();
  vi.mocked(openOAuthUrl).mockResolvedValueOnce({ type: 'opened' });
  const planet = planetClient();
  const update = vi.fn();
  const back = vi.fn();
  const linked = {
    id: 'oauth-calendar',
    name: 'Calendar',
    permission: 'oauth/calendar/read',
    provider: 'calendar',
    enabled: true,
    mode: 'all' as const,
    workspaces: [],
  };
  const data: api.VirtualBots = {
    owner: '~zod',
    oauth: true,
    serviceWorkspaces: [],
    services: [],
    bots: [],
    global: [],
    sources: [],
  };
  const refresh = vi.fn(async () => ({ ...data, services: [linked] }));
  mocks.usePlanetServices.mockReturnValue({ refresh, planet });
  const screen = (services: api.BotService[]) => (
    <PlanetConnections
      data={{ ...data, services }}
      busy={false}
      back={back}
      update={update}
    />
  );
  await act(async () => {
    tree = create(screen([]));
  });
  const catalog = () => tree.root.findByProps({ title: 'Connections' });
  expect(catalog().props.accessSections[0].footer).toContain(
    'all current and future bots'
  );
  await act(async () => {
    await catalog().props.onConnectProvider(calendar.id);
  });
  expect(catalog().props.busyProviderId).toBe(calendar.id);
  expect(refresh).not.toHaveBeenCalled();
  planet.status.mockResolvedValueOnce({ available: true, grants: [live] });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(refresh).toHaveBeenCalledWith(true);
  act(() => tree.update(screen([linked])));
  const access = tree.root.findByProps({ title: 'Calendar' }).props.sections[0];
  expect(access.title).toBe('Bot access');
  expect(access.rows[0]).toMatchObject({
    title: 'All my bots',
    selected: true,
  });
  act(() =>
    tree.update(screen([{ ...linked, permission: 'oauth/calendar/new' }]))
  );
  act(() => catalog().props.onBackPressed());
  expect(back).toHaveBeenCalledOnce();
  expect(update).not.toHaveBeenCalled();
  expect(planet.edit).not.toHaveBeenCalled();
});

it('uses the existing OAuth browser and waits for a live planet grant without touching the hosted account', async () => {
  vi.useFakeTimers();
  mocks.platform.OS = 'web';
  vi.mocked(openOAuthUrl).mockResolvedValueOnce({ type: 'opened' });
  const planet = await loadPlanet();
  expect(mocks.urlListeners.size).toBe(0);
  expect(await connections.connect('unknown')).toBe('unavailable');
  await act(async () => {
    await connections.connect('calendar');
  });
  expect(openOAuthUrl).toHaveBeenCalledWith(
    'https://provider.example/login',
    null
  );
  expect(connections.busyProviderId).toBe('calendar');
  expect(mocks.onEvent).not.toHaveBeenCalled();
  planet.status.mockResolvedValueOnce({
    available: true,
    grants: [{ ...live, expired: true }],
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(mocks.onEvent).not.toHaveBeenCalled();
  planet.status.mockResolvedValueOnce({ available: true, grants: [live] });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(connections.busyProviderId).toBeNull();
  expect(mocks.onEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      type: 'completed',
      providerId: 'calendar',
      success: true,
    })
  );
  expect(connections.providers[0].status).toBe('connected');
  expect(api.startTlawnOAuth).not.toHaveBeenCalled();
  expect(api.getTlawnOAuthStatus).not.toHaveBeenCalled();
  expect(api.getTlawnOAuthProviders).not.toHaveBeenCalled();
  expect(db.queryClient.setQueryData).not.toHaveBeenCalled();
});

it('stops polling on refresh or timeout and never reports a callback alone as access', async () => {
  vi.useFakeTimers();
  vi.mocked(openOAuthUrl).mockResolvedValue(completion);
  const planet = await loadPlanet();
  await act(async () => {
    await connections.connect('calendar');
  });
  act(() => connections.stopWaiting());
  expect(connections.busyProviderId).toBeNull();
  const count = planet.status.mock.calls.length;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6000);
  });
  expect(planet.status).toHaveBeenCalledTimes(count);
  await act(async () => {
    await connections.connect('calendar');
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(121000);
  });
  expect(connections.busyProviderId).toBeNull();
  expect(mocks.onEvent).toHaveBeenCalledOnce();
  expect(mocks.onEvent).toHaveBeenCalledWith({
    type: 'returned',
    providerId: 'calendar',
  });
});

it('handles a double tap on disconnect once on the planet', async () => {
  const planet = await loadPlanet();
  await act(async () => {
    await Promise.all([
      connections.disconnect('calendar'),
      connections.disconnect('calendar'),
    ]);
  });
  expect(planet.disconnect).toHaveBeenCalledOnce();
  expect(planet.disconnect).toHaveBeenCalledWith('calendar');
  expect(mocks.onEvent).toHaveBeenCalledWith({
    type: 'disconnected',
    providerId: 'calendar',
  });
  expect(db.queryClient.setQueryData).not.toHaveBeenCalled();
});

it.each(['ios', 'android'])(
  'keeps %s busy through foregrounding until the authentication session resolves',
  async (platform) => {
    mocks.platform.OS = platform;
    let finish!: (result: OAuthUrlOpenResult) => void;
    vi.mocked(openOAuthUrl).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    await act(async () => {
      tree = create(<Harness />);
    });
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = connections.connect('notion');
    });
    await act(async () => {
      mocks.appStateListeners.forEach((listener) => listener('active'));
    });
    expect(connections.busyProviderId).toBe('notion');
    expect(mocks.onEvent).not.toHaveBeenCalled();
    expect(await connections.connect('github')).toBe('busy');

    await act(async () => {
      mocks.urlListeners.forEach((listener) =>
        listener({ url: completion.url })
      );
    });
    expect(connections.busyProviderId).toBe('notion');
    expect(mocks.onEvent).not.toHaveBeenCalled();

    await act(async () => {
      finish(completion);
      await pending;
    });
    expect(connections.busyProviderId).toBeNull();
    expect(mocks.onEvent).toHaveBeenCalledTimes(1);
    expect(mocks.onEvent).toHaveBeenCalledWith({
      type: 'completed',
      providerId: 'notion',
      success: true,
      message: 'Connection complete for notion.',
    });
    expect(api.getTlawnOAuthStatus).toHaveBeenCalledTimes(1);
  }
);

it('handles the same callback URL again for a later connection attempt', async () => {
  vi.mocked(openOAuthUrl).mockResolvedValue(completion);
  await act(async () => {
    tree = create(<Harness />);
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    await act(async () => {
      await connections.connect('notion');
    });
    expect(connections.busyProviderId).toBeNull();
  }
  expect(mocks.onEvent).toHaveBeenCalledTimes(2);
  expect(api.getTlawnOAuthStatus).toHaveBeenCalledTimes(2);
});

it('handles a late Android callback after the authentication session was dismissed', async () => {
  mocks.platform.OS = 'android';
  vi.mocked(openOAuthUrl).mockResolvedValueOnce({ type: 'returned' });
  await act(async () => {
    tree = create(<Harness />);
  });
  await act(async () => {
    await connections.connect('notion');
  });
  expect(connections.status?.grants).toEqual([]);
  expect(connections.busyProviderId).toBeNull();
  expect(mocks.onEvent).toHaveBeenCalledTimes(1);
  expect(mocks.onEvent).toHaveBeenCalledWith({
    type: 'returned',
    providerId: 'notion',
  });

  const grant: api.TlawnOAuthGrant = {
    provider: 'notion',
    connected: true,
    expired: false,
    expiresAt: null,
    hasRefreshToken: true,
    scopes: '',
    tokenType: 'Bearer',
  };
  vi.mocked(api.getTlawnOAuthStatus).mockResolvedValueOnce({
    available: true,
    grants: [grant],
  });
  await act(async () => {
    mocks.urlListeners.forEach((listener) => listener({ url: completion.url }));
  });
  expect(connections.status?.grants).toEqual([grant]);
  expect(mocks.onEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'completed', success: true })
  );
  await act(async () => {
    mocks.urlListeners.forEach((listener) => listener({ url: completion.url }));
  });
  expect(mocks.onEvent).toHaveBeenCalledTimes(2);
  expect(api.getTlawnOAuthStatus).toHaveBeenCalledTimes(2);
});

it('refreshes grants after cancellation and lets the user retry', async () => {
  vi.mocked(openOAuthUrl).mockResolvedValueOnce({ type: 'canceled' });
  await act(async () => {
    tree = create(<Harness />);
  });
  await act(async () => {
    await connections.connect('notion');
  });
  expect(mocks.onEvent).toHaveBeenCalledWith({
    type: 'canceled',
    providerId: 'notion',
  });
  expect(connections.busyProviderId).toBeNull();
  expect(api.getTlawnOAuthStatus).toHaveBeenCalledTimes(1);
  vi.mocked(openOAuthUrl).mockResolvedValueOnce(completion);
  await act(async () => {
    await connections.connect('notion');
  });
  expect(mocks.onEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({ type: 'completed', success: true })
  );
});
