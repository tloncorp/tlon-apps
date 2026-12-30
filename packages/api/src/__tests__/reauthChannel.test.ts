import { afterEach, describe, expect, test, vi } from 'vitest';

import {
  AuthFailureError,
  getLandscapeAuthCookie,
} from '../client/landscapeApi';
import {
  getClientGeneration,
  internalConfigureClient,
  internalRemoveClient,
  poke,
  pokeNoun,
  scry,
  scryNoun,
  subscribe,
  subscribeOnce,
} from '../client/urbit';
import { configureLoggerFactory } from '../lib/logger';
import { AnalyticsEvent } from '../types/analytics';
import { Atom } from '@urbit/nockjs';

import { AuthError, ChannelPutError, ReapError } from '../http-api';
import { Urbit } from '../http-api/Urbit';

// A stand-in for the singleton Urbit client with just enough surface for the
// client wrapper's retry paths. `channelOpened` mirrors a client that has
// already sent something over its channel, which is the case that matters.
function fakeClient(overrides: Record<string, unknown> = {}) {
  return {
    poke: vi.fn(),
    subscribe: vi.fn(),
    seamlessReset: vi.fn(),
    channelOpened: true,
    cookie: 'urbauth=old',
    delete: vi.fn(),
    on: vi.fn(),
    ...overrides,
  };
}

