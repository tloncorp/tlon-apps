import type { VirtualBot, VirtualBots } from '@tloncorp/api';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../test/sheetTestUtils';
import type { SettingsSectionModel } from '../../ui/components/SettingsList';
import { PlanetBotSettingsScreen } from './PlanetBotsScreen';

const mocks = vi.hoisted(() => ({
  snapshot: {} as VirtualBots,
  focused: true,
  narrow: false,
  save: vi.fn(),
  mintedBot: vi.fn(),
  navigate: vi.fn(),
  dm: vi.fn(),
  channel: vi.fn(),
  toast: vi.fn(),
  refreshStatus: vi.fn(),
  addServer: vi.fn(),
  disconnect: vi.fn(),
}));

vi.mock('@react-navigation/native', () => ({
  useIsFocused: () => mocks.focused,
}));
vi.mock('@tloncorp/api', () => ({
  supportsVirtualBots: () => true,
  newAutomationRequestId: () => '0vabc',
  virtualBotTools: ['calculate', 'projects', 'work', 'web', 'curl'],
}));
vi.mock('@tloncorp/shared/store', () => ({
  usePlanetServices: () => ({
    planet: {},
    refresh: vi.fn(),
    add: mocks.addServer,
  }),
  usePlanetActivity: (_: string, bot: string) => ({
    data: [
      {
        lensId: 'virtual-0v3',
        createdAt: 123,
        conversation: bot,
        status: 'completed',
        ownerListen: false,
        preview: 'Clock check',
      },
    ],
  }),
  mintedBot: mocks.mintedBot,
  useVirtualBots: () => ({ query: { data: mocks.snapshot }, save: mocks.save }),
  useVirtualBotModels: () => ({
    catalog: {
      provider: 'openai-device',
      status: 'ready',
      defaultModel: 'example',
      models: [{ id: 'example' }],
    },
    loading: false,
    retry: vi.fn(),
  }),
  useContact: () => ({ data: {} }),
  newBotWorkspaceKey: () => 'team-draft',
  BotUpdatePending: class extends Error {},
  BotMemoryConflict: class extends Error {},
}));
vi.mock('./useMcpConnections', () => ({
  useMcpConnections: () => ({
    providers: [],
    providerConfigs: [],
    refreshStatus: mocks.refreshStatus,
    disconnect: mocks.disconnect,
  }),
}));
vi.mock('./botMcpSettingsHelpers', () => ({ connectionEventMessage: vi.fn() }));
vi.mock('../../ui/components/McpProviderLogo', () => ({
  McpProviderLogo: 'McpProviderLogo',
}));
vi.mock('../../ui/components/BotSettingsScreenView', () => ({
  BotSettingsScreenView: 'BotSettingsScreenView',
}));
vi.mock('./bot/PlanetProviderConnect', () => ({
  PlanetProviderConnect: 'PlanetProviderConnect',
}));
vi.mock('./bot/PlanetProviderSelect', () => ({
  PlanetProviderSelect: 'PlanetProviderSelect',
}));
vi.mock('./bot/PlanetModelSelect', () => ({
  PlanetModelSelect: 'PlanetModelSelect',
}));
vi.mock('@tloncorp/ui', () => ({
  ConfirmDialog: 'ConfirmDialog',
  useIsWindowNarrow: () => mocks.narrow,
  useToast: () => mocks.toast,
}));
vi.mock('../../hooks/useCurrentUser', () => ({
  useCurrentUserId: () => '~owner',
}));
vi.mock('../../navigation/utils', () => ({
  useRootNavigation: () => ({
    resetToDm: mocks.dm,
    resetToChannel: mocks.channel,
  }),
}));
vi.mock('../../ui/components/RecurringTasks', () => ({
  RecurringTaskEditorView: 'RecurringTaskEditorView',
}));
vi.mock('../../ui/components/SettingsList', () => ({
  SettingsListScreenView: 'SettingsListScreenView',
}));

setupReactTestEnvironment();

const fact = {
  name: 'tone',
  body: 'Plain',
  source: 'Settings',
  at: '~2026.12.17',
  revision: '3',
};
const scout: VirtualBot = {
  id: '~a',
  nickname: 'Scout',
  model: 'example',
  policy: 'ask',
  tools: ['calculate', 'projects'],
  grants: [],
  memory: [fact],
  skills: {},
  files: {},
  prompts: {},
  tasks: [],
  sessions: [],
};
const quill = { ...scout, id: '~b', nickname: 'Quill', memory: [] };
const navigation = {
  navigate: mocks.navigate,
  isFocused: () => true,
  goBack: vi.fn(),
};

beforeEach(() => {
  mocks.narrow = false;
  vi.clearAllMocks();
  mocks.focused = true;
  mocks.snapshot = {
    owner: '~owner',
    bots: [scout, quill],
    global: [{ ...fact, body: 'Friendly' }],
    sources: [{ id: 'notes/~zod/work', kind: 'notes', title: 'Work' }],
  };
  mocks.save.mockResolvedValue(mocks.snapshot);
});

