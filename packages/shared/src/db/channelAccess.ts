import { and, count, eq } from 'drizzle-orm';

import type { QueryCtx } from './query';
import {
  channelReaders,
  channels,
  chatMemberGroupRoles,
  groups,
} from './schema';

// A role change can arrive while the channel, membership and last post
// are all still cached. Start with restricted channels only. One matching
// reader role in this group is enough, and the host always has access.
export function unreadableChannelIds(
  ctx: QueryCtx,
  user: string,
  groupId?: string
) {
  return ctx.db
    .select({ id: channelReaders.channelId })
    .from(channelReaders)
    .innerJoin(channels, eq(channels.id, channelReaders.channelId))
    .innerJoin(groups, eq(groups.id, channels.groupId))
    .leftJoin(
      chatMemberGroupRoles,
      and(
        eq(chatMemberGroupRoles.groupId, groups.id),
        eq(chatMemberGroupRoles.contactId, user),
        eq(chatMemberGroupRoles.roleId, channelReaders.roleId)
      )
    )
    .where(
      and(
        eq(groups.currentUserIsHost, false),
        groupId ? eq(channels.groupId, groupId) : undefined
      )
    )
    .groupBy(channelReaders.channelId)
    .having(eq(count(chatMemberGroupRoles.roleId), 0));
}
