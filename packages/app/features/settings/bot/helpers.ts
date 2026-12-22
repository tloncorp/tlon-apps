import type { QueryClient } from '@tanstack/react-query';
import { nestToFlag } from '@tloncorp/api';
import type {
  TlawnChannelGroups,
  TlawnChannelModelOverride,
  TlawnConfig,
  TlawnLLMAuthStatus,
  TlawnProviderConfigInfo,
} from '@tloncorp/api';
import { desig, preSig } from '@tloncorp/api/lib/urbit';
import { isRosterWhole } from '@tloncorp/shared/logic';

import {
  BASIC_DEFAULT_MODEL,
  BASIC_PROVIDER_ID,
  PROVIDER_OPTIONS,
  getIncludedModelId,
  isSubscriptionProvider,
} from './constants';
import {
  getLLMAuthProviderStatus,
  isLLMAuthProviderConnected,
} from './openAiSubscription';

export type ChannelRuleDraft = {
  mode: 'open' | 'allowlist';
  // Always an explicit list. Solaris can't persist a "follow the defaults" rule
  // (it requires and materializes allowedShips), so a newly-enabled channel is
  // seeded with a snapshot of the current defaultAuthorizedShips that the user
  // edits directly — there is no inherited/follows-defaults state.
  allowedShips: string;
  modelOverrideProvider?: string;
  modelOverride?: string;
};

export type ChatFormValues = {
  dmAllowlist: string;
  defaultAuthorizedShips: string;
  groupInviteAllowlist: string;
  autoDiscoverChannels: boolean;
  channelRuleDrafts: Record<string, ChannelRuleDraft>;
};

export type ModelFormValues = {
  provider: string;
  model: string;
  zdr: boolean;
  fallbacks: { provider: string; model: string }[];
};

export type ChannelListGroup = {
  host: string;
  group: string;
  title?: string;
  channels: { key: string; label: string }[];
};

// --- channel key utilities ---

// The bot monitors chat, heap, and diary channels (see the OpenClaw firehose),
// each keyed by its own nest prefix. Preserve the prefix so a heap/diary rule
// isn't rewritten as a chat nest (which would drop the real rule server-side).
const CHANNEL_APPS = ['chat', 'heap', 'diary'];
const DEFAULT_CHANNEL_APP = 'chat';

export type SubscriptionStatusState = 'known' | 'checking' | 'unavailable';

/**
 * What is known about the bot's subscriptions. The status request only runs
 * once the bot is up, so "not loading" doesn't mean it has answered: until it
 * returns data, nothing is known and nothing should read as "none connected".
 */
export const getSubscriptionStatusState = (query: {
  data: unknown;
  isError: boolean;
}): SubscriptionStatusState =>
  query.data !== undefined
    ? 'known'
    : query.isError
      ? 'unavailable'
      : 'checking';

export type ConnectionsSummaryState = 'settled' | 'checking' | 'unavailable';

/**
 * Whether the bot card's connection counts can be trusted. A count is known
 * only once its request has returned data: one still waiting on the bot to
 * start, or one that failed, hasn't answered, and reading it as zero would
 * replace a remembered value with a wrong one.
 */
export const getConnectionsSummaryState = ({
  botReady,
  queries,
}: {
  botReady: boolean;
  queries: { data: unknown; isError: boolean }[];
}): ConnectionsSummaryState => {
  if (queries.every((query) => query.data !== undefined)) {
    return 'settled';
  }
  // While the bot starts, its endpoints fail and are retried, so a failure
  // only counts once it is up.
  return botReady &&
    queries.some((query) => query.isError && query.data === undefined)
    ? 'unavailable'
    : 'checking';
};

export const formatChannelHost = (host: string): string => preSig(host);

