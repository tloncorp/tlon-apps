import type * as db from '@tloncorp/shared/db';
import { describe, expect, it } from 'vitest';

import {
  getGroupMemberCount,
  hasGroupChannelAccess,
  groupChannelsBySection,
  pagedMembers,
} from './groupUtils';

it('only opens unrestricted previews before membership syncs', () => {
  const group = {
    id: '~bus/work',
    hostUserId: '~bus',
    currentUserIsHost: false,
    currentUserIsMember: true,
    channels: [],
  } satisfies db.Group;
  const preview = {
    id: 'chat/~bus/general',
    groupId: group.id,
    type: 'chat',
  } as const;
  expect(hasGroupChannelAccess(group, preview)).toBe(true);
  expect(
    hasGroupChannelAccess(group, {
      ...preview,
      readerRoles: [{ channelId: preview.id, roleId: 'reader' }],
    })
  ).toBe(false);
  expect(
    hasGroupChannelAccess(group, { ...preview, currentUserIsMember: false })
  ).toBe(false);
  expect(
    hasGroupChannelAccess({ ...group, currentUserIsMember: false }, preview)
  ).toBe(false);
});

it('orders joined channels by section, keeping ties stable and ungrouped channels separate', () => {
  const channels = ['a', 'b', 'c', 'd'].map((id) => ({
    id,
    type: 'chat' as const,
  }));
  const { sections, ungrouped } = groupChannelsBySection(channels, [
    {
      id: '1',
      sectionId: 'one',
      channels: [
        { channelId: 'a', channelIndex: 1 },
        { channelId: 'c', channelIndex: null },
        { channelId: 'b', channelIndex: 0 },
        { channelId: 'unjoined', channelIndex: 2 },
      ],
    },
    { id: '2', sectionId: 'empty', channels: [] },
    // The channel editor detects memberships in multiple sections to repair them.
    {
      id: '3',
      sectionId: 'three',
      channels: [{ channelId: 'a', channelIndex: 0 }],
    },
  ]);
  expect(
    sections.map(({ entries }) => entries.map(({ channel }) => channel.id))
  ).toEqual([['b', 'c', 'a'], [], ['a']]);
  expect(sections[0].entries[0].channel).toBe(channels[1]);
  expect(ungrouped).toEqual([channels[3]]);
});

function members(joined: number, invited = 0): db.ChatMember[] {
  return [
    ...Array.from({ length: joined }, (_, i) => ({
      contactId: `~joined-${i}`,
      status: 'joined' as const,
    })),
    ...Array.from({ length: invited }, (_, i) => ({
      contactId: `~invited-${i}`,
      status: 'invited' as const,
    })),
  ] as db.ChatMember[];
}

describe('getGroupMemberCount', () => {
  // init keeps 15 seats of a bigger group until a full sync stores the rest
  it('prefers the seat count over a truncated roster', () => {
    expect(getGroupMemberCount({ memberCount: 21, members: members(15) })).toBe(
      21
    );
  });

  it('counts the joined members it has when no count arrived', () => {
    expect(
      getGroupMemberCount({ memberCount: null, members: members(3, 2) })
    ).toBe(3);
    expect(getGroupMemberCount({ members: members(15) })).toBe(15);
  });

  it('reads an empty group as zero', () => {
    expect(getGroupMemberCount({ memberCount: null })).toBe(0);
  });
});

describe('pagedMembers', () => {
  // ~zod ~nec ~bud ~wes ~sev are 0 1 2 3 4 by @p value
  const roster = [
    { contactId: '~sev', status: 'joined' },
    { contactId: '~nec', status: 'joined' },
    { contactId: '~wes', status: 'joined', roles: [{ roleId: 'admin' }] },
    { contactId: '~zod', status: 'joined' },
    { contactId: '~bud', status: 'invited' },
  ] as db.ChatMember[];
  const ids = (members: db.ChatMember[]) => members.map((m) => m.contactId);
  const admins = new Set(['admin']);

  it('keeps members up to the last loaded ship, in page order', () => {
    expect(
      ids(
        pagedMembers(roster, {
          loadedThrough: '~nec',
          awaitingFirstPage: false,
          wholeRoles: admins,
        })
      )
    ).toEqual(['~zod', '~nec', '~bud', '~wes']);
  });

  it('keeps everyone once every page has loaded', () => {
    expect(
      ids(
        pagedMembers(roster, {
          loadedThrough: null,
          awaitingFirstPage: false,
          wholeRoles: admins,
        })
      )
    ).toEqual(['~zod', '~nec', '~bud', '~wes', '~sev']);
  });

  // role holders and invites don't wait on the paged list
  it('holds back plain members until the first page lands', () => {
    expect(
      ids(
        pagedMembers(roster, {
          loadedThrough: null,
          awaitingFirstPage: true,
          wholeRoles: admins,
        })
      )
    ).toEqual(['~bud', '~wes']);
  });

  // a role with more holders than its pages loaded hasn't been checked past
  // them, so its holders wait for the main pages
  it('pages holders of a role that did not load whole', () => {
    expect(
      ids(
        pagedMembers(roster, {
          loadedThrough: '~nec',
          awaitingFirstPage: false,
          wholeRoles: new Set(),
        })
      )
    ).toEqual(['~zod', '~nec', '~bud']);
  });
});
