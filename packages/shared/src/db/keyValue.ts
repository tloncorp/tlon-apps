import type { PostBlobDataEntryAgentProvision } from '@tloncorp/api/client/content-helpers';
import type { StorageConfiguration } from '@tloncorp/api/client/upload';
import * as ub from '@tloncorp/api/urbit';
import type { AppThemeName } from '@tloncorp/api/urbit/settings';
import type {
  StorageCredentials,
  StorageService,
} from '@tloncorp/api/urbit/storage';

import type { Attachment } from '../domain';
import {
  NodeBootPhase,
  OnboardingFlow,
  SignupParams,
  WayfindingProgress,
} from '../domain';
import { Lure } from '../logic';
import { largeBinaryStorage } from './getStorageMethods';
import { createStorageItem, registerStorageItemForReset } from './storageItem';

export const pushNotificationSettings =
  createStorageItem<ub.PushNotificationsSetting>({
    key: 'settings:pushNotifications',
    defaultValue: 'none',
  });

export const isTlonEmployee = createStorageItem<boolean>({
  key: 'isTlonEmployee',
  defaultValue: false,
});

/**
 * Measured sizes of images whose posts carry none, as [src, width, height],
 * oldest first, so they lay out at their real shape from the first frame
 * after a relaunch.
 */
export const loadedImageSizes = createStorageItem<[string, number, number][]>({
  key: 'loadedImageSizes',
  defaultValue: [],
});

export const STORAGE_SETTINGS_QUERY_KEY = ['storageSettings'];

export const dismissedPinnedPostBannerIds = createStorageItem<string[]>({
  key: 'dismissedPinnedPostBannerIds',
  defaultValue: [],
});

/** Local completion of credit request cards, keyed by source post id. */
export const creditIncreaseRequested = createStorageItem<
  Record<string, string>
>({
  key: 'creditIncreaseRequested',
  defaultValue: {},
});

export const storageConfiguration =
  createStorageItem<StorageConfiguration | null>({
    key: 'storageConfiguration',
    queryKey: STORAGE_SETTINGS_QUERY_KEY,
    defaultValue: null,
  });

export async function updateStorageConfiguration(
  update: Partial<StorageConfiguration>
) {
  const current = await storageConfiguration.getValue();
  if (!current) {
    return;
  }
  return storageConfiguration.setValue({ ...current, ...update });
}

export async function addStorageBucket(bucket: string) {
  const current = await storageConfiguration.getValue();
  if (!current) {
    return;
  }
  if (current.buckets.includes(bucket)) {
    return;
  }
  current.buckets.push(bucket);
  return storageConfiguration.setValue(current);
}

export async function removeStorageBucket(bucket: string) {
  const current = await storageConfiguration.getValue();
  if (!current) {
    return;
  }
  current.buckets = current.buckets.filter((b) => b !== bucket);
  return storageConfiguration.setValue(current);
}

export async function toggleStorageService(service: StorageService) {
  const current = await storageConfiguration.getValue();
  if (!current) {
    return;
  }
  return storageConfiguration.setValue({ ...current, service });
}

export const storageCredentials = createStorageItem<StorageCredentials | null>({
  key: 'storageCredentials',
  defaultValue: null,
  queryKey: STORAGE_SETTINGS_QUERY_KEY,
});

export async function updateStorageCredentials(
  update: Partial<StorageCredentials>
) {
  const current = await storageCredentials.getValue();
  if (!current) {
    return;
  }
  await storageCredentials.setValue({ ...current, ...update });
}

export type AppInfo = {
  groupsVersion: string;
  groupsHash: string;
  groupsSyncNode: string;
};

export const appInfo = createStorageItem<AppInfo | null>({
  key: 'settings:appInfo',
  defaultValue: null,
});

export const benefitsSheetDismissed = createStorageItem<boolean>({
  key: 'didShowBenefitsSheet',
  defaultValue: false,
  persistAfterLogout: true,
});

export const signupData = createStorageItem<SignupParams>({
  key: 'signupData',
  defaultValue: {
    reservedNodeId: null,
    bootPhase: NodeBootPhase.IDLE,
  },
});

export type TlonbotRevivalStage =
  | 'collecting'
  | 'settingUp'
  | 'group'
  | 'invite';

export type TlonbotRevivalSetup = Pick<
  SignupParams,
  'nickname' | 'notificationToken' | 'notificationLevel'
