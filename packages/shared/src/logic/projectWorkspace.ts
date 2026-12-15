import { isMuted } from '@tloncorp/api/client/activity';
import { readWorkspaceLayout } from '@tloncorp/api/client/workspaceConfig';
import type { WorkspaceConfig } from '@tloncorp/api/client/workspaceConfig';

import type * as db from '@tloncorp/api/types/models';

// A workspace opens on one main chat and keeps its other channels in a side
// panel. Which chat that is, and what is pinned to it, lives in the group's
// workspace config. See docs/apps/workspace-config.md.

export const MAX_PROJECT_PINS = 8;

type ProjectGroup = Pick<db.Group, 'blob' | 'channels' | 'navSections'>;

/** The group's channels in the order the workspace lists them. */
export function getChannelsInNavOrder(group: ProjectGroup): db.Channel[] {
  const channels = group.channels ?? [];
  const byId = new Map(channels.map((channel) => [channel.id, channel]));
  const ordered: db.Channel[] = [];
  for (const section of group.navSections ?? []) {
    const entries = [...(section.channels ?? [])].sort(
      (a, b) => (a.channelIndex ?? 0) - (b.channelIndex ?? 0)
    );
    for (const { channelId } of entries) {
      const channel = channelId ? byId.get(channelId) : undefined;
      if (channel) {
        ordered.push(channel);
        byId.delete(channel.id);
      }
    }
  }
  return [...ordered, ...byId.values()];
}

/**
 * The chat a workspace opens on: the one an admin set, or its oldest chat when
 * none is set, that one is gone, or the user can't read it. Null when the
 * group has no chat to open.
 *
 * Oldest, not first in the nav: new channels are listed first, so a chat
 * someone adds would otherwise take over the main chat. The harness picks
 * the same one.
 */
export function getProjectMainChat(
  group: ProjectGroup | null | undefined
): db.Channel | null {
  if (!group) {
    return null;
  }
  const layout = readWorkspaceLayout(group.blob);
  const chats = getChannelsInNavOrder(group).filter(
    (channel) => channel.type === 'chat'
  );
  const named = chats.find((channel) => channel.id === layout.mainChat);
  if (named) {
    return named;
  }
  // A chat with no added time yet is one this client is still making.
  const added = (channel: db.Channel) => channel.addedToGroupAt ?? Infinity;
  return chats.reduce<db.Channel | null>(
    (oldest, chat) => (!oldest || added(chat) < added(oldest) ? chat : oldest),
    null
  );
}

/**
 * The channel opening the group lands on: its main chat, or its first channel
 * when it has no chat. Null when there is nothing to open.
 */
export function getGroupEntryChannel(
  group: ProjectGroup | null | undefined
): db.Channel | null {
  if (!group) {
    return null;
  }
  return getProjectMainChat(group) ?? getChannelsInNavOrder(group)[0] ?? null;
}

/** The channels pinned to a workspace's main chat that the user can open. */
export function getProjectPinnedChannels(
  group: ProjectGroup | null | undefined
): db.Channel[] {
  if (!group) {
    return [];
  }
  const layout = readWorkspaceLayout(group.blob);
  const mainChatId = getProjectMainChat(group)?.id;
  const byId = new Map(
    (group.channels ?? []).map((channel) => [channel.id, channel])
  );
  return layout.pins
    .filter((id) => id !== mainChatId)
    .flatMap((id) => byId.get(id) ?? [])
    .slice(0, MAX_PROJECT_PINS);
}

const NEW_CHANNEL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The channels to fill the main chat's bar with when nothing is pinned: ones
 * added in the last week, newest first, then the rest by how recently anything
 * happened in them. Muted ones are left out. Computed once when the chat
 * opens, so the bar doesn't reshuffle under a reader.
 */
export function getProjectAutoPins(
  group: ProjectGroup | null | undefined,
  now: number
): string[] {
  if (!group) {
    return [];
  }
  const mainChatId = getProjectMainChat(group)?.id;
  const candidates = (group.channels ?? []).filter(
    (channel) =>
      channel.id !== mainChatId &&
      !isMuted(channel.volumeSettings?.level, 'channel')
  );
  const isNew = (channel: db.Channel) =>
    !!channel.addedToGroupAt && now - channel.addedToGroupAt < NEW_CHANNEL_MS;
  const newest = candidates
    .filter(isNew)
    .sort((a, b) => (b.addedToGroupAt ?? 0) - (a.addedToGroupAt ?? 0));
  const active = candidates
    .filter((channel) => !isNew(channel))
    .sort((a, b) => channelRecency(b) - channelRecency(a));
  return [...newest, ...active].map((channel) => channel.id);
}

/**
 * The main chat's bar: an admin's pins as they are now. With nothing pinned,
 * the channels picked when the chat opened that still exist and haven't
 * become the main chat since. At most eight either way; the bar scrolls.
 */
export function getProjectBarChannels(
  group: ProjectGroup | null | undefined,
  autoPinIds: readonly string[]
): db.Channel[] {
  const pinned = getProjectPinnedChannels(group);
  if (pinned.length > 0) {
    return pinned;
  }
  const mainChatId = getProjectMainChat(group)?.id;
  const byId = new Map(
    (group?.channels ?? []).map((channel) => [channel.id, channel])
  );
  return autoPinIds
    .flatMap((id) => {
      const channel = byId.get(id);
      return channel && id !== mainChatId ? [channel] : [];
    })
    .slice(0, MAX_PROJECT_PINS);
}

