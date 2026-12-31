import * as api from '@tloncorp/api';
import type { AppTheme } from '@tloncorp/api';
import type { TalkSidebarFilter } from '@tloncorp/api/urbit';

import * as db from '../db';
import { createDevLogger } from '../debug';
import { AnalyticsEvent, AnalyticsSeverity } from '../domain';
import * as logic from '../logic';
import { withRetry } from '../logic';

const logger = createDevLogger('SettingsActions', false);

export async function changeMessageFilter(filter: TalkSidebarFilter) {
  const existing = await db.getSettings();
  const oldFilter = existing?.messagesFilter;
  try {
    // optimistic update
    await db.insertSettings({ messagesFilter: filter });
    await api.setSetting('messagesFilter', filter);
    return true;
  } catch (e) {
    console.error('Failed to change message filter', e);
    // ?? null so the rollback clears the optimistic write even when no
    // settings row existed yet (insertSettings skips undefined fields).
    await db.insertSettings({ messagesFilter: oldFilter ?? null });
    return false;
  }
}

export async function updateCalmSetting(
  calmKey: 'disableNicknames' | 'disableAvatars',
  value: boolean
) {
  const existing = await db.getSettings();
  const oldValue = existing?.[calmKey];

  try {
    // optimistic update
    await db.insertSettings({ [calmKey]: value });

    await api.setSetting(calmKey, value);
    logger.trackEvent(AnalyticsEvent.ActionCalmSettingsUpdate, {
      calmKey,
      value,
    });
  } catch (error) {
    logger.trackEvent(AnalyticsEvent.ErrorCalmSettingsUpdate, {
      error,
      calmKey,
      value,
      severity: AnalyticsSeverity.Medium,
    });
    // rollback optimistic update
    await db.insertSettings({ [calmKey]: oldValue ?? null });
    throw new Error('Failed to update calm setting');
  }
}

export async function completeWayfindingSplash({
  showBotMentionHint = true,
}: { showBotMentionHint?: boolean } = {}) {
  await db.wayfindingProgress.setValue((prev) => ({
    ...prev,
    viewedPersonalGroup: false,
    viewedChatChannel: false,
    viewedCollectionChannel: false,
    viewedNotebookChannel: false,
    tappedHomeAdd: false,
    tappedAddNote: false,
    tappedAddCollection: false,
    tappedChatInput: false,
    tappedHomeGroupHint: !showBotMentionHint,
  }));

  // optimistic update
  await db.insertSettings({ completedWayfindingSplash: true });
  try {
    await withRetry(() => api.setSetting('completedWayfindingSplash', true));
  } catch (e) {
    logger.trackEvent(AnalyticsEvent.WayfindingDebug, {
      context: 'failed to mark remote setting completed',
      settingName: 'completedWayfindingSplash',
      severity: AnalyticsSeverity.High,
    });

    // don't rollback the optimistic update, we want to avoid showing
    // the splash sequence again
  }
}

export async function completeRevivalSplash() {
  // Revived users should get the home add and Tlonbot chat tooltips, not the
  // full first-run coach mark sequence.
  await db.wayfindingProgress.setValue((prev) => ({
    ...prev,
    tappedHomeAdd: false,
    tappedHomeGroupHint: false,
  }));

  // Marking the splash complete keeps other clients from showing the modal again.
  await db.insertSettings({ completedWayfindingSplash: true });
  try {
    await withRetry(() => api.setSetting('completedWayfindingSplash', true));
  } catch (e) {
    logger.trackEvent(AnalyticsEvent.WayfindingDebug, {
      context: 'failed to mark remote setting completed',
      settingName: 'completedWayfindingSplash',
      severity: AnalyticsSeverity.High,
    });
  }
}

export async function dismissWebAppSplash() {
  // optimistic update
  await db.insertSettings({ webAppSplashDismissed: true });
  try {
    await withRetry(() => api.setSetting('webAppSplashDismissed', true));
  } catch (e) {
    // don't rollback the optimistic update; we want to avoid re-nagging the
    // user if the remote write fails
  }
}

export async function dismissMobileAppPromo() {
  // optimistic update
  await db.insertSettings({ mobileAppPromoDismissed: true });
  try {
    await withRetry(() => api.setSetting('mobileAppPromoDismissed', true));
  } catch (e) {
    // don't rollback the optimistic update; we want to avoid re-nagging the
    // user if the remote write fails
  }
}

