import { Buffer } from 'buffer';

import { createDevLogger } from '../lib/logger';
import { withRetry } from '../lib/utils';
import * as domain from '../types';
import {
  AnalyticsEvent,
  HostedShipResponse,
  ReservableShip,
  ReservedShip,
  User,
  getConstants,
} from '../types';
import type {
  HostingHeartBeatCode,
  TlawnBrowserService,
  TlawnBrowserServiceInfo,
  TlawnBotInfo,
  TlawnChannelGroups,
  TlawnChatConfigInfo,
  TlawnChatConfigUpdate,
  TlawnConfig,
  TlawnLLMAuthFlowResponse,
  TlawnLLMAuthProvider,
  TlawnLLMAuthStatus,
  TlawnOAuthProvider,
  TlawnOAuthStartRequest,
  TlawnOAuthStartResponse,
  TlawnOAuthStatus,
  TlawnOpenRouterZdrEndpoint,
  TlawnPrimaryModelUpdate,
  TlawnProviderConfigInfo,
  TlawnProviderModel,
  TlawnTokenUsage,
} from '../types/hosting';

export type {
  HostingHeartBeatCode,
  TlawnBrowserService,
  TlawnBrowserServiceInfo,
  TlawnBotInfo,
  TlawnChannelGroupEntry,
  TlawnChannelGroups,
  TlawnChannelModelOverride,
  TlawnChannelModelsUpdate,
  TlawnChatConfigInfo,
  TlawnChatConfigUpdate,
  TlawnConfig,
  TlawnLLMAuthFlow,
  TlawnLLMAuthFlowResponse,
  TlawnLLMAuthFlowStatus,
  TlawnLLMAuthProvider,
  TlawnLLMAuthProviderStatus,
  TlawnLLMAuthStatus,
  TlawnModelEntry,
  TlawnOAuthGrant,
  TlawnOAuthProvider,
  TlawnOAuthProviderKind,
  TlawnOAuthStartRequest,
  TlawnOAuthStartResponse,
  TlawnOAuthStatus,
  TlawnOAuthUpstream,
  TlawnOpenRouterZdrEndpoint,
  TlawnPrimaryModelUpdate,
  TlawnProviderConfigInfo,
  TlawnProviderModel,
  TlawnSubscriptionModel,
  TlawnTokenUsage,
  TlawnTokenUsageTotals,
} from '../types/hosting';

export type HostingRecaptchaPlatform =
  | 'ios'
  | 'android'
  | 'web'
  | 'ios_test'
  | 'android_test';

export type HostingLoginOtpInfo = {
  retryAfter: number;
  maskedEmail?: string;
  maskedPhoneNumber?: string;
};

const logger = createDevLogger('hostingApi', false);
interface StoredValue<T> {
  getValue: () => Promise<T>;
  setValue: (value: T) => Promise<void>;
}

interface HostingSessionStore {
  authToken: StoredValue<string>;
  userId: StoredValue<string>;
  botEnabled: StoredValue<boolean>;
}

function createMemoryValue<T>(initialValue: T): StoredValue<T> {
  let value = initialValue;

  return {
    async getValue() {
      return value;
    },
    async setValue(next: T) {
      value = next;
    },
  };
}

const sessionStore: HostingSessionStore = {
  authToken: createMemoryValue(''),
  userId: createMemoryValue(''),
  botEnabled: createMemoryValue(false),
};

export function configureHostingSessionStore(
  nextStore: Partial<HostingSessionStore>
) {
  if (nextStore.authToken) {
    sessionStore.authToken = nextStore.authToken;
  }

  if (nextStore.userId) {
    sessionStore.userId = nextStore.userId;
  }

  if (nextStore.botEnabled) {
    sessionStore.botEnabled = nextStore.botEnabled;
  }
}

interface HostingResponseErrorDetails {
  status: number | null;
  method: string;
  path: string;
  responseText?: string;
  retryAfter?: number;
}
export class HostingError extends Error {
  details: HostingResponseErrorDetails;
  shouldTrack: boolean;

  constructor(
    message: string,
    details: HostingResponseErrorDetails,
    shouldTrack: boolean = true
  ) {
    super(message);
    this.name = 'HostingError';
    this.details = details;
    this.shouldTrack = shouldTrack;
  }
}

const ALREADY_IN_USE = 409;
const CANNOT_BOOT = 409;
const RATE_LIMITED = 429;
const EXPECTED_ERRORS = [ALREADY_IN_USE, CANNOT_BOOT, RATE_LIMITED];

const MANUAL_UPDATE_REQUIRED_MESSAGE = 'manual update has been requested';

// `401`, or `401 Unauthorized` when the server sent a reason phrase. Used in
// error messages so a rejected session reads differently from a hosting
// outage. This is for diagnosis only -- Sentry groups on the stack first, so
// it is not a guarantee that different statuses land in different issues.
function statusLabel(response: {
  status: number;
  statusText?: string;
}): string {
  return response.statusText
    ? `${response.status} ${response.statusText}`
    : String(response.status);
}

