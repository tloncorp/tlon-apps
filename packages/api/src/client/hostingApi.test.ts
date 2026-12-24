import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  HostingError,
  completeTlawnLLMAuth,
  configureHostingSessionStore,
  deleteTlawnProviderKey,
  disconnectTlawnLLMAuth,
  getHostingHeartBeat,
  getNodeStatus,
  getShip,
  getTlawnBotInfo,
  getTlawnProviderKeys,
  getTlawnBrowserService,
  setTlawnBrowserService,
  getTlawnLLMAuthFlow,
  getTlawnLLMAuthStatus,
  getTlawnNickname,
  getTlawnOpenRouterRecommendedModels,
  getTlawnOpenRouterZdrEndpoints,
  startTlawnLLMAuth,
  requestLoginOtpForUser,
  verifyLoginOtpForUser,
} from './hostingApi';

const validFlow = {
  flow: {
    id: 'flow-1',
    provider: 'openai',
    status: 'awaiting_browser',
    expiresAt: 2_000,
    verificationUrl: 'https://auth.openai.com/codex/device',
    userCode: 'ABCD-EFGH',
  },
};

const providerConfig = {
  keys: {},
  models: [],
  defaultKeys: {},
};

function respond(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('Tlawn provider auth', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('tlonEnv', {
      API_URL: 'https://hosting.test',
      API_AUTH_USERNAME: undefined,
      API_AUTH_PASSWORD: undefined,
    });
    configureHostingSessionStore({
      authToken: {
        getValue: async () => 'session=abc; HttpOnly;',
        setValue: async () => undefined,
      },
    });
  });

  it('opts into lean login details without changing full ship requests', async () => {
    const ship = {
      id: 'zod',
      booting: false,
      showWayfinding: true,
      personalLureToken: 'invite',
    };
    const ready = { status: { phase: 'Ready' }, ship };
    const full = { ...ready, ship: { ...ship, botReady: true } };
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => respond(ready))
      .mockImplementation(() => respond(full));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getNodeStatus('zod')).resolves.toEqual({
      status: 'Running',
      showWayfinding: true,
      ship,
    });
    // Older servers return full details even when the flag is present.
    await expect(getNodeStatus('zod')).resolves.toMatchObject({
      status: 'Running',
      ship: full.ship,
    });
    await expect(getShip('zod')).resolves.toEqual(full);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://hosting.test/v1/ships/zod?login',
      'https://hosting.test/v1/ships/zod?login',
      'https://hosting.test/v1/ships/zod',
    ]);
  });

  it('keeps the login maintenance gate without attempting to boot', async () => {
    const fetchMock = vi.fn(() =>
      respond({
        ship: { id: 'zod', booting: false },
        status: { phase: 'UnderMaintenance' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    await expect(getNodeStatus('zod')).resolves.toMatchObject({
      status: 'UnderMaintenance',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('starts and validates an OpenAI device flow', async () => {
    const fetchMock = vi.fn().mockImplementation(() => respond(validFlow, 202));
    vi.stubGlobal('fetch', fetchMock);

    await expect(startTlawnLLMAuth('~zod', 'openai')).resolves.toEqual(
      validFlow
    );
    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/zod/llm-auth/start',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ provider: 'openai' }),
      })
    );
  });

  it('starts and validates an xAI device flow', async () => {
    const xaiFlow = {
      flow: {
        ...validFlow.flow,
        provider: 'xai',
        verificationUrl: 'https://accounts.x.ai/authorize',
      },
    };
    const fetchMock = vi.fn().mockImplementation(() => respond(xaiFlow, 202));
    vi.stubGlobal('fetch', fetchMock);

    await expect(startTlawnLLMAuth('~zod', 'xai')).resolves.toEqual(xaiFlow);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/zod/llm-auth/start',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ provider: 'xai' }),
      })
    );
  });

  it('starts and completes an Anthropic setup-token flow', async () => {
    const awaitingToken = {
      flow: {
        id: 'flow-anthropic',
        provider: 'anthropic',
        status: 'awaiting_token',
        expiresAt: 2_000,
      },
    };
    const authenticating = {
      flow: { ...awaitingToken.flow, status: 'authenticating' },
    };
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => respond(awaitingToken, 202))
      .mockImplementationOnce(() => respond(authenticating, 202));
    vi.stubGlobal('fetch', fetchMock);

    await expect(startTlawnLLMAuth('~zod', 'anthropic')).resolves.toEqual(
      awaitingToken
    );
    await expect(
      completeTlawnLLMAuth('~zod', 'flow-anthropic', 'setup-token')
    ).resolves.toEqual(authenticating);
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://hosting.test/v1/tlawn/ships/zod/llm-auth/complete',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          flowId: 'flow-anthropic',
          token: 'setup-token',
        }),
      })
    );
  });

  it('parses connected status and subscription models', async () => {
    const status = {
      ts: 1_000,
      providers: [
        {
          provider: 'openai',
          displayName: 'OpenAI',
          status: 'ok',
          expiry: { at: 2_000, remainingMs: 1_000, label: 'soon' },
        },
      ],
      subscriptionModels: {
        openai: [{ id: 'gpt-5.6-terra', name: 'GPT-5.6 Terra' }],
        anthropic: [{ id: 'claude-sonnet-5', name: 'Claude Sonnet 5' }],
        xai: [{ id: 'grok-4.3', name: 'Grok 4.3' }],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => respond(status))
    );

    await expect(getTlawnLLMAuthStatus('zod')).resolves.toEqual(status);
  });

  it('rejects malformed status data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => respond({ ts: 'wrong', providers: [] }))
    );

    await expect(getTlawnLLMAuthStatus('zod')).rejects.toThrow(
      'Invalid model provider login status response.'
    );
  });

  it('polls the encoded path-captured flow id', async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      respond({
        flow: {
          ...validFlow.flow,
          id: 'flow/1',
          status: 'authenticating',
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await getTlawnLLMAuthFlow('zod', 'flow/1');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/zod/llm-auth/flow/flow%2F1',
      expect.anything()
    );
  });

  it('disconnects OpenAI authentication for the normalized ship', async () => {
    const fetchMock = vi.fn().mockImplementation(() => respond({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await disconnectTlawnLLMAuth('~zod', 'openai');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/zod/llm-auth/providers/openai',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('requests the selected ship’s model defaults for the owner', async () => {
    const fetchMock = vi.fn().mockImplementation(() => respond(providerConfig));
    vi.stubGlobal('fetch', fetchMock);

    await getTlawnProviderKeys('user-1', '~zod');
    await getTlawnProviderKeys('user-1', 'nec');

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://hosting.test/v1/tlawn/users/user-1/provider-keys?ship=zod',
      'https://hosting.test/v1/tlawn/users/user-1/provider-keys?ship=nec',
    ]);
  });

  it('passes ship when deleting an OpenAI API key', async () => {
    const fetchMock = vi.fn().mockImplementation(() => respond(providerConfig));
    vi.stubGlobal('fetch', fetchMock);

    await deleteTlawnProviderKey('user-1', 'openai', '~zod');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/users/user-1/provider-keys/openai?ship=zod',
      expect.objectContaining({ method: 'DELETE' })
    );
  });

  it('loads OpenRouter model metadata from Solaris', async () => {
    const recommendations = ['x-ai/grok-4.6'];
    const endpoints = [
      { modelId: 'x-ai/grok-4.6', providerName: 'xAI', promptPrice: '0.1' },
    ];
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => respond(recommendations))
      .mockImplementationOnce(() => respond(endpoints));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      getTlawnOpenRouterRecommendedModels('user-1')
    ).resolves.toEqual(recommendations);
    await expect(getTlawnOpenRouterZdrEndpoints('user-1')).resolves.toEqual(
      endpoints
    );
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://hosting.test/v1/tlawn/users/user-1/openrouter/recommended-models',
      'https://hosting.test/v1/tlawn/users/user-1/openrouter/zdr-endpoints',
    ]);
  });
});

