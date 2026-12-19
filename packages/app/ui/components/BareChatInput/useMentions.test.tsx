import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { firstDifference, shiftIndex, useMentions } from './useMentions';

const mocks = vi.hoisted(() => ({
  useMentionCandidates: vi.fn(),
  syncRosterForMentions: vi.fn(),
}));

vi.mock('@tloncorp/shared', () => ({ ALL_MENTION_ID: 'all' }));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/shared/store', () => ({
  useMentionCandidates: mocks.useMentionCandidates,
  syncRosterForMentions: mocks.syncRosterForMentions,
}));
vi.mock('../../utils', () => ({
  formatUserId: (id: string) => ({ display: `formatted ${id}` }),
}));

const chatId = '~sampel-palnet';

let renderer: ReactTestRenderer;
let result: ReturnType<typeof useMentions>;

function Harness({ enrolled = false }: { enrolled?: boolean }) {
  result = useMentions({
    chatId,
    roleOptions: [],
    botParticipants: enrolled
      ? [
          { id: '~nec', handle: '@Scout', nickname: 'Scout', mode: 'mentions' },
          { id: '~bud', handle: '@Quill', nickname: 'Quill', mode: 'all' },
        ]
      : undefined,
  });
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  mocks.useMentionCandidates.mockReturnValue({
    data: [
      {
        id: '~sampel-palnet',
        nickname: null,
        avatarImage: null,
        bio: null,
        status: null,
        color: null,
        priority: 4,
      },
    ],
  });
  act(() => {
    renderer = create(<Harness />);
  });
});

afterEach(() => {
  act(() => renderer.unmount());
  vi.unstubAllGlobals();
});

function type(text: string) {
  act(() => result.handleMention('', text));
}

test('queries mention candidates through the store hook once there is search text', () => {
  type('~samp');

  expect(mocks.useMentionCandidates).toHaveBeenLastCalledWith({
    chatId,
    query: 'samp',
    enabled: true,
  });
  expect(result.validOptions).toEqual([
    {
      id: '~sampel-palnet',
      title: '~sampel-palnet',
      subtitle: 'formatted ~sampel-palnet',
      type: 'contact',
      priority: 4,
      contact: {
        id: '~sampel-palnet',
        nickname: null,
        avatarImage: null,
        bio: null,
        status: null,
        color: null,
      },
    },
  ]);
});

test('does not enable the candidate query for a bare trigger', () => {
  type('~');

  expect(result.isMentionModeActive).toBe(true);
  expect(mocks.useMentionCandidates).toHaveBeenLastCalledWith({
    chatId,
    query: '',
    enabled: false,
  });
});

test('loads a group roster once mention mode opens, and no DM roster', () => {
  const groupId = '~zod/big';
  let inGroup!: ReturnType<typeof useMentions>;
  function GroupHarness() {
    inGroup = useMentions({ chatId: groupId, groupId, roleOptions: [] });
    return null;
  }
  let groupRenderer!: ReactTestRenderer;
  act(() => {
    groupRenderer = create(<GroupHarness />);
  });
  expect(mocks.syncRosterForMentions).not.toHaveBeenCalled();

  type('~');
  expect(mocks.syncRosterForMentions).not.toHaveBeenCalled();

  act(() => inGroup.handleMention('', '~'));
  expect(mocks.syncRosterForMentions).toHaveBeenCalledWith(groupId);
  act(() => groupRenderer.unmount());
});

test('firstDifference finds where two strings diverge', () => {
  expect(firstDifference('abc', 'abd')).toBe(2);
  expect(firstDifference('ab', 'abc')).toBe(2);
  expect(firstDifference('abc', 'ab')).toBe(2);
  expect(firstDifference('abc', 'abc')).toBe(3);
  expect(firstDifference('', 'a')).toBe(0);
});

