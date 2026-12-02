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
 * whatever is pinned. Workspaces and its Activity bell show this.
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
  const isGroup = !!id && logic.isGroupTabBarPin(id);
  const { data: channel } = store.useChannel({
    id: id && !isGroup ? id : undefined,
  });
  const groupId = isGroup ? id : (channel?.groupId ?? undefined);
  const { data: group } = store.useGroup({ id: groupId });
  return useMemo(() => {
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
}

/**
 * Adds a group or channel to the tab bar, or takes it off. When the bar is
 * full it asks which tab to replace. Null where there is no tab bar to pin to.
 */
export function useTabBarPinToggle(
  id: string | undefined,
  { title }: { title: string }
): { title: string; action: () => void } | null {
  const { data: pins } = store.useTabBarPins();
  const botDm = useBotDmTab();
  const slots = logic.getTabBarPinSlots(botDm.enabled);
  const shown = useMemo(() => (pins ?? []).slice(0, slots), [pins, slots]);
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
      await save(logic.withTabBarPin(shown, id, slots));
    } catch (error) {
      if (!(error instanceof logic.TabBarFullError)) {
        throw error;
      }
      const titles = await Promise.all(shown.map(getPinTitle));
      Alert.alert(
        'The tab bar is full',
        `Choose a tab for ${title} to replace.`,
        [
          ...shown.map((pin, index) => ({
            text: titles[index],
            onPress: () => {
              void save(logic.withTabBarPin(shown, id, slots, pin));
            },
          })),
          { text: 'Cancel', style: 'cancel' as const },
        ]
      );
    }
  }, [id, save, shown, slots, title]);

  return useMemo(() => {
    if (!id || Platform.OS === 'web') {
      return null;
    }
    return isPinned
      ? {
          title: 'Remove from tab bar',
          action: () => void save(logic.withoutTabBarPin(shown, id)),
        }
      : { title: 'Add to tab bar', action: () => void add() };
  }, [add, id, isPinned, save, shown]);
}

async function getPinTitle(id: string) {
  if (logic.isGroupTabBarPin(id)) {
    const group = await store.fetchGroup(id).catch(() => null);
    return group?.title || 'Untitled workspace';
  }
  const channel = await db.getChannel({ id }).catch(() => null);
  return channel?.title || 'Channel';
}