describe('Hosting heartbeat', () => {
  const setBotEnabled = vi.fn(async () => undefined);

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('tlonEnv', {
      API_URL: 'https://hosting.test',
      API_AUTH_USERNAME: undefined,
      API_AUTH_PASSWORD: undefined,
    });
    setBotEnabled.mockClear();
    configureHostingSessionStore({
      authToken: {
        getValue: async () => 'session=abc; HttpOnly;',
        setValue: async () => undefined,
      },
      userId: {
        getValue: async () => 'user-1',
        setValue: async () => undefined,
      },
      botEnabled: {
        getValue: async () => false,
        setValue: setBotEnabled,
      },
    });
  });

  it('reports an expired session when a 401 has an empty body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
    );

    await expect(getHostingHeartBeat()).resolves.toBe('expired');
  });

  it('updates bot status from a valid heartbeat', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => respond({ botEnabled: true }))
    );

    await expect(getHostingHeartBeat()).resolves.toBe('ok');
    expect(setBotEnabled).toHaveBeenCalledWith(true);
  });

  it('reports an indeterminate session for server errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 503 }))
    );

    await expect(getHostingHeartBeat()).resolves.toBe('unknown');
  });
});

describe('Hosting auth reconnect', () => {
  const setAuthToken = vi.fn(async () => undefined);
  const setUserId = vi.fn(async () => undefined);

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('tlonEnv', {
      API_URL: 'https://hosting.test',
      API_AUTH_USERNAME: undefined,
      API_AUTH_PASSWORD: undefined,
    });
    setAuthToken.mockClear();
    setUserId.mockClear();
    configureHostingSessionStore({
      authToken: {
        getValue: async () => 'expired=session; HttpOnly;',
        setValue: setAuthToken,
      },
      userId: {
        getValue: async () => 'user/1',
        setValue: setUserId,
      },
      botEnabled: {
        getValue: async () => false,
        setValue: async () => undefined,
      },
    });
  });

  it('requests an OTP using the stored user identity contract', async () => {
    const info = {
      retryAfter: 0,
      maskedEmail: 'b***@tlon.io',
    };
    const fetchMock = vi.fn().mockImplementation(() => respond(info));
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestLoginOtpForUser({
        userId: 'user/1',
        recaptchaToken: 'recaptcha-token',
        platform: 'ios',
      })
    ).resolves.toEqual(info);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/users/user%2F1/request-login-otp',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          recaptcha: {
            recaptchaToken: { token: 'recaptcha-token' },
            recaptchaPlatform: 'ios',
          },
        }),
      })
    );
  });

  it('stores the renewed session after verifying the OTP', async () => {
    const user = {
      id: 'user/1',
      email: 'user@tlon.io',
      admin: false,
      ships: ['~zod'],
      requirePhoneNumberVerification: false,
      verified: true,
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(user), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'SolarisSession=renewed; HttpOnly;',
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      verifyLoginOtpForUser({ userId: 'user/1', otp: '123456' })
    ).resolves.toEqual(user);

    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/users/user%2F1/verify-login-otp',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ otp: '123456' }),
      })
    );
    expect(setAuthToken).toHaveBeenCalledWith(
      'SolarisSession=renewed; HttpOnly;'
    );
    expect(setUserId).toHaveBeenCalledWith('user/1');
  });

  it.each([60, undefined, 0, -1, '60'])(
    'preserves only a positive numeric resend interval from a 429 (%s)',
    async (retryAfter) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockImplementation(() =>
            respond({ message: 'Code was sent recently', retryAfter }, 429)
          )
      );
      await expect(
        requestLoginOtpForUser({
          userId: 'user/1',
          recaptchaToken: 'recaptcha-token',
          platform: 'ios',
        })
      ).rejects.toMatchObject({
        details: {
          status: 429,
          retryAfter: retryAfter === 60 ? 60 : undefined,
        },
      });
    }
  );

  it.each([400, 401])(
    'preserves HTTP %s for empty, text, and JSON verification errors',
    async (status) => {
      for (const body of [
        null,
        'Unauthorized',
        'null',
        '{"message":"Incorrect code"}',
      ]) {
        vi.stubGlobal(
          'fetch',
          vi.fn().mockResolvedValue(new Response(body, { status }))
        );

        const result = verifyLoginOtpForUser({
          userId: 'user/1',
          otp: '123456',
        });

        await expect(result).rejects.toBeInstanceOf(HostingError);
        await expect(result).rejects.toMatchObject({
          message:
            body === '{"message":"Incorrect code"}'
              ? 'Incorrect code'
              : 'An unknown error has occurred.',
          details: {
            status,
            method: 'POST',
            path: '/v1/users/user%2F1/verify-login-otp',
          },
        });
        expect(setAuthToken).not.toHaveBeenCalled();
        expect(setUserId).not.toHaveBeenCalled();
      }
    }
  );
});