const hostingFetchResponse = async (
  path: string,
  init?: RequestInit
): Promise<Response> => {
  const env = getConstants();
  const fetchInit = {
    ...init,
  };
  if (env.API_AUTH_USERNAME && env.API_AUTH_PASSWORD) {
    fetchInit.headers = {
      Authorization: `Basic ${Buffer.from(
        `${env.API_AUTH_USERNAME}:${env.API_AUTH_PASSWORD}`
      ).toString('base64')}`,
      ...fetchInit.headers,
    };
  }

  if (__DEV__) {
    console.debug('Request:', path);
  }

  const hostingCookie = await sessionStore.authToken.getValue();
  const modifiedCookie = hostingCookie.replace(' HttpOnly;', '');
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  const response = await fetch(`${env.API_URL}${path}`, {
    ...fetchInit,
    credentials: 'include',
    signal: controller.signal,
    headers: {
      ...fetchInit.headers,
      Cookie: modifiedCookie,
    },
  });
  clearTimeout(timeoutId);
  return response;
};

const hostingFetch = async <T extends object>(
  path: string,
  init?: RequestInit
): Promise<T> => {
  const startTime = performance.now();
  let response = null;
  try {
    response = await hostingFetchResponse(path, init);
  } catch (e) {
    const hostingErr = new HostingError(
      e.name && e.name === 'AbortError'
        ? 'Request timed out'
        : 'Unknown error occurred',
      {
        method: init?.method ?? 'GET',
        path,
        status: null,
      }
    );
    logger.trackEvent(AnalyticsEvent.UnexpectedHostingError, {
      details: hostingErr.details,
      errorMessage: hostingErr.message,
      errorStack: hostingErr.stack,
    });
    throw hostingErr;
  }

  const stopTime = performance.now();
  const responseText = await response.text();

  // Parse before checking `ok`, but only to recover hosting's own error
  // `message`: a rejected request is reported as the status it is. Hosting
  // answers an expired session with a 401 and an empty body, which the old
  // parse-first order reported as `Failed to parse response`.
  let result: { message: string } | T = { message: 'Empty response' };
  let parsed = true;
  try {
    result = JSON.parse(responseText) as { message: string } | T;
  } catch {
    parsed = false;
  }

  if (!response.ok) {
    const bodyMessage =
      parsed &&
      typeof result === 'object' &&
      result !== null &&
      'message' in result
        ? String(result.message)
        : null;
    const err = new HostingError(
      bodyMessage ?? `Hosting request failed (${statusLabel(response)})`,
      {
        method: init?.method ?? 'GET',
        path,
        status: response.status,
        retryAfter:
          response.status === 429 &&
          parsed &&
          typeof result === 'object' &&
          result !== null &&
          'retryAfter' in result &&
          typeof result.retryAfter === 'number' &&
          Number.isFinite(result.retryAfter) &&
          result.retryAfter > 0
            ? result.retryAfter
            : undefined,
      }
    );
    const eventId = EXPECTED_ERRORS.includes(err.details.status ?? 0)
      ? AnalyticsEvent.ExpectedHostingError
      : AnalyticsEvent.UnexpectedHostingError;
    logger.trackEvent(eventId, {
      details: err.details,
      errorMessage: err.message,
      errorStack: err.stack,
    });
    throw err;
  }

  if (!parsed) {
    const hostingErr = new HostingError('Failed to parse response', {
      method: init?.method ?? 'GET',
      path,
      status: response.status,
      responseText,
    });
    logger.trackEvent(AnalyticsEvent.UnexpectedHostingError, {
      details: hostingErr.details,
      errorMessage: hostingErr.message,
      errorStack: hostingErr.stack,
    });
    throw hostingErr;
  }

  try {
    const durationSeconds = Number(((stopTime - startTime) / 1000).toFixed(2));
    logger.trackEvent('Hosting Request Analytics', {
      path: path.split('?')[0],
      method: init?.method ?? 'GET',
      durationSeconds,
    });
  } catch (e) {
    logger.trackError('Failed to Capture Hosting Request Analytics', {
      errorMessage: e.toString(),
    });
  }

  return result as T;
};

const rawHostingFetch = async (path: string, init?: RequestInit) => {
  const response = await hostingFetchResponse(path, init);
  return response;
};

// --- JSON helpers for hosting API requests ---

function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  };
}

interface TlawnOAuthProvidersResponse {
  providers: TlawnOAuthProvider[];
}

interface RawTlawnOAuthStartResponse {
  authorizeUrl: string;
}

type JsonObject = Record<string, unknown>;

const isJsonObject = (value: unknown): value is JsonObject =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const invalidLLMAuthResponse = (
  value: unknown,
  responseName: string
): never => {
  if (isJsonObject(value) && typeof value.error === 'string') {
    throw new Error(value.error);
  }
  throw new Error(`Invalid ${responseName} response.`);
};

const parseTlawnLLMAuthFlowResponse = (
  value: unknown
): TlawnLLMAuthFlowResponse => {
  const flow =
    isJsonObject(value) && isJsonObject(value.flow) ? value.flow : null;
  const optionalStrings = ['verificationUrl', 'userCode', 'error'] as const;
  if (
    !flow ||
    typeof flow.id !== 'string' ||
    !['openai', 'anthropic', 'xai'].includes(
      typeof flow.provider === 'string' ? flow.provider : ''
    ) ||
    ![
      'awaiting_browser',
      'awaiting_token',
      'authenticating',
      'complete',
      'error',
    ].includes(typeof flow.status === 'string' ? flow.status : '') ||
    typeof flow.expiresAt !== 'number' ||
    !Number.isFinite(flow.expiresAt) ||
    optionalStrings.some(
      (key) => flow[key] !== undefined && typeof flow[key] !== 'string'
    )
  ) {
    return invalidLLMAuthResponse(value, 'model provider login');
  }
  return value as TlawnLLMAuthFlowResponse;
};