async function render(id?: string) {
  let tree!: ReactTestRenderer;
  const screen = (botShip?: string) => (
    <PlanetBotSettingsScreen
      botShip={botShip}
      navigation={navigation as never}
    />
  );
  await act(async () => {
    tree = create(screen(id));
  });
  const view = () =>
    tree.root.find((node) =>
      ['SettingsListScreenView', 'BotSettingsScreenView'].includes(
        node.type as string
      )
    ).props;
  const rows = () =>
    (
      (view().sections ?? view().accessSections) as SettingsSectionModel[]
    ).flatMap((section) => section.rows);
  const row = (key: string) => rows().find((entry) => entry.key === key)!;
  return {
    view,
    row,
    editor: () =>
      tree.root.find(
        (node) => (node.type as unknown) === 'RecurringTaskEditorView'
      ).props,
    dialog: () =>
      tree.root.find((node) => (node.type as unknown) === 'ConfirmDialog')
        .props,
    click: (key: string) =>
      act(() => {
        row(key).onPress!();
      }),
    switchTo: (ship?: string) =>
      act(() => {
        tree.update(screen(ship));
      }),
    back: () =>
      act(() => {
        view().onBackPressed();
      }),
  };
}

it('opens the chosen contact and routes its DM and prompt files by moon id', async () => {
  const page = await render();
  page.click('~b');
  expect(mocks.navigate).toHaveBeenCalledWith('BotSettings', { botShip: '~b' });
  page.switchTo('~b');
  page.click('dm');
  page.click('prompts');
  expect(mocks.dm).toHaveBeenCalledWith('~b');
  expect(mocks.navigate).toHaveBeenLastCalledWith('BotPromptFiles', {
    botShip: '~b',
    native: true,
  });
});

it('opens the newly confirmed DM once, even when the name already exists', async () => {
  const page = await render();
  const created = { ...quill, id: '~new' };
  const after = { ...mocks.snapshot, bots: [created, quill, scout] };
  mocks.mintedBot.mockReturnValueOnce(created);
  let finish!: (value: VirtualBots) => void;
  mocks.save.mockReturnValueOnce(
    new Promise<VirtualBots>((resolve) => {
      finish = resolve;
    })
  );
  page.click('create');
  act(() => page.row('nickname').textField!.onChangeText(' Quill '));
  const submit = page.view().rightActions[0];
  expect(submit.disabled).toBeFalsy();
  act(() => {
    submit.onPress();
    submit.onPress();
  });
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.dm).not.toHaveBeenCalled();
  await act(async () => finish(after));
  expect(mocks.mintedBot).toHaveBeenCalledWith(mocks.snapshot, after, 'Quill');
  expect(mocks.dm).toHaveBeenCalledOnce();
  expect(mocks.dm).toHaveBeenCalledWith('~new');
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it('stays on the roster or editor after canceling or failing to create a bot', async () => {
  const page = await render();
  page.click('create');
  page.back();
  expect(mocks.save).not.toHaveBeenCalled();
  mocks.save.mockRejectedValueOnce(new Error('Provider unavailable'));
  page.click('create');
  act(() => page.row('nickname').textField!.onChangeText('Juno'));
  await act(async () => page.view().rightActions[0].onPress());
  expect(mocks.toast).toHaveBeenCalledOnce();
  expect(mocks.dm).not.toHaveBeenCalled();
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it('does not redirect a different screen when creation confirms late', async () => {
  const page = await render();
  let finish!: (value: VirtualBots) => void;
  mocks.save.mockReturnValueOnce(
    new Promise<VirtualBots>((resolve) => {
      finish = resolve;
    })
  );
  page.click('create');
  act(() => page.row('nickname').textField!.onChangeText('Juno'));
  act(() => page.view().rightActions[0].onPress());
  page.switchTo('~a');
  await act(async () => finish(mocks.snapshot));
  expect(mocks.dm).not.toHaveBeenCalled();
  expect(mocks.mintedBot).not.toHaveBeenCalled();
});

it('keeps global and private edits separate and discards a draft on bot switch', async () => {
  const page = await render('~a');
  page.click('global');
  expect(page.row('entry-tone').subtitle).toBe('Friendly');
  page.back();
  page.click('memory');
  expect(page.row('entry-tone').subtitle).toBe('Plain');
  page.click('entry-tone');
  act(() => page.row('body').textField!.onChangeText('Private draft'));
  page.switchTo('~b');
  expect(page.row('memory').badge).toBe('0');
  expect(page.row('global').badge).toBe('1');
  expect(mocks.save).not.toHaveBeenCalled();
});

it('scopes permissions and pasted item links to the selected moon', async () => {
  const page = await render('~a');
  page.click('permissions');
  await act(async () => {
    page.row('calculate').toggle!.onValueChange(false);
  });
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'tool',
    bot: '~a',
    name: 'calculate',
    enabled: false,
  });
  page.switchTo('~b');
  page.click('sources');
  act(() => {
    page.view().search.onChangeText('/1/chan/notes/~zod/work/note/7');
  });
  await act(async () => {
    page.row('notes/~zod/work/7').toggle!.onValueChange(true);
  });
  expect(mocks.save).toHaveBeenLastCalledWith({
    op: 'grant',
    bot: '~b',
    name: 'notes/~zod/work/7',
    enabled: true,
  });
});

it('requires confirmation for reset and retirement and drops hidden confirmations', async () => {
  const page = await render('~a');
  page.click('reset');
  expect(page.dialog().open).toBe(true);
  expect(mocks.save).not.toHaveBeenCalled();
  await act(async () => {
    page.dialog().onConfirm();
  });
  expect(mocks.save).toHaveBeenCalledWith({ op: 'reset', bot: '~a' });
  page.click('retire');
  expect(page.dialog().open).toBe(true);
  page.switchTo('~b');
  expect(page.dialog().open).toBe(false);
  page.click('retire');
  await act(async () => {
    page.dialog().onConfirm();
  });
  expect(mocks.save).toHaveBeenCalledTimes(2);
  expect(mocks.save).toHaveBeenLastCalledWith({ retire: { ship: '~b' } });
  expect(mocks.navigate).toHaveBeenCalledWith('PlanetBots');
});

it('chats about the exact saved note only after the planet confirms the switch', async () => {
  const name = 'notes/~zod/work/7';
  mocks.snapshot.bots[1] = { ...quill, grants: [name, 'notes/~zod/missing/7'] };
  const page = await render('~b');
  page.click('sources');
  expect(page.row('chat-notes/~zod/work')).toBeUndefined();
  expect(page.row('chat-notes/~zod/missing/7')).toBeUndefined();
  expect(page.row('notes/~zod/missing/7').toggle?.value).toBe(true);
  expect(page.row(`chat-${name}`).subtitle).toBe('Note 7');
  let confirm!: () => void;
  mocks.save.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      confirm = resolve;
    })
  );
  page.click(`chat-${name}`);
  expect(mocks.save).toHaveBeenCalledWith({ op: 'focus', bot: '~b', name });
  expect(mocks.dm).not.toHaveBeenCalled();
  await act(async () => {
    confirm();
  });
  expect(mocks.dm).toHaveBeenCalledWith('~b');
});

