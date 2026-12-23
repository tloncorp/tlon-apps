import { describe, expect, test } from 'vitest';

import * as db from '../db';
import { STATIC_MANIFESTS, getStaticSlashCommandManifest } from '../domain';
import {
  botOwnership,
  resolveBotManifestShipId,
  resolveGroupChannelBotShipId,
  selectBotSlashCommandManifest,
} from './useBotSlashCommandManifest';

const staticOpenclaw = getStaticSlashCommandManifest('openclaw');
const staticHermes = getStaticSlashCommandManifest('hermes');
const claim = (harness: string) =>
  JSON.stringify({ v: 1, harness, version: '0.1.0' });

const USER = '~sampel-palnet';
const MOON = '~dirmec-dolbes-sampel-palnet';
const OTHER_MOON = '~wicdet-datsyp-sampel-palnet';

const dmChannel = (contactId: string | null) =>
  ({ type: 'dm', contactId, id: contactId ?? '' }) as db.Channel;
const chatChannel = (id = 'chat/~zod/general') =>
  ({ type: 'chat', contactId: null, id }) as db.Channel;
const groupDmChannel = () =>
  ({ type: 'groupDm', contactId: null, id: '0v1abc' }) as db.Channel;

const member = (contactId: string, status?: 'invited' | 'joined') => ({
  contactId,
  status,
});

describe('selectBotSlashCommandManifest', () => {
  test("the claimed harness selects that harness's list", () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: claim('hermes'),
        channelType: 'dm',
      })
    ).toBe(staticHermes);
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: claim('openclaw'),
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
  });

  test('a harness claim selects the Harness list in a DM', () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: claim('harness'),
        channelType: 'dm',
      })
    ).toBe(STATIC_MANIFESTS.harness);
  });

  // A Harness bot may not hear an unmentioned channel message, and the popup
  // inserts commands without a mention.
  test('a harness bot gets no popup in a group channel; others still do', () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: claim('harness'),
        channelType: 'chat',
      })
    ).toBeNull();
    for (const channelType of ['dm', 'chat'] as const) {
      expect(
        selectBotSlashCommandManifest({
          enabled: true,
          botInfo: claim('openclaw'),
          channelType,
        })
      ).toBe(staticOpenclaw);
    }
  });

  test('falls back to the openclaw list when no claim is stored', () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: null,
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: undefined,
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
  });

  test('falls back when the claim is invalid or names an unknown harness', () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: 'not-json',
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: JSON.stringify({ v: 2, harness: 'hermes', version: '1' }),
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: claim('third-party-bot'),
        channelType: 'dm',
      })
    ).toBe(staticOpenclaw);
  });

  test('returns null when slash commands are not enabled', () => {
    expect(
      selectBotSlashCommandManifest({
        enabled: false,
        botInfo: claim('hermes'),
        channelType: 'dm',
      })
    ).toBeNull();
  });
});

describe('resolveGroupChannelBotShipId', () => {
  test('shares a roster scan across messages but rechecks another user or a changed roster', () => {
    let reads = 0;
    const groupMembers = [
      {
        contactId: MOON,
        get status(): 'joined' {
          reads++;
          return 'joined';
        },
      },
    ];
    const args = { channel: chatChannel(), groupMembers, currentUserId: USER };
    expect(resolveGroupChannelBotShipId(args)).toBe(MOON);
    expect(
      resolveGroupChannelBotShipId({ ...args, channel: chatChannel() })
    ).toBe(MOON);
    expect(reads).toBe(1);
    expect(
      resolveGroupChannelBotShipId({ ...args, channel: dmChannel(MOON) })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({ ...args, currentUserId: '~nec' })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [...groupMembers, member(OTHER_MOON)],
      })
    ).toBeNull();
  });

  test('finds the moon member, sigged/unsigged and mixed-case input', () => {
    const args = { channel: chatChannel(), currentUserId: USER };
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [member('~zod'), member(MOON)],
      })
    ).toBe(MOON);
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [member(MOON.replace('~', ''))],
      })
    ).toBe(MOON);
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [member('~DirmeC-DolbeS-SampeL-PalneT')],
      })
    ).toBe(MOON);
  });

  test('filters members that are only invited', () => {
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: [member(MOON, 'invited')],
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: [member(MOON, 'joined')],
        currentUserId: USER,
      })
    ).toBe(MOON);
  });

  test('rejects non-moon members', () => {
    const args = { channel: chatChannel(), currentUserId: USER };
    // Unrelated planet.
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [member('~finned-palmer')],
      })
    ).toBeNull();
    // Another ship's moon.
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [member('~dirmec-dolbes-finned-palmer')],
      })
    ).toBeNull();
    // Comet whose name textually ends with the planet name.
    expect(
      resolveGroupChannelBotShipId({
        ...args,
        groupMembers: [
          member('~racmus-mollen-fallyt-linpex--watres-sibbur-sampel-palnet'),
        ],
      })
    ).toBeNull();
  });

  test('returns null for non-chat channels and missing members', () => {
    const members = [member(MOON)];
    expect(
      resolveGroupChannelBotShipId({
        channel: dmChannel(MOON),
        groupMembers: members,
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: groupDmChannel(),
        groupMembers: members,
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: null,
        groupMembers: members,
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: null,
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: undefined,
        currentUserId: USER,
      })
    ).toBeNull();
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: [],
        currentUserId: USER,
      })
    ).toBeNull();
  });

  test('suppresses when more than one moon qualifies', () => {
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: [member(MOON), member(OTHER_MOON)],
        currentUserId: USER,
      })
    ).toBeNull();
    // An invited second moon does not count: exactly one joined moon remains.
    expect(
      resolveGroupChannelBotShipId({
        channel: chatChannel(),
        groupMembers: [member(MOON), member(OTHER_MOON, 'invited')],
        currentUserId: USER,
      })
    ).toBe(MOON);
  });
});