export const parseChannelRuleKey = (
  key: string
): { app: string; host: string; channelId: string } | null => {
  const trimmed = key.trim();
  // Channel keys are nests (app/~host/channelId). Strip a known app prefix with
  // the shared helper; keys without one are already host/channelId (app: chat).
  const maybeApp = trimmed.split('/')[0];
  const hasAppPrefix = CHANNEL_APPS.includes(maybeApp);
  const app = hasAppPrefix ? maybeApp : DEFAULT_CHANNEL_APP;
  const flag = hasAppPrefix ? nestToFlag(trimmed)[1] : trimmed;
  const [host, ...rest] = flag.split('/');
  const channelId = rest.join('/');
  if (!host || !channelId) return null;
  return { app, host, channelId };
};

export const resolveGroupForChannel = (
  groups: TlawnChannelGroups,
  host: string,
  channelId: string
): string | null => {
  const hostKey = formatChannelHost(host);
  const hostGroups = groups[hostKey] || groups[desig(hostKey)] || {};
  for (const [group, entry] of Object.entries(hostGroups)) {
    const chats = entry?.channels || {};
    if (Object.prototype.hasOwnProperty.call(chats, channelId)) {
      return group;
    }
  }
  return null;
};

export const hasGroupMembership = (
  groups: TlawnChannelGroups,
  host: string,
  group: string
): boolean => {
  const hostKey = formatChannelHost(host);
  const hostGroups = groups[hostKey] || groups[desig(hostKey)] || {};
  return Object.prototype.hasOwnProperty.call(hostGroups, group);
};

// `departed`: the bot has rules in the group (saved or pending) but has been
// kicked or has left. `unknown`: nothing has loaded that can say either way.
export type BotGroupMembership =
  | 'member'
  | 'departed'
  | 'not-member'
  | 'unknown';

export type BotGroupMembershipResolver = (
  host: string,
  group: string,
  hasRules: boolean
) => BotGroupMembership;

// Combines the two membership signals. The user's local copy of a group's
// roster comes from the group host: a join adds the moon's seat before the
// moon's own channel listing catches up, and a kick or leave removes it. A
// stored moon seat (alongside the user's own) therefore means member. Its
// absence only means departed once the group's full roster has been fetched
// this session (`syncedAt` after `sessionStartTime`) — init and changes carry
// just 15 seats for large groups, and a kick missed while offline is only
// cleared by that fetch. Otherwise fall back to the moon's listing, which lags
// joins and omits groups whose channels the moon can't read, so there rules
// also count as membership.
export const buildBotGroupMembershipResolver = ({
  seats,
  currentUserId,
  moon,
  moonChannels,
  sessionStartTime,
}: {
  seats:
    | { groupId: string | null; contactId: string; syncedAt: number | null }[]
    | undefined;
  currentUserId: string;
  moon: string | null;
  moonChannels: TlawnChannelGroups | undefined;
  sessionStartTime: number | undefined;
}): BotGroupMembershipResolver => {
  const userGroups = new Set<string>();
  const freshGroups = new Set<string>();
  const moonGroups = new Set<string>();
  seats?.forEach(({ groupId, contactId, syncedAt }) => {
    if (!groupId) return;
    if (contactId === currentUserId) {
      userGroups.add(groupId);
      if (isRosterWhole(syncedAt, sessionStartTime)) {
        freshGroups.add(groupId);
      }
    }
    if (contactId === moon) moonGroups.add(groupId);
  });

  return (host, group, hasRules) => {
    const groupId = `${formatChannelHost(host)}/${group}`;
    if (moon && userGroups.has(groupId)) {
      if (moonGroups.has(groupId)) return 'member';
      if (freshGroups.has(groupId)) {
        return hasRules ? 'departed' : 'not-member';
      }
    }
    if (moonChannels && hasGroupMembership(moonChannels, host, group)) {
      return 'member';
    }
    if (hasRules) return 'member';
    return moonChannels ? 'not-member' : 'unknown';
  };
};

// The keys in `drafts` whose channel is in this group, placing each rule the
// same way groupChannelEntries does.
export const getGroupChannelRuleKeys = (
  groups: TlawnChannelGroups,
  host: string,
  group: string,
  drafts: Record<string, ChannelRuleDraft>
): string[] =>
  Object.keys(drafts).filter((key) => {
    const parsed = parseChannelRuleKey(key);
    return (
      parsed !== null &&
      formatChannelHost(parsed.host) === formatChannelHost(host) &&
      resolveGroupForChannel(groups, parsed.host, parsed.channelId) === group
    );
  });

