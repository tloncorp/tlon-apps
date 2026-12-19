import type { VirtualBot, VirtualBots } from '@tloncorp/api';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { beforeEach, expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';
import type { SettingsSectionModel } from '../../../ui/components/SettingsList';
import { PlanetBotEditor } from './PlanetBotEditor';
import type { EntryDraft } from './planetBotSections';

const history = vi.hoisted(() => vi.fn());
const lookup = vi.hoisted(() => vi.fn());
vi.mock('@tloncorp/shared/store', () => ({
  loadBotFileRevision: history,
  useVirtualBotModels: lookup,
}));
vi.mock('./PlanetProviderConnect', () => ({
  PlanetProviderConnect: 'PlanetProviderConnect',
}));
vi.mock('./PlanetProviderSelect', () => ({
  PlanetProviderSelect: 'PlanetProviderSelect',
}));
vi.mock('./PlanetModelSelect', () => ({
  PlanetModelSelect: 'PlanetModelSelect',
}));
vi.mock('@tloncorp/ui', () => ({ ConfirmDialog: 'ConfirmDialog' }));
vi.mock('../../../ui/components/SettingsList', () => ({
  SettingsListScreenView: 'SettingsListScreenView',
}));

setupReactTestEnvironment();

const fact = {
  name: 'tone',
  body: 'Direct',
  revision: '4',
  source: 'Settings',
  at: '~2026.12.17',
};
const scout: VirtualBot = {
  id: '~scout',
  nickname: 'Scout',
  model: 'test',
  files: {},
  skills: {},
  memory: [fact],
  tasks: [],
  sessions: [],
  prompts: {},
  tools: [],
  policy: 'ask',
  grants: [],
};
const data: VirtualBots = {
  owner: '~owner',
  bots: [scout],
  sources: [],
  global: [{ ...fact, body: 'Friendly', revision: '2' }],
  forgotten: { timezone: '17' },
};
const save = vi.fn();

const catalog = {
  provider: 'openai-device',
  status: 'ready',
  owner: '~owner',
  defaultModel: 'gpt-6.3-astra',
  models: [
    { id: 'gpt-6.3-astra' },
    { id: 'test' },
    { id: 'alternative', name: 'Alternative' },
  ],
};
beforeEach(() => {
  save.mockClear();
  lookup
    .mockReset()
    .mockReturnValue({ catalog, loading: false, retry: vi.fn() });
});

async function render(draft: EntryDraft, current = scout, snapshot = data) {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <PlanetBotEditor
        draft={draft}
        data={snapshot}
        bot={current}
        busy={false}
        close={vi.fn()}
        save={save}
      />
    );
  });
  const screen = () =>
    tree.root.find(
      (node) => (node.type as unknown) === 'SettingsListScreenView'
    ).props;
  const row = (key: string) =>
    (screen().sections as SettingsSectionModel[])
      .flatMap((section) => section.rows)
      .find((row) => row.key === key)!;
  return {
    change: (key: string, value: string) =>
      act(() => {
        row(key).textField!.onChangeText(value);
      }),
    row,
    screen,
    element: (key: string) =>
      (screen().sections as SettingsSectionModel[]).find((s) => s.key === key)
        ?.element?.props as
        | {
            value: string;
            provider: string;
            onChange: (provider: string) => void;
            description?: string;
          }
        | undefined,
    picker: () =>
      (screen().sections as SettingsSectionModel[]).find(
        (section) => section.key === 'model'
      )?.element?.props as
        | {
            value: string;
            onChange: (id: string) => void;
            description?: string;
          }
        | undefined,
    submit: () => screen().rightActions[0].onPress?.(),
    disabled: () => screen().rightActions[0].disabled,
    remove: () =>
      act(() => {
        row('delete').onPress!();
      }),
    dialog: () =>
      tree.root.find((node) => (node.type as unknown) === 'ConfirmDialog')
        .props,
  };
}

it('recreates a forgotten owner topic from a bot without a bot id or stale revision', async () => {
  const editor = await render({ kind: 'global' });
  editor.change('name', 'timezone');
  editor.change('body', 'Eastern');
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    op: 'global',
    name: 'timezone',
    body: 'Eastern',
    revision: '17',
  });
});

it('edits a private fact with its own revision, regardless of a matching global key', async () => {
  const editor = await render({ kind: 'memory', ...fact, fact });
  editor.change('body', 'Concise');
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    op: 'memory',
    bot: '~scout',
    name: 'tone',
    body: 'Concise',
    revision: '4',
  });
});

