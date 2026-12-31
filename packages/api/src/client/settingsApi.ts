import type * as db from '../types/models';
import * as ub from '../urbit';
import { base, pokeRequest, scryRequest, subscribeRequest } from './requests';

const PENDING_MEMBER_DISMISSAL_PREFIX = 'pendingMemberDismissal:';
export function getPendingMemberDismissalKey(groupId: string) {
  return `${PENDING_MEMBER_DISMISSAL_PREFIX}${groupId}`;
}

const DISMISSED_PINNED_POST_BANNER_PREFIX = 'dismissedPinnedPostBanner:';
export function getDismissedPinnedPostBannerKey(postId: string) {
  return `${DISMISSED_PINNED_POST_BANNER_PREFIX}${postId}`;
}

export type BotReplyFeedbackRating = 'up' | 'down';

export type BotReplyFeedbackEntry = {
  feedbackId: string;
  revision: number;
  rating: BotReplyFeedbackRating | null;
  categories: string[];
  submittedAt: number;
};

export type BotReplyFeedbackSetting = BotReplyFeedbackEntry & {
  messageId: string;
};

const BOT_REPLY_FEEDBACK_BUCKET = 'botReplyFeedback';

function parseBotReplyFeedbackValue(
  value: unknown
): BotReplyFeedbackEntry | null {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== 'object') return null;
    const candidate = parsed as Record<string, unknown>;
    if (
      typeof candidate.feedbackId !== 'string' ||
      typeof candidate.revision !== 'number' ||
      !Number.isInteger(candidate.revision) ||
      candidate.revision < 1 ||
      (candidate.rating !== null &&
        candidate.rating !== 'up' &&
        candidate.rating !== 'down') ||
      !Array.isArray(candidate.categories) ||
      !candidate.categories.every((category) => typeof category === 'string') ||
      typeof candidate.submittedAt !== 'number'
    ) {
      return null;
    }
    return {
      feedbackId: candidate.feedbackId,
      revision: candidate.revision,
      rating: candidate.rating,
      categories: candidate.categories,
      submittedAt: candidate.submittedAt,
    };
  } catch {
    return null;
  }
}

export function parseBotReplyFeedback(
  settings: ub.GroupsDeskSettings
): BotReplyFeedbackSetting[] {
  return Object.entries(settings.desk.botReplyFeedback ?? {}).flatMap(
    ([messageId, value]) => {
      const entry = parseBotReplyFeedbackValue(value);
      return entry ? [{ messageId, ...entry }] : [];
    }
  );
}

export async function getBotReplyFeedback(
  messageId: string
): Promise<BotReplyFeedbackEntry | null> {
  const settings = await scryRequest(base.settingsDesk)<ub.GroupsDeskSettings>({
    desk: 'groups',
  });
  return parseBotReplyFeedbackValue(
    settings.desk.botReplyFeedback?.[messageId]
  );
}

export async function setBotReplyFeedback(
  messageId: string,
  entry: BotReplyFeedbackEntry
) {
  return pokeRequest(base.settingsEvent)({
    'put-entry': {
      desk: 'groups',
      'bucket-key': BOT_REPLY_FEEDBACK_BUCKET,
      'entry-key': messageId,
      // The settings wire type supports scalar values, so encode the
      // structured entry as JSON within this dedicated bucket.
      value: JSON.stringify(entry),
    },
  });
}

export function getMessagesFilter(
  value: string | null | undefined
): ub.TalkSidebarFilter {
  if (!value) {
    return 'Direct Messages';
  }

  switch (value) {
    case 'Direct Messages':
    case 'All Messages':
    case 'Group Channels':
      return value;
    default:
      throw new Error(`Invalid messages filter: ${value}`);
  }
}

