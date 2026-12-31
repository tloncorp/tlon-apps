import type { SlashCommandOption } from '@tloncorp/shared/domain';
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
  getTokenValue: () => 8,
  styled: () => 'KindPill',
}));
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

// Web shows 7 rows above the divider.
const options = (count: number): SlashCommandOption[] =>
  Array.from({ length: count }, (_, index) => ({
    command: `/c${index}`,
    title: `C${index}`,
    priority: index + 1,
  }));

function render(
  shown: SlashCommandOption[],
  query: string,
  onPress = vi.fn(),
  scrollIntoView = vi.fn()
) {
  const ref = React.createRef<SlashCommandController>();
  act(() => {
    renderer = create(
      <SlashCommandPopup
        ref={ref}
        options={shown}
        query={query}
        onPress={onPress}
      />,
      { createNodeMock: () => ({ scrollIntoView }) }
    );
  });
  return ref;
}

// The list's rows from the top down: a command's name, or `divider`.
const rows = () =>
  renderer.root
    .findByType('ScrollView' as React.ElementType)
    .findAll(
      (node) =>
        node.props.testID === 'SlashCommandDivider' ||
        typeof node.props['data-testid'] === 'string'
    )
    .map((node) =>
      node.props.testID === 'SlashCommandDivider'
        ? 'divider'
        : node.props['data-testid'].replace('-slash-command', '')
    );

test('with nothing typed, the first seven sit next to the input below a divider', () => {
  render(options(9), '');
  expect(rows()).toEqual([
    '/c8',
    '/c7',
    'divider',
    '/c6',
    '/c5',
    '/c4',
    '/c3',
    '/c2',
    '/c1',
    '/c0',
  ]);
});

test('no divider when the list fits above it', () => {
  render(options(7), '');
  expect(rows()).not.toContain('divider');
});

test('a typed query lists every match and no divider', () => {
  render(options(9), 'c');
  expect(rows()).toHaveLength(9);
  expect(rows().at(-1)).toBe('/c0');
  expect(rows()).not.toContain('divider');
});

test('the arrow keys reach a row past the divider and keep it in view', () => {
  const onPress = vi.fn();
  const scrollIntoView = vi.fn();
  const shown = options(9);
  const ref = render(shown, '', onPress, scrollIntoView);
  scrollIntoView.mockClear();
  for (let i = 0; i < 8; i++) {
    act(() => ref.current?.handleSlashCommandKey('ArrowUp'));
  }
  expect(scrollIntoView).toHaveBeenLastCalledWith({ block: 'nearest' });
  act(() => ref.current?.handleSlashCommandKey('Enter'));
  expect(onPress).toHaveBeenCalledWith(shown[8]);
});
