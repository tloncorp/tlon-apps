import { beforeEach, describe, expect, it, vi } from 'vitest';

const { requestJsonMock, pokeMock, trackedPokeMock } = vi.hoisted(() => ({
  requestJsonMock: vi.fn(),
  pokeMock: vi.fn(),
  trackedPokeMock: vi.fn(),
}));

vi.mock('../client/urbit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../client/urbit')>();
  return {
    ...actual,
    requestJson: requestJsonMock,
    poke: pokeMock,
    trackedPoke: trackedPokeMock,
  };
});

import {
  channels,
  chat,
  groups,
  pokeRequest,
  pollVenterRequest,
  sendVenterAction,
  trackedPokeRequest,
} from '../client/requests';
import {
  DeskUnsupportedError,
  setDeskSupportsVenter,
  TimeoutError,
} from '../client/urbit';
import {
  mintRequestId,
  VENTER_AUTH_FAILURE_STATUSES,
  VenterActionFailed,
} from '../client/venter';

describe('venter client helpers', () => {
  beforeEach(() => {
    requestJsonMock.mockReset();
    pokeMock.mockReset();
    trackedPokeMock.mockReset();
    setDeskSupportsVenter(null);
  });

  it('mints canonical Urbit @uv request ids without leading zero', () => {
    for (let i = 0; i < 20; i += 1) {
      const id = mintRequestId();
      expect(id).toMatch(/^0v[1-9a-v][0-9a-v]{4}(\.[0-9a-v]{5}){4}$/);
    }
  });

  it('sends POST with action and requestId and returns ok body', async () => {
    requestJsonMock.mockResolvedValue({
      id: '0v1.23456.789ab',
      body: { ok: null },
    });

    const result = await sendVenterAction(
      groups.venterAction,
      { leave: '~zod/test' },
      { requestId: '0v1.23456.789ab' }
    );

    expect(result).toEqual({
      requestId: '0v1.23456.789ab',
      body: { ok: null },
    });
    expect(requestJsonMock).toHaveBeenCalledWith(
      '/groups/~/v1',
      'POST',
      {
        action: { leave: '~zod/test' },
        requestId: '0v1.23456.789ab',
      },
      {
        reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
        signal: expect.any(AbortSignal),
      }
    );
  });

  it('throws VenterActionFailed when the agent returns a typed error', async () => {
    requestJsonMock.mockResolvedValue({
      id: '0v2.34567.89abc',
      body: {
        error: { type: 'not-authorized', message: 'blocked by recipient' },
      },
    });

    await expect(
      sendVenterAction(
        chat.venterAction,
        { ship: '~bus', diff: {} },
        { requestId: '0v2.34567.89abc' }
      )
    ).rejects.toMatchObject({
      name: 'VenterActionFailed',
      type: 'not-authorized',
      message: 'blocked by recipient',
      requestId: '0v2.34567.89abc',
    });

    await expect(
      sendVenterAction(
        chat.venterAction,
        { ship: '~bus', diff: {} },
        { requestId: '0v2.34567.89abc' }
      )
    ).rejects.toBeInstanceOf(VenterActionFailed);
  });

  it('polls GET /<mount>/request/<requestId> and optionally throws on error', async () => {
    requestJsonMock.mockResolvedValueOnce({
      id: '0v3.45678.9abcd',
      body: { pending: 'acked' },
    });

    const pending = await pollVenterRequest(
      channels.venterRequest,
      '0v3.45678.9abcd'
    );
    expect(pending).toEqual({ pending: 'acked' });
    expect(requestJsonMock).toHaveBeenCalledWith(
      '/channels/~/v1/request/0v3.45678.9abcd',
      'GET',
      undefined,
      { reauthStatuses: VENTER_AUTH_FAILURE_STATUSES }
    );

    requestJsonMock.mockResolvedValueOnce({
      id: '0v3.45678.9abcd',
      body: { error: { type: 'not-found', message: 'channel not found' } },
    });

    await expect(
      pollVenterRequest(channels.venterRequest, '0v3.45678.9abcd', {
        throwOnError: true,
      })
    ).rejects.toMatchObject({
      type: 'not-found',
      message: 'channel not found',
    });
  });

  it('upgrades pokeRequest and trackedPokeRequest to venter when desk supports it and falls back on N-1', async () => {
    pokeMock.mockResolvedValue(undefined);
    trackedPokeMock.mockResolvedValue(undefined);
    requestJsonMock.mockResolvedValue({
      id: '0v1.23456.789ab',
      body: { ok: null },
    });

    // N-1 desk (unknown / false): uses legacy poke and trackedPoke
    setDeskSupportsVenter(false);
    await pokeRequest(groups.action)({ leave: '~zod/test' } as never);
    expect(pokeMock).toHaveBeenCalledTimes(1);
    expect(requestJsonMock).not.toHaveBeenCalled();

    await trackedPokeRequest(channels.action, channels.updates)(
      { pin: [] } as never,
      {},
      () => true
    );
    expect(trackedPokeMock).toHaveBeenCalledTimes(1);
    expect(requestJsonMock).not.toHaveBeenCalled();

    // 12.7.0+ desk: routes plain pokes over HTTP venter
    setDeskSupportsVenter(true);
    await pokeRequest(groups.action)({ leave: '~zod/test' } as never);
    expect(requestJsonMock).toHaveBeenCalledWith(
      '/groups/~/v1',
      'POST',
      expect.objectContaining({ action: { leave: '~zod/test' } }),
      {
        reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
        signal: expect.any(AbortSignal),
      }
    );

    // a tracked action is sent over HTTP, and still waits for its event
    const predicate = () => true;
    await trackedPokeRequest(channels.action, channels.updates)(
      { pin: [] } as never,
      {},
      predicate
    );
    expect(pokeMock).toHaveBeenCalledTimes(1);
    expect(trackedPokeMock).toHaveBeenCalledTimes(2);
    const [, endpoint, passed, , send] = trackedPokeMock.mock.calls[1];
    expect(endpoint).toEqual({ app: 'channels', path: '/v4' });
    expect(passed).toBe(predicate);
    await send();
    expect(requestJsonMock).toHaveBeenCalledWith(
      '/channels/~/v1',
      'POST',
      expect.objectContaining({ action: { pin: [] } }),
      {
        reauthStatuses: VENTER_AUTH_FAILURE_STATUSES,
        signal: expect.any(AbortSignal),
      }
    );
    expect(pokeMock).toHaveBeenCalledTimes(1);
  });

  it('treats an action its host has not answered yet as sent', async () => {
    setDeskSupportsVenter(true);
    requestJsonMock.mockResolvedValue({
      id: '0v1.23456.789ab',
      body: { pending: 'sending' },
    });
    await expect(
      pokeRequest(groups.action)({ leave: '~zod/test' } as never)
    ).resolves.toBeUndefined();
  });

  it('aborts and rejects with TimeoutError on a stalled or late response', async () => {
    vi.useFakeTimers();
    try {
      let resolveLate!: (value: unknown) => void;
      let capturedSignal: AbortSignal | undefined;
      requestJsonMock.mockImplementation((_path, _method, _body, opts) => {
        capturedSignal = opts?.signal;
        return new Promise((resolve) => {
          resolveLate = resolve;
        });
      });

      const pending = sendVenterAction(
        groups.venterAction,
        { leave: '~zod/test' },
        { requestId: '0v1.23456.789ab', timeoutMs: 100 }
      );
      const assertion = expect(pending).rejects.toBeInstanceOf(TimeoutError);

      await vi.advanceTimersByTimeAsync(100);
      await assertion;
      expect(capturedSignal?.aborted).toBe(true);

      // A late HTTP response after the deadline settles cleanly without throwing.
      resolveLate({ id: '0v1.23456.789ab', body: { ok: null } });
      await Promise.resolve();
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves caller AbortSignal cancellation', async () => {
    const caller = new AbortController();
    let capturedSignal: AbortSignal | undefined;
    requestJsonMock.mockImplementation((_path, _method, _body, opts) => {
      capturedSignal = opts?.signal;
      return new Promise((_resolve, reject) => {
        opts?.signal?.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    });

    const pending = sendVenterAction(
      groups.venterAction,
      { leave: '~zod/test' },
      {
        requestId: '0v1.23456.789ab',
        timeoutMs: 30_000,
        requestOptions: { signal: caller.signal },
      }
    );
    caller.abort();

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('settles caller cancellation immediately during a pending auth wait without timing out', async () => {
    vi.useFakeTimers();
    try {
      const caller = new AbortController();
      let capturedSignal: AbortSignal | undefined;
      // Simulate requestJson waiting on authentication before reaching fetch:
      // the returned promise ignores opts.signal and stays pending.
      requestJsonMock.mockImplementation((_path, _method, _body, opts) => {
        capturedSignal = opts?.signal;
        return new Promise(() => {});
      });

      const pending = sendVenterAction(
        groups.venterAction,
        { leave: '~zod/test' },
        {
          requestId: '0v1.23456.789ab',
          timeoutMs: 100,
          requestOptions: { signal: caller.signal },
        }
      );

      caller.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(capturedSignal?.aborted).toBe(true);

      // Advancing past the deadline after caller abort must not trigger a late error.
      await vi.advanceTimersByTimeAsync(200);
    } finally {
      vi.useRealTimers();
    }
  });

  it('enforces the deskSupportsVenter registry guard on direct send and poll', async () => {
    setDeskSupportsVenter(false);

    await expect(
      sendVenterAction(groups.venterAction, { leave: '~zod/test' })
    ).rejects.toBeInstanceOf(DeskUnsupportedError);
    await expect(
      pollVenterRequest(channels.venterRequest, '0v3.45678.9abcd')
    ).rejects.toBeInstanceOf(DeskUnsupportedError);
    expect(requestJsonMock).not.toHaveBeenCalled();
  });
});