function loginResponse(status = 200) {
  return new Response(null, {
    status,
    headers:
      status === 200
        ? { 'set-cookie': 'urbauth=refreshed; Path=/; Max-Age=2592000' }
        : {},
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  internalRemoveClient();
  configureLoggerFactory(
    () =>
      ({
        ...console,
        crumb: () => {},
        sensitiveCrumb: () => {},
        trackError: () => {},
        trackEvent: () => {},
      }) as any
  );
});

describe('reauth', () => {
  test('concurrent auth failures share one login and one channel rotation', async () => {
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    // resolve the code on a later tick so every caller reaches reauth() before
    // the first one has a cookie; this is the window the old code raced in
    const getCode = vi.fn(
      () => new Promise<string>((resolve) => setTimeout(() => resolve('code')))
    );

    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode,
      client: client as any,
    });

    const pokes = [
      poke({ app: 'activity', mark: 'activity-action-2', json: {} }),
      poke({ app: 'settings', mark: 'settings-event', json: {} }),
      poke({ app: 'contacts', mark: 'contact-action-1', json: {} }),
    ];
    await expect(Promise.all(pokes)).resolves.toEqual([1, 1, 1]);

    expect(getCode).toHaveBeenCalledTimes(1);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(client.cookie).toBe('urbauth=refreshed');
    // the channel we had belonged to the old session; one rotation, shared
    expect(client.seamlessReset).toHaveBeenCalledTimes(1);
    // three failures, three retries
    expect(client.poke).toHaveBeenCalledTimes(6);
  });

  test('does not rotate the channel when nothing was sent on it yet', async () => {
    const client = fakeClient({
      channelOpened: false,
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(poke({ app: 'a', mark: 'm', json: {} })).resolves.toBe(1);
    expect(client.seamlessReset).not.toHaveBeenCalled();
  });

  test('retries a login that eyre rejected for a stale cookie', async () => {
    vi.useFakeTimers();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    const loginFetch = vi
      .fn()
      .mockResolvedValueOnce(loginResponse(401))
      .mockResolvedValueOnce(loginResponse(200));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} });
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toBe(1);
    expect(loginFetch).toHaveBeenCalledTimes(2);
    expect(client.cookie).toBe('urbauth=refreshed');
  });

  test('exhausted 401 retries hand off to the auth failure handler', async () => {
    vi.useFakeTimers();
    const handleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(401));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure,
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(pending).resolves.toMatchObject({
      message: expect.stringContaining('Authentication failed with status 401'),
    });
    expect(loginFetch).toHaveBeenCalledTimes(4);
    expect(handleAuthFailure).toHaveBeenCalledWith({ mustLogout: false });
  });

  test('retries a login the ship answered with a 504', async () => {
    vi.useFakeTimers();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    const loginFetch = vi
      .fn()
      .mockResolvedValueOnce(loginResponse(504))
      .mockResolvedValueOnce(loginResponse(200));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} });
    // the loop waits 3s before the second attempt; nothing before then
    await vi.advanceTimersByTimeAsync(0);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(loginFetch).toHaveBeenCalledTimes(2);
    await expect(pending).resolves.toBe(1);
    expect(client.cookie).toBe('urbauth=refreshed');
  });

  test('a login that 504s every time gives up at the attempt bound', async () => {
    vi.useFakeTimers();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(504));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    // four attempts, spaced by the loop's 3s / 5s / 9s backoff -- so the
    // cumulative boundaries are 3s, 8s and 17s, and nothing fires early
    await vi.advanceTimersByTimeAsync(0);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2_999);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(loginFetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(4_999);
    expect(loginFetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(loginFetch).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(8_999);
    expect(loginFetch).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(loginFetch).toHaveBeenCalledTimes(4);

    await expect(pending).resolves.toMatchObject({
      message: expect.stringContaining(
        'Error during reauth: AuthFailureError: Authentication failed with status 504'
      ),
    });
    // the bound holds: no fifth attempt, however long we wait
    await vi.advanceTimersByTimeAsync(60_000);
    expect(loginFetch).toHaveBeenCalledTimes(4);
  });

  test('retries a login whose request never reached the ship', async () => {
    vi.useFakeTimers();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    const loginFetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Network request failed'))
      .mockResolvedValueOnce(loginResponse(200));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} });
    await vi.advanceTimersByTimeAsync(2_999);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(loginFetch).toHaveBeenCalledTimes(2);
    await expect(pending).resolves.toBe(1);
  });

  test('a 403 from the login endpoint fails without retrying', async () => {
    vi.useFakeTimers();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(403));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await expect(pending).resolves.toMatchObject({
      message: expect.stringContaining(
        'Error during reauth: AuthFailureError: Authentication failed with status 403'
      ),
    });
    // it threw before the first backoff, and no attempt follows
    await vi.advanceTimersByTimeAsync(30_000);
    expect(loginFetch).toHaveBeenCalledTimes(1);
  });

  test('a client swapped in mid-backoff is left alone', async () => {
    // logout / account switch between attempts: the code and cookie in hand
    // belong to the account we started for, so neither may touch the new one
    vi.useFakeTimers();
    const handleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(504));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure,
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(0);
    expect(loginFetch).toHaveBeenCalledTimes(1);

    const nextHandleAuthFailure = vi.fn();
    const nextGetCode = vi.fn(async () => 'other-code');
    const nextClient = fakeClient({ cookie: 'urbauth=other-account' });
    internalRemoveClient();
    internalConfigureClient({
      shipName: '~bus',
      shipUrl: 'http://other.test',
      getCode: nextGetCode,
      handleAuthFailure: nextHandleAuthFailure,
      client: nextClient as any,
    });

    // the backoff elapses into an account that is no longer the one we
    // started for, so the loop stops instead of posting the old code to it
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(pending).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(nextHandleAuthFailure).not.toHaveBeenCalled();
    expect(handleAuthFailure).not.toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=other-account');
    expect(nextClient.seamlessReset).not.toHaveBeenCalled();

    // the abandoned login settled and released pendingAuth, so the new
    // account can authenticate for itself
    loginFetch.mockResolvedValue(loginResponse(200));
    nextClient.poke = vi
      .fn()
      .mockRejectedValueOnce(new AuthError('invalid session'))
      .mockResolvedValue(1);
    const next = poke({ app: 'a', mark: 'm', json: {} });
    await vi.advanceTimersByTimeAsync(0);
    await expect(next).resolves.toBe(1);
    expect(nextGetCode).toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=refreshed');
  });

  test('a client swapped in while fetching the code is left alone', async () => {
    // the code arrives into an account that is gone: no login is posted for
    // it, to either ship, and nothing lands on the account that replaced it
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(200));
    vi.stubGlobal('fetch', loginFetch);
    const nextClient = fakeClient({ cookie: 'urbauth=other-account' });
    const getCode = vi.fn(
      () =>
        new Promise<string>((resolve) =>
          setTimeout(() => {
            internalRemoveClient();
            internalConfigureClient({
              shipName: '~bus',
              shipUrl: 'http://other.test',
              getCode: vi.fn(async () => 'other-code'),
              client: nextClient as any,
            });
            resolve('code');
          })
        )
    );
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode,
      client: client as any,
    });

    await expect(
      poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e)
    ).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(loginFetch).not.toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=other-account');
    expect(nextClient.seamlessReset).not.toHaveBeenCalled();
  });

  test('a client swapped in while the code request fails is left alone', async () => {
    // a getCode failure normally hands off to the app's failure handler, which
    // by now belongs to the account that arrived mid-request
    const handleAuthFailure = vi.fn();
    const nextHandleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const nextClient = fakeClient({ cookie: 'urbauth=other-account' });
    const loginFetch = vi.fn();
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(
        () =>
          new Promise<string>((_resolve, reject) =>
            setTimeout(() => {
              internalRemoveClient();
              internalConfigureClient({
                shipName: '~bus',
                shipUrl: 'http://other.test',
                getCode: vi.fn(async () => 'other-code'),
                handleAuthFailure: nextHandleAuthFailure,
                client: nextClient as any,
              });
              reject(new Error('no code available'));
            })
          )
      ),
      handleAuthFailure,
      client: client as any,
    });

    await expect(
      poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e)
    ).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(handleAuthFailure).not.toHaveBeenCalled();
    expect(nextHandleAuthFailure).not.toHaveBeenCalled();
    expect(loginFetch).not.toHaveBeenCalled();
  });

  test('a client swapped in during the login request is left alone', async () => {
    // a 400 normally means the code was rejected: log out and tell the app.
    // Neither belongs to the account that arrived while the request was in
    // flight, so the whole branch has to be skipped.
    const handleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const nextHandleAuthFailure = vi.fn();
    const nextGetCode = vi.fn(async () => 'other-code');
    const nextClient = fakeClient({ cookie: 'urbauth=other-account' });
    const loginFetch = vi
      .fn()
      .mockImplementationOnce(async () => {
        internalRemoveClient();
        internalConfigureClient({
          shipName: '~bus',
          shipUrl: 'http://other.test',
          getCode: nextGetCode,
          handleAuthFailure: nextHandleAuthFailure,
          client: nextClient as any,
        });
        return loginResponse(400);
      })
      .mockResolvedValue(loginResponse(200));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure,
      client: client as any,
    });

    await expect(
      poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e)
    ).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(handleAuthFailure).not.toHaveBeenCalled();
    expect(nextHandleAuthFailure).not.toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=other-account');

    // loggingOut was left alone and pendingAuth was released, so the account
    // that arrived can still authenticate for itself
    nextClient.poke = vi
      .fn()
      .mockRejectedValueOnce(new AuthError('invalid session'))
      .mockResolvedValue(1);
    await expect(poke({ app: 'a', mark: 'm', json: {} })).resolves.toBe(1);
    expect(nextGetCode).toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=refreshed');
  });

  test('the same guard covers a 401 retry', async () => {
    vi.useFakeTimers();
    const handleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(401));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure,
      client: client as any,
    });

    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await vi.advanceTimersByTimeAsync(0);
    expect(loginFetch).toHaveBeenCalledTimes(1);

    const nextClient = fakeClient({ cookie: 'urbauth=other-account' });
    internalRemoveClient();
    internalConfigureClient({
      shipName: '~bus',
      shipUrl: 'http://other.test',
      getCode: vi.fn(async () => 'other-code'),
      client: nextClient as any,
    });

    await vi.advanceTimersByTimeAsync(30_000);
    await expect(pending).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(nextClient.cookie).toBe('urbauth=other-account');
  });

  test('reports the refreshed cookie so native copies can be updated', async () => {
    const onAuthCookieChange = vi.fn();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      onAuthCookieChange,
      client: client as any,
    });

    await expect(poke({ app: 'a', mark: 'm', json: {} })).resolves.toBe(1);
    expect(onAuthCookieChange).toHaveBeenCalledTimes(1);
    expect(onAuthCookieChange).toHaveBeenCalledWith({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      authCookie: 'urbauth=refreshed',
      clientGeneration: expect.any(Number),
    });
  });

  // develop's abandonIfSwapped now aborts a reauth whose client was swapped,
  // so the cookie callback must not fire at all for one -- a stale cookie is
  // never offered to a handler in the first place, rather than offered and
  // rejected. This pins that seam between the two.
  test('does not report a cookie for a reauth whose client was swapped', async () => {
    const onAuthCookieChange = vi.fn();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        // swap ships while the login request is in flight
        internalConfigureClient({
          shipName: '~bus',
          shipUrl: 'http://ship-b.test',
          getCode: vi.fn(async () => 'code'),
          onAuthCookieChange,
          client: fakeClient() as any,
        });
        return new Promise<Response>((resolve) =>
          setTimeout(() => resolve(loginResponse()))
        );
      })
    );
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://ship-a.test',
      getCode: vi.fn(async () => 'code'),
      onAuthCookieChange,
      client: client as any,
    });

    await expect(poke({ app: 'a', mark: 'm', json: {} })).rejects.toThrow(
      /client changed/
    );
    expect(onAuthCookieChange).not.toHaveBeenCalled();
  });

  // A url is not an identity: the same self-hosted endpoint can end up serving
  // a different ship, so a url-only check would let a late cookie from the
  // previous ship through.
  test('reports the originating ship even when the url is unchanged', async () => {
    const onAuthCookieChange = vi.fn();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        internalConfigureClient({
          shipName: '~bus',
          shipUrl: 'http://same-endpoint.test',
          getCode: vi.fn(async () => 'code'),
          onAuthCookieChange,
          client: client as any,
        });
        return new Promise<Response>((resolve) =>
          setTimeout(() => resolve(loginResponse()))
        );
      })
    );
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://same-endpoint.test',
      getCode: vi.fn(async () => 'code'),
      onAuthCookieChange,
      client: client as any,
    });

    await expect(poke({ app: 'a', mark: 'm', json: {} })).resolves.toBe(1);

    expect(onAuthCookieChange).toHaveBeenCalledWith({
      shipName: '~zod',
      shipUrl: 'http://same-endpoint.test',
      authCookie: 'urbauth=refreshed',
      clientGeneration: expect.any(Number),
    });
  });

  // A logout and log back in to the same ship is still a new session, even
  // though ship and url are unchanged -- develop's Session object is what
  // distinguishes them, and a reauth holding the old one abandons rather than
  // reporting a cookie the new session would have to reject.
  test('abandons rather than reporting when the same ship is reconfigured mid-login', async () => {
    const onAuthCookieChange = vi.fn();
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        internalRemoveClient();
        internalConfigureClient({
          shipName: '~zod',
          shipUrl: 'http://example.test',
          getCode: vi.fn(async () => 'code'),
          onAuthCookieChange,
          client: fakeClient() as any,
        });
        return new Promise<Response>((resolve) =>
          setTimeout(() => resolve(loginResponse()))
        );
      })
    );
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      onAuthCookieChange,
      client: client as any,
    });
    const staleGeneration = getClientGeneration();

    await expect(poke({ app: 'a', mark: 'm', json: {} })).rejects.toThrow(
      /client changed/
    );

    expect(onAuthCookieChange).not.toHaveBeenCalled();
    expect(getClientGeneration()).not.toBe(staleGeneration);
  });

  test('a rejected access code logs out instead of retrying', async () => {
    const handleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(400));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure,
      client: client as any,
    });

    await expect(
      poke({ app: 'a', mark: 'm', json: {} })
    ).rejects.toBeInstanceOf(AuthError);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(handleAuthFailure).toHaveBeenCalledWith({ mustLogout: true });
    expect(client.seamlessReset).not.toHaveBeenCalled();
  });
});