> & {
  pending: boolean;
  applied?: boolean;
  provisioningStarted?: boolean;
  stage?: TlonbotRevivalStage;
  botName?: string;
  botAvatarUrl?: string | null;
  botAvatarUploadIntent?: Attachment.UploadIntent | null;
  botProvider?: string;
  botModel?: string;
};

export const tlonbotRevivalSetup = createStorageItem<TlonbotRevivalSetup>({
  key: 'tlonbotRevivalSetup',
  defaultValue: {
    pending: false,
  },
});

export type TlonbotRevivalDeferredConfig = {
  profileNickname?: string;
  notificationToken?: string;
  notificationLevel?: ub.NotificationLevel;
  botName?: string;
  botAvatarUrl?: string | null;
  botAvatarUploadIntent?: Attachment.UploadIntent | null;
  botProvider?: string;
  botModel?: string;
};

export const tlonbotRevivalDeferredConfig =
  createStorageItem<TlonbotRevivalDeferredConfig>({
    key: 'tlonbotRevivalDeferredConfig',
    defaultValue: {},
  });

export type AgentGroupOnboardingLock = {
  provision?: PostBlobDataEntryAgentProvision;
  /** The bot accepted the plan; its first entry is running. */
  provisionAcknowledgedAt?: number;
  createdAt: number;
  /** Title observed before onboarding, used to avoid overwriting later edits. */
  initialGroupTitle?: string | null;
  /** Last title generated by onboarding; a replacement plan may update it. */
  generatedGroupTitle?: string;
  /** True only when the initial title was supplied by onboarding/hosting. */
  canRenameGroup?: boolean;
};

/** Agent identity recorded from client-owned furnishing, keyed by group id. */
export const agentGroupAgents = createStorageItem<Record<string, string>>({
  key: 'agentGroupAgents',
  defaultValue: {},
  persistAfterLogout: true,
});

/**
 * Group ids whose first agent-written entry the owner has already opened.
 *
 * Activation should count once per group, not once per note view, and the
 * event has to survive an app restart — hence storage rather than memory.
 */
export const agentEntryFirstOpened = createStorageItem<Record<string, boolean>>(
  {
    key: 'agentEntryFirstOpened',
    defaultValue: {},
    persistAfterLogout: true,
  }
);

/** Orientation markers whose one-time back-navigation hint was displayed. */
export const agentOnboardingBackTooltipShown = createStorageItem<
  Record<string, boolean>
>({
  key: 'agentOnboardingBackTooltipShown',
  defaultValue: {},
  persistAfterLogout: true,
});

/** Agent group onboarding records, keyed by group id. */
export const agentGroupOnboardingLocks = createStorageItem<
  Record<string, AgentGroupOnboardingLock>
>({
  key: 'agentGroupOnboardingLocks',
  defaultValue: {},
});

/** New agent group whose owner-side setup has not yet reached its chat. */
export type PendingAgentGroupCreation = {
  groupId: string;
  defaultChannelId: string;
};
export const pendingAgentGroupCreation = createStorageItem<
  string | PendingAgentGroupCreation | null
>({
  key: 'pendingAgentGroupCreation',
  defaultValue: null,
});

export const didClearPreviousInstall = createStorageItem<boolean>({
  key: 'didClearPreviousInstall',
  defaultValue: false,
  persistAfterLogout: true,
});

export const lastAppVersion = createStorageItem<string | null>({
  key: 'lastAppVersion',
  defaultValue: null,
  persistAfterLogout: true,
});

export const didSignUp = createStorageItem<boolean>({
  key: 'didSignUp',
  defaultValue: false,
  persistAfterLogout: true,
});

export const didInitializeTelemetry = createStorageItem<boolean>({
  key: 'confirmedAnalyticsOptOut',
  defaultValue: false,
});

export const hasClearedLegacyWebTelemetry = createStorageItem<boolean>({
  key: 'hasClearedLegacyWebTelemetry',
  defaultValue: false,
});

export const lastAnonymousAppOpenAt = createStorageItem<number | null>({
  key: 'lastAnonymousAppOpenAt',
  defaultValue: null,
});

export const webAppSplashOpenCount = createStorageItem<number>({
  key: 'webAppSplashOpenCount',
  defaultValue: 0,
});

export const finishingSelfHostedLogin = createStorageItem<boolean>({
  key: 'finishingSelfHostedLogin',
  defaultValue: false,
});

