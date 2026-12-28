import { isDmChannelId, isGroupDmChannelId } from '@tloncorp/api/client';
import {
  configurationFromChannel,
  formatBucketContents,
  formatNotesChannelSubtitle,
  notesNotebookFlagFromChannelId,
} from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import * as logic from '@tloncorp/shared/logic';
import {
  useBucketCounts,
  useMemberRoles,
  useNotesCountsByNotebook,
  useWarmNotesNotebookSnapshot,
} from '@tloncorp/shared/store';
import type { IconType } from '@tloncorp/ui';
import { useMemo } from 'react';

import { useCalm } from '../contexts/appDataContext';
import { formatUserId } from './user';

/**
 * Get the display name for a channel member.
 * Uses the same logic as ContactNameV2 for consistency.
 * @param member - The chat member
 * @param disableNicknames - Whether nicknames are disabled (from Calm mode)
 * @returns The display name (nickname if available and not disabled, otherwise formatted userId)
 */
export function getChannelMemberName(
  member: db.ChatMember,
  disableNicknames: boolean
): string {
  const hasNickname = member.contact?.nickname && !disableNicknames;
  if (hasNickname) {
    return member.contact!.nickname!;
  }
  return formatUserId(member.contactId)?.display ?? member.contactId;
}

/**
 * Hook to get the display name for a channel member.
 * Respects the current Calm mode settings.
 */
export function useChannelMemberName(member: db.ChatMember): string {
  const { disableNicknames } = useCalm();
  return useMemo(
    () => getChannelMemberName(member, disableNicknames),
    [member, disableNicknames]
  );
}

export function getChannelTitle({
  usesMemberListAsFallbackTitle,
  channelTitle,
  members,
  disableNicknames,
}: {
  usesMemberListAsFallbackTitle: boolean;
  channelTitle?: string | null;
  members?: db.ChatMember[] | null;
  disableNicknames: boolean;
}) {
  if (usesMemberListAsFallbackTitle) {
    // NB: This has the potential to use a DM's given title if it has one.
    // (There should be no path to titling a 1:1 DM in-app.)
    return channelTitle
      ? channelTitle
      : (members
          ?.map((member) => getChannelMemberName(member, disableNicknames))
          .join(', ') ?? 'No title');
  } else {
    return channelTitle ?? 'Untitled channel';
  }
}

export function useChatTitle(
  channel?: db.Channel | null,
  group?: db.Group | null
) {
  const { disableNicknames } = useCalm();

  if (group && (!channel || group?.channels?.length === 1)) {
    return getGroupTitle(group, disableNicknames);
  } else if (channel) {
    return getChannelTitle({
      ...configurationFromChannel(channel),
      channelTitle: channel.title,
      members: channel.members,
      disableNicknames,
    });
  }

  return null;
}

export function useChatDescription(
  channel?: db.Channel | null,
  group?: db.Group | null
) {
  if (group && (!channel || group?.channels?.length === 1)) {
    return group.description;
  } else if (channel) {
    return channel.description;
  }

  return null;
}

/**
 * Whether a channel's notification volume means anything.
 *
 * Volume settings route through %activity, and a Bucket has no activity or
 * unread protocol for them to act on — offering the setting presents a
 * control that cannot do anything.
 */
// Notes and Buckets are channels in the group's registry but carry no posts:
// their renderers are deliberately empty and their content lives in their own
// agent. Anything that forwards, shares, or attaches to a post needs to know
// that, and enumerating the two types at each call site is how they keep
// getting missed.
export function channelHasPosts(channel?: db.Channel | null): boolean {
  return !!channel && channel.type !== 'notes' && channel.type !== 'buckets';
}

export function channelSupportsNotifications(
  channel?: db.Channel | null
): boolean {
  return channel?.type !== 'buckets';
}