describe('account switch', () => {
  // A logout or account switch can land while a request or its login is in
  // flight. Everything that follows belongs to the account it started for;
  // the account that replaced it must neither wait on it nor be touched by it.
  function configureNext(
    nextClient: Record<string, any>,
    getCode = vi.fn(async () => 'other-code')
  ) {
    internalRemoveClient();
    internalConfigureClient({
      shipName: '~bus',
      shipUrl: 'http://other.test',
      getCode,
      client: nextClient as any,
    });
    return getCode;
  }

  // a macrotask boundary: every promise chain that can settle has settled
  const flush = () => new Promise((resolve) => setTimeout(resolve));

  test('the new account authenticates for itself while the old login is parked', async () => {
    // A's login is waiting on its access code when B arrives. B's requests
    // must not queue behind A's login and B's own login must not join it:
    // with one pendingAuth for the whole module, B did both, and inherited
    // A's abandonment as its own failure.
    let resolveCode!: (code: string) => void;
    const getCode = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveCode = resolve;
        })
    );
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode,
      client: client as any,
    });
    const stale = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await flush();
    expect(getCode).toHaveBeenCalledTimes(1);

    const nextClient = fakeClient({
      cookie: 'urbauth=other-account',
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
    });
    const nextGetCode = configureNext(nextClient);
    const next = poke({ app: 'a', mark: 'm', json: {} });
    await flush();

    // B logged in and completed its poke while A is still parked
    expect(nextClient.cookie).toBe('urbauth=refreshed');
    await expect(next).resolves.toBe(1);
    expect(nextGetCode).toHaveBeenCalledTimes(1);
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(loginFetch).toHaveBeenCalledWith(
      'http://other.test/~/login',
      expect.anything()
    );
    expect(nextClient.seamlessReset).toHaveBeenCalledTimes(1);

    // A's code arrives, into an account that is gone
    resolveCode('code');
    await expect(stale).resolves.toMatchObject({
      message: 'Error during reauth: client changed',
    });
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(nextClient.seamlessReset).toHaveBeenCalledTimes(1);
  });

  test('a stale subscribe failure neither logs the new account in nor lands on it', async () => {
    // A's subscribe fails after B is installed. reauth used to snapshot the
    // configured client when *it* started -- after the swap -- and subscribe
    // re-read the configured client for its retry, so A's failure fetched
    // B's code, logged B in, rotated B's channel and subscribed A's handler
    // on B, on top of whatever B subscribes for itself.
    const nextClient = fakeClient({
      cookie: 'urbauth=other-account',
      subscribe: vi.fn().mockResolvedValue(7),
    });
    const nextGetCode = vi.fn(async () => 'other-code');
    const client = fakeClient({
      subscribe: vi.fn().mockImplementationOnce(async () => {
        configureNext(nextClient, nextGetCode);
        throw new AuthError('invalid session');
      }),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      subscribe({ app: 'activity', path: '/v6' }, () => {})
    ).rejects.toBeInstanceOf(AuthError);
    expect(nextGetCode).not.toHaveBeenCalled();
    expect(loginFetch).not.toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=other-account');
    expect(nextClient.seamlessReset).not.toHaveBeenCalled();
    expect(nextClient.subscribe).not.toHaveBeenCalled();
  });

  test('a stale noun poke failure is not retried on the new account', async () => {
    const nextClient: Record<string, any> = fakeClient({
      cookie: 'urbauth=other-account',
      pokeNoun: vi.fn().mockResolvedValue(7),
    });
    const nextGetCode = vi.fn(async () => 'other-code');
    const client = fakeClient({
      pokeNoun: vi.fn().mockImplementationOnce(async () => {
        configureNext(nextClient, nextGetCode);
        throw new AuthError('invalid session');
      }),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      pokeNoun({ app: 'a', mark: 'm', noun: new Atom(0n) })
    ).rejects.toBeInstanceOf(AuthError);
    expect(nextGetCode).not.toHaveBeenCalled();
    expect(loginFetch).not.toHaveBeenCalled();
    expect(nextClient.cookie).toBe('urbauth=other-account');
    expect(nextClient.pokeNoun).not.toHaveBeenCalled();
  });

  test('a stale failure that saw its own account log in is not retried on the new one', async () => {
    // A's subscribe fails after another A request already completed a login,
    // and then B arrives. The epoch says a login completed since the
    // subscribe went out, so reauthOnce starts none and reauth()'s own check
    // never runs; the retry has to refuse on its own, or it goes to B.
    const nextClient = fakeClient({
      cookie: 'urbauth=other-account',
      subscribe: vi.fn().mockResolvedValue(7),
    });
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValue(1),
      subscribe: vi.fn().mockImplementationOnce(async () => {
        // a login for A completes while this subscribe is out
        await poke({ app: 'a', mark: 'm', json: {} });
        configureNext(nextClient);
        throw new AuthError('invalid session');
      }),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      subscribe({ app: 'activity', path: '/v6' }, () => {})
    ).rejects.toBeInstanceOf(AuthError);
    // A's own login, and nothing for B
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(client.cookie).toBe('urbauth=refreshed');
    expect(nextClient.cookie).toBe('urbauth=other-account');
    expect(nextClient.subscribe).not.toHaveBeenCalled();
  });

  test('reconfiguring the same account mid-login is not a switch', async () => {
    // the same client for the same ship, configured again: that refreshes
    // the hooks but must not abandon a login in flight -- and the hooks the
    // login ends up calling are the new ones
    let resolveCode!: (code: string) => void;
    const handleAuthFailure = vi.fn();
    const laterHandleAuthFailure = vi.fn();
    const client = fakeClient({
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse(400)));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(
        () =>
          new Promise<string>((resolve) => {
            resolveCode = resolve;
          })
      ),
      handleAuthFailure,
      client: client as any,
    });
    const pending = poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    await flush();

    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      handleAuthFailure: laterHandleAuthFailure,
      client: client as any,
    });
    resolveCode('code');

    // the login ran to its verdict and reported it to the current hook
    await expect(pending).resolves.toBeInstanceOf(AuthError);
    expect(laterHandleAuthFailure).toHaveBeenCalledWith({ mustLogout: true });
    expect(handleAuthFailure).not.toHaveBeenCalled();
  });
});

