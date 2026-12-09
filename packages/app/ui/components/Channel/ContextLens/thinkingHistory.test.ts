import { expect, test } from 'vitest';

import {
  thinkingSessions,
  thinkingTime,
  withOwnerThinking,
} from './thinkingHistory';
import {
  type ContextLensThinkingEntry,
  type ContextLensEvent,
  lensFromRunPayload,
} from './types';

const base = {
  at: '~2026.12.8..15.20.01',
  episode: '0v1.abc',
  surface: 'conversation',
  sequence: 1,
  view: 'footer',
};
const shown = (
  client: string,
  seq: number,
  text: string,
  reason = 'computing'
): ContextLensThinkingEntry => ({
  ...base,
  client,
  seq,
  step: 'shown',
  text,
  reason,
});
const hide = (client: string, seq: number): ContextLensThinkingEntry => ({
  ...base,
  client,
  seq,
  step: 'hidden',
});
const label = '  Reading  the PDF…\nChecking <rows>\n';
const stream = [
  shown('tab-a', 8, label, 'membership-change'),
  shown('tab-b', 2, 'Other session'),
  shown('tab-a', 1, label),
  hide('tab-a', 9),
  shown('tab-a', 11, label),
  shown('tab-a', 12, 'Done'),
];

test('preserves exact text, repeat visits, and order within each browser session', () => {
  const snapshot = structuredClone(stream);
  expect(
    thinkingSessions(stream).map((session) => [
      session.client,
      session.entries.map((e) => [e.seq, e.text]),
    ])
  ).toEqual([
    [
      'tab-a',
      [
        [1, label],
        [11, label],
        [12, 'Done'],
      ],
    ],
    ['tab-b', [[2, 'Other session']]],
  ]);
  expect(stream).toEqual(snapshot);
  expect(
    thinkingSessions([shown('tab-a', 8, label, 'membership-change')])[0]
      .entries[0].text
  ).toBe(label);
  expect(thinkingTime(base.at)).toBe('15:20:01.000 UTC');
});

test('older snapshots, hidden-only recordings, and malformed entries add no transcript rows', () => {
  expect(thinkingSessions()).toEqual([]);
  expect(
    thinkingSessions([
      hide('tab-a', 1),
      null,
      { step: 'shown', text: ['invalid'] },
    ] as ContextLensThinkingEntry[])
  ).toEqual([]);
});

test('a later owner projection augments a final live snapshot, including when the lens timestamp is unchanged', () => {
  const read = (lensId: string, thinkingStream?: ContextLensThinkingEntry[]) =>
    lensFromRunPayload({
      schemaVersion: 1,
      lens: { lensId, status: 'completed', updatedAt: 10, thinkingStream },
    })!;
  const live: ContextLensEvent = {
    seq: 5,
    at: 10,
    phase: 'finished',
    lens: read('one'),
  };
  expect(withOwnerThinking(live, read('one', stream))).toMatchObject({
    seq: 5,
    phase: 'finished',
    lens: { status: 'completed', thinkingStream: stream },
  });
  const unsolicited = {
    ...live,
    lens: read('one', [shown('elsewhere', 1, 'unconfirmed')]),
  };
  expect(
    withOwnerThinking(unsolicited, read('other', stream))?.lens.thinkingStream
  ).toBeUndefined();
  expect(withOwnerThinking(live, read('one'))).toBe(live);
  const marked = { ...live.lens, thinkingStreamTruncated: true };
  expect(withOwnerThinking(live, marked)?.lens.thinkingStreamTruncated).toBe(
    true
  );
  const unconfirmed = { ...live, lens: marked };
  expect(withOwnerThinking(unconfirmed, marked)).toBe(unconfirmed);
  expect(
    withOwnerThinking(unconfirmed, read('other'))?.lens.thinkingStreamTruncated
  ).toBeUndefined();
});