it('keeps file editing separate and preserves the exact private filename when switching', async () => {
  const filename = 'Work/Launch #2.md';
  const name = `file/${filename}`;
  mocks.snapshot.bots[0] = {
    ...scout,
    tools: ['files'],
    files: { [filename]: 'Draft' },
  };
  const page = await render('~a');
  page.click('file');
  expect(page.row(`entry-${filename}`).subtitle).toBe('Draft');
  await act(async () => {
    page.row(`chat-${name}`).onPress!();
  });
  expect(mocks.save).toHaveBeenCalledWith({ op: 'focus', bot: '~a', name });
  expect(mocks.dm).toHaveBeenCalledWith('~a');
  page.switchTo('~b');
  page.click('file');
  expect(page.row(`chat-${name}`)).toBeUndefined();
});

it('shows the active item and returns to the main conversation without resetting history', async () => {
  const focus = 'notes/~zod/work/7';
  mocks.snapshot.bots[0] = { ...scout, grants: [focus], focus };
  const page = await render('~a');
  expect(page.row('dm').subtitle).toBe('Work · Note 7');
  await act(async () => {
    page.row('main-dm').onPress!();
  });
  expect(mocks.save).toHaveBeenCalledTimes(1);
  expect(mocks.save).toHaveBeenCalledWith({ op: 'focus', bot: '~a', name: '' });
  expect(mocks.dm).toHaveBeenCalledWith('~a');
  page.switchTo('~b');
  expect(page.row('main-dm')).toBeUndefined();
});

it('does not navigate away on a rejected change or a response for a previous bot', async () => {
  const name = 'notes/~zod/work';
  mocks.snapshot.bots[0] = { ...scout, grants: [name] };
  const page = await render('~a');
  page.click('sources');
  mocks.save.mockRejectedValueOnce(new Error('revoked'));
  await act(async () => {
    page.row(`chat-${name}`).onPress!();
  });
  expect(mocks.toast).toHaveBeenCalledOnce();
  page.click(`chat-${name}`);
  page.switchTo('~b');
  await act(async () => {});
  expect(mocks.save).toHaveBeenCalledTimes(2);
  expect(mocks.dm).not.toHaveBeenCalled();
});