export const normalizeChannelRuleKey = (key: string): string => {
  const parsed = parseChannelRuleKey(key);
  if (!parsed) return key;
  return `${parsed.app}/${formatChannelHost(parsed.host)}/${parsed.channelId}`;
};

export const resolveGroupFull = (
  groups: TlawnChannelGroups,
  host: string,
  groupName: string,
  entryKey: string
): string | null => {
  const hostKey = formatChannelHost(host);
  // Group flags are slash-delimited (~host/name), matching what the cordon/join
  // backend expects — not the %-delimited form.
  if (groupName !== 'unknown') return `${hostKey}/${groupName}`;
  const parsed = parseChannelRuleKey(entryKey);
  if (!parsed) return null;
  const resolvedGroup = resolveGroupForChannel(
    groups,
    formatChannelHost(parsed.host),
    parsed.channelId
  );
  return resolvedGroup
    ? `${formatChannelHost(parsed.host)}/${resolvedGroup}`
    : null;
};

// --- ship list utilities ---

export const normalizeShip = (value: string): string | null => {
  const stripped = value.trim().replace(/^[@~]+/, '');
  return stripped ? preSig(stripped) : null;
};

export const normalizeMoonName = (moon: string, ship: string): string => {
  const strippedShip = desig(ship);
  const stripped = moon.trim().replace(/^[@~]+/, '');
  const suffix = `-${strippedShip}`;
  const full = stripped.endsWith(suffix) ? stripped : `${stripped}${suffix}`;
  return preSig(full);
};

export const normalizeShipList = (value: string): string[] => {
  const result = value
    .split(/[,\s]+/)
    .map(normalizeShip)
    .filter((ship): ship is string => Boolean(ship));
  return Array.from(new Set(result));
};

export const formatShipList = (entries: string[]): string =>
  Array.from(
    new Set(entries.map((entry) => normalizeShip(entry)).filter(Boolean))
  ).join(', ');

// --- provider config utilities ---

export const normalizeProviderConfig = (
  raw:
    | (Partial<TlawnProviderConfigInfo> & {
        default?: TlawnProviderConfigInfo['defaultKeys'];
      })
    | null
    | undefined
): TlawnProviderConfigInfo => ({
  keys: raw?.keys ?? {},
  models: raw?.models ?? [],
  defaultKeys: raw?.defaultKeys ?? raw?.default ?? {},
  defaultModels: raw?.defaultModels,
  browserService: raw?.browserService === 'kernel' ? 'kernel' : 'steel',
});

// Writes return the owner's fleet preset. Each ship keeps its own resolved
// Basic models while sharing the account's credentials and selections.
export function providerConfigAfterWrite(
  saved: TlawnProviderConfigInfo,
  current: TlawnProviderConfigInfo
): TlawnProviderConfigInfo {
  const config = normalizeProviderConfig(saved);
  const { defaultModels } = current;
  if (!defaultModels) return config;
  return {
    ...config,
    defaultModels,
    models: config.models.map((entry) =>
      entry.provider === BASIC_PROVIDER_ID
        ? { ...entry, model: defaultModels.primaryModel }
        : entry
    ),
  };
}

export async function updateProviderConfigCache(
  client: QueryClient,
  hostingUserId: string,
  saved: TlawnProviderConfigInfo
) {
  const filter = { queryKey: ['tlonbot', 'provider-config', hostingUserId] };
  // Invalidation only refetches active ships. A late inactive read could
  // overwrite the saved credentials and mark the old result fresh.
  await client.cancelQueries(filter);
  client.setQueriesData<TlawnProviderConfigInfo>(
    filter,
    (current) => current && providerConfigAfterWrite(saved, current)
  );
  // Only a ship-specific read can pick up a changed internal override.
  return client.invalidateQueries(filter);
}