describe('channel identity mismatch', () => {
  test('a 403 on the channel PUT rotates the channel and retries the poke', async () => {
    const client = fakeClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockResolvedValue(9),
    });
    const loginFetch = vi.fn();
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      poke({ app: 'activity', mark: 'activity-action-2', json: {} })
    ).resolves.toBe(9);
    expect(client.seamlessReset).toHaveBeenCalledTimes(1);
    // our session is fine; the channel was the problem, so no login
    expect(loginFetch).not.toHaveBeenCalled();
    expect(client.poke).toHaveBeenCalledTimes(2);
  });

  test('a 403 on a subscribe PUT rotates the channel and resubscribes', async () => {
    const client = fakeClient({
      subscribe: vi
        .fn()
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockResolvedValue(4),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      subscribe({ app: 'activity', path: '/v6' }, () => {})
    ).resolves.toBe(4);
    expect(client.seamlessReset).toHaveBeenCalledTimes(1);
    expect(client.subscribe).toHaveBeenCalledTimes(2);
  });

  // The subscribe resolved when its PUT landed, so a nack that arrives later
  // on the event stream can only reach the caller through onRejected.
  test('a watch the ship nacks after the PUT reaches onRejected', async () => {
    const client = fakeClient({ subscribe: vi.fn().mockResolvedValue(4) });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });
    const onRejected = vi.fn();

    await expect(
      subscribe({ app: 'buckets', path: '/v1' }, () => {}, onRejected)
    ).resolves.toBe(4);
    expect(onRejected).not.toHaveBeenCalled();

    client.subscribe.mock.calls[0][0].err('nacked', '4');

    await vi.waitFor(() => expect(onRejected).toHaveBeenCalledWith('nacked'));
    // A nack is not an auth or channel failure, so nothing resubscribed.
    expect(client.subscribe).toHaveBeenCalledTimes(1);
  });

  test('other channel PUT failures surface without a rotation', async () => {
    const failure = new ChannelPutError(500);
    const client = fakeClient({ poke: vi.fn().mockRejectedValue(failure) });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(poke({ app: 'a', mark: 'm', json: {} })).rejects.toBe(failure);
    expect(client.seamlessReset).not.toHaveBeenCalled();
    expect(client.poke).toHaveBeenCalledTimes(1);
  });

  test('the http-api client reports the channel PUT status', async () => {
    const fetch = vi.fn(async () => new Response('forbidden', { status: 403 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';

    await expect(
      urbit.poke({ app: 'a', mark: 'm', json: {} })
    ).rejects.toMatchObject({ name: 'ChannelPutError', status: 403 });
    expect(urbit.channelOpened).toBe(true);
  });

  test('a failed subscribe PUT is not replayed by a later channel reset', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('forbidden', { status: 403 }))
      .mockResolvedValue(new Response(null, { status: 204 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    // pretend the SSE side is already up so a successful PUT stays a PUT
    (urbit as any).sseClientInitialized = true;

    await expect(
      urbit.subscribe({ app: 'a', path: '/p', event: () => {} })
    ).rejects.toMatchObject({ status: 403 });
    expect((urbit as any).outstandingSubscriptions.size).toBe(0);

    urbit.seamlessReset();
    // the reset had nothing to resubscribe; only the original PUT went out
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('seamlessReset', () => {
  function rejectFirstTwoStreams() {
    vi.useFakeTimers();
    const streams: string[] = [];
    const writes: [string, string][] = [];
    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) return new Response('~zod');
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        writes.push([String(url), JSON.parse(String(options.body))[0].action]);
        return new Response(null, { status: 204 });
      }
      streams.push(String(url));
      if (streams.length <= 2) return new Response(null, { status: 406 });
      return new Response(new ReadableStream());
    });
    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });
    const original = `${client.url}/~/channel/${client.channelId}`;
    const subscribed = client.subscribe({ app: 'a', path: '/watch' });
    const poke = client.poke({ app: 'a', mark: 'm', json: {} }).catch((e) => e);
    return { client, original, subscribed, poke, streams, writes };
  }

  test('a 406 rotates the stream, replays only watches and backs off on another 406', async () => {
    const { client, original, subscribed, poke, streams, writes } =
      rejectFirstTwoStreams();
    await vi.advanceTimersByTimeAsync(0);
    const replacement = `${client.url}/~/channel/${client.channelId}`;
    expect(replacement).not.toBe(original);
    expect(streams).toEqual([original, replacement]);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(streams).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(10_000);
    const healthy = `${client.url}/~/channel/${client.channelId}`;
    expect(healthy).not.toBe(replacement);
    expect(streams).toEqual([original, replacement, healthy]);
    expect(writes).toEqual([
      [original, 'subscribe'],
      [original, 'poke'],
      [replacement, 'subscribe'],
      [healthy, 'subscribe'],
    ]);
    expect(await poke).toBeInstanceOf(ReapError);
    await expect(subscribed).resolves.toBe(1);
  });

  test('closing during 406 backoff cancels the pending rotation', async () => {
    const { client, streams, subscribed } = rejectFirstTwoStreams();
    await vi.advanceTimersByTimeAsync(0);
    const channel = client.channelId;
    const closed = expect(subscribed).rejects.toBeInstanceOf(ReapError);
    await client.delete();
    await closed;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(client.channelId).toBe(channel);
    expect(streams).toHaveLength(2);
  });

  test('a stale subscribe PUT failing after a reset leaves the new subscription alone', async () => {
    let rejectStale!: (err: unknown) => void;
    const fetch = vi
      .fn()
      // the first subscribe PUT stays pending until we say so
      .mockImplementationOnce(
        () => new Promise((_, reject) => (rejectStale = reject))
      )
      .mockResolvedValue(new Response(null, { status: 204 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    (urbit as any).sseClientInitialized = true;

    const stale = urbit
      .subscribe({ app: 'a', path: '/old', event: () => {} })
      .catch((e) => e);
    // rotation restarts the id sequence and replays the subscription, so the
    // replacement lands on id 1 as well
    urbit.seamlessReset();
    // the replayed PUT would otherwise try to open an event source
    (urbit as any).sseClientInitialized = true;
    const subs = (urbit as any).outstandingSubscriptions as Map<number, any>;
    expect(subs.get(1)?.path).toBe('/old');
    const replayed = subs.get(1);

    rejectStale(new ChannelPutError(403));
    // the caller gets the replayed subscription instead of a failure, and the
    // stale failure must not evict it from its slot
    await expect(stale).resolves.toBe(1);
    expect(subs.get(1)).toBe(replayed);
  });

  test('a subscribe without resubOnQuit still fails when its PUT fails after a reset', async () => {
    let rejectStale!: (err: unknown) => void;
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise((_, reject) => (rejectStale = reject))
      )
      .mockResolvedValue(new Response(null, { status: 204 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    (urbit as any).sseClientInitialized = true;

    const stale = urbit
      .subscribe({
        app: 'a',
        path: '/old',
        event: () => {},
        resubOnQuit: false,
      })
      .catch((e) => e);
    urbit.seamlessReset();
    rejectStale(new ChannelPutError(403));
    await expect(stale).resolves.toMatchObject({ status: 403 });
  });

  test('aborts the old event source but leaves in-flight PUTs alone', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    (urbit as any).sseClientInitialized = true;
    const sseSignal: AbortSignal = (urbit as any).sseAbort.signal;
    // the PUT goes out synchronously; the poke itself only settles on an ack
    void urbit.poke({ app: 'a', mark: 'm', json: {} }).catch(() => {});
    const putSignal: AbortSignal = (fetch.mock.calls[0] as any)[1].signal;
    const oldChannel = urbit.channelId;

    urbit.seamlessReset();

    expect(sseSignal.aborted).toBe(true);
    expect(putSignal.aborted).toBe(false);
    expect(urbit.channelId).not.toBe(oldChannel);
    expect((urbit as any).sseAbort.signal.aborted).toBe(false);
  });

  test('a rotation before the event source opens settles the pending setup', async () => {
    // the stream request never opens; a rotation must not leave the awaiting
    // channel setup pending forever
    const fetch = vi.fn(() => new Promise<Response>(() => {}));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    (urbit as any).lastEventId = 1;
    const opening = (urbit as any).eventSource() as Promise<void>;

    urbit.seamlessReset();

    await expect(opening).rejects.toBeInstanceOf(ReapError);
  });

  test('a standalone noun opens in JSON and preserves the JAM PUT failure status', async () => {
    vi.useFakeTimers();
    const puts: string[] = [];
    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      async (url, options) => {
        if (String(url).endsWith('/~/name')) return new Response('~ten');
        if (options?.method === 'POST')
          return new Response(null, { status: 204 });
        if (options?.method !== 'PUT')
          return new Response(new ReadableStream());
        puts.push(String(options.body));
        return new Response(null, { status: puts.length === 1 ? 204 : 403 });
      }
    );
    internalConfigureClient({ shipName: '~ten', shipUrl: client.url, client });
    await expect(
      client.pokeNoun({ app: 'a', mark: 'm', noun: new Atom(0n) })
    ).rejects.toMatchObject({ name: 'ChannelPutError', status: 403 });
    expect(puts).toEqual(['[]', expect.stringMatching(/^0w/)]);
  });

  test('retries failed replay PUTs with backoff and reopens SSE once the ship recovers', async () => {
    vi.useFakeTimers();
    let busy = false;
    let replayPuts = 0;
    const streams: string[] = [];
    const statuses: string[] = [];

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) return new Response('~zod');
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        if (busy) {
          replayPuts += 1;
          return new Response(null, { status: 504 });
        }
        return new Response(null, { status: 204 });
      }
      streams.push(String(url));
      return new Response(new ReadableStream());
    });

    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    client.on('status-update', ({ status }) => statuses.push(status));
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });

    await client.subscribe({ app: 'a', path: '/watch' });
    expect(streams).toHaveLength(1);

    // Ship becomes busy right as a reset happens: initial replay PUTs fail.
    busy = true;
    client.seamlessReset();
    await vi.advanceTimersByTimeAsync(0);
    expect(replayPuts).toBe(1);
    expect(statuses.at(-1)).toBe('reconnecting');
    expect(streams).toHaveLength(1);

    // Still busy on the first backoff retry (750ms).
    await vi.advanceTimersByTimeAsync(750);
    expect(replayPuts).toBe(2);
    expect(streams).toHaveLength(1);

    // Ship finishes and accepts the next backoff retry (1500ms).
    busy = false;
    await vi.advanceTimersByTimeAsync(1500);
    expect(streams).toHaveLength(2);
    expect(statuses.at(-1)).toBe('active');
    expect(
      (client as unknown as { outstandingSubscriptions: Map<number, unknown> })
        .outstandingSubscriptions.size
    ).toBe(1);
  });

  test('carries pending backoff replays onto a new channel on a subsequent reset', async () => {
    vi.useFakeTimers();
    let failPuts = false;
    const putChannels: string[] = [];
    const streams: string[] = [];

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) return new Response('~zod');
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        putChannels.push(String(url));
        return new Response(null, { status: failPuts ? 503 : 204 });
      }
      streams.push(String(url));
      return new Response(new ReadableStream());
    });

    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });
    await client.subscribe({ app: 'a', path: '/watch' });

    // First reset fails PUT and parks the subscription in backoff.
    failPuts = true;
    client.seamlessReset();
    await vi.advanceTimersByTimeAsync(0);
    const failedChannel = `${client.url}/~/channel/${client.channelId}`;
    expect(putChannels.at(-1)).toBe(failedChannel);

    // Second reset happens while the subscription is waiting on its backoff timer.
    failPuts = false;
    client.seamlessReset();
    const recoveredChannel = `${client.url}/~/channel/${client.channelId}`;
    await vi.advanceTimersByTimeAsync(0);

    // The subscription is replayed once on the new channel and SSE reopens.
    expect(putChannels.filter((u) => u === recoveredChannel)).toHaveLength(1);
    expect(streams).toHaveLength(2);
    expect(streams[1]).toBe(recoveredChannel);

    // Advancing past the old backoff timer does not send a duplicate PUT.
    await vi.advanceTimersByTimeAsync(5000);
    expect(putChannels.filter((u) => u === recoveredChannel)).toHaveLength(1);
  });

  test('closing during replay backoff cancels pending retries', async () => {
    vi.useFakeTimers();
    let failPuts = false;
    let putCount = 0;

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) return new Response('~zod');
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        putCount += 1;
        return new Response(null, { status: failPuts ? 503 : 204 });
      }
      return new Response(new ReadableStream());
    });

    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });
    await client.subscribe({ app: 'a', path: '/watch' });

    failPuts = true;
    client.seamlessReset();
    await vi.advanceTimersByTimeAsync(0);
    const countAfterFirstFailure = putCount;

    await client.delete();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(putCount).toBe(countAfterFirstFailure);
  });

  test('replay AuthError triggers reauth and restores subscriptions on the authenticated channel', async () => {
    vi.useFakeTimers();
    let authenticated = true;
    const streams: string[] = [];

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) {
        return new Response(authenticated ? '~zod' : '~comet-guest');
      }
      if (String(url).endsWith('/~/login')) {
        authenticated = true;
        return loginResponse();
      }
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') return new Response(null, { status: 204 });
      streams.push(String(url));
      return new Response(new ReadableStream());
    });

    vi.stubGlobal('fetch', fetch);
    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: client.url,
      getCode: vi.fn(async () => 'code'),
      client,
    });

    await client.subscribe({ app: 'a', path: '/watch' });
    expect(streams).toHaveLength(1);

    // Session expires before a channel reap triggers seamlessReset.
    authenticated = false;
    client.seamlessReset();
    await vi.advanceTimersByTimeAsync(0);

    // Reauth runs, rotates the channel, replays the pending subscription, and opens SSE.
    expect(authenticated).toBe(true);
    expect(streams).toHaveLength(2);
    expect(
      (client as unknown as { outstandingSubscriptions: Map<number, unknown> })
        .outstandingSubscriptions.size
    ).toBe(1);
  });

  test('batches all replayed subscriptions into one PUT and one /~/name check', async () => {
    vi.useFakeTimers();
    let nameCalls = 0;
    const putBatches: { action: string; path: string }[][] = [];
    const streams: string[] = [];

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) {
        nameCalls += 1;
        return new Response('~zod');
      }
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        putBatches.push(JSON.parse(String(options.body)));
        return new Response(null, { status: 204 });
      }
      streams.push(String(url));
      return new Response(new ReadableStream());
    });

    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });

    await client.subscribe({ app: 'a', path: '/first' });
    await client.subscribe({ app: 'b', path: '/second' });
    await client.subscribe({ app: 'c', path: '/third' });
    putBatches.length = 0;
    nameCalls = 0;

    client.seamlessReset();
    await vi.advanceTimersByTimeAsync(0);

    expect(putBatches).toHaveLength(1);
    expect(putBatches[0].map((m) => m.path)).toEqual([
      '/first',
      '/second',
      '/third',
    ]);
    expect(nameCalls).toBe(1);
    expect(streams).toHaveLength(2);
    expect(
      (client as unknown as { outstandingSubscriptions: Map<number, unknown> })
        .outstandingSubscriptions.size
    ).toBe(3);
  });

  test('a replay batch failure does not downgrade a channel opened concurrently', async () => {
    vi.useFakeTimers();
    let deferReplay = false;
    let resolveReplay!: (res: Response) => void;
    const statuses: string[] = [];

    const fetch = vi.fn(async (url: unknown, options?: RequestInit) => {
      if (String(url).endsWith('/~/name')) return new Response('~zod');
      if (options?.method === 'POST')
        return new Response(null, { status: 204 });
      if (options?.method === 'PUT') {
        if (deferReplay) {
          deferReplay = false;
          return new Promise<Response>((r) => {
            resolveReplay = r;
          });
        }
        return new Response(null, { status: 204 });
      }
      return new Response(new ReadableStream());
    });

    const client = new Urbit(
      'http://example.test',
      undefined,
      undefined,
      fetch
    );
    client.on('status-update', ({ status }) => statuses.push(status));
    internalConfigureClient({ shipName: '~zod', shipUrl: client.url, client });

    await client.subscribe({ app: 'a', path: '/first' });

    // Reset starts a replay batch that stalls; a new subscribe opens SSE first.
    deferReplay = true;
    client.seamlessReset();
    await client.subscribe({ app: 'b', path: '/fresh' });
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toBe('active');

    // The stalled replay batch fails with 504; status must stay active.
    resolveReplay(new Response(null, { status: 504 }));
    await vi.advanceTimersByTimeAsync(0);
    expect(statuses.at(-1)).toBe('active');

    // Replay recovers on retry and both subscriptions are live.
    await vi.advanceTimersByTimeAsync(750);
    expect(statuses.at(-1)).toBe('active');
    expect(
      (client as unknown as { outstandingSubscriptions: Map<number, unknown> })
        .outstandingSubscriptions.size
    ).toBe(2);
  });
});