export function getChannelActionCapabilities(
  channel?: db.Channel | null,
  group?: db.Group | null
): {
  canDelete: boolean;
  canLeave: boolean;
  deleteDescription: string;
} {
  // A workspace opens on its main chat, so nobody leaves or deletes it.
  const isMainChat =
    !!channel && logic.getProjectMainChat(group)?.id === channel.id;
  return {
    canDelete: !!channel && channel.type !== 'buckets' && !isMainChat,
    canLeave: !!channel && channel.type !== 'buckets' && !isMainChat,
    deleteDescription:
      channel?.type === 'notes'
        ? 'This action cannot be undone. The notebook and its notes will be permanently deleted.'
        : channel?.type === 'buckets'
          ? 'Bucket deletion will be available once stored objects can be removed atomically.'
          : 'This action cannot be undone. All messages in this channel will be permanently deleted.',
  };
}

export function useChannelTitle(channel: db.Channel | null) {
  const { disableNicknames } = useCalm();
  return useMemo(() => {
    if (channel === null) {
      return null;
    }
    return getChannelTitle({
      ...configurationFromChannel(channel),
      channelTitle: channel.title,
      members: channel.members,
      disableNicknames,
    });
  }, [channel, disableNicknames]);
}

// Notebooks have no posts, so a notes channel's row has nothing to show
// under its title — summarize what's in the notebook instead. Counts come
// from the locally cached notebook snapshot (null until the notebook has
// synced at least once), and displaying them keeps that snapshot from
// aging out, since folder changes reach us through no subscription.
//
// Only call this from something mounted for notes channels the user has
// joined: it subscribes to the shared counts query, and %notes answers
// reads only for notebooks in its local `books` map — an unjoined flag 404s
// on every attempt. Joining flips `currentUserIsMember`, which re-enables
// the warm and fills the subtitle in without waiting for the interval.
export function useNotesChannelSubtitle(
  channel: db.Channel | null
): string | null {
  const notebookFlag =
    channel?.type === 'notes' && channel.currentUserIsMember !== false
      ? notesNotebookFlagFromChannelId(channel.id)
      : null;
  const { data: countsByNotebook } = useNotesCountsByNotebook(!!notebookFlag);
  const counts = notebookFlag ? countsByNotebook?.[notebookFlag] : null;

  useWarmNotesNotebookSnapshot({ notebookFlag });

  return useMemo(
    () => (counts ? formatNotesChannelSubtitle(counts) : null),
    [counts]
  );
}

// A Bucket has no posts either, so its rows and header summarize the files
// in it the same way. Null for anything that isn't a Bucket, and for one
// whose manifest hasn't arrived -- which includes every Bucket this ship
// can't open, since only the %buckets subscription writes one.
export function useBucketsChannelSubtitle(
  channel: db.Channel | null
): string | null {
  const { data: counts } = useBucketCounts({
    channelId: channel?.type === 'buckets' ? channel.id : null,
  });
  return useMemo(
    () => (counts ? formatBucketContents(counts) : null),
    [counts]
  );
}

export function getGroupTitle(
  group: db.Group,
  disableNicknames: boolean
): string {
  const nonMember = group.currentUserIsMember === false;
  const havePermission = group.haveInvite || group.joinStatus === 'joining';

  if (group?.privacy === 'secret' && nonMember && !havePermission) {
    return 'Secret Workspace';
  }

  if (group?.title && group?.title !== '') {
    return group.title;
  } else if ((group?.members?.length ?? 0) > 1) {
    return (
      group.members
        ?.map((member) => getChannelMemberName(member, disableNicknames))
        .sort((a, b) => (a && b ? a.localeCompare(b) : 0))
        .join(', ') ?? 'No title'
    );
  } else if (nonMember) {
    if (group?.members?.length === 1) {
      return `New workspace by ${getChannelMemberName(group?.members[0], disableNicknames)}`;
    } else {
      return 'New workspace';
    }
  } else {
    return 'Untitled workspace';
  }
}