export const hasProviderCredential = (
  config: TlawnProviderConfigInfo | undefined,
  providerId: string,
  llmAuthStatus?: TlawnLLMAuthStatus
): boolean =>
  providerId === BASIC_PROVIDER_ID
    ? Boolean(config?.defaultKeys?.[BASIC_PROVIDER_ID])
    : Boolean(config?.keys?.[providerId]) ||
      (isSubscriptionProvider(providerId) &&
        isLLMAuthProviderConnected(
          getLLMAuthProviderStatus(llmAuthStatus, providerId)?.status
        ));

export const getAvailableProviderIds = (
  config: TlawnProviderConfigInfo | undefined,
  llmAuthStatus?: TlawnLLMAuthStatus
): string[] =>
  PROVIDER_OPTIONS.map((option) => option.id).filter((providerId) =>
    hasProviderCredential(config, providerId, llmAuthStatus)
  );

// Never render a stored key in full. Show a redacted summary (mask + last four
// characters) so the settings screens can indicate a key is set without
// exposing the secret in clear text.
export const safeKeySummary = (
  config: TlawnProviderConfigInfo | undefined,
  providerId: string
): string => {
  if (providerId === BASIC_PROVIDER_ID) return 'Included';
  const key = config?.keys?.[providerId];
  if (!key) return 'Not set';
  return key.length > 4 ? `••••${key.slice(-4)}` : '••••';
};

// Hosting stores Basic under its own id and picks the model behind it, so a
// Basic entry shows the model hosting reports rather than the stored id.
const toDisplayModel = (
  config: TlawnProviderConfigInfo | undefined,
  entry: { provider: string; model: string }
): { provider: string; model: string } => ({
  provider: entry.provider,
  model:
    entry.provider === BASIC_PROVIDER_ID
      ? getIncludedModelId(config)
      : entry.model,
});

export const getModelFormValues = (
  config: TlawnProviderConfigInfo | undefined
): ModelFormValues => {
  // `primary` is optional and older configs omit it entirely; when no entry is
  // flagged, treat the first non-channel model as the primary rather than
  // falling through to Basic (which would replace a real primary on save).
  const nonChannelModels =
    config?.models?.filter((model) => !model.channels?.length) ?? [];
  const primary =
    nonChannelModels.find((model) => model.primary) ?? nonChannelModels[0];
  if (!primary) {
    return {
      provider: BASIC_PROVIDER_ID,
      model: hasProviderCredential(config, BASIC_PROVIDER_ID)
        ? getIncludedModelId(config)
        : '',
      // Hosting provisions Basic with zero data retention on (ylem#3298).
      zdr: true,
      fallbacks: [],
    };
  }
  return {
    ...toDisplayModel(config, primary),
    zdr: primary.zdr === true,
    fallbacks: nonChannelModels
      .filter((model) => model !== primary)
      .map((model) => toDisplayModel(config, model)),
  };
};

// --- tlonbot config utilities ---

// Solaris stores channel authorization as `allowlist | open` and normalizes any
// other mode value to `open` — dropping the restriction (see
// normalizeChannelRules in ylem's Solaris/API/Tlawn.hs). So the wire vocabulary
// is `allowlist | open`, matching the UI's own draft modes: toBackendMode is a
// straight pass-through, kept as the single wire-mode boundary. toDraftMode
// stays tolerant of anything that isn't `open` (legacy `restricted`, unknown
// values) so an old config reads as an allowlist rather than silently as open.
export const toDraftMode = (mode: string | undefined): 'open' | 'allowlist' =>
  mode === 'open' ? 'open' : 'allowlist';

export const toBackendMode = (mode: 'open' | 'allowlist'): string => mode;

