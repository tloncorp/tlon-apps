import type { ConversationBotRun } from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

import { PlanetRunList } from './RunAttribution';

vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('../../../contexts/appDataContext', () => ({
  useCalm: () => ({ disableNicknames: false }),
  useContactIndex: () => ({}),
}));
vi.mock('../useConversationComputingState', () => ({
  botDisplayNames: (ships: string[]) => ships,
}));
vi.mock('./LensButton', () => ({ LensButton: 'LensButton' }));
vi.mock('./format', () => ({ formatWallDateTime: () => 'Today' }));
vi.mock('../../Avatar', () => ({ ContactAvatar: 'Avatar' }));
vi.mock('../../ContactNameV2', () => ({ ContactName: 'ContactName' }));
vi.mock('tamagui', () => ({
  SizableText: 'Text',
  XStack: 'Row',
  YStack: 'Stack',
}));

beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;
});

function entry(
  botShip: string,
  status: ConversationBotRun['status'] = 'completed',
  lensId = 'virtual-1'
): ConversationBotRun {
  return {
    botShip,
    lensId,
    status,
    threadId: null,
    conversation: 'chat/~zod/notes',
    createdAt: 1,
    ownerListen: false,
    preview: 'Field notes',
  };
}

it('keeps a selected reply visible and correctly named after five bots finish', () => {
  const all = ['~a', '~b', '~c', '~d', '~e'];
  const target = entry('~e');
  const onSelect = vi.fn();
  const list = (rows: ConversationBotRun[]) => (
    <PlanetRunList rows={rows} compact target={target} onSelect={onSelect} />
  );
  let v: ReactTestRenderer;
  act(() => {
    v = create(list(all.map((b) => entry(b, 'running'))));
  });
  const selections = () => v.root.findAll((n) => n.props.selected === true);
  const rows = () =>
    v.root.findAll((n) => typeof n.props.selected === 'boolean');
  expect(rows()).toHaveLength(5);
  act(() => v.update(list(all.map((b) => entry(b)))));
  expect(rows()).toHaveLength(4);
  expect(selections()).toHaveLength(1);
  expect(selections()[0].props.accessibilityLabel).toBe(
    '~e, Today, Field notes'
  );
  act(() => selections()[0].props.onPress());
  expect(onSelect).toHaveBeenCalledWith(target);
  act(() => v.update(list(all.slice(0, 4).map((b) => entry(b)))));
  expect(rows()).toHaveLength(3);
  expect(selections()).toHaveLength(0);
  act(() => v.unmount());
});

it('preserves active, queued and pinned rows across changes to the history view', () => {
  const target = entry('~c', 'completed', 'virtual-2');
  const runs = [
    entry('~a', 'running'),
    entry('~b', 'running'),
    entry('~c', 'running'),
    entry('~d', 'queued'),
    entry('~e'),
    target,
  ];
  let v: ReactTestRenderer;
  act(() => {
    v = create(
      <PlanetRunList rows={runs} compact target={target} onSelect={vi.fn()} />
    );
  });
  const rows = () =>
    v.root.findAll((n) => typeof n.props.selected === 'boolean');
  const toggle = () =>
    v.root
      .find((n) => typeof n.props['aria-expanded'] === 'boolean')
      .props.onPress();
  expect(rows()).toHaveLength(5);
  expect(
    rows()
      .filter((n) => n.props.selected)
      .map((n) => n.props.testID)
  ).toEqual(['PlanetRun:~c/virtual-2']);
  act(toggle);
  expect(rows()).toHaveLength(6);
  act(toggle);
  expect(rows()).toHaveLength(5);
  act(() => v.unmount());
});

it('keeps each provider with its own moon across delivery and never invents a route for a queued turn', () => {
  const one: ConversationBotRun = {
    ...entry('~a', 'running'),
    botRoute: { provider: 'openai-device', model: 'gpt-test' },
  };
  const two: ConversationBotRun = { ...entry('~b', 'queued'), botRoute: null };
  const list = (rows: ConversationBotRun[]) => (
    <PlanetRunList rows={rows} compact onSelect={vi.fn()} />
  );
  let v: ReactTestRenderer;
  act(() => {
    v = create(list([one, two]));
  });
  const labels = () =>
    v.root
      .findAll((n) => typeof n.props.selected === 'boolean')
      .map((n) => n.props.accessibilityLabel);
  expect(labels()).toEqual([
    '~a, ChatGPT · gpt-test, Running, Field notes',
    '~b, Queued, Field notes',
  ]);
  act(() =>
    v.update(
      list([
        {
          ...two,
          status: 'running',
          botRoute: { provider: 'xai-device', model: 'grok-test' },
        },
        { ...one, status: 'completed' },
      ])
    )
  );
  expect(labels()).toEqual([
    '~b, Grok · grok-test, Running, Field notes',
    '~a, ChatGPT · gpt-test, Today, Field notes',
  ]);
  const screen = JSON.stringify(v!.toJSON());
  expect(screen).toContain('Grok · ');
  expect(screen).toContain('ChatGPT · ');
  act(() => v.unmount());
});

it('leaves room for a long moon ID without squeezing its status or losing the provider', () => {
  const botShip = '~tonsyd-hacsur-sampel-sampel';
  const run: ConversationBotRun = {
    ...entry(botShip, 'running'),
    botRoute: { provider: 'claude-code', model: 'claude-sonnet' },
  };
  let list: ReactTestRenderer;
  act(() => {
    list = create(<PlanetRunList rows={[run]} compact onSelect={vi.fn()} />);
  });
  const root = list!.root;
  const text = (value: string) =>
    root.find((node) => node.children.includes(value));
  expect(text(botShip).props.numberOfLines).toBeGreaterThan(1);
  expect(text('Running').props.flexShrink).toBe(0);
  expect(text('Claude Code · ').children).toContain(run.preview);
  const row = root.findByProps({ selected: false });
  expect(row.props.accessibilityLabel).toBe(
    `${botShip}, Claude Code · claude-sonnet, Running, Field notes`
  );
  act(() => list.unmount());
});