it('blocks stale private edits and never treats clearing a field as delete', async () => {
  const editor = await render(
    { kind: 'memory', ...fact, fact },
    {
      ...scout,
      memory: [{ ...fact, revision: '5' }],
    }
  );
  editor.change('body', 'Concise');
  expect(editor.disabled()).toBe(true);
  const current = await render({ kind: 'memory', ...fact, fact });
  current.change('body', '');
  expect(current.disabled()).toBe(true);
  current.remove();
  expect(current.dialog().open).toBe(true);
  expect(save).not.toHaveBeenCalled();
  current.dialog().onConfirm();
  expect(save).toHaveBeenCalledWith({
    op: 'memory',
    bot: '~scout',
    name: 'tone',
    body: '',
    revision: '4',
  });
});

it('previews previous contents without a write and restores only through a revision-checked save', async () => {
  const name = 'proposal.md';
  const fileHeads = { [name]: { id: 'file-1', revision: '2' } };
  const editor = await render(
    { kind: 'file', name, body: 'second' },
    { ...scout, fileHeads, files: { [name]: 'second' } }
  );
  history.mockResolvedValueOnce({
    id: 'file-1',
    revision: '1',
    body: 'first',
    author: '~owner',
    at: '~2026.12.17',
  });
  await act(async () => {
    editor.row('previous').onPress?.();
  });
  expect(history).toHaveBeenCalledWith('~owner', '~scout', 'file-1', '1');
  expect(editor.row('preview').textField?.value).toBe('first');
  expect(editor.disabled()).toBe(true);
  await act(async () => {
    editor.row('restore').onPress?.();
  });
  expect(editor.row('body').textField?.value).toBe('first');
  expect(save).not.toHaveBeenCalled();
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    op: 'file',
    bot: '~scout',
    name,
    body: 'first',
    revision: '2',
  });
});

it('counts UTF-8 bytes and rejects duplicate or malformed topics', async () => {
  const editor = await render({ kind: 'global' });
  editor.change('body', 'Eastern');
  for (const name of ['tone', 'TIMEZONE', 'tz.x', 'a'.repeat(65)]) {
    editor.change('name', name);
    expect(editor.disabled()).toBe(true);
  }
  editor.change('name', 'timezone');
  editor.change('body', '🕑'.repeat(257));
  expect(editor.disabled()).toBe(true);
  editor.change('body', '🕑'.repeat(256));
  expect(editor.disabled()).toBe(false);
});

it('mints a native Harness identity and only edits the changed public fields', async () => {
  const editor = await render({ kind: 'create' });
  editor.change('nickname', ' Quill ');
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    mint: {
      nickname: 'Quill',
      model: 'gpt-6.3-astra',
      harness: 'harness',
      avatar: null,
      persona: '',
    },
  });
  const profile = await render({
    kind: 'profile',
    nickname: 'Scout',
    bio: 'Research',
    avatar: '',
  });
  profile.change('bio', '');
  profile.submit();
  expect(save).toHaveBeenCalledWith({
    profile: { ship: '~scout', edits: { bio: null } },
  });
});

it('stages one listed ID for the selected bot until Save and rejects search text', async () => {
  const editor = await render({ kind: 'model', model: scout.model });
  expect(editor.screen().title).toBe('Scout · Default model');
  expect(editor.row('subscription').title).toBe('ChatGPT subscription');
  expect(editor.picker()?.value).toBe('test');
  expect(editor.disabled()).toBe(true);
  act(() => editor.picker()!.onChange('Alternative'));
  expect(editor.disabled()).toBe(true);
  act(() => editor.picker()!.onChange('alternative'));
  expect(editor.disabled()).toBe(false);
  expect(save).not.toHaveBeenCalled();
  editor.submit();
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith({
    op: 'model',
    bot: scout.id,
    body: 'alternative',
  });
});

it('keeps a retired saved model visible without silently replacing it', async () => {
  const editor = await render(
    { kind: 'model', model: 'legacy-id' },
    { ...scout, model: 'legacy-id' }
  );
  expect(editor.picker()?.value).toBe('legacy-id');
  expect(editor.picker()?.description).toMatch(/no longer listed/);
  editor.submit();
  expect(save).not.toHaveBeenCalled();
});

it('keeps the create form name while choosing a listed subscription model', async () => {
  lookup.mockReturnValue({
    catalog: { ...catalog, defaultModel: 'retired' },
    loading: false,
  });
  const editor = await render({ kind: 'create' });
  editor.change('nickname', 'Juno');
  expect(editor.picker()?.value).toBe('');
  expect(editor.disabled()).toBe(true);
  act(() => editor.picker()!.onChange('alternative'));
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    mint: expect.objectContaining({ nickname: 'Juno', model: 'alternative' }),
  });
});

