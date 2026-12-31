import type {
  SlashCommandArgumentCompletion,
  SlashCommandOption,
} from '@tloncorp/shared/domain';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import SlashCommandPopup, {
  type SlashCommandController,
} from './SlashCommandPopup';

vi.mock('react-native', () => ({
  Platform: { OS: 'web' },
  ScrollView: 'ScrollView',
}));
vi.mock('tamagui', () => ({
  View: 'View',
  XStack: 'XStack',
  getTokenValue: () => 8,
}));
vi.mock('@tloncorp/ui', () => ({
  Icon: 'Icon',
  Pressable: 'Pressable',
  Text: 'Text',
}));
vi.mock('./ContactList', () => ({ ContactList: 'ContactList' }));
vi.mock('./ListItem', () => ({
  ListItem: Object.assign(
    ({ children }: { children: React.ReactNode }) => children,
    {
      MainContent: 'MainContent',
      Title: 'Title',
      Subtitle: 'Subtitle',
      SystemIcon: 'SystemIcon',
    }
  ),
}));
vi.mock('./listItems/listItemUtils', () => ({
  useBoundHandler:
    <T,>(value: T, handler: (value: T) => void) =>
    () =>
      handler(value),
}));
vi.mock('./slashCommandIcon', () => ({ toIconType: () => 'Command' }));

let renderer: ReactTestRenderer;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
});

afterEach(() => {
  act(() => renderer?.unmount());
  vi.unstubAllGlobals();
});

const work: SlashCommandArgumentCompletion = {
  command: '/work',
  help: 'action',
  query: 'ta',
  start: 6,
  end: 8,
  candidates: [
    { value: 'tasks', kind: 'cmd', description: 'List tasks', more: true },
    { value: 'task', kind: 'cmd', description: 'Open a task', more: true },
  ],
  total: 19,
  freeKind: null,
  live: null,
  loading: false,
  whole: false,
};

function render(
  argument: SlashCommandArgumentCompletion,
  onPressArgument = vi.fn(),
  argumentCommand?: SlashCommandOption
) {
  const ref = React.createRef<SlashCommandController>();
  act(() => {
    renderer = create(
      <SlashCommandPopup
        ref={ref}
        options={[]}
        query=""
        onPress={vi.fn()}
        argument={argument}
        argumentCommand={argumentCommand}
        onPressArgument={onPressArgument}
      />
    );
  });
  return ref;
}

const text = (node: { props: { children?: unknown } }): string =>
  React.Children.toArray(node.props.children as React.ReactNode)
    .map((child) =>
      typeof child === 'string' ? child : text(child as typeof node)
    )
    .join('');

const titles = () =>
  renderer.root.findAllByType('Title' as React.ElementType).map(text);

test('shows the help, the count and the candidates in order with the typed part bold', () => {
  render(work);
  const header = renderer.root.findByProps({
    testID: 'SlashCommandArgumentHeader',
  });
  expect(header.findAllByType('Text' as React.ElementType).map(text)).toEqual([
    'action',
    '2 of 19',
  ]);
  expect(titles()).toEqual(['tasks', 'task']);
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['List tasks', 'Open a task']);
  expect(
    renderer.root
      .findAllByType('Icon' as React.ElementType)
      .map((node) => node.props.type)
  ).toEqual(['Prompt', 'Prompt']);
});

test('ArrowDown moves to the next-best candidate', () => {
  const onPressArgument = vi.fn();
  const ref = render(work, onPressArgument);
  expect(ref.current?.selectedArgument()).toBe(work.candidates[0]);
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  expect(ref.current?.selectedArgument()).toBe(work.candidates[1]);
  act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
  act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
  act(() => ref.current?.handleSlashCommandKey('Enter'));
  expect(onPressArgument).toHaveBeenCalledWith(work.candidates[0]);
});

describe("the command's row", () => {
  const command: SlashCommandOption = {
    command: '/zdr',
    title: 'Zero data retention',
    subtitle: 'Show or set zero data retention routing',
    priority: 13,
  };
  const zdr: SlashCommandArgumentCompletion = {
    command: '/zdr',
    help: 'switch',
    query: '',
    start: 5,
    end: 5,
    candidates: [
      { value: 'on', kind: 'tell', more: false },
      { value: 'off', kind: 'tell', more: false },
    ],
    total: 2,
    freeKind: null,
    live: null,
    loading: false,
    whole: true,
  };
  const sendKey = () =>
    renderer.root.findAllByProps({ testID: 'SlashCommandSendKey' });

  test('leads a whole command and holds the selection until an arrow moves it', () => {
    const onPressArgument = vi.fn();
    const ref = render(zdr, onPressArgument, command);
    expect(titles()).toEqual(['Zero data retention', 'on', 'off']);
    expect(sendKey()).not.toHaveLength(0);
    expect(ref.current?.isCommandSelected()).toBe(true);
    expect(ref.current?.selectedArgument()).toBeNull();

    act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
    expect(ref.current?.isCommandSelected()).toBe(false);
    expect(ref.current?.selectedArgument()).toBe(zdr.candidates[0]);

    act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
    expect(ref.current?.isCommandSelected()).toBe(true);
  });

  test('accepting from it takes the first candidate', () => {
    const onPressArgument = vi.fn();
    const ref = render(zdr, onPressArgument, command);
    act(() => ref.current?.handleSlashCommandKey('Enter'));
    expect(onPressArgument).toHaveBeenCalledWith(zdr.candidates[0]);
  });

  test('only labels the list once a word is typed', () => {
    const ref = render(
      { ...zdr, query: 'o', end: 6, whole: false },
      vi.fn(),
      command
    );
    expect(titles()).toEqual(['Zero data retention', 'on', 'off']);
    expect(sendKey()).toHaveLength(0);
    expect(ref.current?.isCommandSelected()).toBe(false);
    expect(ref.current?.selectedArgument()).toBe(zdr.candidates[0]);
  });
});