it('offers text only for individually granted bucket files with native preview support', async () => {
  const bucket = 'buckets/~zod/files';
  const name = bucket + '/17';
  mocks.snapshot.sources = [
    { id: bucket, kind: 'buckets', title: 'Studio files' },
  ];
  mocks.snapshot.bots[0] = { ...scout, grants: [name], previewGrants: [] };
  mocks.snapshot.bots[1] = { ...quill, grants: [bucket], previewGrants: [] };
  const page = await render('~a');
  page.click('sources');
  expect(page.row('share-' + name).title).toBe('Share text and chat');
  page.switchTo('~b');
  page.click('sources');
  act(() => page.view().search.onChangeText(name));
  expect(page.row('share-' + name)).toBeUndefined();
  expect(mocks.save).not.toHaveBeenCalled();
});

const blankRooms = {
  accept: false,
  create: false,
  role: '',
  brief: '',
  used: false,
  channels: [],
  pending: [],
};
it('keeps the workspace controls off an older desk', async () => {
  const page = await render('~a');
  expect(page.row('workspaces')).toBeUndefined();
});
it('creates a paired workspace from a selected lead and opens only the resulting chat', async () => {
  mocks.snapshot.bots = [
    { ...scout, coordination: blankRooms },
    { ...quill, coordination: blankRooms },
  ];
  const page = await render('~a');
  page.click('workspaces');
  page.click('new');
  expect(page.view().rightActions[0].disabled).toBe(true);
  act(() => {
    page.row('title').textField!.onChangeText('Planning');
    page.row('task').textField!.onChangeText('Prepare the agenda.');
  });
  await act(async () => page.view().rightActions[0].onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'workspace',
    bot: '~a',
    name: '~b',
    title: 'Planning',
    body: 'Prepare the agenda.',
    key: 'team-draft',
  });
  expect(mocks.channel).toHaveBeenCalledWith('chat/~owner/team-draft', {
    groupId: '~owner/team-draft',
  });
});
it('keeps the read grant separate from bot replies and third party questions', async () => {
  const id = 'chat/~owner/weekly';
  mocks.snapshot.bots = [
    { ...scout, coordination: blankRooms, grants: [id] },
    quill,
  ];
  mocks.snapshot.sources.push({ id, kind: 'chat', title: 'Weekly' });
  const page = await render('~a');
  page.click('workspaces');
  page.click(id);
  expect(page.row('off').selected).toBe(true);
  page.click('mentions');
  expect(page.row('members').toggle?.value).toBe(false);
  await act(async () => page.view().rightActions[0].onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'participate',
    bot: '~a',
    name: id,
    mode: 'mentions',
    guests: false,
  });
});

it.each([true, false])(
  'enables a private audience on another host only with owner verification (%s)',
  async (verifiedOwnerPosts) => {
    const id = 'chat/~other/weekly';
    mocks.snapshot.bots = [
      {
        ...scout,
        coordination: { ...blankRooms, ownerListen: true, verifiedOwnerPosts },
      },
      quill,
    ];
    mocks.snapshot.sources.push({ id, kind: 'chat', title: 'Weekly' });
    const page = await render('~a');
    page.click('workspaces');
    page.click(id);
    page.click('mentions');
    expect(page.row('members').toggle?.value).toBe(false);
    expect(page.row('owner-listen')).toBeUndefined();
    expect(Boolean(page.view().rightActions[0].disabled)).toBe(
      !verifiedOwnerPosts
    );
    if (verifiedOwnerPosts) {
      await act(async () => page.view().rightActions[0].onPress());
      expect(mocks.save).toHaveBeenCalledWith({
        op: 'participate',
        bot: '~a',
        name: id,
        mode: 'mentions',
        guests: false,
      });
    }
  }
);

it('offers only owner-hosted chats shared in full with the lead', async () => {
  const mine = 'chat/~owner/backlog';
  const external = 'chat/~other/inbox';
  const oneItem = 'chat/~owner/ideas';
  const rooms = {
    ...blankRooms,
    project: '',
    create: true,
    brief: 'Draft a launch note',
  };
  mocks.snapshot.bots = [
    { ...scout, grants: [mine, external, oneItem + '/7'], coordination: rooms },
    { ...quill, grants: [mine], coordination: { ...blankRooms, accept: true } },
  ];
  mocks.snapshot.sources.push(
    ...[mine, external, oneItem].map((id) => ({ id, kind: 'chat', title: id }))
  );
  const page = await render('~a');
  page.click('workspaces');
  page.click('automatic');
  expect(page.row('single').selected).toBe(true);
  expect(page.row('project:' + external)).toBeUndefined();
  expect(page.row('project:' + oneItem)).toBeUndefined();
  page.click('project:' + mine);
  expect(page.row('brief')).toBeUndefined();
  expect(page.row('project:' + mine).selected).toBe(true);
  await act(async () => page.view().rightActions[0].onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'coordination',
    bot: '~a',
    create: true,
    accept: false,
    role: '',
    brief: '',
    project: mine,
  });
});
it('can withdraw project creation even if the old source is no longer visible', async () => {
  const project = 'chat/~owner/old';
  mocks.snapshot.bots = [
    { ...scout, coordination: { ...blankRooms, project, create: true } },
    quill,
  ];
  const page = await render('~a');
  page.click('workspaces');
  page.click('automatic');
  expect(page.row('unavailable').disabled).toBe(true);
  expect(page.view().rightActions[0].disabled).toBe(true);
  act(() => page.row('create').toggle!.onValueChange(false));
  await act(async () => page.view().rightActions[0].onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'coordination',
    bot: '~a',
    create: false,
    accept: false,
    role: '',
    brief: '',
    project: '',
  });
});