export const groupsUsedForSuggestions = createStorageItem<string[]>({
  key: 'groupsUsedForSuggestions',
  defaultValue: [],
});

export const lastAddedSuggestionsAt = createStorageItem<number>({
  key: 'lastAddedSuggestionsAt',
  defaultValue: 0,
});

export const personalInviteLink = createStorageItem<string | null>({
  key: 'personalInviteLink',
  defaultValue: null,
});

/**
 * The last attempt to verify or create the personal invite link failed, and
 * nothing retries from there. Screens waiting on the link show it unavailable
 * instead of loading forever. Cleared whenever an attempt begins.
 */
export const personalInviteLinkUnavailable = createStorageItem<boolean>({
  key: 'personalInviteLinkUnavailable',
  defaultValue: false,
});

export const hasViewedPersonalInvite = createStorageItem<boolean>({
  key: 'hasViewedPersonalInvite',
  defaultValue: false,
});

export const postDraft = (opts: {
  key: string;
  type: 'caption' | 'link' | 'text' | undefined; // matches GalleryDraftType
}) => {
  return createStorageItem<ub.JSONContent | null>({
    key: `draft-${opts.key}${opts.type ? `-${opts.type}` : ''}`,
    defaultValue: null,
  });
};

export const lastVisitedChannelId = (groupId: string) => {
  return createStorageItem<string | null>({
    key: `lastVisitedChannelId-${groupId}`,
    defaultValue: null,
  });
};

/**
 * The navigator state as of the last time the user moved, so a relaunch can
 * put them back where they were. `state` is the root navigator's serialized
 * state, kept opaque here because this package does not depend on React
 * Navigation; `savedAt` lets the reader refuse a position too old to be what
 * the user still means to return to, and `userId` stops one account's position
 * being served to the next if a force-quit beats the logout that clears this.
 */
export type PersistedNavigationState = {
  savedAt: number;
  userId: string | null;
  state: unknown;
};

/**
 * Deliberately not `persistAfterLogout`: the next account must not land on the
 * previous one's screen.
 */
export const lastNavigationState =
  createStorageItem<PersistedNavigationState | null>({
    key: 'lastNavigationState',
    defaultValue: null,
  });

export const themeSettings = createStorageItem<AppThemeName | null>({
  key: '@user_theme',
  defaultValue: null,
});

export type ChannelSortPreference = 'recency' | 'arranged';

export const channelSortPreference = createStorageItem<ChannelSortPreference>({
  key: 'channelSortPreference',
  defaultValue: 'recency',
});

export type NotesNoteDraft = {
  title: string;
  body: string;
  baseRevision: number;
  stashedAt: number;
};

/** Crash insurance for the notes editor: drafts stashed between autosave
 * cycles, keyed by `${notebookFlag}/${noteId}`. Cleared once saved. */
export const notesNoteDrafts = createStorageItem<
  Record<string, NotesNoteDraft>
>({
  key: 'notesNoteDrafts',
  defaultValue: {},
});

export const invitation = createStorageItem<Lure | null>({
  key: 'lure',
  defaultValue: null,
});

// deferred install attribution (referrer/clipboard/ip match) runs exactly
// once per install; this flag survives relaunches but not reinstalls
export const deferredInviteChecked = createStorageItem<boolean>({
  key: 'deferredInviteChecked',
  defaultValue: false,
  // one shot per INSTALL, not per session: without this, logout re-arms
  // the cascade and the old referrer/clipboard/ip match would attach the
  // original install's invite to the next account
  persistAfterLogout: true,
});

export type ShipInfo = {
  authType: 'self' | 'hosted';
  ship: string | undefined;
  shipUrl: string | undefined;
  authCookie: string | undefined;
  needsSplashSequence?: boolean;
  splashSequenceMode?: OnboardingFlow;
};

export const shipInfo = createStorageItem<ShipInfo | null>({
  key: 'store',
  defaultValue: null,
});

export const featureFlags = createStorageItem<any>({
  key: 'featureFlags',
  defaultValue: null,
});

export const contextLensGatewayUrl = createStorageItem<string | null>({
  key: 'contextLensGatewayUrl',
  defaultValue: null,
});

export const contextLensGatewayToken = createStorageItem<string | null>({
  key: 'contextLensGatewayToken',
  defaultValue: null,
  isSecure: true,
});