const parseTlawnLLMAuthStatus = (value: unknown): TlawnLLMAuthStatus => {
  if (
    !isJsonObject(value) ||
    typeof value.ts !== 'number' ||
    !Number.isFinite(value.ts) ||
    !Array.isArray(value.providers)
  ) {
    return invalidLLMAuthResponse(value, 'model provider login status');
  }

  const validProviders = value.providers.every((provider) => {
    if (
      !isJsonObject(provider) ||
      typeof provider.provider !== 'string' ||
      typeof provider.status !== 'string' ||
      (provider.displayName !== undefined &&
        typeof provider.displayName !== 'string') ||
      (provider.reason !== undefined && typeof provider.reason !== 'string')
    ) {
      return false;
    }
    const expiry = provider.expiry;
    return (
      expiry === undefined ||
      (isJsonObject(expiry) &&
        typeof expiry.at === 'number' &&
        Number.isFinite(expiry.at) &&
        typeof expiry.remainingMs === 'number' &&
        Number.isFinite(expiry.remainingMs) &&
        typeof expiry.label === 'string')
    );
  });

  const modelGroups = value.subscriptionModels;
  const validModels =
    modelGroups === undefined ||
    (isJsonObject(modelGroups) &&
      (['openai', 'anthropic', 'xai'] as const).every((provider) => {
        const models = modelGroups[provider];
        return (
          models === undefined ||
          (Array.isArray(models) &&
            models.every(
              (model) =>
                isJsonObject(model) &&
                typeof model.id === 'string' &&
                (model.name === undefined || typeof model.name === 'string')
            ))
        );
      }));

  if (!validProviders || !validModels) {
    return invalidLLMAuthResponse(value, 'model provider login status');
  }
  return value as unknown as TlawnLLMAuthStatus;
};

function normalizeTlawnShipId(ship: string) {
  return encodeURIComponent(ship.replace(/^~/, ''));
}

// Browser routing is per ship. Never use the sidecar provider-config endpoint
// here: that snapshot contains unmasked provider credentials.
const parseTlawnBrowserService = (value: unknown): TlawnBrowserServiceInfo => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid browser service response.');
  }
  const raw = value as Record<string, unknown>;
  const selected =
    raw.browserService === undefined ? 'steel' : raw.browserService;
  if (raw.supported !== undefined && typeof raw.supported !== 'boolean') {
    throw new Error('Invalid browser service response.');
  }
  if (selected !== 'steel' && selected !== 'kernel') {
    throw new Error('Invalid browser service response.');
  }
  const active = raw.active === undefined ? null : raw.active;
  if (active !== null && active !== 'steel' && active !== 'kernel') {
    throw new Error('Invalid browser service response.');
  }
  return {
    browserService: selected,
    active,
    supported: raw.supported === true,
  };
};

export async function getTlawnBrowserService(
  ship: string
): Promise<TlawnBrowserServiceInfo> {
  return parseTlawnBrowserService(
    await hostingFetch<Record<string, unknown>>(
      `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/browser-service`
    )
  );
}

export async function setTlawnBrowserService(
  ship: string,
  browserService: TlawnBrowserService
): Promise<TlawnBrowserServiceInfo> {
  if (browserService !== 'steel' && browserService !== 'kernel') {
    throw new Error('Invalid browser service selection.');
  }
  return parseTlawnBrowserService(
    await hostingFetch<Record<string, unknown>>(
      `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/browser-service`,
      jsonInit('PUT', { browserService })
    )
  );
}

// --- Tlawn (bot) user-level endpoints ---

export async function getTlawnProviderKeys(
  userId: string,
  ship: string
): Promise<TlawnProviderConfigInfo> {
  return hostingFetch<TlawnProviderConfigInfo>(
    `/v1/tlawn/users/${userId}/provider-keys?ship=${normalizeTlawnShipId(ship)}`
  );
}

export async function setTlawnProviderKey(
  userId: string,
  provider: string,
  key: string
): Promise<TlawnProviderConfigInfo> {
  return hostingFetch<TlawnProviderConfigInfo>(
    `/v1/tlawn/users/${userId}/provider-keys/${provider}`,
    jsonInit('PUT', { key })
  );
}

export async function deleteTlawnProviderKey(
  userId: string,
  provider: string,
  ship?: string
): Promise<TlawnProviderConfigInfo> {
  const shipQuery = ship ? `?ship=${normalizeTlawnShipId(ship)}` : '';
  return hostingFetch<TlawnProviderConfigInfo>(
    `/v1/tlawn/users/${userId}/provider-keys/${provider}${shipQuery}`,
    { method: 'DELETE' }
  );
}

export async function getTlawnLLMAuthStatus(
  ship: string
): Promise<TlawnLLMAuthStatus> {
  const response = await hostingFetch<Record<string, unknown>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/llm-auth/status`,
    { cache: 'no-store' }
  );
  return parseTlawnLLMAuthStatus(response);
}

export async function getTlawnTokenUsage(
  ship: string
): Promise<TlawnTokenUsage> {
  return hostingFetch<TlawnTokenUsage>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/token-usage`
  );
}

