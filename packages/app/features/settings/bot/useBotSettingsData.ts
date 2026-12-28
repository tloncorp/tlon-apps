import { useIsFocused } from '@react-navigation/native';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { desig, preSig } from '@tloncorp/api/lib/urbit';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { parseBotInfo } from '@tloncorp/shared/domain';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';

import { useContact } from '../../../ui/contexts/appDataContext';
import { harnessPermissionsKey, indexHarnessChannels } from './harnessChannels';
import { useVaultLogins } from '../vault/useVaultLogins';
import { useCurrentUserId } from '../../../hooks/useCurrentUser';
import { useFullGroupRosters } from '../../../hooks/useFullGroupRosters';
import { mcpProviderQueryKeys } from '../../../lib/mcpProviders';
import {
  BASIC_PROVIDER_ID,
  EMPTY_PROVIDER_CONFIG,
  PROVIDER_OPTIONS,
  RETRY_INTERVAL_MS,
  SUBSCRIPTION_PROVIDERS,
  getBasicProviderModel,
} from './constants';
import {
  ModelFormValues,
  buildBotGroupMembershipResolver,
  getAvailableProviderIds,
  hasProviderCredential,
  normalizeMoonName,
  normalizeProviderConfig,
  normalizeTlonbotConfig,
  toBackendModel,
  updateProviderConfigCache,
} from './helpers';
import {
  getLLMAuthDisconnectQueryKeys,
  getLLMAuthStatusRefetchInterval,
  getLLMAuthSubscriptionModels,
  mergeProviderModels,
} from './openAiSubscription';
import { trackTlonbotSettingUpdated } from './botSettingsTelemetry';
import { useBotSettingsDraftStore } from './botSettingsDraftStore';

const logger = createDevLogger('botSettings', false);

/**
 * Identifiers for the tlonbot hosting endpoints. User-level endpoints
 * (provider keys/models) take the hosting account id; ship-level endpoints
 * take the node id without the leading sig.
 */
export function useBotSettingsIds() {
  const currentUserId = useCurrentUserId();
  const hostingUserId = db.hostingUserId.useValue();
  const ship = useMemo(
    () => (currentUserId ? desig(currentUserId) : ''),
    [currentUserId]
  );
  return { ship, hostingUserId };
}

/**
 * The account's provider keys and models with `ship`'s own Tlon Default, as
 * every reader of them asks.
 */
export const providerConfigQuery = (hostingUserId: string, ship: string) => ({
  queryKey: ['tlonbot', 'provider-config', hostingUserId, ship],
  queryFn: async () =>
    normalizeProviderConfig(
      await api.getTlawnProviderKeys(hostingUserId, ship)
    ),
});