function getBucket(key: string): string {
  if (key.startsWith(PENDING_MEMBER_DISMISSAL_PREFIX)) {
    return 'groups';
  }
  if (key.startsWith(DISMISSED_PINNED_POST_BANNER_PREFIX)) {
    return 'groups';
  }

  switch (key) {
    case 'messagesFilter':
      return 'talk';
    case 'activitySeenTimestamp':
    case 'completedWayfindingSplash':
    case 'completedWayfindingTutorial':
    case 'disableTlonInfraEnhancement':
    case 'disableBotCommandCompletions':
    case 'enableTelemetry':
    case 'tlonbotConfig':
    case 'webAppSplashDismissed':
    case 'mobileAppPromoDismissed':
    case 'contextLensEnabled':
    case 'tabBarPins':
      return 'groups';
    case 'disableAvatars':
    case 'disableNicknames':
    case 'disableRemoteContent':
    case 'disableAppTileUnreads':
    case 'disableSpellcheck':
    case 'showUnreadCounts':
      return 'calmEngine';
    case 'theme':
    case 'showDeleteMarkers':
      return 'display';
    default:
      console.warn(
        `No explicit bucket defined for setting key: ${key}, defaulting to 'groups'`
      );
      return 'groups';
  }
}

export const setSetting = async (key: string, val: any) => {
  return pokeRequest(base.settingsEvent)({
    'put-entry': {
      desk: 'groups',
      'bucket-key': getBucket(key),
      'entry-key': key,
      value: val,
    },
  });
};

export const getSettings = async (): Promise<{
  settings: db.Settings;
  pendingMemberDismissals: db.PendingMemberDismissals;
  dismissedPinnedPostBannerIds: string[];
  botReplyFeedback: BotReplyFeedbackSetting[];
}> => {
  const results = await scryRequest(base.settingsDesk)<ub.GroupsDeskSettings>({
    desk: 'groups',
  });

  const settings = toClientSettings(results);
  const pendingMemberDismissals = parsePendingMemberDismissals(results);
  const dismissedPinnedPostBannerIds =
    parseDismissedPinnedPostBannerIds(results);
  const botReplyFeedback = parseBotReplyFeedback(results);

  return {
    settings,
    pendingMemberDismissals,
    dismissedPinnedPostBannerIds,
    botReplyFeedback,
  };
};

// Backend value of contextLensEnabled without the client cache in between.
// The local db can't distinguish "never set" from an explicit disable (older
// builds cached a missing backend value as false), so the legacy-flag
// migration reads the source of truth directly.
export const getContextLensEnabledRaw = async (): Promise<
  boolean | undefined
> => {
  const results = await scryRequest(base.settingsDesk)<ub.GroupsDeskSettings>({
    desk: 'groups',
  });
  return results.desk.groups?.contextLensEnabled;
};

type SidebarSortMode = 'alphabetical' | 'arranged' | 'recent';

const toClientSidebarSort = (
  sort: ub.SidebarSortMode | undefined
): SidebarSortMode => {
  switch (sort) {
    case 'A → Z':
      return 'alphabetical';
    case 'Arranged':
      return 'arranged';
    case 'Recent':
      return 'recent';
  }

  return 'arranged';
};