describe('hosting error reporting', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('tlonEnv', {
      API_URL: 'https://hosting.test',
      API_AUTH_USERNAME: undefined,
      API_AUTH_PASSWORD: undefined,
    });
    configureHostingSessionStore({
      authToken: {
        getValue: async () => 'session=abc; HttpOnly;',
        setValue: async () => undefined,
      },
    });
  });

  it('reports a rejected request by its status, not as a parse failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('', { status: 401, statusText: 'Unauthorized' })
        )
    );

    const rejection = await getTlawnBotInfo('~zod').catch((e) => e);

    expect(rejection).toBeInstanceOf(HostingError);
    expect(rejection.message).toBe('Hosting request failed (401 Unauthorized)');
    expect(rejection.details).toMatchObject({ status: 401 });
  });

  it("keeps hosting's own error message when the body carries one", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: 'node is booting' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const rejection = await getTlawnBotInfo('~zod').catch((e) => e);

    expect(rejection.message).toBe('node is booting');
    expect(rejection.details).toMatchObject({ status: 409 });
  });

  it('still reports an unparseable success body as a parse failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }))
    );

    const rejection = await getTlawnBotInfo('~zod').catch((e) => e);

    expect(rejection.message).toBe('Failed to parse response');
    expect(rejection.details).toMatchObject({
      status: 200,
      responseText: '<html>',
    });
  });

  it('carries the status in the nullable-string fallback message', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('', { status: 404, statusText: 'Not Found' })
        )
    );

    const rejection = await getTlawnNickname('~zod').catch((e) => e);

    expect(rejection).toBeInstanceOf(HostingError);
    expect(rejection.message).toBe(
      'An unknown error has occurred. (404 Not Found)'
    );
    expect(rejection.details).toMatchObject({ status: 404 });
  });
});