export function useGroupTitle(
  group?: db.Group | null,
  hostContact?: db.Contact | null
) {
  const modelWithHost = useMemo(() => {
    if (!group) {
      return null;
    }
    if (
      hostContact &&
      group.haveInvite === true &&
      group.currentUserIsMember === false
    ) {
      return {
        ...group,
        members: [
          {
            contact: hostContact,
            contactId: hostContact.id,
            membershipType: 'group',
          } as const,
        ],
      };
    }
    return group;
  }, [hostContact, group]);

  const { disableNicknames } = useCalm();
  if (!group || !modelWithHost) {
    return null;
  }
  return getGroupTitle(modelWithHost, disableNicknames);
}

export function isDmChannel(channel: db.Channel): boolean {
  return channel.type !== 'dm' && channel.type !== 'groupDm';
}

export function isGroupChannel(channel: db.Channel): boolean {
  return !isDmChannel(channel);
}

export function useIsAdmin(chatId: string, userId: string): boolean {
  const memberRoles = useMemberRoles(chatId, userId);
  const isAdmin = useMemo(() => memberRoles.includes('admin'), [memberRoles]);
  return isAdmin;
}

export function useCanWrite(
  channel: db.Channel | null | undefined,
  userId: string
): boolean {
  const writers = useMemo(
    () => channel?.writerRoles?.map((role) => role.roleId) ?? [],
    [channel?.writerRoles]
  );
  const memberRoles = useMemberRoles(channel?.groupId ?? '', userId);
  const canWrite = useMemo(() => {
    if (!channel) {
      return false;
    }
    return (
      writers.length === 0 || memberRoles.some((role) => writers.includes(role))
    );
  }, [channel, writers, memberRoles]);
  return canWrite;
}

// A cached channel and its posts can outlive read access. The joined
// channels from useGroup already account for the host and admin roles.
export function hasGroupChannelAccess(
  group: db.Group | null | undefined,
  channelId: string
): boolean {
  return (
    !!group?.currentUserIsMember &&
    !!group.channels?.some((channel) => channel.id === channelId)
  );
}

export function useCanRead(channel: db.Channel, userId: string): boolean {
  const readers = useMemo(
    () => channel.readerRoles?.map((role) => role.roleId) ?? [],
    [channel.readerRoles]
  );
  const memberRoles = useMemberRoles(channel.groupId ?? '', userId);
  const canRead = useMemo(
    () =>
      readers.length === 0 ||
      memberRoles.some((role) => readers.includes(role)),
    [readers, memberRoles]
  );
  return canRead;
}

export function getChannelTypeIcon(type: db.Channel['type']): IconType {
  switch (type) {
    case 'dm':
      return 'Face';
    case 'groupDm':
      return 'Face';
    case 'chat':
      return 'ChannelTalk';
    case 'notebook':
      return 'Bulletin';
    case 'notes':
      return 'ChannelNotebooks';
    case 'gallery':
      return 'ChannelGalleries';
    case 'buckets':
      return 'Folder';
    default:
      return 'ChannelTalk';
  }
}

// Display names for channel types. %diary ('notebook') is the legacy longform
// type and reads as 'Bulletin'; %notes is the one you can still create, and it
// owns the 'Notebook' name.
export function getChannelTypeLabel(type: db.Channel['type']): string {
  switch (type) {
    case 'chat':
      return 'Chat';
    case 'notebook':
      return 'Bulletin';
    case 'notes':
      return 'Notebook';
    case 'gallery':
      return 'Gallery';
    case 'buckets':
      return 'Bucket';
    default:
      return 'Channel';
  }
}

export function hasNickname(contact: db.Contact | null | undefined): boolean {
  return 'nickname' in (contact ?? {}) && (contact?.nickname?.length ?? 0) > 0;
}

export function getChannelHost(
  channel: db.Channel,
  currentUserId: string
): string {
  if (isGroupDmChannelId(channel.id)) {
    return currentUserId;
  }

  if (isDmChannelId(channel.id)) {
    return channel.id;
  }

  const parts = channel.id.split('/');
  if (parts.length < 3) {
    throw new Error(
      `Invalid channel ID format: ${channel.id}. Expected format: 'type/host/channelId'.`
    );
  }
  return parts[1];
}