export const eulaAgreed = createStorageItem<boolean>({
  key: 'eula',
  defaultValue: false,
});

export const splashDismissed = createStorageItem<boolean>({
  key: 'splash',
  defaultValue: false,
});

export const haveHostedLogin = createStorageItem<boolean>({
  key: 'haveHostedLogin',
  defaultValue: false,
});

export const hostedUserNodeId = createStorageItem<string | null>({
  key: 'hostedUserNodeId',
  defaultValue: null,
});

export const hostedAccountIsInitialized = createStorageItem<boolean>({
  key: 'hostedAccountIsInitialized',
  defaultValue: false,
});

export const hostedNodeIsRunning = createStorageItem<boolean>({
  key: 'hostedNodeIsRunning',
  defaultValue: false,
});

export const hostingAuthExpired = createStorageItem<boolean>({
  key: 'hosting:hostingAuthExpired',
  defaultValue: false,
});

export const hostingLastAuthCheck = createStorageItem<number>({
  key: 'hosting:lastAuthCheck',
  defaultValue: 0,
});

export const hostingAuthToken = createStorageItem<string>({
  key: 'hostingToken',
  defaultValue: '',
  isSecure: true,
});

export const hostingUserId = createStorageItem<string>({
  key: 'hostingUserId',
  defaultValue: '',
  isSecure: true,
});

export const hostingBotEnabled = createStorageItem<boolean>({
  key: 'hostingBotEnabled',
  defaultValue: false,
});

/**
 * The user's %steward trusted bots, as `~ship` strings. Trusting a ship is
 * how an owner claims a bot, whoever runs it; Hosting trusts its bot moon
 * only while that bot is enabled. So this answers whether the user has a bot,
 * and which, without a Hosting session.
 */
export const stewardBots = createStorageItem<string[]>({
  key: 'stewardBots',
  defaultValue: [],
});

/**
 * Whether `stewardBots` holds an answer from the ship, rather than its
 * default: an empty set the ship sent and one it never sent look the same.
 */
export const stewardBotsRead = createStorageItem<boolean>({
  key: 'stewardBotsRead',
  defaultValue: false,
});

/**
 * What the bot's settings card last showed, so the card can draw at once
 * while its live values load. Scoped to the ship it was read for.
 */
export type BotSettingsSummary = {
  ship: string;
  models: string | null;
  connections: string | null;
};

export const botSettingsSummary = createStorageItem<BotSettingsSummary | null>({
  key: 'botSettingsSummary',
  defaultValue: null,
});

/**
 * The names the user's bot's model lists gave the models its chats with the
 * user use or default to, as [provider:model, name], oldest first, so a
 * composer can name its model before the list is read again.
 */
export const botModelNames = createStorageItem<[string, string][]>({
  key: 'botModelNames',
  defaultValue: [],
});

/** Set once the owner has read the warning before their first prompt edit. */
export const botPromptEditWarningSeen = createStorageItem<boolean>({
  key: 'botPromptEditWarningSeen',
  defaultValue: false,
});

export const nodeAccessCode = createStorageItem<string | null>({
  key: 'nodeAccessCode',
  defaultValue: null,
  isSecure: true,
});

export const nodeStoppedWhileLoggedIn = createStorageItem<boolean>({
  key: 'nodeStoppedWhileLoggedIn',
  defaultValue: false,
});

export const headsSyncedAt = createStorageItem<number>({
  key: 'headsSyncedAt',
  defaultValue: 0,
});

export const CHANGES_SYNCED_AT_KEY = 'changesSyncedAt';
export const changesSyncedAt = createStorageItem<number | null>({
  key: CHANGES_SYNCED_AT_KEY,
  defaultValue: null,
});

export const lastActivityAt = createStorageItem<number>({
  key: 'lastActivityAt',
  defaultValue: 0,
});

export const anyalticsDigestUpdatedAt = createStorageItem<number | null>({
  key: 'analyticsDigestUpdatedAt',
  defaultValue: null,
});

export const userHasCompletedFirstSync = createStorageItem<boolean>({
  key: 'userHasCompletedFirstSync',
  defaultValue: false,
});

export const userHasPersonalGroup = createStorageItem<boolean>({
  key: 'userHasPersonalGroup',
  defaultValue: false,
});

export const splashNickname = createStorageItem<string>({
  key: 'splashNickname',
  defaultValue: '',
});

