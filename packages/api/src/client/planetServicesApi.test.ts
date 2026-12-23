import { beforeEach, expect, it, vi } from 'vitest';

import { planetServiceClient } from './planetServicesApi';
import { BadResponseError, poke, scry, requestJson } from './urbit';

const session = vi.hoisted(() => ({
  NATIVE_BOTS: true,
  owner: '~zod',
  generation: 3,
  ship: 'https://zod.example',
}));
vi.mock('../types/constants', () => ({ getConstants: () => session }));
vi.mock('./urbit', () => ({
  poke: vi.fn(),
  scry: vi.fn(),
  requestJson: vi.fn(),
  getClientGeneration: () => session.generation,
  getConfiguredShipUrl: () => session.ship,
  getCurrentUserId: () => session.owner,
  BadResponseError: class extends Error {
    constructor(
      public status: number,
      public body: string
    ) {
      super(body);
    }
  },
}));
const client = planetServiceClient('~zod', 3);
const provider = {
  id: 'calendar',
  displayName: 'Calendar',
  scopes: 'events.read',
};
const empty = { available: true, grants: [] };
const next = 'tlon://mcp-oauth/complete';
beforeEach(() => {
  vi.resetAllMocks();
  Object.assign(session, {
    NATIVE_BOTS: true,
    owner: '~zod',
    generation: 3,
    ship: 'https://zod.example',
  });
  vi.mocked(scry).mockResolvedValue(empty);
});

it('projects safe local settings when no hosted relay is configured', async () => {
  vi.mocked(requestJson)
    .mockResolvedValueOnce({
      providers: [
        {
          id: 'calendar',
          name: 'calendar',
          scopes: provider.scopes,
          clientId: 'excluded',
        },
        { id: 'browser' },
        { id: 'unsupported_prefix' },
      ],
    })
    .mockRejectedValueOnce(
      new BadResponseError(503, '{"error":"relay not configured"}')
    );
  await expect(client.providers()).resolves.toEqual([
    { ...provider, local: true },
  ]);
  expect(requestJson).toHaveBeenCalledWith('/oauth/api/providers', 'GET');
  expect(requestJson).toHaveBeenCalledWith('/oauth/api/relay-providers', 'GET');
});
it('keeps the relay catalog authoritative after a local registration', async () => {
  vi.mocked(requestJson)
    .mockResolvedValueOnce({
      providers: [{ id: 'calendar', name: 'calendar' }],
    })
    .mockResolvedValueOnce({ providers: [provider] });
  await expect(client.providers()).resolves.toEqual([provider]);
});
it.each([true, false])(
  'uses the correct sign-in flow for local=%s',
  async (local) => {
    const url = 'https://login.example/start';
    vi.mocked(requestJson).mockResolvedValueOnce({ url });
    await expect(client.start({ ...provider, local }, next)).resolves.toEqual({
      authUrl: url,
    });
    expect(poke).toHaveBeenCalledWith({
      app: 'harness',
      mark: 'harness-fleet-1',
      json: {
        op: 'release-service',
        provider: 'calendar',
        newConnection: true,
      },
    });
    expect(requestJson).toHaveBeenCalledWith(
      '/oauth/api',
      'POST',
      local
        ? { action: 'connect', id: 'calendar' }
        : { action: 'remote-connect', id: 'calendar', 'return-to': next }
    );
    expect(vi.mocked(poke).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(requestJson).mock.invocationCallOrder[0]
    );
  }
);
it('keeps an expired account out of the all-bots default on reauthorization', async () => {
  vi.mocked(scry).mockResolvedValueOnce({
    available: true,
    grants: [{ provider: 'calendar', connected: true, expired: true }],
  });
  vi.mocked(requestJson).mockResolvedValueOnce({
    url: 'https://login.example/start',
  });
  await client.start(provider, next);
  expect(poke).toHaveBeenCalledWith({
    app: 'harness',
    mark: 'harness-fleet-1',
    json: { op: 'release-service', provider: 'calendar' },
  });
});
it('refuses a pending or stale sign-in when the planet changes', async () => {
  vi.mocked(requestJson).mockImplementationOnce(async () => {
    session.generation++;
    return { url: 'https://login.example/start' };
  });
  await expect(client.start(provider, next)).rejects.toThrow('planet changed');
  await expect(client.disconnect('calendar')).rejects.toThrow('planet changed');
  expect(requestJson).toHaveBeenCalledTimes(1);
  expect(poke).toHaveBeenCalledTimes(1);
});
it('refuses a return URL outside HTTPS on a remote planet', async () => {
  vi.mocked(requestJson).mockResolvedValueOnce({
    url: 'http://localhost:3200/test',
  });
  await expect(client.start(provider, next)).rejects.toThrow('Invalid service');
});
it('clears every access grant before disconnecting, then verifies the result', async () => {
  await client.disconnect('calendar');
  expect(poke).toHaveBeenCalledWith({
    app: 'harness',
    mark: 'harness-fleet-1',
    json: { op: 'release-service', provider: 'calendar' },
  });
  expect(requestJson).toHaveBeenCalledWith('/oauth/api', 'POST', {
    action: 'disconnect',
    id: 'calendar',
  });
  expect(scry).toHaveBeenCalledWith({ app: 'harness', path: '/v1/bots/oauth' });
  const grants = [{ provider: 'calendar', connected: true, expired: false }];
  vi.mocked(scry).mockResolvedValue({ ...empty, grants });
  await expect(client.disconnect('calendar')).rejects.toThrow('Unconfirmed');
  await expect(client.start(provider, next)).rejects.toThrow('status changed');
  expect(requestJson).toHaveBeenCalledTimes(2);
});
it('does not issue service requests on an inactive or different planet', async () => {
  session.NATIVE_BOTS = false;
  await expect(client.providers()).rejects.toThrow('planet changed');
  session.NATIVE_BOTS = true;
  session.owner = '~ten';
  await expect(
    client.edit({
      op: 'register-mcp',
      id: 'custom-abc',
      name: 'Reports',
      url: 'https://example.org',
    })
  ).rejects.toThrow('planet changed');
  await expect(client.status()).rejects.toThrow('planet changed');
  expect(scry).not.toHaveBeenCalled();
  expect(poke).not.toHaveBeenCalled();
  expect(requestJson).not.toHaveBeenCalled();
});