export async function completeWayfindingTutorial() {
  // optimistic update
  await db.insertSettings({ completedWayfindingTutorial: true });
  try {
    await withRetry(() => api.setSetting('completedWayfindingTutorial', true));
  } catch (e) {
    logger.trackEvent(AnalyticsEvent.WayfindingDebug, {
      context: 'failed to mark remote setting completed',
      settingName: 'completedWayfindingTutorial',
      severity: AnalyticsSeverity.High,
    });

    // don't rollback the optimistic update, we want to avoid showing
    // the splash sequence again
  }
}

export async function markPotentialWayfindingChannelVisit(channelId: string) {
  if (logic.isPersonalChatChannel(channelId)) {
    await db.wayfindingProgress.setValue((prev) => ({
      ...prev,
      viewedChatChannel: true,
      viewedPersonalGroup: true,
    }));
  } else if (logic.isPersonalCollectionChannel(channelId)) {
    await db.wayfindingProgress.setValue((prev) => ({
      ...prev,
      viewedCollectionChannel: true,
      viewedPersonalGroup: true,
    }));
  } else if (logic.isPersonalNotebookChannel(channelId)) {
    await db.wayfindingProgress.setValue((prev) => ({
      ...prev,
      viewedNotebookChannel: true,
      viewedPersonalGroup: true,
    }));
  }

  const updatedProgress = await db.wayfindingProgress.getValue();
  const visitedAllChannels =
    updatedProgress.viewedChatChannel &&
    updatedProgress.viewedCollectionChannel &&
    updatedProgress.viewedNotebookChannel;

  if (!visitedAllChannels) return;

  const settings = await db.getSettings();
  if (!settings?.completedWayfindingTutorial) {
    await completeWayfindingTutorial();
  }
}

export async function updateTheme(theme: AppTheme) {
  const existing = await db.getSettings();
  const oldTheme = existing?.theme;

  try {
    await db.insertSettings({ theme });
    await api.setSetting('theme', theme);
    logger.trackEvent(AnalyticsEvent.ActionThemeUpdate, { theme });
  } catch (error) {
    logger.trackError(AnalyticsEvent.ErrorThemeUpdate, {
      error,
      theme,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ theme: oldTheme ?? null });
    throw new Error('Failed to update theme setting');
  }
}

export async function updateDisableTlonInfraEnhancement(disabled: boolean) {
  const existing = await db.getSettings();
  const oldValue = existing?.disableTlonInfraEnhancement;

  try {
    // optimistic update
    await db.insertSettings({ disableTlonInfraEnhancement: disabled });
    await api.setSetting('disableTlonInfraEnhancement', disabled);
  } catch (e) {
    logger.trackError('Error updating disable tlon infra setting', {
      error: e,
      disabled,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ disableTlonInfraEnhancement: oldValue ?? null });
    throw e;
  }
}

export async function updateDisableBotCommandCompletions(disabled: boolean) {
  const existing = await db.getSettings();
  const oldValue = existing?.disableBotCommandCompletions;
  if ((oldValue ?? false) === disabled) {
    return;
  }

  try {
    // optimistic update
    await db.insertSettings({ disableBotCommandCompletions: disabled });
    await api.setSetting('disableBotCommandCompletions', disabled);
  } catch (e) {
    logger.trackError('Error updating bot command completions setting', {
      error: e,
      disabled,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ disableBotCommandCompletions: oldValue ?? null });
    throw e;
  }
}

export async function updateEnableTelemetry(value: boolean) {
  const existing = await db.getSettings();
  const oldValue = existing?.enableTelemetry;

  try {
    // optimistic update
    await db.insertSettings({ enableTelemetry: value });
    await api.setSetting('enableTelemetry', value);
    return true;
  } catch (e) {
    logger.trackError('Error updating telemetry setting', {
      error: e,
      value,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ enableTelemetry: oldValue ?? null });
    return false;
  }
}

// Legacy setting retained for compatibility with older clients. Current
// clients no longer use it as an availability gate.
export async function updateContextLensEnabled(value: boolean) {
  const existing = await db.getSettings();
  const oldValue = existing?.contextLensEnabled;

  try {
    // optimistic update
    await db.insertSettings({ contextLensEnabled: value });
    await api.setSetting('contextLensEnabled', value);
    return true;
  } catch (e) {
    logger.trackError('Error updating context lens enabled setting', {
      error: e,
      value,
      severity: AnalyticsSeverity.Medium,
    });
    // ?? null so the rollback restores "never set" even when no settings row
    // existed yet (insertSettings skips undefined fields).
    await db.insertSettings({ contextLensEnabled: oldValue ?? null });
    return false;
  }
}

