import { afterEach, describe, expect, it } from 'vitest';

import {
  _testing,
  createGroupContextRuntime,
  handleGroupContextBeforePromptBuild,
  isPlaceholderGroupTitle,
  parseGroupChannels,
  publishGroupContextRuntime,
  unpublishGroupContextRuntime,
} from './group-context.js';

const flag = '~host/club';
const general = 'chat/~host/general';
const sessionKey = `agent:main:tlon:group:${general}`;
const HOUR = 60 * 60 * 1000;

function channelFact(nest: string, diff: Record<string, unknown>) {
  return { flag, update: { time: '1', diff: { channel: { nest, diff } } } };
}

function setup(start = 100 * HOUR) {
  let clock = start;
  const runtime = createGroupContextRuntime({ now: () => clock });
  runtime.applySnapshot(
    new Map([
      [
        flag,
        {
          title: 'Book Club',
          channels: parseGroupChannels({
            [general]: { meta: { title: 'General' }, readers: [] },
            'chat/~host/Random': { meta: { title: 'Random' }, readers: [] },
            'chat/~host/mods': { meta: { title: 'Mods' }, readers: ['admin'] },
            'notes/~host/reading': { meta: { title: 'Reading' }, readers: [] },
          }),
        },
      ],
    ]),
    runtime.beginSnapshot()
  );
  const context = (key = sessionKey) =>
    runtime.handleBeforePromptBuild({ sessionKey: key })?.prependContext;
  return {
    runtime,
    context,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

afterEach(() => {
  _testing.clearRuntimeSlot();
});

describe('group context', () => {
  it('puts the location in cached system context, identifiers only', () => {
    const { runtime } = setup();
    const result = (key: string) =>
      runtime.handleBeforePromptBuild({ sessionKey: key });
    const first = result(sessionKey)!;
    expect(first.appendSystemContext).toContain(
      `the channel ${general} in the Sato workspace (group) ${flag}`
    );
    expect(first.appendSystemContext).toContain(`"here" mean ${flag}`);
    expect(first.appendSystemContext).not.toContain('Book Club');
    expect(first.prependContext).toContain(
      `Workspace "Book Club" (${flag}), channel "General" (${general}).`
    );
    // Stable across activity and threads, so the provider's cache holds.
    runtime.recordMessage({ nest: general, sender: '~nec' });
    const later = result(`${sessionKey}:thread:170.141`)!;
    expect(later.appendSystemContext).toBe(first.appendSystemContext);
    expect(later.prependContext).not.toBe(first.prependContext);
  });

  it('matches lowercased session keys against canonical nests', () => {
    const { runtime } = setup();
    expect(
      runtime.handleBeforePromptBuild({
        sessionKey: 'agent:main:tlon:group:chat/~host/random',
      })?.appendSystemContext
    ).toContain('the channel chat/~host/Random in');
  });

  it('adds nothing for a channel listed in more than one group', () => {
    const { runtime, context } = setup();
    runtime.applySnapshot(
      new Map([
        [
          '~nec/other',
          {
            title: 'Other',
            channels: parseGroupChannels({ [general]: { readers: [] } }),
          },
        ],
      ]),
      runtime.beginSnapshot()
    );
    expect(context()).toBeUndefined();
  });

  it('adds nothing for DMs or channels in no known group', () => {
    const { context } = setup();
    expect(context('agent:main:tlon:direct:~nec')).toBeUndefined();
    expect(context('agent:main:tlon:group:chat/~other/lobby')).toBeUndefined();
  });

  it('digests open siblings and never names a restricted one', () => {
    const { runtime, context } = setup();
    runtime.recordMessage({ nest: general, sender: '~nec' });
    runtime.recordMessage({ nest: 'chat/~host/Random', sender: '~bud' });
    runtime.recordMessage({ nest: 'chat/~host/mods', sender: '~nec' });
    const text = context()!;
    expect(text).toContain(
      `- "General" (${general}) — this channel: 1 message from 1 ship`
    );
    expect(text).toContain(
      '- "Random" (chat/~host/Random): 1 message from 1 ship'
    );
    expect(text).toContain(
      'Other channels in this workspace: "Reading" (notes/~host/reading)'
    );
    expect(text).not.toContain('mods');
  });

  it('shows only activity counts from an open sibling in a restricted channel', () => {
    const { runtime } = setup();
    const post = {
      nest: 'chat/~host/Random',
      id: 'public-post',
      sender: '~bud',
      text: 'Public post from outside the restricted channel',
    };
    runtime.recordMessage(post);

    const result = runtime.handleBeforePromptBuild({
      sessionKey: 'agent:main:tlon:group:chat/~host/mods',
    })!;
    expect(result.prependContext).toContain(
      '"Random" (chat/~host/Random): 1 message from 1 ship'
    );
    expect(result.prependContext).not.toContain(post.text);
    expect(result.appendSystemContext).not.toContain(post.text);
  });

  it('keeps no activity for channels outside known groups', () => {
    const { runtime, context } = setup();
    runtime.recordMessage({ nest: 'chat/~other/lobby', sender: '~nec' });
    runtime.recordMessage({ nest: '~nec', sender: '~nec' });
    expect(context('agent:main:tlon:group:chat/~other/lobby')).toBeUndefined();
    expect(context()).not.toContain('Activity you have seen');
  });

  it('describes a restricted channel to itself', () => {
    const { runtime, context } = setup();
    runtime.recordMessage({ nest: 'chat/~host/mods', sender: '~nec' });
    expect(context('agent:main:tlon:group:chat/~host/mods')).toContain(
      '"Mods" (chat/~host/mods) — this channel: 1 message'
    );
  });

  it('tracks reader changes from /groups/ui facts', () => {
    const { runtime, context } = setup();
    runtime.handleGroupsUiEvent(
      channelFact('chat/~host/Random', { 'add-sects': ['admin'] })
    );
    expect(context()).not.toContain('Random');
    runtime.handleGroupsUiEvent(
      channelFact('chat/~host/Random', { 'del-sects': ['admin'] })
    );
    expect(context()).toContain('"Random" (chat/~host/Random)');
    runtime.handleGroupsUiEvent(
      channelFact('chat/~host/mods', {
        edit: { meta: { title: 'Mods' }, readers: [] },
      })
    );
    expect(context()).toContain('"Mods" (chat/~host/mods)');
  });

  it('keeps a reader change that lands while a snapshot is in flight', () => {
    const { runtime, context } = setup();
    const since = runtime.beginSnapshot();
    runtime.handleGroupsUiEvent(
      channelFact('chat/~host/Random', { 'add-sects': ['admin'] })
    );
    // The snapshot was fetched before the change and still shows it open.
    runtime.applySnapshot(
      new Map([
        [
          flag,
          {
            title: 'Book Club',
            channels: parseGroupChannels({
              [general]: { meta: { title: 'General' }, readers: [] },
              'chat/~host/Random': { meta: { title: 'Random' }, readers: [] },
            }),
          },
        ],
      ]),
      since
    );
    expect(context()).not.toContain('Random');
    runtime.applySnapshot(
      new Map([
        [
          flag,
          {
            title: 'Book Club',
            channels: parseGroupChannels({
              [general]: { meta: { title: 'General' }, readers: [] },
              'chat/~host/Random': { meta: { title: 'Random' }, readers: [] },
            }),
          },
        ],
      ]),
      runtime.beginSnapshot()
    );
    expect(context()).toContain('Random');
  });

  it('applies overlapping snapshots in the order they were taken', () => {
    const { runtime, context } = setup();
    const snapshot = (readers: string[]) =>
      new Map([
        [
          flag,
          {
            title: 'Book Club',
            channels: parseGroupChannels({
              [general]: { meta: { title: 'General' }, readers: [] },
              'chat/~host/Random': { meta: { title: 'Random' }, readers },
            }),
          },
        ],
      ]);
    const older = runtime.beginSnapshot();
    const newer = runtime.beginSnapshot();
    // The newer one, taken after Random was restricted, lands first.
    runtime.applySnapshot(snapshot(['admin']), newer);
    runtime.applySnapshot(snapshot([]), older);
    expect(context()).not.toContain('Random');
  });

  it('tracks channels and groups from /groups/ui facts', () => {
    const { runtime, context } = setup();
    runtime.handleGroupsUiEvent(
      channelFact('heap/~host/pics', {
        add: { meta: { title: 'Pics' }, readers: [] },
      })
    );
    runtime.handleGroupsUiEvent(
      channelFact('notes/~host/reading', { del: null })
    );
    runtime.handleGroupsUiEvent({
      flag,
      update: { time: '2', diff: { meta: { title: 'Readers' } } },
    });
    const text = context()!;
    expect(text).toContain('"Pics" (heap/~host/pics)');
    expect(text).not.toContain('Reading');
    expect(text).toContain(`"Readers" (${flag})`);

    runtime.handleGroupsUiEvent({
      flag,
      update: { time: '3', diff: { del: null } },
    });
    expect(context()).toBeUndefined();

    runtime.handleGroupsUiEvent({
      flag,
      update: {
        time: '4',
        diff: {
          create: {
            meta: { title: 'Fresh' },
            channels: {
              [general]: { meta: { title: 'General' }, readers: [] },
            },
          },
        },
      },
    });
    expect(context()).toContain(`"Fresh" (${flag})`);
  });

  it('counts only the last 24h and says when it started seeing', () => {
    const { runtime, context, advance } = setup();
    runtime.recordMessage({ nest: 'chat/~host/Random', sender: '~bud' });
    expect(context()).toMatch(/Activity you have seen since \d{4}-/);
    advance(25 * HOUR);
    const text = context()!;
    expect(text).not.toContain('Activity you have seen');
    expect(text).toContain('"Random" (chat/~host/Random)');
    runtime.recordMessage({ nest: general, sender: '~nec' });
    expect(context()).toContain('Activity you have seen in the last 24h');
  });
});

describe('placeholder workspace titles', () => {
  it.each([
    [undefined, true],
    ['', true],
    ['  ', true],
    ['My agent workspace', true],
    ['Home Group', true],
    ["~sampel-palnet's Group", true],
    ['zod\u2019s Group', true],
    ['Book Club', false],
    ['My agent workspace notes', false],
    ["Alice's Group", false],
  ])('%j is a placeholder: %s', (title, expected) => {
    expect(isPlaceholderGroupTitle(title)).toBe(expected);
  });

  it('asks to name a placeholder workspace until it is renamed', () => {
    const runtime = createGroupContextRuntime();
    runtime.applySnapshot(
      new Map([
        [
          flag,
          {
            title: 'My agent workspace',
            channels: parseGroupChannels({
              [general]: { meta: { title: 'General' }, readers: [] },
            }),
          },
        ],
      ]),
      runtime.beginSnapshot()
    );
    const system = () =>
      runtime.handleBeforePromptBuild({ sessionKey })?.appendSystemContext;
    expect(system()).toContain(`groups update ${flag} --title`);
    expect(system()).toContain('Never rename a workspace a person has named.');

    runtime.handleGroupsUiEvent({
      flag,
      update: { time: '2', diff: { meta: { title: 'Lisbon Trip' } } },
    });
    expect(system()).not.toContain('placeholder');
  });

  it('leaves a named workspace alone', () => {
    const { runtime } = setup();
    expect(
      runtime.handleBeforePromptBuild({ sessionKey })?.appendSystemContext
    ).not.toContain('placeholder');
  });

  it('includes workspace rules and updates pins and admin role live', () => {
    const runtime = createGroupContextRuntime({ botShip: '~zod' });
    runtime.applySnapshot(
      new Map([
        [
          flag,
          {
            title: 'Book Club',
            blob: JSON.stringify({
              version: 2,
              mainChat: general,
              pins: ['notes/~host/reading'],
            }),
            botIsAdmin: false,
            botJoined: true,
            roles: { botSects: [], bloc: ['admin'] },
            channels: parseGroupChannels({
              [general]: { meta: { title: 'General' }, readers: [], added: 10 },
              'notes/~host/reading': {
                meta: { title: 'Reading' },
                readers: [],
                added: 20,
              },
              'chat/~host/mods': {
                meta: { title: 'Mods' },
                readers: ['admin'],
                added: 5,
              },
            }),
          },
        ],
      ]),
      runtime.beginSnapshot()
    );

    const before = runtime.handleBeforePromptBuild({
      sessionKey,
    })?.prependContext;
    expect(before).toContain('Workspace rules');
    expect(before).toContain('Main chat: "General" (chat/~host/general)');
    expect(before).toContain(
      'Pinned to the main chat: "Reading" (notes/~host/reading)'
    );
    expect(before).toContain('You are not an admin here');
    expect(before).not.toContain('Mods');
    expect(runtime.isMainChat(general)).toBe(true);
    expect(runtime.isMainChat('notes/~host/reading')).toBe(false);

    runtime.handleGroupsUiRoleFact({
      flag,
      kind: 'bot-sects-add',
      sects: ['admin'],
    });
    runtime.handleGroupsBlobEvent({
      flag,
      'r-group': { blob: JSON.stringify({ version: 2, mainChat: general }) },
    });

    const after = runtime.handleBeforePromptBuild({
      sessionKey,
    })?.prependContext;
    expect(after).toContain('You are an admin here');
    expect(after).toContain('Pinned to the main chat: none');
  });
});

describe('group context publication', () => {
  it('reaches the published runtime and stops after unpublish', () => {
    const { runtime } = setup();
    expect(handleGroupContextBeforePromptBuild({ sessionKey })).toBeUndefined();
    publishGroupContextRuntime(runtime);
    expect(
      handleGroupContextBeforePromptBuild({ sessionKey })?.prependContext
    ).toContain(flag);
    unpublishGroupContextRuntime(createGroupContextRuntime());
    expect(handleGroupContextBeforePromptBuild({ sessionKey })).toBeDefined();
    unpublishGroupContextRuntime(runtime);
    expect(handleGroupContextBeforePromptBuild({ sessionKey })).toBeUndefined();
  });
});