function workspaceBot() {
  const id = 'chat/~owner/weekly';
  const since = '~2026.12.17';
  const slot = {
    id,
    group: '~owner/team',
    mode: 'mentions' as const,
    guests: false,
    since,
  };
  mocks.snapshot.bots[0] = {
    ...scout,
    tools: ['schedule'],
    taskControls: true,
    taskChannels: [id],
    coordination: {
      ...blankRooms,
      channels: [slot, { ...slot, id: 'chat/~other/unjoined' }],
    },
  };
  mocks.snapshot.sources.push({
    id,
    kind: 'chat',
    title: 'Weekly',
    workspace: 'Team',
  });
  return { id, since };
}

it('offers only eligible chats, checks the original parent and clears a draft before changing audience', async () => {
  const { id, since } = workspaceBot();
  const page = await render('~a');
  page.click('tasks');
  page.click('add-public-task');
  expect(page.row('to-chat/~other/unjoined')).toBeUndefined();
  expect(page.row('to-' + id).title).toBe('Team · Weekly');
  page.click('to-' + id);
  expect(page.editor().destinationLabel).toBe('Team · Weekly');
  act(() =>
    page
      .editor()
      .onChange({ ...page.editor().draft, prompt: 'For the channel' })
  );
  act(() => page.editor().onBack());
  const link = `https://example.test/apps/groups/channel/${encodeURIComponent(id)}/msg/`;
  act(() => page.view().search.onChangeText(link + '~2026.12.16/~2026.12.19'));
  expect(page.row('to-' + id)).toBeUndefined();
  act(() => page.view().search.onChangeText(link + '~2026.12.18/~2026.12.19'));
  expect(page.row('to-' + id).subtitle).toMatch(/^Thread/);
  page.click('to-' + id);
  expect(page.editor().draft.prompt).toBe('');
  expect(page.editor().destinationLabel).toMatch(/^Team · Weekly · Thread/);
  expect(page.editor().notice).toContain('Everyone in this chat');
  act(() =>
    page.editor().onChange({ ...page.editor().draft, prompt: 'For the thread' })
  );
  await act(async () => page.editor().save.onPress());
  expect(mocks.save).toHaveBeenCalledWith(
    expect.objectContaining({
      bot: '~a',
      op: 'schedule',
      name: '0vabc',
      timing: expect.objectContaining({ prompt: 'For the thread' }),
      workspace: { id, since, threadId: expect.stringMatching(/^[0-9.]+$/) },
    })
  );
});

it('disables an open workspace draft if its enrollment changes, without allowing a DM fallback', async () => {
  const { id } = workspaceBot();
  const page = await render('~a');
  page.click('tasks');
  page.click('add-public-task');
  page.click('to-' + id);
  act(() =>
    page.editor().onChange({ ...page.editor().draft, prompt: 'Hello team' })
  );
  expect(page.editor().save.disabled).toBe(false);
  mocks.snapshot.bots[0].coordination!.channels[0].since = '~2026.12.18';
  page.switchTo('~a');
  expect(page.editor().save.disabled).toBe(true);
  await act(async () => page.editor().save.onPress());
  expect(mocks.save).not.toHaveBeenCalled();
});

it('keeps the room on each task control and displays its human title', async () => {
  const workspace = workspaceBot();
  mocks.snapshot.bots[0].tasks = [
    {
      id: '0v1',
      label: 'Watch',
      state: 'paused',
      revision: 'r',
      workspace,
      kind: 'prompt',
      timezone: 'UTC',
      schedule: '0 9 * * 1',
    },
  ];
  const page = await render('~a');
  page.click('tasks');
  expect(page.row('0v1').subtitle).toContain('Team · Weekly');
  await act(async () => page.row('active-0v1').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenLastCalledWith({
    op: 'resume',
    bot: '~a',
    name: '0v1',
    revision: 'r',
    workspace,
  });
  page.click('0v1');
  expect(page.editor().destinationLabel).toBe('Team · Weekly');
  act(() =>
    page.editor().onChange({ ...page.editor().draft, prompt: 'Updated' })
  );
  await act(async () => page.editor().save.onPress());
  expect(mocks.save).toHaveBeenLastCalledWith(
    expect.objectContaining({
      op: 'reschedule',
      bot: '~a',
      name: '0v1',
      revision: 'r',
      workspace,
    })
  );
});
it('creates a private recurring task using this bot’s clock and drops the draft on switch', async () => {
  mocks.snapshot.bots[0] = {
    ...scout,
    tools: ['schedule'],
    taskControls: true,
    timezone: 'America/New_York',
  };
  const page = await render('~a');
  page.click('tasks');
  page.click('add-task');
  expect(page.editor().destinationLabel).toBe('DM with Scout');
  expect(page.editor().save.disabled).toBe(true);
  act(() =>
    page.editor().onChange({ ...page.editor().draft, prompt: 'Plan tomorrow' })
  );
  await act(async () => page.editor().save.onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'schedule',
    bot: '~a',
    name: '0vabc',
    timing: {
      timezone: 'America/New_York',
      prompt: 'Plan tomorrow',
      schedule: '0 9 * * 1,2,3,4,5',
      deliveryMode: 'announce',
    },
  });
  page.click('add-task');
  page.switchTo('~b');
  page.click('tasks');
  expect(page.row('add-task')).toBeUndefined();
  expect(page.row('message').title).toBe('Message Quill');
});

