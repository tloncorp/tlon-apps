import * as db from '@tloncorp/shared/db';
import { compareShips } from '@tloncorp/shared/logic/rosterPagesSupport';

export function getGroupHost(groupId: string) {
  return groupId.split('/')[0];
}

// A cached channel and its posts can outlive read access. The joined
// channels from useGroup already account for the host and admin roles.
export function hasGroupChannelAccess(
  group: db.Group | null | undefined,
  channel: db.Channel
): boolean {
  if (!group?.currentUserIsMember) return false;
  // A channel link can open a preview before membership syncs. Only
  // unrestricted previews are readable without a confirmed role.
  if (channel.currentUserIsMember == null && !channel.readerRoles?.length) {
    return true;
  }
  return !!group.channels?.some((joined) => joined.id === channel.id);
}

export function groupChannelsBySection(
  channels: db.Channel[],
  navSections: db.GroupNavSection[]
) {
  const byId = new Map(
    channels.map((channel, order) => [channel.id, { channel, order }])
  );
  const assigned = new Set<string>();
  const sections = navSections.map((section) => {
    const entries = [];
    for (const { channelId, channelIndex } of section.channels ?? []) {
      const match = channelId && byId.get(channelId);
      if (match) {
        assigned.add(match.channel.id);
        entries.push({ ...match, index: channelIndex ?? 0 });
      }
    }
    // Preserve the group's channel order when positions are tied or unset.
    entries.sort((a, b) => a.index - b.index || a.order - b.order);
    return { section, entries };
  });
  return {
    sections,
    ungrouped: channels.filter((channel) => !assigned.has(channel.id)),
  };
}

/**
 * A group's roles in the order every screen lists them: admin first, then by
 * title. The ship sends them in no fixed order, so lists would otherwise
 * differ from device to device.
 */
export function sortGroupRoles<T extends Pick<db.GroupRole, 'id' | 'title'>>(
  roles: readonly T[]
): T[] {
  return [...roles].sort(
    (a, b) =>
      Number(b.id === 'admin') - Number(a.id === 'admin') ||
      (a.title ?? '').localeCompare(b.title ?? '', undefined, {
        sensitivity: 'base',
      })
  );
}

export function getPrivacyLabel(privacy?: db.Group['privacy'] | null) {
  return privacy ? privacy.charAt(0).toUpperCase() + privacy.slice(1) : '';
}

/**
 * How many members a group has. The stored roster can fall short of it (init
 * and changes keep 15 seats; only a full group sync stores the rest), so the
 * server's seat count wins, and the joined members we have stand in until a
 * count arrives. Invited ships hold no seat, so neither counts them.
 */
export function getGroupMemberCount(
  group: Pick<db.Group, 'memberCount' | 'members'>
): number {
  return (
    group.memberCount ??
    group.members?.filter((member) => member.status !== 'invited').length ??
    0
  );
}

/**
 * A big group's members as far as its pages have loaded, in page order, so
 * the list only grows at its end. Invites, and holders of a role whose
 * holders have all loaded, aren't paged that way, so they all stay. Until
 * the first page lands, the rest wait for it.
 */
export function pagedMembers(
  members: db.ChatMember[],
  {
    loadedThrough,
    awaitingFirstPage,
    wholeRoles,
  }: {
    loadedThrough: string | null;
    awaitingFirstPage: boolean;
    wholeRoles: ReadonlySet<string>;
  }
): db.ChatMember[] {
  return members
    .filter(
      (member) =>
        (member.roles ?? []).some((role) => wholeRoles.has(role.roleId)) ||
        member.status === 'invited' ||
        (!awaitingFirstPage &&
          (loadedThrough === null ||
            compareShips(member.contactId, loadedThrough) <= 0))
    )
    .sort((a, b) => compareShips(a.contactId, b.contactId));
}