describe('AuthFailureError', () => {
  test('describes what each eyre status means', () => {
    expect(new AuthFailureError(400).message).toMatch(
      /access code was rejected/
    );
    expect(new AuthFailureError(401).message).toMatch(/stale session cookie/);
    expect(new AuthFailureError(500).message).toMatch(/Unexpected response/);
  });
});

describe('storms', () => {
  // several requests fail together when a channel dies; only the first one
  // back should rotate, the rest retry on the new channel
  function rotatingClient(overrides: Record<string, unknown> = {}) {
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      ...overrides,
    });
    client.seamlessReset = vi.fn(() => {
      client.channelId = `chan-${client.seamlessReset.mock.calls.length + 1}`;
    });
    return client;
  }

  test('concurrent channel 403s rotate the channel once', async () => {
    const client = rotatingClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockResolvedValue(1),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pokes = [
      poke({ app: 'a', mark: 'm', json: 1 }),
      poke({ app: 'b', mark: 'm', json: 2 }),
      poke({ app: 'c', mark: 'm', json: 3 }),
    ];
    await expect(Promise.all(pokes)).resolves.toEqual([1, 1, 1]);
    expect(client.seamlessReset).toHaveBeenCalledTimes(1);
    expect(client.poke).toHaveBeenCalledTimes(6);
  });

  test('a poke swept by a rotation is not resent, since the ship may have taken it', async () => {
    const reaped = new ReapError('Channel was reaped');
    const client = rotatingClient({
      poke: vi
        .fn()
        .mockRejectedValueOnce(new ChannelPutError(403))
        .mockRejectedValueOnce(reaped)
        .mockResolvedValue(5),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const results = await Promise.allSettled([
      poke({ app: 'a', mark: 'm', json: 1 }),
      poke({ app: 'b', mark: 'm', json: 2 }),
    ]);
    expect(results[0]).toEqual({ status: 'fulfilled', value: 5 });
    expect(results[1]).toEqual({ status: 'rejected', reason: reaped });
    // the rejected PUT retried; the reaped one did not
    expect(client.poke).toHaveBeenCalledTimes(3);
  });

  test('a stale subscribe PUT that succeeds after a reset still yields the replayed id', async () => {
    let resolveStale!: (value: Response) => void;
    const fetch = vi
      .fn()
      .mockImplementationOnce(
        () => new Promise<Response>((resolve) => (resolveStale = resolve))
      )
      .mockResolvedValue(new Response(null, { status: 204 }));
    const urbit = new Urbit('http://example.test', undefined, undefined, fetch);
    urbit.nodeId = '~zod';
    (urbit as any).sseClientInitialized = true;
    // burn an id so the replayed subscription cannot land on the same slot
    void urbit.poke({ app: 'a', mark: 'm', json: {} }).catch(() => {});

    const stale = urbit.subscribe({ app: 'a', path: '/old', event: () => {} });
    urbit.seamlessReset();
    (urbit as any).sseClientInitialized = true;
    resolveStale(new Response(null, { status: 204 }));
    // the replay took id 1 on the new channel; the stale PUT was id 2
    await expect(stale).resolves.toBe(1);
  });

  test('an auth failure that lands after a reauth retries without a second login', async () => {
    let calls = 0;
    const client = rotatingClient({
      poke: vi.fn(() => {
        calls += 1;
        if (calls === 1) {
          return Promise.reject(new AuthError('invalid session'));
        }
        if (calls === 2) {
          // in flight while the first failure's reauth runs; comes back late
          return new Promise((_, reject) =>
            setTimeout(() => reject(new AuthError('invalid session')), 30)
          );
        }
        return Promise.resolve(calls);
      }),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse());
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const pokes = [
      poke({ app: 'a', mark: 'm', json: 1 }),
      poke({ app: 'b', mark: 'm', json: 2 }),
    ];
    await expect(Promise.all(pokes)).resolves.toEqual([3, 4]);
    // the late failure saw the epoch move and just retried
    expect(loginFetch).toHaveBeenCalledTimes(1);
    expect(client.seamlessReset).toHaveBeenCalledTimes(1);
  });
});

describe('scry reauth retry', () => {
  test('bounds the retry that follows a 403 instead of hanging on it', async () => {
    vi.useFakeTimers();
    // Stands in for Urbit.scry, where the timeout is what aborts the request:
    // a call issued without one has nothing to stop it.
    const scryWithInfo = vi.fn(
      async ({ timeout }: { app: string; path: string; timeout?: number }) => {
        if (scryWithInfo.mock.calls.length === 1) {
          throw Object.assign(new Error('forbidden'), { status: 403 });
        }
        return new Promise<never>((_resolve, reject) => {
          if (timeout != null) {
            setTimeout(() => reject(new Error('scry timed out')), timeout);
          }
        });
      }
    );
    const client = fakeClient({ scryWithInfo });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const attempt = scry({ app: 'hood', path: '/kiln/pikes', timeout: 50 });
    // Observed rather than awaited: an unbounded retry never settles, and the
    // assertion below should say so rather than time the test out.
    void attempt.catch(() => {});

    await vi.advanceTimersByTimeAsync(0);
    expect(scryWithInfo).toHaveBeenCalledTimes(2);
    expect(scryWithInfo.mock.calls[1][0]).toMatchObject({ timeout: 50 });

    await vi.advanceTimersByTimeAsync(50);
    await expect(attempt).rejects.toThrow('scry timed out');
  });

  test('bounds the noun retry that follows a 403 in the same way', async () => {
    vi.useFakeTimers();
    const scryNounWithInfo = vi.fn(
      async ({ timeout }: { app: string; path: string; timeout?: number }) => {
        if (scryNounWithInfo.mock.calls.length === 1) {
          throw Object.assign(new Error('forbidden'), { status: 403 });
        }
        return new Promise<never>((_resolve, reject) => {
          if (timeout != null) {
            setTimeout(() => reject(new Error('scry timed out')), timeout);
          }
        });
      }
    );
    const client = fakeClient({ scryNounWithInfo });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const attempt = scryNoun({ app: 'hood', path: '/kiln/pikes', timeout: 50 });
    void attempt.catch(() => {});

    await vi.advanceTimersByTimeAsync(0);
    expect(scryNounWithInfo).toHaveBeenCalledTimes(2);
    expect(scryNounWithInfo.mock.calls[1][0]).toMatchObject({ timeout: 50 });

    await vi.advanceTimersByTimeAsync(50);
    await expect(attempt).rejects.toThrow('scry timed out');
  });
});

describe('login timeout', () => {
  const LOGIN_TIMEOUT = 30 * 1000;
  // A timed-out login rejects with a plain Error, not an AuthFailureError, so
  // performReauth reads it as transient and spends its full retry budget on
  // it: MAX_LOGIN_ATTEMPTS bounded attempts, with 1s + 2^n s of backoff
  // between them.
  const MAX_LOGIN_ATTEMPTS = 4;
  const TOTAL_LOGIN_BACKOFF = 3000 + 5000 + 9000;
  const REAUTH_BUDGET =
    MAX_LOGIN_ATTEMPTS * LOGIN_TIMEOUT + TOTAL_LOGIN_BACKOFF;

  // A login the ship never answers. Only the abort signal ends it, which is
  // what a real fetch does.
  function hangingLoginFetch() {
    return vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted.', 'AbortError'))
          );
        })
    );
  }

  test('bounds a login the ship never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingLoginFetch());

    const attempt = getLandscapeAuthCookie('http://example.test', 'code');
    // Observed rather than awaited, so an unbounded login fails the assertion
    // below instead of timing the test out.
    const settled = vi.fn();
    void attempt.then(settled, settled);

    await vi.advanceTimersByTimeAsync(LOGIN_TIMEOUT + 1);

    expect(settled).toHaveBeenCalled();
    await expect(attempt).rejects.toThrow(/Login timed out/);
  });

  test('a 403 whose reauth hangs rejects the scry instead of holding it', async () => {
    vi.useFakeTimers();
    const scryWithInfo = vi
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('forbidden'), { status: 403 })
      );
    const client = fakeClient({ scryWithInfo });
    const loginFetch = hangingLoginFetch();
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    const attempt = scry({ app: 'hood', path: '/kiln/pikes', timeout: 50 });
    const settled = vi.fn();
    void attempt.then(settled, settled);

    await vi.advanceTimersByTimeAsync(REAUTH_BUDGET + 1);

    // The queued caller settles rather than waiting on a silent ship forever —
    // bounded by the retry budget rather than by a single login.
    expect(settled).toHaveBeenCalled();
    await expect(attempt).rejects.toThrow(/Error during reauth/);
    expect(loginFetch).toHaveBeenCalledTimes(MAX_LOGIN_ATTEMPTS);
    expect(scryWithInfo).toHaveBeenCalledTimes(1);
  });
});

