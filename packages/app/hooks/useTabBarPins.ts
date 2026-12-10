import * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import * as store from '@tloncorp/shared/store';
import { useCallback, useMemo } from 'react';
import { Alert, Platform } from 'react-native';

import { useBotDmTab } from './useBotDmTab';

/** The ids pinned to the tab bar that have a tab, in order. */
export function useShownTabBarPins(): string[] {
  const { data: pins } = store.useTabBarPins();
  const botDm = useBotDmTab();
  return useMemo(
    () => (pins ?? []).slice(0, logic.getTabBarPinSlots(botDm.enabled)),
    [botDm.enabled, pins]
  );
}

/**
 * Unseen activity outside the tabs that badge themselves: the bot's DM and
 * whatever is pinned. The Activity tab shows this.
 */
export function useUnseenActivityCount() {
  const botDm = useBotDmTab();
  const pins = useShownTabBarPins();
  return store.useUnreadUnseenActivityCount({
    excludeChannelId: botDm.enabled ? botDm.channelId : undefined,
    excludeIds: Platform.OS === 'web' ? undefined : pins,
  });
}

export interface TabBarPinTarget {
  id: string;
  isGroup: boolean;
  /** The group pinned, or the pinned channel's group. */
  group: db.Group | null;
  /** The pinned channel. Absent for a group. */
  channel: db.Channel | null;
  /** What the tab opens: the channel, or the group's main chat. */
  openChannelId: string | null;
}

/** What a pin opens and shows, or null while it loads or once it's gone. */
export function useTabBarPinTarget(
  id: string | undefined
): TabBarPinTarget | null {
  return useTabBarPinState(id).target;
}

/**
 * A pin's target, and whether it is gone: deleted, left, or never synced to
 * this device. Gone is only said once the lookup has finished.
 */
export function useTabBarPinState(id: string | undefined): {
  target: TabBarPinTarget | null;
  isGone: boolean;
} {
  const isGroup = !!id && logic.isGroupTabBarPin(id);
  const channelQuery = store.useChannel({
    id: id && !isGroup ? id : undefined,
  });
  const channel = channelQuery.data;
  const groupId = isGroup ? id : (channel?.groupId ?? undefined);
  const groupQuery = store.useGroup({ id: groupId });
  const group = groupQuery.data;
  const lookup = isGroup ? groupQuery : channelQuery;
  const isGone = !!id && (lookup.isFetched || lookup.isError) && !lookup.data;
  const target = useMemo(() => {
    if (!id) {
      return null;
    }
    if (isGroup) {
      return group
        ? {
            id,
            isGroup,
            group,
            channel: null,
            openChannelId: logic.getGroupEntryChannel(group)?.id ?? null,
          }
        : null;
    }
    return channel
      ? {
          id,
          isGroup,
          group: group ?? null,
          channel,
          openChannelId: channel.id,
        }
      : null;
  }, [channel, group, id, isGroup]);
  return { target, isGone };
}

/**
 * Adds a group or channel to the tab bar, or takes it off. When the bar is
 * full it asks which tab to replace. Null where there is no tab bar to pin to.
 */
export function useTabBarPinToggle(
  id: string | undefined,
  { title }: { title: string }
): { title: string; action: () => void } | null {
  const { data } = store.useTabBarPins();
  const botDm = useBotDmTab();
  const slots = logic.getTabBarPinSlots(botDm.enabled);
  // Changes go to the whole saved list, so pins past the shown slots survive.
  const pins = useMemo(() => data ?? [], [data]);
  const shown = useMemo(() => pins.slice(0, slots), [pins, slots]);
  const isPinned = !!id && shown.includes(id);

  const save = useCallback(async (next: string[]) => {
    const saved = await store.setTabBarPins(next);
    if (!saved) {
      Alert.alert('Could not change the tab bar', 'Please try again.');
    }
  }, []);

  const add = useCallback(async () => {
    if (!id) {
      return;
    }
    try {
      await save(logic.withTabBarPin(pins, id, slots));
    } catch (error) {
      if (!(error instanceof logic.TabBarFullError)) {
        throw error;
      }
      const titles = await Promise.all(shown.map(getPinTitle));
      const replaceButtons = shown.map((pin, index) => ({
        text: titles[index],
        onPress: () => {
          void save(logic.withTabBarPin(pins, id, slots, pin));
        },
      }));
      // Android shows at most three buttons, so with three pins Cancel would
      // be dropped; Back or a tap outside cancels there instead.
      const cancel =
        Platform.OS === 'android' && replaceButtons.length >= 3
          ? []
          : [{ text: 'Cancel', style: 'cancel' as const }];
      Alert.alert(
        'The tab bar is full',
        `Choose a tab for ${title} to replace.`,
        [...replaceButtons, ...cancel],
        { cancelable: true }
      );
    }
  }, [id, pins, save, shown, slots, title]);

  return useMemo(() => {
    if (!id || Platform.OS === 'web') {
      return null;
    }
    return isPinned
      ? {
          title: 'Remove from tab bar',
          action: () => void save(logic.withoutTabBarPin(pins, id)),
        }
      : { title: 'Add to tab bar', action: () => void add() };
  }, [add, id, isPinned, pins, save]);
}

async function getPinTitle(id: string) {
  if (logic.isGroupTabBarPin(id)) {
    const group = await store.fetchGroup(id).catch(() => null);
    return group?.title || 'Untitled workspace';
  }
  const channel = await db.getChannel({ id }).catch(() => null);
  return channel?.title || 'Channel';
}