describe('resolveBotManifestShipId', () => {
  test('DM channels resolve to the counterpart ship', () => {
    expect(resolveBotManifestShipId(dmChannel('~bot'))).toBe('~bot');
  });

  test('chat channels resolve to the group bot ship when one exists', () => {
    expect(resolveBotManifestShipId(chatChannel(), MOON)).toBe(MOON);
  });

  test('chat channels without a qualifying moon resolve to null', () => {
    expect(resolveBotManifestShipId(chatChannel())).toBeNull();
    expect(resolveBotManifestShipId(chatChannel(), null)).toBeNull();
    // No ship to look up, so selection stays on the default list.
    expect(
      selectBotSlashCommandManifest({
        enabled: true,
        botInfo: undefined,
        channelType: 'chat',
      })
    ).toBe(staticOpenclaw);
  });

  test('group DMs resolve to null', () => {
    expect(resolveBotManifestShipId(groupDmChannel(), MOON)).toBeNull();
  });

  test('null/undefined channels resolve to null', () => {
    expect(resolveBotManifestShipId(null)).toBeNull();
    expect(resolveBotManifestShipId(undefined)).toBeNull();
  });
});

function localCommands(names: string[]) {
  return names.map((name) => ({
    name,
    ownerOnly: true,
    description: 'Do not use this description',
    hint: 'Hidden',
  }));
}

test('owner controls come from the local roster and stay in the exact DM', () => {
  const manifest = selectBotSlashCommandManifest({
    enabled: true,
    virtual: true,
    botInfo: claim('openclaw'),
    channelType: 'dm',
    published: localCommands([
      'memory',
      'private',
      'global',
      'forget-global',
      'work',
      'focus',
      'pending',
      'approve',
      'deny',
      'owner-listen',
      'zdr',
      'proactive',
      'revoke',
      'ban',
      'unban',
    ]),
  });
  const commands = manifest?.commands.map((x) => x.command);
  expect(commands).toEqual(
    expect.arrayContaining([
      '/memory',
      '/private',
      '/global',
      '/forget-global',
      '/work',
      '/focus',
      '/pending',
      '/approve',
      '/deny',
      '/owner-listen',
      '/zdr',
      '/proactive',
    ])
  );
  for (const command of ['/ban', '/unban', '/revoke'])
    expect(commands).not.toContain(command);
  expect(
    selectBotSlashCommandManifest({
      enabled: true,
      virtual: true,
      channelType: 'chat',
    })
  ).toBeNull();
  const foreign = selectBotSlashCommandManifest({
    enabled: true,
    botInfo: claim('harness'),
    channelType: 'dm',
  });
  expect(foreign?.commands.some((x) => x.command === '/global')).toBe(false);
});

test('filters each local menu by its current grants, including an authoritative empty list', () => {
  const dm = { enabled: true, virtual: true, channelType: 'dm' as const };
  const pick = (published?: string[] | null) =>
    selectBotSlashCommandManifest({
      ...dm,
      published: published && localCommands(published),
    })?.commands.map((c) => c.command);
  expect(pick(['work', 'help', 'bogus'])).toEqual(['/help', '/work']);
  expect(pick(['help'])).toEqual(['/help']);
  expect(pick([])).toBeUndefined();
  expect(pick(['bogus'])).toBeUndefined();
  expect(pick(null)).not.toContain('/work');
  expect(pick()).toContain('/help');
  expect(
    selectBotSlashCommandManifest({
      ...dm,
      channelType: 'chat',
      published: localCommands(['work']),
    })
  ).toBeNull();
  expect(
    selectBotSlashCommandManifest({
      ...dm,
      virtual: false,
      published: localCommands(['work']),
    })
  ).toBe(staticOpenclaw);
});