export const toClientSettings = (
  settings: ub.GroupsDeskSettings
): db.Settings => {
  return {
    theme: settings.desk.display?.theme,
    disableAppTileUnreads: settings.desk.calmEngine?.disableAppTileUnreads,
    disableAvatars: settings.desk.calmEngine?.disableAvatars,
    disableRemoteContent: settings.desk.calmEngine?.disableRemoteContent,
    disableSpellcheck: settings.desk.calmEngine?.disableSpellcheck,
    disableNicknames: settings.desk.calmEngine?.disableNicknames,
    orderedGroupPins: settings.desk.groups?.orderedGroupPins,
    sideBarSort: toClientSidebarSort(settings.desk.groups?.sideBarSort),
    groupSideBarSort: settings.desk.groups?.groupSideBarSort,
    showActivityMessage: settings.desk.groups?.showActivityMessage,
    enableTelemetry: settings.desk.groups?.enableTelemetry,
    // DEPRECATED: use enableTelemetry instead, this is kept for settings migration
    logActivity: settings.desk.groups?.logActivity,
    analyticsId: settings.desk.groups?.analyticsId,
    seenWelcomeCard: settings.desk.groups?.seenWelcomeCard,
    newGroupFlags: settings.desk.groups?.newGroupFlags,
    groupsNavState: settings.desk.groups?.groupsNavState,
    messagesNavState: settings.desk.groups?.messagesNavState,
    messagesFilter: settings.desk.talk?.messagesFilter,
    gallerySettings: settings.desk.heaps?.heapSettings,
    notebookSettings: JSON.stringify(settings.desk.diary),
    activitySeenTimestamp: settings.desk.groups?.activitySeenTimestamp,
    completedWayfindingSplash:
      settings.desk.groups?.completedWayfindingSplash ?? false,
    completedWayfindingTutorial:
      settings.desk.groups?.completedWayfindingTutorial ?? false,
    disableTlonInfraEnhancement:
      settings.desk.groups?.disableTlonInfraEnhancement ?? false,
    disableBotCommandCompletions:
      settings.desk.groups?.disableBotCommandCompletions ?? false,
    webAppSplashDismissed: settings.desk.groups?.webAppSplashDismissed ?? false,
    mobileAppPromoDismissed:
      settings.desk.groups?.mobileAppPromoDismissed ?? false,
    // Deliberately not coerced to false: coercion would cache a fabricated
    // explicit disable over "never set". Readers apply their own ?? false
    // default; getContextLensEnabledRaw exists for callers that need the
    // uncached backend value.
    contextLensEnabled: settings.desk.groups?.contextLensEnabled,
    showDeleteMarkers: settings.desk.display?.showDeleteMarkers ?? false,
    tabBarPins: Array.isArray(settings.desk.groups?.tabBarPins)
      ? settings.desk.groups.tabBarPins.filter(
          (pin): pin is string => typeof pin === 'string'
        )
      : [],
  };
};

export const parsePendingMemberDismissals = (
  settings: ub.GroupsDeskSettings
) => {
  const dismissals: db.PendingMemberDismissals = [];

  Object.entries(settings.desk.groups || {})
    .filter(([key]) => key.startsWith(PENDING_MEMBER_DISMISSAL_PREFIX))
    .forEach(([key, value]) => {
      const groupId = key.slice(PENDING_MEMBER_DISMISSAL_PREFIX.length);
      console.log(`Pending member dismissal for group ${groupId}: ${value}`);
      const parsedVal = Number(value);
      if (!isNaN(parsedVal)) {
        dismissals.push({
          groupId,
          dismissedAt: parsedVal,
        });
      }
    });

  return dismissals;
};

export const parseDismissedPinnedPostBannerIds = (
  settings: ub.GroupsDeskSettings
) => {
  const postIds: string[] = [];

  Object.entries(settings.desk.groups || {})
    .filter(([key, value]) => {
      return (
        key.startsWith(DISMISSED_PINNED_POST_BANNER_PREFIX) &&
        value !== null &&
        value !== false
      );
    })
    .forEach(([key]) => {
      const postId = key.slice(DISMISSED_PINNED_POST_BANNER_PREFIX.length);
      if (postId.length > 0) {
        postIds.push(postId);
      }
    });

  return postIds;
};

export interface ChargeUpdateInitial {
  initial: {
    [desk: string]: Charge;
  };
}

export declare type DocketHref = DocketHrefSite | DocketHrefGlob;
export interface DocketHrefGlob {
  glob: {
    base: string;
  };
}
export interface DocketHrefSite {
  site: string;
}
export interface Docket {
  title: string;
  info?: string;
  color: string;
  href: DocketHref;
  website: string;
  license: string;
  version: string;
  image?: string;
}
export interface Charge extends Docket {
  chad: Chad;
}
export declare type Chad =
  | HungChad
  | GlobChad
  | SiteChad
  | InstallChad
  | SuspendChad;