export async function startTlawnLLMAuth(
  ship: string,
  provider: TlawnLLMAuthProvider
): Promise<TlawnLLMAuthFlowResponse> {
  const response = await hostingFetch<Record<string, unknown>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/llm-auth/start`,
    jsonInit('POST', { provider })
  );
  return parseTlawnLLMAuthFlowResponse(response);
}

export async function getTlawnLLMAuthFlow(
  ship: string,
  flowId: string
): Promise<TlawnLLMAuthFlowResponse> {
  const response = await hostingFetch<Record<string, unknown>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/llm-auth/flow/${encodeURIComponent(flowId)}`,
    { cache: 'no-store' }
  );
  return parseTlawnLLMAuthFlowResponse(response);
}

export async function completeTlawnLLMAuth(
  ship: string,
  flowId: string,
  token: string
): Promise<TlawnLLMAuthFlowResponse> {
  const response = await hostingFetch<Record<string, unknown>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/llm-auth/complete`,
    jsonInit('POST', { flowId, token })
  );
  return parseTlawnLLMAuthFlowResponse(response);
}

export async function disconnectTlawnLLMAuth(
  ship: string,
  provider: TlawnLLMAuthProvider
): Promise<Record<string, unknown>> {
  return hostingFetch<Record<string, unknown>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/llm-auth/providers/${provider}`,
    { method: 'DELETE' }
  );
}

export async function setTlawnPrimaryModel(
  userId: string,
  update: TlawnPrimaryModelUpdate
): Promise<TlawnProviderConfigInfo> {
  return hostingFetch<TlawnProviderConfigInfo>(
    `/v1/tlawn/users/${userId}/primary-model`,
    jsonInit('PUT', update)
  );
}

/**
 * Validate an API key and list available models for a provider.
 * Returns the raw provider response (e.g. { data: [{ id: "model-id", ... }] }).
 * Throws on invalid key (401/403) or missing key.
 */
export async function getTlawnProviderModels(
  userId: string,
  provider: string
): Promise<{ data: TlawnProviderModel[] }> {
  return hostingFetch<{ data: TlawnProviderModel[] }>(
    `/v1/tlawn/users/${userId}/provider-models?provider=${encodeURIComponent(provider)}`
  );
}

export async function getTlawnOpenRouterRecommendedModels(
  userId: string
): Promise<string[]> {
  return hostingFetch<string[]>(
    `/v1/tlawn/users/${userId}/openrouter/recommended-models`
  );
}

export async function getTlawnOpenRouterZdrEndpoints(
  userId: string
): Promise<TlawnOpenRouterZdrEndpoint[]> {
  return hostingFetch<TlawnOpenRouterZdrEndpoint[]>(
    `/v1/tlawn/users/${userId}/openrouter/zdr-endpoints`
  );
}

// --- Tlawn (bot) ship-level endpoints ---

export async function getTlawnBotInfo(ship: string): Promise<TlawnBotInfo> {
  return hostingFetch<TlawnBotInfo>(`/v1/tlawn/ships/${ship}`);
}

export async function getTlawnOAuthStatus(
  ship: string
): Promise<TlawnOAuthStatus> {
  return hostingFetch<TlawnOAuthStatus>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/oauth/status`
  );
}

export async function getTlawnOAuthProviders(): Promise<TlawnOAuthProvider[]> {
  const response = await hostingFetch<TlawnOAuthProvidersResponse>(
    '/v1/tlawn/oauth/providers'
  );
  if (!Array.isArray(response.providers)) {
    throw new HostingError(
      'OAuth providers response did not include providers',
      {
        method: 'GET',
        path: '/v1/tlawn/oauth/providers',
        status: null,
      }
    );
  }

  return response.providers;
}

export async function startTlawnOAuth(
  ship: string,
  request: TlawnOAuthStartRequest
): Promise<TlawnOAuthStartResponse> {
  const body = {
    provider: request.providerId,
    returnTo: request.finalRedirectUrl,
  };
  const response = await hostingFetch<RawTlawnOAuthStartResponse>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/oauth/start`,
    jsonInit('POST', body)
  );
  const authUrl = response.authorizeUrl;
  if (!authUrl) {
    throw new HostingError('OAuth start did not return authorizeUrl', {
      method: 'POST',
      path: `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/oauth/start`,
      status: null,
    });
  }

  return { authUrl };
}