export function useBotSettingsQueries() {
  const { ship, hostingUserId } = useBotSettingsIds();
  // Gate polling on screen focus so leaving the bot settings tree stops the
  // 5s retry loops (desktop drawer screens stay mounted after first visit,
  // and endpoints that never succeed would otherwise poll forever).
  const isFocused = useIsFocused();

  const readyQuery = useQuery({
    queryKey: ['tlonbot', 'ready', ship],
    queryFn: () => api.checkNodeIsTlonbotReady(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      query.state.data === true ? false : RETRY_INTERVAL_MS,
  });
  const botReady = readyQuery.data === true;

  // While the gateway is coming up these endpoints can 409/504; poll until
  // the bot is ready and we have data. Inlined per query so react-query's
  // data-type inference stays intact.
  const providerConfig = useQuery({
    ...providerConfigQuery(hostingUserId, ship),
    enabled: Boolean(hostingUserId && ship) && isFocused,
    // This can 409/504 while tlawn is starting. Since draft readiness gates on
    // its success, poll until it resolves instead of getting stuck in an error
    // state after the default retries (matching the other tlawn queries).
    retry: false,
    refetchInterval: (query) =>
      query.state.status === 'success' ? false : RETRY_INTERVAL_MS,
  });

  // Keep this ship-scoped value separate from account-wide provider keys.
  // An unavailable browser endpoint must not disable unrelated bot settings.
  const browserServiceQuery = useQuery({
    queryKey: ['tlonbot', 'browser-service', ship],
    queryFn: () => api.getTlawnBrowserService(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
  });

  const configQuery = useQuery({
    queryKey: ['tlonbot', 'settings', ship],
    queryFn: async () =>
      normalizeTlonbotConfig(await api.getTlawnSettings(ship)),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const nicknameQuery = useQuery({
    queryKey: ['tlonbot', 'nickname', ship],
    queryFn: () => api.getTlawnNickname(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const channelsQuery = useQuery({
    queryKey: ['tlonbot', 'channels', ship],
    queryFn: () => api.getTlawnChannels(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const moonQuery = useQuery({
    queryKey: ['tlonbot', 'moon', ship],
    queryFn: () => api.getTlawnMoon(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const moon = moonQuery.data ? normalizeMoonName(moonQuery.data, ship) : null;
  useVaultLogins(
    ship,
    moon ?? '',
    isFocused &&
      !!ship &&
      !!moon &&
      (browserServiceQuery.data?.active ??
        browserServiceQuery.data?.browserService) === 'kernel'
  );

  const moonChannelsQuery = useQuery({
    queryKey: ['tlonbot', 'moon-channels', ship, moon],
    queryFn: () => api.getTlawnChannels(ship, moon),
    enabled: Boolean(ship && moon) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const oauthStatusQuery = useQuery({
    queryKey: mcpProviderQueryKeys.status(ship),
    queryFn: () => api.getTlawnOAuthStatus(ship),
    enabled: Boolean(ship) && isFocused,
    retry: false,
    refetchInterval: (query) =>
      botReady && query.state.data !== undefined ? false : RETRY_INTERVAL_MS,
  });

  const llmAuthStatusQuery = useQuery({
    queryKey: ['tlonbot', 'llm-auth-status', ship],
    queryFn: () => api.getTlawnLLMAuthStatus(ship),
    enabled: Boolean(ship) && botReady && isFocused,
    retry: false,
    staleTime: 60 * 1000,
    refetchInterval: (query) =>
      getLLMAuthStatusRefetchInterval(query.state.data),
  });

  return {
    ship,
    hostingUserId,
    botReady,
    readyQuery,
    providerConfigQuery: providerConfig,
    browserServiceQuery,
    providerConfig: providerConfig.data ?? EMPTY_PROVIDER_CONFIG,
    configQuery,
    nicknameQuery,
    channelsQuery,
    moonQuery,
    moon,
    moonChannelsQuery,
    oauthStatusQuery,
    llmAuthStatusQuery,
  };
}

export type BotSettingsQueries = ReturnType<typeof useBotSettingsQueries>;

export function useHarnessChannelPolicy({ ship, moon }: BotSettingsQueries) {
  const focused = useIsFocused();
  const bot = useContact(moon ?? api.getBotUserIdForUser(ship));
  const isHarness = parseBotInfo(bot?.botInfo)?.harness === 'harness';
  const permissions = useQuery({
    queryKey: harnessPermissionsKey(ship),
    queryFn: () => api.getTlawnHarnessPermissions(ship),
    select: indexHarnessChannels,
    staleTime: 60 * 1000,
    enabled: Boolean(ship) && isHarness && focused,
    retry: false,
  });

  if (!isHarness) return null;
  if (permissions.isFetching) return 'loading';
  if (permissions.isError) return 'error';
  return permissions.data ?? 'loading';
}

/**
 * Whether the bot moon is in a given group, from the user's local copy of the
 * group roster and the moon's own channel listing (see
 * buildBotGroupMembershipResolver). Fetches the full roster of each group in
 * `verifyGroupIds` (once per session) so a departure there can be confirmed.
 * `refreshMembership` re-reads both sources, refetching the given group's full
 * roster, for polling after a join.
 */
export function useBotGroupMembership(
  queries: BotSettingsQueries,
  verifyGroupIds: string[] = []
) {
  const currentUserId = preSig(useCurrentUserId());
  const { moon } = queries;
  const contactIds = useMemo(
    () => (moon ? [currentUserId, moon] : []),
    [currentUserId, moon]
  );
  const { data: seats } = store.useJoinedGroupSeats(contactIds);
  const sessionStartTime = store.useCurrentSession()?.startTime;
  const moonChannels = queries.moonChannelsQuery.data;
  const refetchMoonChannels = queries.moonChannelsQuery.refetch;

  useFullGroupRosters(verifyGroupIds);

  const getMembership = useMemo(
    () =>
      buildBotGroupMembershipResolver({
        seats,
        currentUserId,
        moon,
        moonChannels,
        sessionStartTime,
      }),
    [seats, currentUserId, moon, moonChannels, sessionStartTime]
  );

  const refreshMembership = useCallback(
    async (groupId: string) => {
      // Without a moon, the listing's query would fetch the ship's own channels.
      if (!moon) return getMembership;
      const [{ data: freshMoonChannels }] = await Promise.all([
        refetchMoonChannels(),
        // A group already confirmed departed stays that way until its full
        // roster shows the bot's seat, so don't wait on the live event alone.
        store
          .syncGroup(
            groupId,
            { priority: store.SyncPriority.High },
            { force: true, wholeRoster: true }
          )
          .catch((error) =>
            console.error('bot settings: group sync failed', groupId, error)
          ),
      ]);
      const freshSeats = await db.getJoinedGroupSeats({ contactIds });
      return buildBotGroupMembershipResolver({
        seats: freshSeats,
        currentUserId,
        moon,
        moonChannels: freshMoonChannels,
        sessionStartTime: store.getSession()?.startTime,
      });
    },
    [refetchMoonChannels, contactIds, currentUserId, moon, getMembership]
  );

  return { getMembership, refreshMembership };
}

/**
 * Model lists for every provider the user has a credential for. The Basic
 * provider has a single fixed model and doesn't hit the network.
 */
export function useAllProviderModels(
  providerConfig: api.TlawnProviderConfigInfo,
  llmAuthStatus?: api.TlawnLLMAuthStatus
) {
  const { hostingUserId } = useBotSettingsIds();
  const providers = useMemo(
    () => getAvailableProviderIds(providerConfig, llmAuthStatus),
    [llmAuthStatus, providerConfig]
  );
  const fetchableProviders = useMemo(
    () =>
      PROVIDER_OPTIONS.map((option) => option.id).filter(
        (provider) =>
          provider !== BASIC_PROVIDER_ID &&
          hasProviderCredential(providerConfig, provider)
      ),
    [providerConfig]
  );

  // `combine` keeps the aggregate referentially stable across renders and
  // avoids a variable-length useMemo dependency array over the query results.
  const combine = useCallback(
    (
      results: {
        data?: api.TlawnProviderModel[];
        isLoading: boolean;
        error: unknown;
      }[]
    ) => {
      const models: Record<string, api.TlawnProviderModel[]> = {};
      const loading: Record<string, boolean> = {};
      const errors: Record<string, unknown | null> = {};
      fetchableProviders.forEach((provider, index) => {
        models[provider] = results[index]?.data ?? [];
        loading[provider] = results[index]?.isLoading ?? false;
        errors[provider] = results[index]?.error ?? null;
      });
      return { models, loading, errors };
    },
    [fetchableProviders]
  );

  const fetched = useQueries({
    queries: fetchableProviders.map((provider) => ({
      queryKey: ['tlonbot', 'provider-models', hostingUserId, provider],
      queryFn: async () => {
        const response = await api.getTlawnProviderModels(
          hostingUserId,
          provider
        );
        return Array.isArray(response?.data) ? response.data : [];
      },
      enabled: Boolean(hostingUserId && provider),
      retry: false,
    })),
    combine,
  });

  return useMemo(() => {
    const models = { ...fetched.models };
    const loading = { ...fetched.loading };
    const errors = { ...fetched.errors };
    if (providers.includes(BASIC_PROVIDER_ID)) {
      models[BASIC_PROVIDER_ID] = [getBasicProviderModel(providerConfig)];
      loading[BASIC_PROVIDER_ID] = false;
      errors[BASIC_PROVIDER_ID] = null;
    }
    SUBSCRIPTION_PROVIDERS.forEach((provider) => {
      if (!providers.includes(provider)) return;
      models[provider] = mergeProviderModels(
        getLLMAuthSubscriptionModels(llmAuthStatus, provider),
        models[provider] ?? []
      );
      loading[provider] = loading[provider] ?? false;
      errors[provider] = errors[provider] ?? null;
    });
    return { providers, models, loading, errors };
  }, [providers, fetched, llmAuthStatus, providerConfig]);
}

export type AllProviderModels = ReturnType<typeof useAllProviderModels>;

/** OpenRouter's recommended models, as every reader of them asks. */
export const openRouterRecommendedModelsQuery = (hostingUserId: string) => ({
  queryKey: ['tlonbot', 'openrouter-recommended-models', hostingUserId],
  queryFn: () => api.getTlawnOpenRouterRecommendedModels(hostingUserId),
});

/** OpenRouter's zero data retention endpoints, as every reader of them asks. */
export const openRouterZdrEndpointsQuery = (hostingUserId: string) => ({
  queryKey: ['tlonbot', 'openrouter-zdr-endpoints', hostingUserId],
  queryFn: () => api.getTlawnOpenRouterZdrEndpoints(hostingUserId),
});

export function useOpenRouterModelMetadata(enabled: boolean) {
  const { hostingUserId } = useBotSettingsIds();
  const isFocused = useIsFocused();
  const queryEnabled = Boolean(hostingUserId && enabled && isFocused);
  const recommendedModelsQuery = useQuery({
    ...openRouterRecommendedModelsQuery(hostingUserId),
    enabled: queryEnabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  const zdrEndpointsQuery = useQuery({
    ...openRouterZdrEndpointsQuery(hostingUserId),
    enabled: queryEnabled,
    retry: false,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
  });

  return {
    recommendedModelIds: recommendedModelsQuery.data ?? [],
    zdrEndpoints: zdrEndpointsQuery.data ?? [],
    loading: zdrEndpointsQuery.isLoading,
    error: zdrEndpointsQuery.error,
  };
}

export function useBotSettingsMutations() {
  const { ship, hostingUserId } = useBotSettingsIds();
  const queryClient = useQueryClient();

  const setProviderConfig = useCallback(
    (data: api.TlawnProviderConfigInfo) => {
      void updateProviderConfigCache(queryClient, hostingUserId, data);
    },
    [queryClient, hostingUserId]
  );

  // The model picker caches models per provider (['tlonbot','provider-models',
  // user, provider]); adding, replacing, or removing a key can change or unblock
  // that catalog, so drop the stale query after a successful write.
  const invalidateProviderModels = useCallback(
    (provider: string) => {
      queryClient.invalidateQueries({
        queryKey: ['tlonbot', 'provider-models', hostingUserId, provider],
      });
    },
    [queryClient, hostingUserId]
  );

  const saveProviderKey = useMutation({
    mutationFn: ({ provider, key }: { provider: string; key: string }) =>
      api.setTlawnProviderKey(hostingUserId, provider, key),
    onSuccess: (data, { provider }) => {
      setProviderConfig(data);
      invalidateProviderModels(provider);
      trackTlonbotSettingUpdated({
        setting: 'api_key',
        action: 'saved',
        provider,
      });
    },
  });

  const deleteProviderKey = useMutation({
    mutationFn: ({ provider }: { provider: string }) =>
      api.deleteTlawnProviderKey(hostingUserId, provider, ship),
    onSuccess: (data, { provider }) => {
      setProviderConfig(data);
      invalidateProviderModels(provider);
      trackTlonbotSettingUpdated({
        setting: 'api_key',
        action: 'removed',
        provider,
      });
    },
  });

  const disconnectLLMSubscription = useMutation({
    mutationFn: (provider: api.TlawnLLMAuthProvider) =>
      api.disconnectTlawnLLMAuth(ship, provider),
    onSuccess: (_data, provider) => {
      trackTlonbotSettingUpdated({
        setting: 'subscription',
        action: 'disconnected',
        provider,
      });
      return Promise.all(
        getLLMAuthDisconnectQueryKeys(ship, hostingUserId, provider).map(
          (queryKey) => queryClient.invalidateQueries({ queryKey })
        )
      );
    },
  });

  const updateNickname = useMutation({
    mutationFn: (nickname: string) => api.setTlawnNickname(ship, nickname),
    onSuccess: (data) => {
      queryClient.setQueryData(['tlonbot', 'nickname', ship], data);
      trackTlonbotSettingUpdated({
        setting: 'nickname',
        action: 'updated',
      });
    },
  });

  const savePrimaryModel = useMutation({
    mutationFn: async (update: ModelFormValues) => {
      // A row with a provider but no model (or vice versa) is incomplete. Fail
      // rather than silently dropping it, so the caller doesn't mark a fallback
      // change as applied while the server actually saved nothing for it. Basic
      // is exempt: it has no model picker (toBackendModel pins the fixed default),
      // so a Basic fallback with an empty model is complete.
      const hasPartialFallback = update.fallbacks.some(
        (fallback) =>
          fallback.provider !== BASIC_PROVIDER_ID &&
          Boolean(fallback.provider) !== Boolean(fallback.model)
      );
      if (hasPartialFallback) {
        throw new Error(
          'Select both a provider and a model for each fallback, or remove it.'
        );
      }
      // toBackendModel persists "basic" as its own provider (Basic has no model
      // picker, so it pins the fixed default) and passes real providers through
      // unchanged. applyChanges skips the empty-model guard for Basic, so this
      // is also what prevents a provider-only switch to Basic from persisting an
      // empty/stale model.
      useBotSettingsDraftStore.getState().setModelRestartShip(ship);
      try {
        const saved = await api.setTlawnPrimaryModel(hostingUserId, {
          ...toBackendModel(update.provider, update.model),
          zdr: update.zdr || undefined,
          fallbacks: update.fallbacks
            .filter(
              (fallback) =>
                fallback.provider &&
                (fallback.model || fallback.provider === BASIC_PROVIDER_ID)
            )
            .map((fallback) =>
              toBackendModel(fallback.provider, fallback.model)
            ),
        });
        // Hosting can restart the whole pod without publishing an offline
        // contact claim, so keep the DM indicator until the bot runs again.
        if (
          !(await api.awaitBotRunning(ship, {
            timeoutMs: 120_000,
            pollIntervalMs: 1500,
          }))
        ) {
          logger.trackError('Bot model restart timed out', { ship });
        }
        return saved;
      } finally {
        useBotSettingsDraftStore.getState().setModelRestartShip(null);
      }
    },
    onSuccess: setProviderConfig,
  });

  return {
    ship,
    hostingUserId,
    queryClient,
    setProviderConfig,
    saveProviderKey,
    deleteProviderKey,
    disconnectLLMSubscription,
    updateNickname,
    savePrimaryModel,
  };
}