describe('subscribeOnce auth retry', () => {
  function configure(client: Record<string, any>) {
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });
  }

  function stubLogger() {
    const stub = {
      ...console,
      crumb: vi.fn(),
      sensitiveCrumb: vi.fn(),
      trackError: vi.fn(),
      trackEvent: vi.fn(),
    };
    configureLoggerFactory(() => stub as any);
    return stub;
  }

  test('a one-shot whose client was swapped out is not replayed', async () => {
    // logout / account switch replaces the session while the request is
    // still in flight; the session identity is what tells this apart from a
    // rotation on our own client
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi.fn().mockImplementationOnce(async () => {
        internalRemoveClient();
        internalConfigureClient({
          shipName: '~bus',
          shipUrl: 'http://other.test',
          getCode: vi.fn(async () => 'code'),
          client: fakeClient({ channelId: 'chan-9' }) as any,
        });
        throw new AuthError('invalid session');
      }),
    });
    configure(client);

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).rejects.toBeInstanceOf(AuthError);
    expect(client.subscribeOnce).toHaveBeenCalledTimes(1);
  });

  test('an auth failure is not retried when reauth gives up', async () => {
    // a rejected access code sets loggingOut and returns without refreshing;
    // retrying would fire at a session already known to be dead
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session')),
    });
    const loginFetch = vi.fn().mockResolvedValue(loginResponse(400));
    vi.stubGlobal('fetch', loginFetch);
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'bad-code'),
      handleAuthFailure: vi.fn(),
      client: client as any,
    });

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).rejects.toBeInstanceOf(AuthError);
    expect(client.subscribeOnce).toHaveBeenCalledTimes(1);
  });

  test('an auth failure that recovers on retry is not reported as an error', async () => {
    // trackError is the branch that reaches Sentry, and AuthError is the only
    // rejection that takes it while still being retryable. The user saw no
    // failure here, so Sentry should not either.
    const { trackError } = stubLogger();
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValueOnce('fact'),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).resolves.toBe('fact');
    expect(client.subscribeOnce).toHaveBeenCalledTimes(2);
    expect(trackError).not.toHaveBeenCalled();
  });

  test('a failure that exhausts its retry is reported once', async () => {
    const { trackError } = stubLogger();
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValue(new AuthError('invalid session')),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).rejects.toBeInstanceOf(AuthError);
    expect(trackError).toHaveBeenCalledTimes(1);
  });

  test('the retry is bounded to one extra attempt', async () => {
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValue(new AuthError('invalid session')),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    configure(client);

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).rejects.toBeInstanceOf(AuthError);
    expect(client.subscribeOnce).toHaveBeenCalledTimes(2);
  });

  test('a reauth that throws still reports the original failure', async () => {
    // with no getCode and no failure handler, reauth() throws rather than
    // resolving; the caller gets that error, so the subscribe failure it
    // replaced still has to be reported
    const { trackError } = stubLogger();
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValue(new AuthError('invalid session')),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      client: client as any,
    });

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).rejects.toThrow('Unable to authenticate with urbit');
    expect(trackError).toHaveBeenCalledTimes(1);
    expect(client.subscribeOnce).toHaveBeenCalledTimes(1);
  });

  test('a recovered retry is counted', async () => {
    const { trackEvent } = stubLogger();
    const client: Record<string, any> = fakeClient({
      channelId: 'chan-1',
      subscribeOnce: vi
        .fn()
        .mockRejectedValueOnce(new AuthError('invalid session'))
        .mockResolvedValueOnce('fact'),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    configure(client);

    await expect(
      subscribeOnce({ app: 'vitals', path: '/status/~zod' }, 3000)
    ).resolves.toBe('fact');
    expect(trackEvent).toHaveBeenCalledWith(
      AnalyticsEvent.SubscribeOnceRecovered,
      expect.objectContaining({ subEndpoint: 'vitals/status/~zod' })
    );
  });
});