export async function deleteTlawnOAuthGrant(
  ship: string,
  providerId: string
): Promise<void> {
  await fetchVoid(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/oauth/grants/${encodeURIComponent(providerId)}`,
    { method: 'DELETE' }
  );
}

// These endpoints return `string | null` (not an object) so they can't go
// through `hostingFetch<T extends object>`. We hit `rawHostingFetch` directly
// and do the ok/parse bookkeeping here — crucially, throwing a HostingError
// on 4xx/5xx so callers can surface the failure instead of treating a rejected
// write as a successful null response.
async function fetchNullableString(
  path: string,
  init?: RequestInit
): Promise<string | null> {
  const response = await rawHostingFetch(path, init);
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text.length === 0 ? null : JSON.parse(text);
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const message =
      parsed && typeof parsed === 'object' && 'message' in parsed
        ? String((parsed as { message: unknown }).message)
        : `An unknown error has occurred. (${statusLabel(response)})`;
    const err = new HostingError(message, {
      method: init?.method ?? 'GET',
      path,
      status: response.status,
    });
    logger.trackEvent(AnalyticsEvent.UnexpectedHostingError, {
      details: err.details,
      errorMessage: err.message,
      errorStack: err.stack,
    });
    throw err;
  }

  return typeof parsed === 'string' ? parsed : null;
}

async function fetchVoid(path: string, init?: RequestInit): Promise<void> {
  const response = await rawHostingFetch(path, init);
  if (response.ok) {
    return;
  }

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text.length === 0 ? null : JSON.parse(text);
  } catch {
    parsed = null;
  }

  const message =
    parsed && typeof parsed === 'object' && 'message' in parsed
      ? String((parsed as { message: unknown }).message)
      : 'An unknown error has occurred.';
  const err = new HostingError(message, {
    method: init?.method ?? 'GET',
    path,
    status: response.status,
  });
  logger.trackEvent(AnalyticsEvent.UnexpectedHostingError, {
    details: err.details,
    errorMessage: err.message,
    errorStack: err.stack,
  });
  throw err;
}

export async function setUserTlonbotEnabled(
  user: string,
  enabled: boolean
): Promise<void> {
  await fetchVoid(`/v1/tlawn/users/${user}/bot-enabled/${enabled}`, {
    method: 'PUT',
  });
}

export async function markUserTlonbotEnabled(user: string): Promise<void> {
  await setUserTlonbotEnabled(user, true);
}

export async function checkNodeIsTlonbotReady(ship: string): Promise<boolean> {
  const result = await getShip(ship);
  return result.ship.botReady === true;
}

export async function awaitNodeTlonbotReady(
  ship: string,
  {
    timeoutMs = 60_000,
    pollIntervalMs = 5000,
  }: { timeoutMs?: number; pollIntervalMs?: number } = {}
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await checkNodeIsTlonbotReady(ship)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }

  return false;
}

export async function getTlawnNickname(ship: string): Promise<string | null> {
  return fetchNullableString(`/v1/tlawn/ships/${ship}/nickname`);
}

export async function setTlawnNickname(
  ship: string,
  nickname: string
): Promise<string | null> {
  return fetchNullableString(
    `/v1/tlawn/ships/${ship}/nickname`,
    jsonInit('PUT', { nickname })
  );
}

export async function getTlawnAvatar(ship: string): Promise<string | null> {
  return fetchNullableString(`/v1/tlawn/ships/${ship}/avatar`);
}

export async function setTlawnAvatar(
  ship: string,
  url: string
): Promise<string | null> {
  return fetchNullableString(
    `/v1/tlawn/ships/${ship}/avatar`,
    jsonInit('PUT', { url })
  );
}

export async function getTlawnConfig(ship: string): Promise<TlawnConfig> {
  return hostingFetch<TlawnConfig>(`/v1/tlawn/ships/${ship}/config`);
}

export async function setTlawnConfig(
  ship: string,
  config: Partial<TlawnConfig>
): Promise<TlawnConfig> {
  return hostingFetch<TlawnConfig>(
    `/v1/tlawn/ships/${ship}/config`,
    jsonInit('PUT', config)
  );
}

/**
 * Read the tlonbot config from the ship's urbit settings store. Unlike
 * `getTlawnConfig`, this reflects what the running bot actually sees. Fields
 * may be missing if the bot has never been configured, so the result is
 * partial and callers should normalize.
 */
export async function getTlawnSettings(
  ship: string
): Promise<Partial<TlawnConfig>> {
  return hostingFetch<Partial<TlawnConfig>>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/settings`
  );
}

/**
 * Update the tlonbot chat config and (optionally) per-channel model overrides
 * in one request. The backend validates the overrides before persisting and
 * restarts the tlawn gateway after a successful write.
 */
export async function setTlawnChatConfig(
  ship: string,
  update: TlawnChatConfigUpdate
): Promise<TlawnChatConfigInfo> {
  return hostingFetch<TlawnChatConfigInfo>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/chat-config`,
    jsonInit('PUT', update)
  );
}

/**
 * List group chat channels available to the ship (or, when `moon` is given,
 * to the tlonbot moon).
 */
export async function getTlawnChannels(
  ship: string,
  moon?: string | null
): Promise<TlawnChannelGroups> {
  const query = moon ? `?moon=${encodeURIComponent(moon)}` : '';
  return hostingFetch<TlawnChannelGroups>(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/channels${query}`
  );
}

export async function getTlawnMoon(ship: string): Promise<string | null> {
  return fetchNullableString(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/moon`
  );
}

/** Allow the tlonbot moon to join a group by adding it to the group's cordon. */
export async function addTlawnToCordon(
  ship: string,
  group: string,
  moon: string
): Promise<void> {
  const query = `?group=${encodeURIComponent(group)}&moon=${encodeURIComponent(moon)}`;
  await fetchVoid(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/add-to-cordon${query}`,
    { method: 'POST' }
  );
}

/** Join a group as the tlonbot moon. */
export async function joinTlawnGroup(
  ship: string,
  group: string,
  moon: string
): Promise<void> {
  const query = `?group=${encodeURIComponent(group)}&moon=${encodeURIComponent(moon)}`;
  await fetchVoid(
    `/v1/tlawn/ships/${normalizeTlawnShipId(ship)}/join${query}`,
    {
      method: 'POST',
    }
  );
}