test('local commands require a valid owner list and keep the app labels', () => {
  const dm = { enabled: true, virtual: true, channelType: 'dm' as const };
  const [one] = localCommands(['help']);
  const published = localCommands(['help']);
  const chosen = selectBotSlashCommandManifest({ ...dm, published });
  expect(chosen?.commands.map((option) => option.command)).toEqual(['/help']);
  expect(JSON.stringify(chosen)).not.toContain('Do not use this description');
  expect(JSON.stringify(chosen)).not.toContain('Hidden');
  for (const bad of [
    [one, one],
    localCommands(['help\n/send']),
    [{ ...one, ownerOnly: false }],
    [null],
    Array(65).fill(one),
    one,
  ]) {
    expect(
      selectBotSlashCommandManifest({
        ...dm,
        published: bad as typeof published,
      })
    ).toBeNull();
  }
});

describe('botOwnership', () => {
  const TRUSTED = '~fallyt-linpex';
  const base = {
    currentUserId: USER,
    deskServesTrustedBots: true,
    trustedBots: [TRUSTED],
  };

  test('a bot in the trusted set is owned', () => {
    expect(botOwnership({ ...base, botShipId: TRUSTED })).toBe('owner');
    expect(botOwnership({ ...base, botShipId: 'fallyt-linpex' })).toBe('owner');
  });

  test('a moon of the user is owned whatever the desk can say', () => {
    expect(botOwnership({ ...base, botShipId: MOON, trustedBots: [] })).toBe(
      'owner'
    );
    expect(
      botOwnership({
        ...base,
        botShipId: MOON,
        deskServesTrustedBots: null,
        trustedBots: undefined,
      })
    ).toBe('owner');
  });

  test('a bot outside a trusted set the desk serves is not owned', () => {
    expect(botOwnership({ ...base, botShipId: '~finned-palmer' })).toBe(
      'non-owner'
    );
  });

  test('without a trusted set to read, a bot that is no moon is unknown', () => {
    for (const deskServesTrustedBots of [false, null]) {
      expect(
        botOwnership({
          ...base,
          botShipId: '~finned-palmer',
          deskServesTrustedBots,
        })
      ).toBe('unknown');
    }
    expect(
      botOwnership({
        ...base,
        botShipId: '~finned-palmer',
        trustedBots: undefined,
      })
    ).toBe('unknown');
  });
});

describe('selectBotSlashCommandManifest with a published list', () => {
  const published = [
    { name: 'stop', description: 'Cancel everything', ownerOnly: false },
    { name: 'help', description: 'List commands', ownerOnly: false },
    { name: 'forget', description: 'Forget', hint: 'name', ownerOnly: true },
  ];
  const harnessDm = {
    enabled: true,
    botInfo: claim('harness'),
    channelType: 'dm' as const,
  };
  const ownerOnly = STATIC_MANIFESTS.harness.commands
    .filter((option) => option.ownerOnly)
    .map((option) => option.command);

  test("the owner gets the bot's list in its order", () => {
    const manifest = selectBotSlashCommandManifest({
      ...harnessDm,
      ownership: 'owner',
      published,
    });
    expect(manifest?.commands.map((c) => [c.command, c.subtitle])).toEqual([
      ['/stop', 'Cancel everything'],
      ['/help', 'List commands'],
      ['/forget', 'Forget'],
    ]);
  });

  test('an owner whose bot published nothing keeps the whole static list', () => {
    for (const absent of [undefined, null]) {
      expect(
        selectBotSlashCommandManifest({
          ...harnessDm,
          ownership: 'owner',
          published: absent,
        })
      ).toBe(STATIC_MANIFESTS.harness);
    }
    expect(ownerOnly.length).toBeGreaterThan(0);
  });

  test('a published empty list replaces the static one', () => {
    expect(
      selectBotSlashCommandManifest({
        ...harnessDm,
        ownership: 'owner',
        published: [],
      })?.commands
    ).toEqual([]);
  });

  test('another harness ignores the entry', () => {
    expect(
      selectBotSlashCommandManifest({
        ...harnessDm,
        botInfo: claim('openclaw'),
        ownership: 'owner',
        published,
      })
    ).toBe(staticOpenclaw);
  });

  test('a harness entry is still not offered outside a DM', () => {
    expect(
      selectBotSlashCommandManifest({
        ...harnessDm,
        channelType: 'chat',
        ownership: 'owner',
        published,
      })
    ).toBeNull();
  });

  test('a non-owner gets the static list without the owner commands', () => {
    const manifest = selectBotSlashCommandManifest({
      ...harnessDm,
      ownership: 'non-owner',
      published,
    });
    const tokens = manifest?.commands.map((c) => c.command) ?? [];
    expect(tokens).toEqual(
      STATIC_MANIFESTS.harness.commands
        .filter((option) => !option.ownerOnly)
        .map((option) => option.command)
    );
    for (const command of ownerOnly) {
      expect(tokens).not.toContain(command);
    }
    // The same object every time, so the popup does not re-rank on render.
    expect(
      selectBotSlashCommandManifest({ ...harnessDm, ownership: 'non-owner' })
    ).toBe(manifest);
  });

  test('when ownership is unknown, every command stays', () => {
    expect(
      selectBotSlashCommandManifest({ ...harnessDm, ownership: 'unknown' })
    ).toBe(STATIC_MANIFESTS.harness);
  });
});