describe('bad poke diagnostics', () => {
  function stubLogger() {
    const stub = {
      ...console,
      crumb: vi.fn(),
      sensitiveCrumb: vi.fn(),
      trackError: vi.fn(),
      trackEvent: vi.fn(),
    };
    configureLoggerFactory(() => stub as any);
    return stub;
  }

  // a fixed clock so the reported channel age is exact rather than a floor
  const now = new Date('2026-09-15T12:00:00Z');
  const channelIdMintedSecondsAgo = (seconds: number) =>
    `${Math.floor(now.getTime() / 1000) - seconds}-abc123`;

  test('an invalid-session poke reports the session state it failed in', async () => {
    // REACT-NATIVE-83: `AuthError: invalid session` carries no status, so the
    // capture has to say for itself whether we were ever authenticated and
    // whether a reauth was attempted
    vi.useFakeTimers();
    vi.setSystemTime(now);
    const { trackError } = stubLogger();
    const client = fakeClient({
      channelId: channelIdMintedSecondsAgo(42),
      poke: vi.fn().mockRejectedValue(new AuthError('invalid session')),
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(loginResponse()));
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      poke({ app: 'notify', mark: 'notify-client-action', json: {} })
    ).rejects.toBeInstanceOf(AuthError);

    expect(trackError).toHaveBeenCalledWith(
      'bad poke',
      expect.objectContaining({
        app: 'notify',
        mark: 'notify-client-action',
        // a login has completed at some point, and this poke drove one of them
        authEpoch: expect.any(Number),
        reauthsDuringPoke: 1,
        reauthInFlight: false,
        channelOpened: true,
        channelAgeSeconds: 42,
        connectionStatus: expect.any(String),
      })
    );
    const props = trackError.mock.calls[0][1] as Record<string, unknown>;
    expect(props.authEpoch).toBeGreaterThan(0);
    // nothing identifying: no ship, no url, no poke body
    expect(JSON.stringify(props)).not.toContain('~zod');
    expect(JSON.stringify(props)).not.toContain('example.test');
  });

  test('omits the channel age when the uid carries no timestamp', async () => {
    const { trackError } = stubLogger();
    const client = fakeClient({
      channelId: 'not-a-timestamp',
      poke: vi.fn().mockRejectedValue(new ChannelPutError(503, 'unavailable')),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      poke({ app: 'notify', mark: 'notify-client-action', json: {} })
    ).rejects.toBeInstanceOf(ChannelPutError);
    const props = trackError.mock.calls[0][1] as Record<string, unknown>;
    expect(props.channelAgeSeconds).toBeUndefined();
  });

  test('carries the http status when the failure has one', async () => {
    const { trackError } = stubLogger();
    const client = fakeClient({
      channelId: channelIdMintedSecondsAgo(0),
      poke: vi.fn().mockRejectedValue(new ChannelPutError(503, 'unavailable')),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      poke({ app: 'notify', mark: 'notify-client-action', json: {} })
    ).rejects.toBeInstanceOf(ChannelPutError);
    expect(trackError).toHaveBeenCalledWith(
      'bad poke',
      expect.objectContaining({
        errorStatus: 503,
        reauthsDuringPoke: 0,
        channelOpened: true,
      })
    );
  });

  test('falls back to responseStatus when that is where the status lives', async () => {
    // AuthFailureError keeps its status under `responseStatus`, which
    // describeError's `status` read misses entirely
    const { trackError } = stubLogger();
    const client = fakeClient({
      channelId: channelIdMintedSecondsAgo(0),
      poke: vi.fn().mockRejectedValue(new AuthFailureError(504)),
    });
    internalConfigureClient({
      shipName: '~zod',
      shipUrl: 'http://example.test',
      getCode: vi.fn(async () => 'code'),
      client: client as any,
    });

    await expect(
      poke({ app: 'notify', mark: 'notify-client-action', json: {} })
    ).rejects.toBeInstanceOf(AuthFailureError);
    expect(trackError).toHaveBeenCalledWith(
      'bad poke',
      expect.objectContaining({ errorStatus: 504 })
    );
  });
});