export async function reloadBot(ship: string): Promise<void> {
  await rawHostingFetch(`/v1/tlawn/ships/${ship}/reload`, {
    method: 'POST',
  });
}

export async function isBotRunning(ship: string): Promise<boolean> {
  const result = await hostingFetch<{ running: boolean }>(
    `/v1/tlawn/ships/${ship}/running`
  );
  return result.running;
}

// Poll `isBotRunning` until the bot reports as running or the timeout elapses.
// Transient errors (the gateway going down during restart) are swallowed so
// we keep polling. Returns true if running, false on timeout.
export async function awaitBotRunning(
  ship: string,
  {
    timeoutMs = 30_000,
    pollIntervalMs = 1500,
  }: { timeoutMs?: number; pollIntervalMs?: number } = {}
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (await isBotRunning(ship)) return true;
    } catch {
      // transient — gateway likely restarting
    }
    await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
  }
  return false;
}

export const getHostingHeartBeat = async (): Promise<HostingHeartBeatCode> => {
  const userId = await sessionStore.userId.getValue();
  const response = await rawHostingFetch(`/v1/users/${userId}`);

  // A heartbeat must still report expiration when Hosting returns an empty or
  // non-JSON 401 body.
  if (response.status === 401) {
    return 'expired';
  }

  if (response.status < 200 || response.status >= 300) {
    return 'unknown';
  }

  try {
    const body = (await response.json()) as User;

    if (body.botEnabled !== null && body.botEnabled !== undefined) {
      logger.trackEvent('Bot status set', {
        enabled: body.botEnabled,
        $set: {
          botEnabled: body.botEnabled,
        },
      });
      await sessionStore.botEnabled.setValue(body.botEnabled);
    }
  } catch (e) {
    logger.trackError(
      'Failed to read bot enabled status from hosting heartbeat',
      {
        errorMessage: e.toString(),
      }
    );
  }

  return 'ok';
};

export const getHostingAvailability = async (params: {
  email?: string;
  lure?: string;
  priorityToken?: string;
}) => {
  // Only include keys that are actually set — `new URLSearchParams({lure: undefined})`
  // serializes to the literal string "undefined", which the backend would then try to
  // match/bite as a lure. Omitting `lure` is what selects the open (no-group) signup path.
  const query = new URLSearchParams();
  if (params.email) query.set('email', params.email);
  if (params.lure) query.set('lure', params.lure);
  if (params.priorityToken) query.set('priorityToken', params.priorityToken);
  return hostingFetch<{
    enabled: boolean;
    validEmail: boolean;
  }>(`/v1/sign-up?${query}`);
};