it('waits for the catalog and offers retry or explicit manual entry on failure', async () => {
  lookup.mockReturnValue({ loading: true });
  const waiting = await render({ kind: 'create' });
  waiting.change('nickname', 'Jim');
  expect(waiting.disabled()).toBe(true);
  expect(waiting.row('model').title).toMatch(/Loading models/);
  const retry = vi.fn();
  lookup.mockReturnValue({ loading: false, retry });
  const editor = await render({ kind: 'model', model: 'test' });
  editor.row('retry').onPress!();
  expect(retry).toHaveBeenCalledOnce();
  expect(editor.row('model').textField).toBeUndefined();
  act(() => {
    editor.row('manual').onPress!();
  });
  editor.change('model', 'two words');
  expect(editor.disabled()).toBe(true);
  editor.change('model', 'é'.repeat(65));
  expect(editor.disabled()).toBe(true);
  editor.change('model', 'next-model');
  expect(editor.disabled()).toBe(false);
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    op: 'model',
    bot: scout.id,
    body: 'next-model',
  });
});

it('keeps unrelated editors out of provider discovery', async () => {
  await render({ kind: 'file' });
  expect(lookup).toHaveBeenCalledWith('~owner', false, 'openai-device');
});

const configured: VirtualBots = {
  ...data,
  defaultProvider: 'openai-device',
  providers: [
    { id: 'openai-device', connected: true },
    { id: 'openai', connected: true },
    { id: 'openrouter', connected: true },
    { id: 'xai-device', connected: false },
    { id: 'basic', connected: true },
  ],
};
const routeDraft: EntryDraft = {
  kind: 'model',
  model: 'test',
  provider: 'openai-device',
  revision: 'edit',
  zdr: false,
};

it('requires the second provider’s catalog even when both providers have a model with the same id', async () => {
  const editor = await render(routeDraft, scout, configured);
  expect(editor.disabled()).toBe(true);
  act(() => editor.picker()!.onChange('alternative'));
  act(() => editor.element('provider')!.onChange('openai'));
  expect(lookup).toHaveBeenLastCalledWith('~owner', true, 'openai');
  expect(editor.picker()).toBeUndefined();
  expect(editor.disabled()).toBe(true);
  lookup.mockReturnValue({
    catalog: { ...catalog, provider: 'openai', defaultModel: 'test' },
    loading: false,
  });
  act(() => editor.element('provider')!.onChange('openai-device'));
  act(() => editor.element('provider')!.onChange('openai'));
  expect(editor.picker()?.value).toBe('test');
  expect(editor.disabled()).toBe(false);
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    op: 'route',
    bot: '~scout',
    provider: 'openai',
    body: 'test',
    revision: 'edit',
    zdr: false,
  });
});

it('shows setup without saving a disconnected provider, and going back restores the original route', async () => {
  const editor = await render(routeDraft, scout, configured);
  act(() => editor.element('provider')!.onChange('xai-device'));
  expect(editor.element('setup')?.provider).toBe('xai-device');
  expect(lookup).toHaveBeenLastCalledWith('~owner', false, 'xai-device');
  expect(editor.disabled()).toBe(true);
  act(() => editor.element('provider')!.onChange('openai-device'));
  expect(editor.picker()?.value).toBe('test');
  expect(editor.disabled()).toBe(true);
  expect(save).not.toHaveBeenCalled();
});

it('requires explicit consent to turn off an existing zero retention requirement', async () => {
  const editor = await render(
    { ...routeDraft, provider: 'openrouter', zdr: true },
    scout,
    configured
  );
  act(() => editor.element('provider')!.onChange('openai-device'));
  expect(editor.row('zdr').toggle!.value).toBe(true);
  expect(editor.disabled()).toBe(true);
  act(() => editor.row('zdr').toggle!.onValueChange(false));
  expect(editor.disabled()).toBe(false);
});

it('mints on the chosen managed provider without a second configuration write', async () => {
  const editor = await render({ kind: 'create' }, scout, configured);
  editor.change('nickname', 'Juno');
  act(() => editor.element('provider')!.onChange('basic'));
  expect(editor.picker()).toBeUndefined();
  expect(editor.disabled()).toBe(false);
  editor.submit();
  expect(save).toHaveBeenCalledWith({
    mint: expect.objectContaining({ nickname: 'Juno', model: 'default' }),
    route: { provider: 'basic', zdr: true },
  });
});
