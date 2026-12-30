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
vi.mock('tamagui', () => ({ View: 'View', XStack: 'XStack' }));
vi.mock('@tloncorp/ui', () => ({ Pressable: 'Pressable', Text: 'Text' }));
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
    { value: 'tasks', description: 'List tasks', more: true },
    { value: 'task', description: 'Open a task', more: true },
  ],
  total: 19,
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

test('shows the help, the count and the candidates with the typed part bold', () => {
  render(work);
  const header = renderer.root.findByProps({
    testID: 'SlashCommandArgumentHeader',
  });
  expect(header.findAllByType('Text' as React.ElementType).map(text)).toEqual([
    'action',
    '2 of 19',
  ]);
  const titles = renderer.root.findAllByType('Title' as React.ElementType);
  expect(titles.map(text)).toEqual(['tasks', 'task']);
  expect(titles[0].findByProps({ fontWeight: 'bold' }).props.children).toBe(
    'ta'
  );
  expect(
    renderer.root
      .findAllByType('Subtitle' as React.ElementType)
      .map((node) => node.props.children)
  ).toEqual(['List tasks', 'Open a task']);
});

test('the keys move through the candidates and accept one', () => {
  const onPressArgument = vi.fn();
  const ref = render(work, onPressArgument);
  act(() => ref.current?.handleSlashCommandKey('ArrowDown'));
  act(() => ref.current?.handleSlashCommandKey('Enter'));
  expect(onPressArgument).toHaveBeenCalledWith(work.candidates[1]);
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