export const addUserToWaitlist = async ({
  email,
  lure,
}: {
  email: string;
  lure?: string;
}) =>
  hostingFetch<object>(
    `/v1/users/add-to-waitlist${lure ? `?lure=${lure}` : ''}`,
    {
      method: 'POST',
      body: JSON.stringify(email),
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

async function persistHostingSession(response: Response, user: User) {
  const setCookie = response.headers.get('Set-Cookie');
  if (setCookie) {
    await sessionStore.authToken.setValue(setCookie);
  }

  if (!user.id) {
    return;
  }

  await sessionStore.userId.setValue(user.id);
  if (user.botEnabled !== null && user.botEnabled !== undefined) {
    logger.trackEvent('Bot status set', {
      enabled: user.botEnabled,
      $set: {
        botEnabled: user.botEnabled,
      },
    });
    await sessionStore.botEnabled.setValue(user.botEnabled);
  }
}

export const signUpHostingUser = async (params: {
  phoneNumber?: string;
  otp?: string;
  email?: string;
  password?: string;
  lure?: string;
  priorityToken?: string;
  recaptchaToken?: string;
  platform?: 'ios' | 'android' | 'web' | 'ios_test' | 'android_test';
}) => {
  const response = await hostingFetchResponse('/v1/sign-up', {
    method: 'POST',
    body: JSON.stringify({
      phoneNumber: params.phoneNumber,
      otp: params.otp,
      email: params.email,
      password: params.password,
      lure: params.lure,
      priorityToken: params.priorityToken,
      recaptcha: {
        recaptchaToken: { token: params.recaptchaToken || '' },
        recaptchaPlatform: params.platform,
      },
    }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const message = await response.text();
    const hostingErr = new HostingError(message, {
      status: response.status,
      method: 'POST',
      path: '/v1/sign-up',
    });
    throw hostingErr;
  }

  const result = (await response.json()) as HostingError | User;

  const user = result as User;
  await persistHostingSession(response, user);
  return user;
};

export type HostingLogin = {
  email?: string;
  phoneNumber?: string;
  otp?: string;
  password?: string;
};

export const logInHostingUser = async (
  params: HostingLogin,
  reconnect?: { userId: string; ship: string }
) => {
  const response = await hostingFetchResponse('/v1/login', {
    method: 'POST',
    body: JSON.stringify(params),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  const result = (await response.json()) as HostingError | User;
  if (!response.ok) {
    throw new HostingError(
      'message' in result ? result.message : 'An unknown error has occurred.',
      { status: response.status, method: 'POST', path: '/v1/login' }
    );
  }

  const user = result as User;
  // A manual reconnect can be submitted with a different account's details.
  // Reject it before replacing any saved token, ID or feature flags.
  if (reconnect) {
    if (
      user.id !== reconnect.userId ||
      user.ships[0]?.replace(/^~/, '') !== reconnect.ship.replace(/^~/, '')
    ) {
      throw new Error('Use the Tlon Hosting account for this ship.');
    }
    if (
      (user.requirePhoneNumberVerification && !user.phoneNumberVerifiedAt) ||
      !response.headers.get('Set-Cookie')
    ) {
      throw new Error('Please complete sign-in with Tlon Hosting first.');
    }
  }
  await persistHostingSession(response, user);
  return user;
};

export const requestLoginOtpForUser = async ({
  userId,
  recaptchaToken,
  platform,
}: {
  userId: string;
  recaptchaToken: string;
  platform: HostingRecaptchaPlatform;
}) =>
  hostingFetch<HostingLoginOtpInfo>(
    `/v1/users/${encodeURIComponent(userId)}/request-login-otp`,
    {
      method: 'POST',
      body: JSON.stringify({
        recaptcha: {
          recaptchaToken: { token: recaptchaToken },
          recaptchaPlatform: platform,
        },
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

export const verifyLoginOtpForUser = async ({
  userId,
  otp,
}: {
  userId: string;
  otp: string;
}) => {
  const path = `/v1/users/${encodeURIComponent(userId)}/verify-login-otp`;
  const response = await hostingFetchResponse(path, {
    method: 'POST',
    body: JSON.stringify({ otp }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const result: unknown = await response.json().catch(() => null);
    throw new HostingError(
      isJsonObject(result) && typeof result.message === 'string'
        ? result.message
        : 'An unknown error has occurred.',
      { status: response.status, method: 'POST', path }
    );
  }

  const user = (await response.json()) as User;
  await persistHostingSession(response, user);
  return user;
};

export const getHostingUser = async (userId: string) => {
  const hostingUser = await hostingFetch<User>(`/v1/users/${userId}`);
  return hostingUser;
};

export const requestPhoneVerify = async (userId: string, phoneNumber: string) =>
  hostingFetch<object>(`/v1/users/${userId}/request-phone-verify`, {
    method: 'POST',
    body: JSON.stringify(phoneNumber),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const requestSignupOtp = async ({
  email,
  phoneNumber,
  recaptchaToken,
  platform,
}: {
  email?: string;
  phoneNumber?: string;
  recaptchaToken?: string;
  platform?: 'ios' | 'android' | 'web' | 'ios_test' | 'android_test';
}) => {
  try {
    await hostingFetch('/v1/request-otp', {
      method: 'POST',
      body: JSON.stringify({
        email,
        phoneNumber,
        otpMode: 'SignupOTP',
        recaptcha: {
          recaptchaToken: { token: recaptchaToken || '' },
          recaptchaPlatform: platform,
        },
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    });
  } catch (err) {
    if (err instanceof HostingError) {
      const status = err.details.status;
      if (status === ALREADY_IN_USE) {
        logger.trackEvent('Signup Creds Already In Use', {
          email,
          phoneNumber,
        });
      } else if (status === RATE_LIMITED) {
        logger.trackEvent('Signup OTP Rate Limited', { email, phoneNumber });
      } else {
        logger.trackEvent(AnalyticsEvent.FailedSignupOTP, {
          details: err.details,
          errorMessage: err.message,
          email,
          phoneNumber,
        });
      }
    }
    throw err;
  }
};

export const requestLoginOtp = async ({
  phoneNumber,
  email,
  recaptchaToken,
  platform,
}: {
  phoneNumber?: string;
  email?: string;
  recaptchaToken: string;
  platform: 'ios' | 'android' | 'web' | 'ios_test' | 'android_test';
}) => {
  if (!phoneNumber && !email) {
    throw new Error('Either phone number or email must be provided');
  }

  const response = await rawHostingFetch('/v1/request-otp', {
    method: 'POST',
    body: JSON.stringify({
      phoneNumber,
      email,
      otpMode: 'LoginOTP',
      recaptcha: {
        recaptchaToken: { token: recaptchaToken || '' },
        recaptchaPlatform: platform,
      },
    }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const WAIT_TO_RESEND = 429;
    const hostingError = new HostingError(
      'Failed to send login OTP',
      { status: response.status, method: 'POST', path: '/v1/request-otp' },
      [WAIT_TO_RESEND].includes(response.status)
    );

    if (hostingError.shouldTrack) {
      logger.trackError(AnalyticsEvent.FailedLoginOTP, {
        status: response.status,
      });
    }

    throw hostingError;
  }
};

export const checkPhoneVerify = async (userId: string, code: string) =>
  hostingFetch<object>(`/v1/users/${userId}/check-phone-verify`, {
    method: 'POST',
    body: JSON.stringify(code),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const verifyEmailDigits = async (email: string, digits: string) =>
  hostingFetch<object>(`/v1/verify-email-digits/${email}/${digits}`);

export const assignShipToUser = async (userId: string) => {
  const response = await hostingFetch<domain.AssignmentResponse>(
    `/v1/users/${userId}/assign-ship`,
    {
      method: 'PATCH',
      body: JSON.stringify({}), // indicates any available ship is fine
      headers: {
        'Content-Type': 'application/json',
      },
    }
  );

  const nodeId = response.ship.ship.id;
  const isReady = response.ship.status.phase === 'Ready';
  const code = response.code;
  const personalInviteToken = response.personalLureToken || null;

  if (!nodeId) {
    throw new Error('Invalid ship assignment response');
  }

  return { nodeId, isReady, code, personalInviteToken };
};

export const getReservableShips = async (user: string) =>
  hostingFetch<ReservableShip[]>(`/v1/users/${user}/reservable-ships`);

export const reserveShip = async (userId: string, ship: string) =>
  hostingFetch<ReservedShip>(`/v1/users/${userId}/reserve-ship`, {
    method: 'POST',
    body: JSON.stringify({ ship }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const allocateReservedShip = async (user: string) =>
  hostingFetch<object>(`/v1/users/${user}/allocate-reserved-ship`, {
    method: 'PATCH',
  });

export const resendEmailVerification = async (userId: string) =>
  hostingFetch<object>(`/v1/users/${userId}/verify-email`, {
    method: 'PUT',
  });

export const requestPasswordReset = async (email: string) =>
  hostingFetch<object>('/v1/users/password-reset', {
    method: 'POST',
    body: JSON.stringify({ email }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const getShip = async (shipId: string) => {
  const ship = await hostingFetch<HostedShipResponse>(`/v1/ships/${shipId}`);
  return ship;
};

export const setShipRevivalStatus = async (
  shipId: string,
  enabled: boolean
) => {
  return fetchVoid(`/v1/ships/${shipId}/wayfinding/${enabled}`, {
    method: 'PATCH',
  });
};

export const clearShipRevivalStatus = async (shipId: string) =>
  setShipRevivalStatus(shipId, false);

export const getShipAccessCode = async (shipId: string) =>
  hostingFetch<{ code: string }>(`/v1/ships/${shipId}/network`);

export const resumeShip = async (shipId: string) =>
  hostingFetch<object>(`/v1/ships/${shipId}/resume`, {
    method: 'PATCH',
  });

export const bootShip = async (shipId: string) =>
  hostingFetch<object>('/v1/ships', {
    method: 'POST',
    body: JSON.stringify({ ship: shipId }),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const getNodeStatus = async (
  nodeId: string
): Promise<{
  status: domain.HostedNodeStatus;
  showWayfinding: boolean;
  ship?: domain.HostedShipInfo;
}> => {
  let result = null;
  try {
    result = await getShip(nodeId);
  } catch (e) {
    // Carry the status in the message so an expired hosting session (401)
    // can be told apart from a hosting outage (5xx) in the issue title and
    // the latest event. This is for diagnosis only -- Sentry groups on the
    // stack first, so it is not a guarantee of separate issues. Deliberately
    // no `cause`: the linked-error integration appends the cause as the last
    // exception and the ignore filter inspects that one, which would silently
    // drop wrapped hosting timeouts.
    const status = e instanceof HostingError ? e.details.status : null;
    throw new Error(
      `Hosting API call failed${status === null ? '' : ` (${status})`}`
    );
  }

  const nodeStatus = result.status ? (result.status.phase ?? 'Unknown') : null;
  const isBooting = result.ship?.booting;
  const manualUpdateNeeded = result.ship?.manualUpdateNeeded;
  const showWayfinding = result.ship?.showWayfinding ?? false;
  const ship = result.ship;

  // If user has a ready ship, let's use it
  if (nodeStatus === 'Ready') {
    return { status: domain.HostedNodeStatus.Running, showWayfinding, ship };
  }

  // If user has a paused ship, resume it
  if (nodeStatus === 'Suspended') {
    if (!isBooting) {
      await resumeShip(nodeId);
    }
    return { status: domain.HostedNodeStatus.Paused, showWayfinding, ship };
  }

  if (nodeStatus === 'UnderMaintenance' || manualUpdateNeeded) {
    return {
      status: domain.HostedNodeStatus.UnderMaintenance,
      showWayfinding,
      ship,
    };
  }

  // If user has a suspended ship, boot it
  if (nodeStatus === null) {
    if (!isBooting) {
      // missing status means the ship is stopped but isn't gauranteed
      // to be bootable
      try {
        await bootShip(nodeId);
      } catch (err) {
        if (
          err.message &&
          err.message.includes(MANUAL_UPDATE_REQUIRED_MESSAGE)
        ) {
          return {
            status: domain.HostedNodeStatus.UnderMaintenance,
            showWayfinding,
            ship,
          };
        }
        throw err;
      }
    }
    return { status: domain.HostedNodeStatus.Suspended, showWayfinding, ship };
  }

  return { status: domain.HostedNodeStatus.Unknown, showWayfinding, ship };
};

export const inviteShipWithLure = async (params: {
  ship: string;
  lure: string;
}) =>
  hostingFetch<object>('/v1/raw-bite', {
    method: 'POST',
    body: JSON.stringify(params),
    headers: {
      'Content-Type': 'application/json',
    },
  });

export const checkIfAccountDeleted = async (): Promise<boolean> => {
  const hostingUserId = await sessionStore.userId.getValue();
  if (hostingUserId) {
    try {
      const user = await withRetry(() => getHostingUser(hostingUserId), {
        startingDelay: 500,
        numOfAttempts: 5,
      });
      if (!user.verified) {
        return true;
      }
    } catch (err) {
      return true;
    }
  }

  return false;
};