export const normalizeTlonbotConfig = (
  raw: Partial<TlawnConfig> | null | undefined
): TlawnConfig => {
  const defaultAuthorizedShips = raw?.defaultAuthorizedShips ?? [];
  return {
    dmAllowlist: raw?.dmAllowlist ?? [],
    defaultAuthorizedShips,
    channelRules: Object.fromEntries(
      Object.entries(raw?.channelRules ?? {}).map(([key, rule]) => {
        const mode = toBackendMode(toDraftMode(rule?.mode));
        // Preserve an omitted allowedShips (undefined) rather than materializing
        // it: an allowlist rule without allowedShips inherits
        // defaultAuthorizedShips, and buildChannelRuleDrafts needs that
        // distinction to keep the rule following the defaults. An explicit []
        // (block-all) is kept as-is.
        return [key, { mode, allowedShips: rule?.allowedShips }];
      })
    ),
    groupChannels: raw?.groupChannels ?? [],
    groupInviteAllowlist: raw?.groupInviteAllowlist ?? [],
    autoAcceptDmInvites: raw?.autoAcceptDmInvites ?? false,
    autoDiscoverChannels: raw?.autoDiscoverChannels ?? false,
  };
};

// A newly-enabled allowlist channel: seeded with an explicit snapshot of the
// current defaultAuthorizedShips (the user edits it from there). Also used when
// the server rule/monitored channel has no explicit allowedShips, so it reads as
// a concrete editable list rather than a hidden "follows defaults" state.
const defaultAllowlistDraft = (
  defaultAuthorizedShips: string[]
): ChannelRuleDraft => ({
  mode: 'allowlist',
  allowedShips: formatShipList(defaultAuthorizedShips || []),
});

export const buildChannelRuleDrafts = (
  config: TlawnConfig,
  providerConfig?: TlawnProviderConfigInfo
): Record<string, ChannelRuleDraft> => {
  const drafts: Record<string, ChannelRuleDraft> = {};
  Object.entries(config.channelRules || {}).forEach(([key, rule]) => {
    // A rule with no explicit allowedShips (legacy "follows defaults" shape)
    // reads as an explicit snapshot of the current defaults.
    drafts[normalizeChannelRuleKey(key)] =
      rule.mode === 'allowlist' && rule.allowedShips === undefined
        ? defaultAllowlistDraft(config.defaultAuthorizedShips)
        : {
            mode: toDraftMode(rule.mode),
            allowedShips: formatShipList(rule.allowedShips || []),
          };
  });
  (config.groupChannels || []).forEach((key) => {
    const channelKey = normalizeChannelRuleKey(key);
    if (!drafts[channelKey]) {
      // Monitored with no explicit rule — show the current defaults explicitly.
      drafts[channelKey] = defaultAllowlistDraft(config.defaultAuthorizedShips);
    }
  });
  providerConfig?.models?.forEach((model) => {
    (model.channels || []).forEach((channel) => {
      const channelKey = normalizeChannelRuleKey(channel);
      const draft = drafts[channelKey];
      if (!draft) return;
      const display = toDisplayModel(providerConfig, model);
      drafts[channelKey] = {
        ...draft,
        modelOverrideProvider: display.provider,
        modelOverride: display.model,
      };
    });
  });
  return drafts;
};

export const toChatFormValues = (
  config: TlawnConfig | undefined,
  providerConfig?: TlawnProviderConfigInfo
): ChatFormValues => ({
  dmAllowlist: formatShipList(config?.dmAllowlist ?? []),
  defaultAuthorizedShips: formatShipList(config?.defaultAuthorizedShips ?? []),
  groupInviteAllowlist: formatShipList(config?.groupInviteAllowlist ?? []),
  autoDiscoverChannels: config?.autoDiscoverChannels ?? false,
  channelRuleDrafts: config
    ? buildChannelRuleDrafts(config, providerConfig)
    : {},
});

type PrimaryModel = Pick<ModelFormValues, 'provider' | 'model' | 'zdr'>;

