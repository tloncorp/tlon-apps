import type { SlashCommandArgumentCompletion } from '@tloncorp/shared/domain';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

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
};

function render(
  argument: SlashCommandArgumentCompletion,
  onPressArgument = vi.fn()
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

test('shows the help, the count and the candidates bottom-up with the typed part bold', () => {
  render(work);
  const header = renderer.root.findByProps({
    testID: 'SlashCommandArgumentHeader',
  });
  expect(header.findAllByType('Text' as React.ElementType).map(text)).toEqual([
    'action',
    '2 of 19',
  ]);
  expect(titles()).toEqual(['task', 'tasks']);
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['Open a task', 'List tasks']);
  expect(
    renderer.root
      .findAllByType('Icon' as React.ElementType)
      .map((node) => node.props.type)
  ).toEqual(['Prompt', 'Prompt']);
});

test('ArrowUp moves away from the input to the next-best candidate', () => {
  const onPressArgument = vi.fn();
  const ref = render(work, onPressArgument);
  expect(ref.current?.selectedArgument()).toBe(work.candidates[0]);
  act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
  act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
  expect(ref.current?.selectedArgument()).toBe(work.candidates[1]);
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  act(() => ref.current?.handleSlashCommandKey('Enter'));
  expect(onPressArgument).toHaveBeenCalledWith(work.candidates[0]);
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

test('a named free kind is the top row, dashed, and the keys skip it', () => {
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
  expect(titles()).toEqual(['number', 'all']);
  expect(
    renderer.root.findAllByProps({ testID: 'SlashCommandKind-numb' })
  ).not.toHaveLength(0);
  expect(
    renderer.root.findAllByType('Icon' as React.ElementType)[0].props.type
  ).toBe('Radio');
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['Or type a number']);
  act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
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