test('shiftIndex keeps, moves, or drops an index around an edit', () => {
  // Removing "bcd" (positions 1-4) from "abcdef".
  expect(shiftIndex(0, 1, -3)).toBe(0);
  expect(shiftIndex(2, 1, -3)).toBeNull();
  expect(shiftIndex(4, 1, -3)).toBe(1);
  // Inserting two characters at position 1.
  expect(shiftIndex(0, 1, 2)).toBe(0);
  expect(shiftIndex(1, 1, 2)).toBe(3);
});

const option = {
  id: '~sampel-palnet',
  title: '~sampel-palnet',
  type: 'contact' as const,
  priority: 4,
};

test('an edit before the active trigger moves it with the text', () => {
  type('remove me ~samp');
  act(() => result.shiftActiveMention(0, -'remove me'.length));

  expect(result.isMentionModeActive).toBe(true);
  let selection: ReturnType<typeof result.handleSelectMention>;
  act(() => {
    selection = result.handleSelectMention(option, ' ~samp');
  });
  expect(selection!).toMatchObject({ text: ' ~sampel-palnet ' });
});

test('an edit that removes the active trigger closes the mention', () => {
  type('ab ~samp');
  act(() => result.shiftActiveMention(2, -4));

  expect(result.isMentionModeActive).toBe(false);
  let selection: ReturnType<typeof result.handleSelectMention>;
  act(() => {
    selection = result.handleSelectMention(option, 'abamp');
  });
  expect(selection!).toBeUndefined();
});

test('a dismissed trigger stays dismissed after an edit before it', () => {
  type('remove me ~samp');
  act(() => result.handleMentionEscape());
  act(() => result.shiftActiveMention(0, -'remove me'.length));
  act(() => result.handleMention(' ~samp', ' ~sampe'));

  expect(result.isMentionModeActive).toBe(false);
});

test('deleting a trigger before an existing tag keeps its offsets', () => {
  const original = 'see ~sampel-palnet please';
  const mention = { start: 4, end: 18, id: option.id, display: option.title };
  act(() => result.setMentions([mention]));
  act(() => result.handleMention(original, '@' + original, 1));
  act(() => result.handleMention('@' + original, original, 0));
  expect(result.mentions).toEqual([mention]);
});

test('an undo restores the ID of an edited tag, but ordinary pasted text does not', () => {
  const original = '👋 @Ada';
  const mark = { id: '~zod', display: '@Ada', start: 3, end: 7 };
  act(() => result.setMentions([mark]));
  act(() => result.handleMention(original, '👋 @Ad', 6));
  expect(result.mentions).toEqual([]);
  act(() => result.handleMention('👋 @Ad', original, 7, true));
  expect(result.mentions).toEqual([mark]);
  act(() => result.handleMention(original, '👋 @Ad', 6));
  act(() => result.handleMention('👋 @Ad', original, 7));
  expect(result.mentions).toEqual([]);
  act(() => result.handleMention(original, '👋 @Ad', 6));
  act(() => result.handleMention('👋 @Ad', original, 7, true));
  expect(result.mentions).toEqual([]);
});

test('replacing a query in a sentence keeps one separator and checks the caret', () => {
  const draft = 'Hi @sa tomorrow';
  act(() => result.handleMention('', draft, 6));
  expect(
    result.handleSelectMention(option, draft, draft.length)
  ).toBeUndefined();
  let selection;
  act(() => {
    selection = result.handleSelectMention(option, draft, 6);
  });
  expect(selection).toEqual({
    text: 'Hi ~sampel-palnet tomorrow',
    cursorPosition: 18,
  });
});

test('local workspace bots are mention suggestions only for enrolled chats', () => {
  act(() => renderer.update(<Harness enrolled />));
  type('@Qui');
  expect(result.validOptions[0]).toMatchObject({
    id: '~bud',
    title: 'Quill',
    type: 'contact',
  });
  expect(result.validOptions.some((o) => o.id === '~nec')).toBe(false);
  act(() => renderer.update(<Harness />));
  expect(result.validOptions.some((o) => o.id === '~bud')).toBe(false);
});