it('edits the exact task without changing a custom schedule or silent delivery', async () => {
  mocks.snapshot.bots[0] = {
    ...scout,
    tools: ['schedule'],
    taskControls: true,
    tasks: [
      {
        id: '0v1',
        label: 'Watch',
        kind: 'prompt',
        state: 'paused',
        revision: 'r',
        deliveryMode: 'none',
        schedule: '0 * * * *',
        timezone: 'UTC',
        remaining: 2,
      },
    ],
  };
  const page = await render('~a');
  page.click('tasks');
  page.click('0v1');
  expect(page.editor().scheduleLabel).toBe('0 * * * *');
  act(() =>
    page.editor().onChange({ ...page.editor().draft, prompt: 'Watch closely' })
  );
  await act(async () => page.editor().save.onPress());
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'reschedule',
    bot: '~a',
    name: '0v1',
    revision: 'r',
    timing: {
      timezone: 'UTC',
      prompt: 'Watch closely',
      schedule: '0 * * * *',
      deliveryMode: 'none',
    },
  });
  await act(async () => page.row('active-0v1').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenLastCalledWith({
    op: 'resume',
    bot: '~a',
    name: '0v1',
    revision: 'r',
  });
});

it('keeps the bot name and permission limits readable on a narrow screen', async () => {
  mocks.narrow = true;
  mocks.snapshot.bots[0] = {
    ...scout,
    availableTools: ['projects', 'work', 'curl'],
  };
  const page = await render('~a');
  page.click('permissions');
  expect(page.view().title).toBe('Scout · Tools');
  expect(page.row('work').expanded).toBe(true);
  expect(page.row('curl').expanded).toBe(true);
});

it('keeps private projects opt-in, per bot and separate from project search', async () => {
  mocks.snapshot.bots[0] = { ...scout, availableTools: ['projects', 'work'] };
  const page = await render('~a');
  page.click('permissions');
  expect(page.row('projects').toggle!.value).toBe(true);
  expect(page.view().title).toBe('Scout · Tools and approvals');
  expect(page.view().useHorizontalTitleLayout).toBe(true);
  expect(page.row('work').title).toBe('Private projects');
  expect(page.row('work').toggle!.value).toBe(false);
  await act(async () => page.row('work').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenLastCalledWith({
    op: 'tool',
    name: 'work',
    bot: '~a',
    enabled: true,
  });
  page.switchTo('~b');
  page.click('permissions');
  expect(page.row('work')).toBeUndefined();
});

const service = {
  id: 'oauth-calendar',
  provider: 'calendar',
  name: 'Calendar',
  permission: 'mcp/calendar/a',
  enabled: false,
};

function connectCalendar() {
  mocks.snapshot.services = [service];
  mocks.snapshot.oauth = true;
  mocks.snapshot.bots = [
    { ...scout, connectors: [service] },
    {
      ...quill,
      nickname: 'Scout',
      connectors: [{ ...service, enabled: true }],
    },
  ];
}

it('manages access from the owner service by moon id and confirms a shared disconnect', async () => {
  connectCalendar();
  const page = await render();
  page.click('connections');
  expect(mocks.refreshStatus).toHaveBeenCalledOnce();
  expect(page.row(service.id).value).toBe('1 bot');
  page.click(service.id);
  expect(page.row('all')).toBeUndefined();
  expect(page.row('selected')).toBeUndefined();
  expect(page.row('~a').subtitle).toBe('~a');
  expect(page.row('~a').toggle!.value).toBe(false);
  expect(page.row('~b').toggle!.value).toBe(true);
  await act(async () => page.row('~a').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'connector',
    bot: '~a',
    name: service.id,
    permission: service.permission,
    enabled: true,
  });
  page.click('disconnect');
  expect(mocks.disconnect).not.toHaveBeenCalled();
  expect(page.dialog().open).toBe(true);
  await act(async () => page.dialog().onConfirm());
  expect(mocks.disconnect).toHaveBeenCalledOnce();
  expect(mocks.disconnect).toHaveBeenCalledWith('calendar');
});