// What picking a default model writes into the draft. Coming back to Tlon's
// option restores what the bot has saved for it; otherwise it starts with zero
// data retention on, as hosting provisions it (ylem#3298). OpenRouter follows
// the picker's ZDR filter, and no other provider has one.
export const pickPrimaryModel = ({
  provider,
  model,
  saved,
  zdrOnly,
}: {
  provider: string;
  model: string;
  saved: PrimaryModel;
  zdrOnly: boolean;
}): PrimaryModel => {
  if (provider === BASIC_PROVIDER_ID) {
    return saved.provider === BASIC_PROVIDER_ID
      ? { provider, model: saved.model || model, zdr: saved.zdr }
      : { provider, model, zdr: true };
  }
  return { provider, model, zdr: provider === 'openrouter' && zdrOnly };
};

// Where the picker's OpenRouter ZDR filter starts. Zero data retention is the
// default, so the filter starts on unless the owner has turned it off for the
// model the bot runs now. Turning it off shows models with no ZDR route, which
// is how an owner picks one of those on purpose.
export const startsZdrOnly = (current: PrimaryModel): boolean =>
  current.zdr ||
  (current.provider !== BASIC_PROVIDER_ID && current.provider !== 'openrouter');

// Normalize a picked (provider, model) pair for persistence. "basic" is a real
// backend provider — Solaris provisions the shared hosted default key when a
// config selects it (tloncorp/ylem#3180) — so it is written as-is, not remapped
// to openrouter. It has no model picker, so pin its model to the fixed default;
// the backend stores Basic as "default" either way. Persisting `basic` explicitly
// keeps it distinct from openrouter even when the user also has their own
// openrouter key.
export const toBackendModel = (
  provider: string,
  model: string
): { provider: string; model: string } => ({
  provider,
  model: provider === BASIC_PROVIDER_ID ? BASIC_DEFAULT_MODEL : model,
});

export const buildChannelModelEntries = (
  drafts: Record<string, ChannelRuleDraft>
): TlawnChannelModelOverride[] =>
  Object.entries(drafts)
    // A complete override needs a provider and a model — except Basic, which has
    // no model picker (toBackendModel pins it to the fixed default), so a Basic
    // override with an empty model is still valid and must not be dropped.
    .filter(
      ([, rule]) =>
        rule.modelOverrideProvider &&
        (rule.modelOverride || rule.modelOverrideProvider === BASIC_PROVIDER_ID)
    )
    .map(([channel, rule]) => ({
      ...toBackendModel(
        rule.modelOverrideProvider || '',
        rule.modelOverride || ''
      ),
      channels: [normalizeChannelRuleKey(channel)],
    }));

// Merge overrides for channels this draft doesn't touch (e.g. set from
// another client) with the overrides in the draft, so a save never wipes out
// entries the user couldn't see.
export const buildMergedChannelModelEntries = (
  providerConfig: TlawnProviderConfigInfo,
  baselineDrafts: Record<string, ChannelRuleDraft>,
  nextDrafts: Record<string, ChannelRuleDraft>
): TlawnChannelModelOverride[] => {
  const affectedChannels = new Set(
    [...Object.keys(baselineDrafts), ...Object.keys(nextDrafts)].map(
      normalizeChannelRuleKey
    )
  );
  const preservedEntries =
    providerConfig.models?.flatMap((model) => {
      const preservedChannels = (model.channels ?? [])
        .map(normalizeChannelRuleKey)
        .filter((channel) => !affectedChannels.has(channel));
      if (preservedChannels.length === 0) return [];
      return [
        {
          provider: model.provider,
          model: model.model,
          channels: preservedChannels,
        },
      ];
    }) ?? [];

  return [...preservedEntries, ...buildChannelModelEntries(nextDrafts)];
};

const channelModelEntriesSignature = (
  drafts: Record<string, ChannelRuleDraft>
): string =>
  JSON.stringify(
    buildChannelModelEntries(drafts)
      .map((entry) =>
        [
          entry.provider,
          entry.model,
          ...entry.channels.map(normalizeChannelRuleKey).sort(),
        ].join('\u0000')
      )
      .sort()
  );

export const haveChannelModelEntriesChanged = (
  baseline: Record<string, ChannelRuleDraft>,
  draft: Record<string, ChannelRuleDraft>
): boolean =>
  channelModelEntriesSignature(baseline) !==
  channelModelEntriesSignature(draft);