export type OnboardingAvatar = {
  /** One of the four avatar glyphs Profile offers. */
  glyph: string;
  /** Whether it's been saved as your avatar and your Tlonbot's yet. */
  saved: boolean;
};

/**
 * The avatar glyph picked on Profile. Onboarding draws your Tlonbot in it, and
 * saves it as your avatar and the Tlonbot's once your computer is ready.
 */
export const onboardingAvatar = createStorageItem<OnboardingAvatar | null>({
  key: 'onboardingAvatar',
  defaultValue: null,
});

/**
 * Set by Invite friends at the end of the first run: the group whose invite
 * screen opens once the chat has.
 */
export const agentOnboardingInviteRequest = createStorageItem<{
  groupId: string;
} | null>({
  key: 'agentOnboardingInviteRequest',
  defaultValue: null,
});

export type AgentOnboardingLanding = {
  groupId: string;
  channelId: string;
  status?: 'pending' | 'claimed';
};

/** One-shot handoff from the pre-navigation splash into the agent chat. */
export const agentOnboardingLanding =
  createStorageItem<AgentOnboardingLanding | null>({
    key: 'agentOnboardingLandingV2',
    defaultValue: null,
  });

export const wayfindingProgress = createStorageItem<WayfindingProgress>({
  key: 'wayfindingProgress',
  defaultValue: {
    viewedPersonalGroup: false,
    viewedChatChannel: false,
    viewedCollectionChannel: false,
    viewedNotebookChannel: false,
    tappedHomeAdd: true,
    tappedAddNote: true,
    tappedAddCollection: true,
    tappedChatInput: true,
    tappedHomeGroupHint: true,
  },
});

export const lastLanyardSalt = createStorageItem<string | null>({
  key: 'lastLanyardSalt',
  defaultValue: null,
  persistAfterLogout: false,
});

export const lastPhoneContactSetRequest = createStorageItem<string | null>({
  key: 'lastPhoneContactSetRequest',
  defaultValue: null,
  persistAfterLogout: false,
});

export const contactDiscoveryCursor = createStorageItem<{
  salt: string;
  phoneNumbers: string[];
} | null>({
  key: 'contactDiscoveryCursor',
  defaultValue: null,
  persistAfterLogout: false,
});

export const contactDiscoveryRateLimitedAt = createStorageItem<number | null>({
  key: 'contactDiscoveryRateLimitedAt',
  defaultValue: null,
  persistAfterLogout: false,
});

export const debugMessageJson = createStorageItem<boolean>({
  key: 'debugMessageJson',
  defaultValue: false,
  persistAfterLogout: false,
});

export const debugPermittedSchedulerId = createStorageItem<string | null>({
  key: 'debugPermittedSchedulerId',
  defaultValue: null,
  persistAfterLogout: true,
});

export const didSyncInitialPosts = createStorageItem<boolean>({
  key: 'didSyncInitialPosts',
  defaultValue: false,
  persistAfterLogout: false,
});

let saveSnapshotAsBytes = false;
let snapshotRevision = 0;

/**
 * Web's persisted copy of the SQLite database. Stored as binary because
 * serializing a large database to a string blocks the main thread for seconds.
 */
export const sqliteContent = {
  config: { key: 'sqliteContent', persistAfterLogout: false },
  async getValue(): Promise<ArrayBuffer | null> {
    const value = await largeBinaryStorage?.getItem(sqliteContent.config.key);
    // Older clients stored a string of one char per byte ('' when reset); the
    // next save replaces it with binary.
    if (typeof value === 'string') {
      return value.length === 0 ? null : stringToArrayBuffer(value);
    }
    if (value == null) return null;
    return value instanceof ArrayBuffer ? value : value.arrayBuffer();
  },
  async setValue(value: Blob): Promise<void> {
    if (largeBinaryStorage == null) {
      throw new Error('IndexedDB is unavailable');
    }
    const revision = ++snapshotRevision;
    if (!saveSnapshotAsBytes) {
      try {
        await largeBinaryStorage.setItem(sqliteContent.config.key, value);
        return;
      } catch (error) {
        // Ephemeral WebKit stores reject Blob and File writes but accept
        // ArrayBuffers. Avoid copying every snapshot on other browsers.
        if (!(error instanceof DOMException && error.name === 'UnknownError')) {
          throw error;
        }
      }
    }
    const bytes = await value.arrayBuffer();
    // A newer save or logout may have superseded this conversion.
    if (revision !== snapshotRevision) return;
    await largeBinaryStorage.setItem(sqliteContent.config.key, bytes);
    saveSnapshotAsBytes = true;
  },
  async resetValue(): Promise<null> {
    snapshotRevision++;
    saveSnapshotAsBytes = false;
    await largeBinaryStorage?.removeItem(sqliteContent.config.key);
    return null;
  },
};
registerStorageItemForReset(sqliteContent);