/**
 * Unreads in channels other than the ones already showing their own:
 * `notify` when any of them notifies, `quiet` when none does.
 */
export function getProjectUnreads(
  group: Pick<db.Group, 'channels'> | null | undefined,
  shownChannelIds: string[]
): 'notify' | 'quiet' | null {
  const unread = (group?.channels ?? []).filter(
    (channel) =>
      !shownChannelIds.includes(channel.id) && (channel.unread?.count ?? 0) > 0
  );
  if (unread.length === 0) {
    return null;
  }
  // As each channel's own dot: blue only where something notifies.
  return unread.some((channel) => channel.unread?.notify) ? 'notify' : 'quiet';
}

export interface ProjectNavSection {
  id: string;
  title: string;
  channels: db.Channel[];
}

/** How recently anything happened in a channel, posts or not. */
function channelRecency(channel: db.Channel) {
  return Math.max(channel.lastPostAt ?? 0, channel.unread?.updatedAt ?? 0);
}

/**
 * A workspace's channels the way its side panel lists them: the main chat on
 * its own, then the rest as the channel list had them, by recency or in the
 * workspace's sections.
 */
export function getProjectNavSections(
  group: ProjectGroup | null | undefined,
  sortBy: 'recency' | 'arranged'
): { mainChat: db.Channel | null; sections: ProjectNavSection[] } {
  if (!group) {
    return { mainChat: null, sections: [] };
  }
  const mainChat = getProjectMainChat(group);
  const others = (group.channels ?? []).filter(
    (channel) => channel.id !== mainChat?.id
  );
  if (others.length === 0) {
    return { mainChat, sections: [] };
  }
  if (sortBy === 'recency') {
    return {
      mainChat,
      sections: [
        {
          // One list in recent order needs no heading.
          id: 'recent',
          title: '',
          channels: [...others].sort(
            (a, b) => channelRecency(b) - channelRecency(a)
          ),
        },
      ],
    };
  }
  const byId = new Map(others.map((channel) => [channel.id, channel]));
  const sections: ProjectNavSection[] = [];
  for (const section of group.navSections ?? []) {
    const channels = [...(section.channels ?? [])]
      .sort((a, b) => (a.channelIndex ?? 0) - (b.channelIndex ?? 0))
      .flatMap(({ channelId }) => {
        const channel = channelId ? byId.get(channelId) : undefined;
        if (!channel) return [];
        byId.delete(channel.id);
        return [channel];
      });
    if (channels.length > 0) {
      sections.push({
        id: section.id,
        title: section.title ?? '',
        channels,
      });
    }
  }
  if (byId.size > 0) {
    sections.push({
      id: 'all',
      title: 'All channels',
      channels: [...byId.values()],
    });
  }
  return { mainChat, sections };
}

function storedPins(config: WorkspaceConfig): string[] {
  return Array.isArray(config.pins)
    ? config.pins.filter((pin): pin is string => typeof pin === 'string')
    : [];
}

export function withMainChat(
  config: WorkspaceConfig,
  mainChat: string
): WorkspaceConfig {
  return { ...config, mainChat };
}

/**
 * Pin a channel to the end of the list. Once the list is full, pins for
 * channels missing from `existingChannelIds` make room. Not before: this
 * client's channel list can lag the ship, and dropping a pin for a channel it
 * hasn't heard of yet would undo someone's pin.
 */
export function withProjectPin(
  config: WorkspaceConfig,
  channelId: string,
  existingChannelIds?: ReadonlySet<string>
): WorkspaceConfig {
  let pins = storedPins(config).filter((id) => id !== channelId);
  if (pins.length >= MAX_PROJECT_PINS && existingChannelIds) {
    pins = pins.filter((id) => existingChannelIds.has(id));
  }
  if (pins.length >= MAX_PROJECT_PINS) {
    throw new ProjectPinLimitError();
  }
  return { ...config, pins: [...pins, channelId] };
}

export function withoutProjectPin(
  config: WorkspaceConfig,
  channelId: string
): WorkspaceConfig {
  return {
    ...config,
    pins: storedPins(config).filter((id) => id !== channelId),
  };
}

export function withProjectPinFirst(
  config: WorkspaceConfig,
  channelId: string
): WorkspaceConfig {
  const pins = storedPins(config);
  return pins.includes(channelId)
    ? { ...config, pins: [channelId, ...pins.filter((id) => id !== channelId)] }
    : config;
}

/**
 * Pins these channels after the ones already pinned, up to the limit. Pins
 * this client can't see, such as channels the admin hasn't joined, stay first.
 */
export function withProjectPins(
  config: WorkspaceConfig,
  channelIds: readonly string[]
): WorkspaceConfig {
  return {
    ...config,
    pins: [...new Set([...storedPins(config), ...channelIds])].slice(
      0,
      MAX_PROJECT_PINS
    ),
  };
}

export class ProjectPinLimitError extends Error {
  constructor() {
    super(`A project can pin up to ${MAX_PROJECT_PINS} channels.`);
    this.name = 'ProjectPinLimitError';
  }
}