export const buildConfigFromChatValues = (
  values: ChatFormValues
): Omit<TlawnConfig, 'autoAcceptDmInvites'> => {
  // Every monitored channel must have an explicit channelRules entry: Solaris
  // derives groupChannels from `Map.keys channelRules` and ignores the payload's
  // groupChannels, so a channel with no rule is not monitored, and it requires
  // allowedShips on every rule. Each allowlist channel carries its own explicit
  // list (no inherited/follows-defaults state); an open channel sends [].
  const channelRules = Object.fromEntries(
    Object.entries(values.channelRuleDrafts).map(([key, rule]) => [
      normalizeChannelRuleKey(key),
      {
        mode: toBackendMode(rule.mode),
        allowedShips:
          rule.mode === 'allowlist' ? normalizeShipList(rule.allowedShips) : [],
      },
    ])
  );
  // Mirror Solaris (groupChannels = channelRules keys) so a channel is monitored
  // iff it has a rule.
  const groupChannels = Object.keys(channelRules);
  return {
    dmAllowlist: normalizeShipList(values.dmAllowlist),
    defaultAuthorizedShips: normalizeShipList(values.defaultAuthorizedShips),
    channelRules,
    groupChannels,
    groupInviteAllowlist: normalizeShipList(values.groupInviteAllowlist),
    autoDiscoverChannels: values.autoDiscoverChannels,
  };
};

// Run ordered apply steps, committing each section's patch as soon as its write
// lands. If a step throws, the earlier steps stay committed and the error
// propagates — so a mid-sequence failure (e.g. the nickname saves but the model
// write 400s) leaves only the unwritten sections pending, without re-reporting
// (or needlessly re-writing) work that already landed on the server. onCommit
// receives just that section's patch so the caller can advance the baseline
// while preserving the still-unsaved sections' edits. A step's `run` may return
// a patch to commit the state the server actually accepted (e.g. a merged or
// normalized value) instead of the static `commit` fallback — important when a
// later step then fails, since a committed section is not re-synced from the
// server until every section is applied.
export async function runApplySteps<T>(
  steps: { run: () => Promise<Partial<T> | void>; commit: Partial<T> }[],
  onCommit: (patch: Partial<T>) => void
): Promise<void> {
  for (const step of steps) {
    const saved = await step.run();
    onCommit(saved ?? step.commit);
  }
}

type ChannelRulesMap = TlawnConfig['channelRules'];

// Rebuild the full channelRules map to send under Solaris's replacement
// semantics. Start from the latest server rules (preserving channels another
// client changed or added concurrently). Then carry forward any channel the
// draft monitors that the server lists in groupChannels but not in channelRules
// (a legacy/inherited groupChannels-only monitored channel) so an unrelated save
// doesn't drop it — while a channel the server dropped from BOTH channelRules
// and groupChannels is treated as concurrently removed and NOT resurrected.
// Finally overlay the channels whose rule the user actually edited (a dirty key
// mapped to `undefined` in nextRules is a delete). Server keys are normalized
// (legacy zod/general) so a dirty-key update/delete hits the same entry rather
// than leaving a stale duplicate.
export const mergeChannelRules = (
  serverRules: ChannelRulesMap | undefined,
  nextRules: ChannelRulesMap,
  dirtyRuleKeys: string[],
  serverGroupChannels: string[] = []
): ChannelRulesMap => {
  const merged: ChannelRulesMap = {};
  Object.entries(serverRules ?? {}).forEach(([key, serverRule]) => {
    merged[normalizeChannelRuleKey(key)] = serverRule;
  });
  const serverMonitored = new Set(
    serverGroupChannels.map(normalizeChannelRuleKey)
  );
  Object.entries(nextRules).forEach(([key, rule]) => {
    if (merged[key] === undefined && serverMonitored.has(key)) {
      merged[key] = rule;
    }
  });
  dirtyRuleKeys.forEach((key) => {
    if (nextRules[key] !== undefined) {
      merged[key] = nextRules[key];
    } else {
      delete merged[key];
    }
  });
  return merged;
};