const room = {
  id: '~owner/design',
  title: 'Design',
  audience: 'v1',
  others: [],
};
const guests = {
  ...room,
  id: '~owner/studio',
  title: 'Studio',
  others: ['~bob', '~sam'],
};

function newConnection(
  mode: 'all' | 'selected' = 'all',
  workspaces: string[] = []
) {
  mocks.snapshot.serviceWorkspaces = [room, guests];
  mocks.snapshot.services = [{ ...service, mode, workspaces }];
  mocks.snapshot.bots = [scout, quill].map((bot) => ({
    ...bot,
    connectors: [
      { ...service, enabled: mode === 'all' || bot.id === scout.id },
    ],
  }));
}

it('shows all current and future bots, then reflects one bot opting out without changing its peers', async () => {
  newConnection();
  const page = await render();
  page.click('connections');
  expect(page.row(service.id).value).toBe('All my bots');
  page.click(service.id);
  expect(page.row('all').selected).toBe(true);
  expect(page.row('selected').selected).toBe(false);
  expect(page.row('~a').subtitle).toContain('DMs only');
  expect(page.row('~a').toggle!.value).toBe(true);
  expect(page.row('~b').toggle!.value).toBe(true);
  await act(async () => page.row('~b').toggle!.onValueChange(false));
  const edit = { name: service.id, permission: service.permission };
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save).toHaveBeenCalledWith({
    ...edit,
    op: 'connector',
    enabled: false,
    bot: '~b',
  });
  newConnection('selected');
  page.switchTo();
  expect(page.row('selected').selected).toBe(true);
  expect(page.row('~a').toggle!.value).toBe(true);
  expect(page.row('~b').toggle!.value).toBe(false);
  await act(async () => page.row('~b').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenLastCalledWith({
    ...edit,
    op: 'connector',
    enabled: true,
    bot: '~b',
  });
  mocks.snapshot.bots[1] = {
    ...quill,
    connectors: [{ ...service, enabled: true }],
  };
  page.switchTo();
  expect(page.row('~b').toggle!.value).toBe(true);
  expect(page.row('selected').selected).toBe(true);
  await act(async () => page.row('all').onPress!());
  expect(mocks.save).toHaveBeenLastCalledWith({
    ...edit,
    op: 'service-mode',
    mode: 'all',
  });
  newConnection();
  page.switchTo();
  await act(async () => page.row('selected').onPress!());
  expect(mocks.save).toHaveBeenLastCalledWith({
    ...edit,
    op: 'service-mode',
    mode: 'selected',
  });
});

it('binds a workspace toggle to its audience and requires explicit review when other members can see replies', async () => {
  newConnection('selected');
  const page = await render();
  page.click('connections');
  page.click(service.id);
  expect(page.row(room.id).toggle!.value).toBe(false);
  await act(async () => page.row(room.id).toggle!.onValueChange(true));
  const edit = {
    op: 'service-workspace',
    name: service.id,
    permission: service.permission,
    group: room.id,
    audience: room.audience,
    enabled: true,
    allowGuests: false,
  };
  expect(mocks.save).toHaveBeenCalledWith(edit);
  act(() => page.row(guests.id).toggle!.onValueChange(true));
  expect(page.view().title).toBe('Review workspace access');
  expect(page.row('~bob').title).toBe('~bob');
  expect(page.row('~sam').title).toBe('~sam');
  page.click('cancel');
  expect(mocks.save).toHaveBeenCalledOnce();
  act(() => page.row(guests.id).toggle!.onValueChange(true));
  await act(async () => page.row('allow').onPress!());
  expect(mocks.save).toHaveBeenLastCalledWith({
    ...edit,
    group: guests.id,
    allowGuests: true,
  });
  newConnection('selected', [guests.id]);
  page.switchTo();
  expect(page.row(guests.id).toggle!.value).toBe(true);
  await act(async () => page.row(guests.id).toggle!.onValueChange(false));
  expect(mocks.save).toHaveBeenLastCalledWith({
    ...edit,
    group: guests.id,
    enabled: false,
  });
});

it('disables an open workspace confirmation after a membership change', async () => {
  newConnection();
  const page = await render();
  page.click('connections');
  page.click(service.id);
  act(() => page.row(guests.id).toggle!.onValueChange(true));
  mocks.snapshot.serviceWorkspaces = [
    { ...guests, audience: 'v2', others: ['~new'] },
  ];
  page.switchTo();
  expect(page.row('allow').disabled).toBe(true);
  expect(page.row('allow').onPress).toBeUndefined();
  page.back();
  act(() => page.row(guests.id).toggle!.onValueChange(true));
  expect(page.row('~new').title).toBe('~new');
  expect(page.row('~sam')).toBeUndefined();
  expect(mocks.save).not.toHaveBeenCalled();
});