export interface HungChad {
  hung: string;
}
export interface GlobChad {
  glob: null;
}
export interface SiteChad {
  site: null;
}
export interface InstallChad {
  install: null;
}
export interface SuspendChad {
  suspend: null;
}

export interface Pike {
  hash: string;
  sync: {
    desk: string;
    ship: string;
  } | null;
  zest: 'live' | 'dead' | 'held';
}
export interface Pikes {
  [desk: string]: Pike;
}

// Ceiling for the pike scry. Short on purpose: it only carries the hash and
// sync node shown on the App Info screen, and startup can't afford to wait on
// it for the version it does need.
const DIAGNOSTICS_TIMEOUT = 3 * 1000;

export async function getAppInfo({
  timeout,
}: { timeout?: number } = {}): Promise<db.AppInfo> {
  // Parallel rather than sequential: startup gates on this, so the two scries
  // should cost one round trip, not two.
  const [pikes, charges] = await Promise.all([
    // The pike is diagnostics only. Losing it must not throw away the version
    // from the charge, which is the answer the startup gate is waiting for —
    // and it has to give up well inside the gate's own deadline, or a hung
    // pike would hold this Promise.all past it and lose the version anyway.
    scryRequest(base.kilnPikes)<Pikes>(
      {},
      {
        timeout: Math.min(timeout ?? DIAGNOSTICS_TIMEOUT, DIAGNOSTICS_TIMEOUT),
      }
    ).catch(() => null),
    scryRequest(base.charges)<ChargeUpdateInitial>({}, { timeout }).then(
      (update) => update?.initial
    ),
  ]);

  const groupsPike = pikes?.['groups'];
  const groupsCharge = charges?.['groups'] ?? {};

  return {
    groupsVersion: groupsCharge.version ?? 'n/a',
    groupsHash: groupsPike?.hash ?? 'n/a',
    groupsSyncNode: groupsPike?.sync?.ship ?? 'n/a',
  };
}

export type SettingsUpdate =
  | {
      type: 'updateSetting';
      setting: Partial<db.Settings>;
    }
  | {
      type: 'dismissPinnedPostBanner';
      postId: string;
      dismissed: boolean;
    }
  | {
      type: 'botReplyFeedback';
      messageId: string;
      entry: BotReplyFeedbackEntry | null;
    };

export function subscribeToSettings(handler: (update: SettingsUpdate) => void) {
  subscribeRequest(base.settingsDeskUpdates)<ub.SettingsEvent>(
    { desk: 'groups' },
    (update) => {
      if (!('settings-event' in update)) {
        return;
      }
      const event = update['settings-event'];

      if ('put-entry' in event) {
        const update = event['put-entry'];
        const entryKey = update['entry-key'];

        if (update['bucket-key'] === BOT_REPLY_FEEDBACK_BUCKET) {
          handler({
            type: 'botReplyFeedback',
            messageId: entryKey,
            entry: parseBotReplyFeedbackValue(update.value),
          });
          return;
        }

        if (entryKey.startsWith(DISMISSED_PINNED_POST_BANNER_PREFIX)) {
          const postId = entryKey.slice(
            DISMISSED_PINNED_POST_BANNER_PREFIX.length
          );
          if (postId.length === 0) {
            return;
          }
          handler({
            type: 'dismissPinnedPostBanner',
            postId,
            dismissed: update.value !== null && update.value !== false,
          });
          return;
        }

        handler({
          type: 'updateSetting',
          setting: {
            [entryKey]: update.value,
          },
        });
      }

      if ('del-entry' in event) {
        const update = event['del-entry'];
        if (update['bucket-key'] === BOT_REPLY_FEEDBACK_BUCKET) {
          handler({
            type: 'botReplyFeedback',
            messageId: update['entry-key'],
            entry: null,
          });
        }
      }
    }
  );
}