describe('per-bot browser service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('tlonEnv', { API_URL: 'https://hosting.test' });
    configureHostingSessionStore({
      authToken: {
        getValue: async () => 'session=abc; HttpOnly;',
        setValue: async () => undefined,
      },
    });
  });

  it('loads only the ship-scoped browser setting', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        respond({ browserService: 'kernel', supported: true })
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(getTlawnBrowserService('~sampel-palnet')).resolves.toEqual({
      browserService: 'kernel',
      active: null,
      supported: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/sampel-palnet/browser-service',
      expect.anything()
    );
  });

  it('reports the active route separately from the stored selection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        respond({
          browserService: 'kernel',
          active: 'steel',
          supported: true,
        })
      )
    );
    await expect(getTlawnBrowserService('zod')).resolves.toEqual({
      browserService: 'kernel',
      active: 'steel',
      supported: true,
    });
  });

  it.each(['browserbase', 42, false])(
    'rejects an invalid active route: %s',
    async (active) => {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockImplementation(() =>
            respond({ browserService: 'kernel', active })
          )
      );
      await expect(getTlawnBrowserService('zod')).rejects.toThrow(
        'Invalid browser service response'
      );
    }
  );

  it('defaults an absent selection to Steel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => respond({}))
    );
    await expect(getTlawnBrowserService('zod')).resolves.toEqual({
      browserService: 'steel',
      active: null,
      supported: false,
    });
  });

  it.each(['browserbase', null, 42])(
    'rejects an invalid server selection: %s',
    async (browserService) => {
      vi.stubGlobal(
        'fetch',
        vi.fn().mockImplementation(() => respond({ browserService }))
      );
      await expect(getTlawnBrowserService('zod')).rejects.toThrow(
        'Invalid browser service response'
      );
    }
  );

  it('sends only the selected service, preserving keys and models on the server', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(() =>
        respond({ browserService: 'kernel', supported: true })
      );
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      setTlawnBrowserService('~sampel-palnet', 'kernel')
    ).resolves.toEqual({
      browserService: 'kernel',
      active: null,
      supported: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://hosting.test/v1/tlawn/ships/sampel-palnet/browser-service',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ browserService: 'kernel' }),
      })
    );
  });

  it('keeps older backends and unsupported runtimes disabled', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => respond({ browserService: 'steel' }))
    );
    await expect(getTlawnBrowserService('zod')).resolves.toEqual({
      browserService: 'steel',
      active: null,
      supported: false,
    });
  });

  it('rejects a malformed runtime capability', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation(() =>
          respond({ browserService: 'steel', supported: 'true' })
        )
    );
    await expect(getTlawnBrowserService('zod')).rejects.toThrow(
      'Invalid browser service response'
    );
  });

  it('rejects unknown outgoing selections before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(
      setTlawnBrowserService('zod', 'typo' as 'steel')
    ).rejects.toThrow('Invalid browser service selection');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