/**
 * Contains locale codes (e.g. `en-US`) that we've already prompted the user to
 * download for offline use, so we don't repeatedly nag them about it.
 */
export const alreadyPromptedLocaleDownloads = createStorageItem<Set<string>>({
  key: 'alreadyPromptedLocaleDownloads',
  defaultValue: new Set(),
  serialize: (value) => JSON.stringify(Array.from(value)),
  deserialize: (str) => new Set(JSON.parse(str)),
});

/**
 * How many times the user has reacted with each native emoji glyph, used to
 * surface their most-used emoji in the quick reaction toolbar. Local-only —
 * usage is never synced to the ship.
 */
export type EmojiUsage = Record<string, { count: number; lastUsedAt: number }>;

/** Cap on tracked emoji, so a long tail of one-offs can't grow without bound. */
export const MAX_TRACKED_EMOJIS = 100;

export const emojiUsage = createStorageItem<EmojiUsage>({
  key: 'emojiUsage',
  defaultValue: {},
});

/** Records one use of `emoji`, evicting the least-used glyph if over the cap. */
export function applyEmojiUsage(
  current: EmojiUsage,
  emoji: string,
  usedAt: number
): EmojiUsage {
  const next = {
    ...current,
    [emoji]: {
      count: (current[emoji]?.count ?? 0) + 1,
      lastUsedAt: usedAt,
    },
  };
  if (Object.keys(next).length <= MAX_TRACKED_EMOJIS) {
    return next;
  }
  // Evict from the rest, never the emoji just used. Ranking the new entry
  // against a full set would drop it at count 1 on every press, so a newly
  // favored emoji could never accumulate enough usage to earn a slot.
  const kept = sortEmojisByUsage(next)
    .filter((key) => key !== emoji)
    .slice(0, MAX_TRACKED_EMOJIS - 1);
  return Object.fromEntries([...kept, emoji].map((key) => [key, next[key]]));
}

export async function recordEmojiUsage(emoji: string, usedAt: number) {
  return emojiUsage.setValue((current) =>
    applyEmojiUsage(current, emoji, usedAt)
  );
}

/** Emoji glyphs ordered by use count, ties broken by most recently used. */
export function sortEmojisByUsage(usage: EmojiUsage): string[] {
  return Object.keys(usage).sort((a, b) => {
    const countDiff = usage[b].count - usage[a].count;
    return countDiff !== 0
      ? countDiff
      : usage[b].lastUsedAt - usage[a].lastUsedAt;
  });
}

function stringToArrayBuffer(str: string) {
  const buf = new ArrayBuffer(str.length);
  const bufView = new Uint8Array(buf);
  for (let i = 0, strLen = str.length; i < strLen; i++) {
    bufView[i] = str.charCodeAt(i);
  }
  return buf;
}

export type NagState = {
  lastDismissed: number;
  dismissCount: number;
  eliminated: boolean;
  firstEligibleTime: number;
};

const defaultNagState: NagState = {
  lastDismissed: 0,
  dismissCount: 0,
  eliminated: false,
  firstEligibleTime: 0,
};

// Cache nag storage items to avoid creating new instances on every render
// This prevents race conditions from multiple updateLock instances
const nagStorageItemCache = new Map<
  string,
  ReturnType<typeof createStorageItem<NagState>>
>();

export const createNagStorageItem = (
  key: string,
  persistAfterLogout = true
) => {
  const cached = nagStorageItemCache.get(key);
  if (cached) {
    return cached;
  }

  const storageItem = createStorageItem<NagState>({
    key: `nag:${key}`,
    defaultValue: defaultNagState,
    persistAfterLogout,
  });

  nagStorageItemCache.set(key, storageItem);
  return storageItem;
};

export const recentSearches = createStorageItem<{
  user: string;
  queries: string[];
}>({
  key: 'search:recent',
  defaultValue: { user: '', queries: [] },
});