it('explains default access before adding a server and opens only the confirmed permission', async () => {
  mocks.snapshot.services = [];
  mocks.snapshot.serviceWorkspaces = [];
  const page = await render();
  page.click('connections');
  page.click('add');
  expect(page.view().sections.at(-1).footer).toContain(
    'All current and future bots'
  );
  act(() => {
    page.row('name').textField!.onChangeText('Tracker');
    page.row('url').textField!.onChangeText('https://tracker.example/mcp');
  });
  const custom = {
    ...service,
    id: 'custom-test',
    provider: null,
    name: 'Tracker',
    permission: 'mcp/tracker/new',
    mode: 'all' as const,
    workspaces: [],
  };
  mocks.addServer.mockResolvedValueOnce(custom.permission);
  mocks.snapshot.services = [custom];
  await act(async () => page.view().rightActions[0].onPress());
  expect(page.view().title).toBe('Tracker');
  expect(page.row('all').selected).toBe(true);
  expect(mocks.save).not.toHaveBeenCalled();
});

it('links permissions to the current bot’s connections and clears the selection when switching bots', async () => {
  connectCalendar();
  const page = await render('~b');
  page.click('permissions');
  expect(page.row(service.id)).toBeUndefined();
  page.click('connections');
  expect(page.view().title).toBe('~b · Connections');
  await act(async () => page.row(service.id).toggle!.onValueChange(false));
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'connector',
    bot: '~b',
    name: service.id,
    permission: service.permission,
    enabled: false,
  });
  page.click('manage');
  page.click(service.id);
  page.switchTo('~a');
  page.click('connections');
  expect(page.view().title).toBe('~a · Connections');
  expect(page.row('disconnect')).toBeUndefined();
  expect(page.row(service.id).toggle!.value).toBe(false);
});

it('disables the service switch until its permission matches the active account', async () => {
  connectCalendar();
  mocks.snapshot.bots[0].connectors = [
    { ...service, permission: 'previous-account', enabled: true },
  ];
  const page = await render('~a');
  page.click('connections');
  expect(page.row(service.id).disabled).toBe(true);
  expect(page.row(service.id).toggle!.value).toBe(false);
  await act(async () => page.row(service.id).toggle!.onValueChange(true));
  expect(mocks.save).not.toHaveBeenCalled();
});

it('offers network and connector grants only on capable planets for the selected bot', async () => {
  mocks.snapshot.bots[0] = {
    ...scout,
    availableTools: ['calculate', 'web', 'curl'],
    connectors: [
      { id: 'docs', name: 'Reader', permission: 'mcp/v1', enabled: false },
    ],
  };
  const page = await render('~a');
  page.click('permissions');
  expect(page.row('web').toggle!.value).toBe(false);
  await act(async () => page.row('web').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenCalledWith({
    op: 'tool',
    name: 'web',
    bot: '~a',
    enabled: true,
  });
  await act(async () => page.row('docs').toggle!.onValueChange(true));
  expect(mocks.save).toHaveBeenLastCalledWith({
    op: 'connector',
    name: 'docs',
    permission: 'mcp/v1',
    bot: '~a',
    enabled: true,
  });
  page.switchTo('~b');
  page.click('permissions');
  expect(page.row('web')).toBeUndefined();
  expect(page.row('docs')).toBeUndefined();
});

it('opens a virtual run for the selected bot, and hides activity on older ships', async () => {
  mocks.snapshot.bots[1] = { ...quill, runInspector: true };
  const page = await render('~a');
  expect(page.row('activity')).toBeUndefined();
  page.switchTo('~b');
  page.click('activity');
  expect(page.view().title).toBe('Quill · Recent runs');
  expect(page.row('virtual-0v3').title).toBe('Clock check');
  page.click('virtual-0v3');
  expect(mocks.navigate).toHaveBeenLastCalledWith('ContextLensRun', {
    botShip: '~b',
    lensId: 'virtual-0v3',
  });
});

it('shows only the selected bot’s UTC month and supports older installations', async () => {
  mocks.snapshot.bots[1] = {
    ...quill,
    tokenUsage: {
      startDate: '2026-12-01',
      endDate: '2026-12-18',
      totals: {
        input: 650,
        output: 12,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 662,
      },
    },
  };
  const page = await render('~a');
  expect(page.row('monthly-usage')).toBeUndefined();
  page.switchTo('~b');
  expect(page.row('monthly-usage')).toMatchObject({
    title: 'Tokens this month',
    value: '662',
    subtitle: '650 input · 12 output across all providers since 2026-12-01 UTC',
  });
});

it('identifies the ship on memory and permission screens when nicknames collide', async () => {
  mocks.snapshot.bots = [scout, { ...quill, nickname: ' SCOUT ' }];
  const page = await render('~a');
  page.click('memory');
  expect(page.view().title).toBe('~a · Private memory');
  page.switchTo('~b');
  page.click('permissions');
  expect(page.view().title).toBe('~b · Tools and approvals');
});
