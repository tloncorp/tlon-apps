import { and, eq, exists, notExists, or } from 'drizzle-orm';

import type { QueryCtx } from './query';
import {
  channelReaders,
  channels,
  chatMemberGroupRoles,
  groupRoles,
  groups,
} from './schema';

type ChannelRef = Pick<typeof channels, 'id' | 'groupId'>;

export function hasNoChannelReaders(
  db: QueryCtx['db'],
  channel: ChannelRef = channels
) {
  return notExists(
    db
      .select({ id: channelReaders.roleId })
      .from(channelReaders)
      .where(eq(channelReaders.channelId, channel.id))
  );
}

// A role id is local to a group. A stored assignment only grants access
// while the group still defines that role.
export function canReadGroupChannel(
  db: QueryCtx['db'],
  user: string,
  channel: ChannelRef = channels
) {
  const forChannel = eq(channelReaders.channelId, channel.id);
  return or(
    hasNoChannelReaders(db, channel),
    exists(
      db
        .select({ id: channelReaders.roleId })
        .from(channelReaders)
        .innerJoin(
          chatMemberGroupRoles,
          and(
            eq(chatMemberGroupRoles.groupId, channel.groupId),
            eq(chatMemberGroupRoles.contactId, user),
            eq(chatMemberGroupRoles.roleId, channelReaders.roleId)
          )
        )
        .innerJoin(
          groupRoles,
          and(
            eq(groupRoles.groupId, channel.groupId),
            eq(groupRoles.id, channelReaders.roleId)
          )
        )
        .where(forChannel)
    )
  );
}

// Groups also grants access to the host and to members of any admin role,
// even when the channel's reader list contains only a custom role.
// Use the outer channel reference so nested and standalone queries agree.
export function canReadCachedChannel(
  db: QueryCtx['db'],
  user: string,
  channel: ChannelRef = channels
) {
  return or(
    canReadGroupChannel(db, user, channel),
    exists(
      db
        .select({ id: groupRoles.id })
        .from(chatMemberGroupRoles)
        .innerJoin(
          groupRoles,
          and(
            eq(groupRoles.groupId, chatMemberGroupRoles.groupId),
            eq(groupRoles.id, chatMemberGroupRoles.roleId)
          )
        )
        .where(
          and(
            eq(chatMemberGroupRoles.groupId, channel.groupId),
            eq(chatMemberGroupRoles.contactId, user),
            eq(groupRoles.isAdmin, true)
          )
        )
    ),
    exists(
      db
        .select({ id: groups.id })
        .from(groups)
        .where(
          and(
            eq(groups.id, channel.groupId),
            eq(groups.currentUserIsHost, true)
          )
        )
    )
  );
}