export const groupChannelEntries = (
  rawGroups: TlawnChannelGroups,
  drafts: Record<string, ChannelRuleDraft>
): ChannelListGroup[] => {
  const groups = new Map<string, ChannelListGroup>();

  Object.entries(rawGroups).forEach(([host, groupEntries]) => {
    Object.entries(groupEntries || {}).forEach(([group, entry]) => {
      const groupTitle = entry?.title || '';
      const chats = entry?.channels || {};
      Object.entries(chats).forEach(([chatId, chatTitle]) => {
        const key = `chat/${formatChannelHost(host)}/${chatId}`;
        const groupKey = `${host}/${group}`;
        if (!groups.has(groupKey)) {
          groups.set(groupKey, {
            host,
            group,
            title: groupTitle,
            channels: [],
          });
        }
        groups.get(groupKey)?.channels.push({
          key,
          label: chatTitle || chatId,
        });
      });
    });
  });

  const knownChannelKeys = new Set<string>();
  groups.forEach((group) => {
    group.channels.forEach((channel) => knownChannelKeys.add(channel.key));
  });

  // Rules can reference channels the ship no longer lists (left group, stale
  // config). Surface them anyway so the user can still disable them.
  Object.keys(drafts).forEach((rawKey) => {
    const key = normalizeChannelRuleKey(rawKey);
    if (knownChannelKeys.has(key)) return;
    const normalized = key.startsWith('chat/')
      ? key.replace(/^chat\//, '')
      : key;
    const parts = normalized.split('/');
    const parsed = parseChannelRuleKey(key);
    let group = 'unknown';
    let host = 'unknown';

    if (parsed) {
      host = formatChannelHost(parsed.host);
      const resolvedGroup = resolveGroupForChannel(
        rawGroups,
        parsed.host,
        parsed.channelId
      );
      if (resolvedGroup) group = resolvedGroup;
    }

    const hostPart = parts[0] || 'unknown';
    if (host === 'unknown') host = formatChannelHost(hostPart);
    const channelName = parts.slice(1).join('/') || normalized;
    const groupKey = `${host}/${group}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, { host, group, title: '', channels: [] });
    }

    const groupEntry = groups.get(groupKey);
    if (groupEntry && !groupEntry.channels.some((c) => c.key === key)) {
      groupEntry.channels.push({ key, label: channelName });
    }
  });

  return Array.from(groups.values())
    .sort((a, b) => {
      const hostCompare = a.host.localeCompare(b.host);
      if (hostCompare !== 0) return hostCompare;
      return a.group.localeCompare(b.group);
    })
    .map((group) => ({
      ...group,
      channels: group.channels.sort((a, b) => a.label.localeCompare(b.label)),
    }));
};

// --- validation ---

export const validateProviderKey = (
  providerId: string,
  value: string
): string | null => {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter an API key.';
  switch (providerId) {
    case 'anthropic':
      if (!trimmed.startsWith('sk-ant-') && !trimmed.startsWith('anthropic-')) {
        return 'Key must start with "sk-ant-" or "anthropic-".';
      }
      if (trimmed.length < 80) return 'Key must be at least 80 characters.';
      break;
    case 'openai':
      if (!trimmed.startsWith('sk-')) return 'Key must start with "sk-".';
      break;
    case 'openrouter':
      if (!trimmed.startsWith('sk-or-')) {
        return 'Key must start with "sk-or-".';
      }
      break;
  }
  return null;
};

export const getErrorMessage = (error: unknown): string | undefined => {
  if (!error || typeof error !== 'object' || !('message' in error)) {
    return undefined;
  }
  const message = (error as { message?: unknown }).message;
  return typeof message === 'string' ? message : undefined;
};

export const getModelDisplayName = (model: {
  id: string;
  name?: unknown;
}): string => (typeof model.name === 'string' && model.name) || model.id;