test("the user's own word is offered to send as typed", () => {
  render({
    ...work,
    query: 'gpt',
    candidates: [{ value: 'gpt', kind: 'word', more: false, own: true }],
    total: 2,
  });
  expect(titles()).toEqual(['gpt']);
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['Send it as typed']);
  expect(
    renderer.root.findAllByProps({ testID: 'SlashCommandKind-word' })
  ).not.toHaveLength(0);
});

test('a named free kind is the last row, dashed, and the keys skip it', () => {
  const onPressArgument = vi.fn();
  const ref = render(
    {
      ...work,
      query: '',
      candidates: [{ value: 'all', kind: 'tell', more: false }],
      total: 1,
      freeKind: 'numb',
    },
    onPressArgument
  );
  expect(titles()).toEqual(['all', 'number']);
  expect(
    renderer.root.findAllByProps({ testID: 'SlashCommandKind-numb' })
  ).not.toHaveLength(0);
  expect(
    renderer.root.findAllByType('Icon' as React.ElementType).at(-1)?.props.type
  ).toBe('Radio');
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['Or type a number']);
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  act(() => ref.current?.handleSlashCommandKey('Enter'));
  expect(onPressArgument).toHaveBeenCalledWith({
    value: 'all',
    kind: 'tell',
    more: false,
  });
});

test('a free word shows only its help', () => {
  render({ ...work, help: 'provider', candidates: [], total: 0 });
  const header = renderer.root.findByProps({
    testID: 'SlashCommandArgumentHeader',
  });
  expect(header.findAllByType('Text' as React.ElementType).map(text)).toEqual([
    'provider',
    '',
  ]);
  expect(
    renderer.root.findAllByType('ScrollView' as React.ElementType)
  ).toEqual([]);
});

describe('live values', () => {
  const models: SlashCommandArgumentCompletion = {
    command: '/model',
    help: 'model or provider/model',
    query: '',
    start: 7,
    end: 7,
    candidates: [
      { value: 'list', kind: 'tell', more: false },
      { value: 'default', kind: 'cmd', description: 'Follow', more: true },
    ],
    total: 2,
    freeKind: 'word',
    live: { names: ['model'], index: 1 },
    loading: true,
    whole: true,
  };
  const answered: SlashCommandArgumentCompletion = {
    ...models,
    candidates: [
      ...models.candidates,
      {
        value: 'gpt-6',
        kind: 'word',
        description: 'GPT 6',
        more: false,
        live: true,
      },
    ],
    total: 3,
    loading: false,
  };

  // The free kind's row is titled by its kind, `word`.
  const rows = titles;

  test('a first read shows one loading row above the free kind, which the keys skip', () => {
    const onPressArgument = vi.fn();
    const ref = render(models, onPressArgument);
    expect(rows()).toEqual(['list', 'default', 'Loading…', 'word']);
    act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
    act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
    act(() => ref.current?.handleSlashCommandKey('Enter'));
    expect(onPressArgument).toHaveBeenCalledWith(models.candidates[1]);
  });

  test('the answer lands after the declared rows and keeps the selection', () => {
    const ref = render(models);
    act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
    expect(ref.current?.selectedArgument()).toBe(models.candidates[1]);
    act(() => {
      renderer.update(
        <SlashCommandPopup
          ref={ref}
          options={[]}
          query=""
          onPress={vi.fn()}
          argument={answered}
          onPressArgument={vi.fn()}
        />
      );
    });
    expect(rows()).toEqual(['list', 'default', 'gpt-6', 'word']);
    expect(ref.current?.selectedArgument()).toBe(answered.candidates[1]);
    act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
    expect(ref.current?.selectedArgument()).toBe(answered.candidates[2]);
    const header = renderer.root.findByProps({
      testID: 'SlashCommandArgumentHeader',
    });
    expect(header.findAllByType('Text' as React.ElementType).map(text)).toEqual(
      ['model or provider/model', '3 choices']
    );
  });

  test('a live-only argument shows its loading row alone', () => {
    render({
      ...models,
      help: 'name',
      candidates: [],
      total: 0,
      freeKind: null,
    });
    expect(rows()).toEqual(['Loading…']);
  });
});