/** Set what is pinned to the phone's tab bar; false if it couldn't be saved. */
export async function setTabBarPins(pins: string[]) {
  const existing = await db.getSettings();
  const oldValue = existing?.tabBarPins ?? null;

  try {
    await db.insertSettings({ tabBarPins: pins });
    await api.setSetting('tabBarPins', pins);
    return true;
  } catch (e) {
    logger.trackError('Error updating tab bar pins', {
      error: e,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ tabBarPins: oldValue });
    return false;
  }
}

export async function updateShowDeleteMarkers(value: boolean) {
  const existing = await db.getSettings();
  const oldValue = existing?.showDeleteMarkers;

  try {
    await db.insertSettings({ showDeleteMarkers: value });
    await api.setSetting('showDeleteMarkers', value);
    return true;
  } catch (e) {
    logger.trackError('Error updating show delete markers setting', {
      error: e,
      value,
      severity: AnalyticsSeverity.Medium,
    });
    await db.insertSettings({ showDeleteMarkers: oldValue ?? null });
    return false;
  }
}

// One-time migration for the context lens toggle, which moved from the
// client-local feature-flag store (`storage.featureFlags.contextLens`) to the
// synced %settings store (`contextLensEnabled`). Adopt a user's old local
// value once, then drop the stale key so this never runs again. Must run after
// syncSettings so getSettings() reflects the authoritative synced value.
export async function migrateLegacyContextLensFlag() {
  let flags: Record<string, unknown> | null = null;
  try {
    flags = await db.storage.featureFlags.getValue();
  } catch (e) {
    return;
  }
  if (!flags || typeof flags !== 'object' || !('contextLens' in flags)) {
    return;
  }

  // Only adopt the legacy value when the synced setting has never been set, so
  // we don't resurrect a toggle the user later disabled on another device.
  // Check the backend directly: the local cache can't distinguish "never set"
  // from an explicit disable, since older builds cached a missing backend
  // value as false.
  if (flags.contextLens === true) {
    let raw: boolean | undefined;
    try {
      raw = await api.getContextLensEnabledRaw();
    } catch (e) {
      // Can't tell whether the setting was ever synced; keep the legacy key
      // so the next startup retries.
      return;
    }
    if (raw == null) {
      const migrated = await updateContextLensEnabled(true);
      if (!migrated) {
        // Keep the legacy key so the next startup can retry the migration.
        return;
      }
    }
  }

  const rest = { ...flags };
  delete rest.contextLens;
  await db.storage.featureFlags.setValue(rest);
}

export async function updatePendingMemberDismissal(
  dismissal: db.PendingMemberDismissal
) {
  const [existing] = await db.getGroupPreviews([dismissal.groupId]);

  // optimistic update
  await db.updateGroup({
    id: dismissal.groupId,
    pendingMembersDismissedAt: dismissal.dismissedAt,
  });

  try {
    const settingsKey = api.getPendingMemberDismissalKey(dismissal.groupId);
    await api.setSetting(settingsKey, dismissal.dismissedAt);
  } catch (e) {
    logger.trackError('failed to set pending member dismissal', e);

    // rollback optimistic update
    if (existing) {
      await db.updateGroup({
        id: dismissal.groupId,
        pendingMembersDismissedAt: existing.pendingMembersDismissedAt,
      });
    }
  }
}

export async function dismissPinnedPostBanner(postId: string) {
  const existingDismissedIds = await db.dismissedPinnedPostBannerIds.getValue();
  if (existingDismissedIds.includes(postId)) {
    return;
  }

  // optimistic local update
  await db.dismissedPinnedPostBannerIds.setValue([
    ...existingDismissedIds,
    postId,
  ]);

  try {
    const settingKey = api.getDismissedPinnedPostBannerKey(postId);
    await api.setSetting(settingKey, Date.now());
  } catch (e) {
    logger.trackError('failed to dismiss pinned post banner', {
      postId,
      errorMessage: e instanceof Error ? e.message : String(e),
    });
    // rollback optimistic update
    await db.dismissedPinnedPostBannerIds.setValue(existingDismissedIds);
  }
}
