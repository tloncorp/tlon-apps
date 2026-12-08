import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { ContextLensPanel } from './ContextLensPanel';
import type { ContextLens, ContextLensEvent } from './types';

type Stored = {
  botShip: string;
  lensId: string;
  payload: { schemaVersion: 1; lens: ContextLens; ownerField: string };
};
const state = vi.hoisted(() => ({
  recent: [] as Stored[],
  records: new Map<string, Stored>(),
  copied: '',
  refresh: vi.fn(),
}));
vi.mock('@tloncorp/shared/store', () => ({
  useRecentContextLensRuns: () => ({ data: state.recent }),
  useContextLensRun: ({
    botShip,
    lensId,
  }: {
    botShip: string;
    lensId: string;
  }) => ({ data: state.records.get(botShip + '/' + lensId) }),
  ensureContextLensRun: state.refresh,
}));
vi.mock('@tloncorp/shared/logic', () => ({
  lensRunMatchesChannel: () => true,
}));
vi.mock('@tloncorp/ui', () => ({
  Icon: 'Icon',
  Pressable: 'Pressable',
  useCopy: (text: string) => ({
    doCopy: () => {
      state.copied = text;
    },
    didCopy: false,
  }),
}));
vi.mock('tamagui', () => ({
  ScrollView: 'ScrollView',
  SizableText: 'SizableText',
  View: 'View',
  XStack: 'XStack',
  YStack: 'YStack',
  getTokens: () => ({ space: { l: { val: 12 } } }),
}));
vi.mock('./useContextLensStore', () => ({
  useContextLensGatewayConfig: () => null,
  useContextLensRuns: (events: ContextLensEvent[]) => events,
  liveEventMatchesChannel: () => true,
}));
vi.mock('./RunInspector', () => ({ RunInspector: 'RunInspector' }));
vi.mock('./RunSummary', () => ({ RunSummary: 'RunSummary' }));
vi.mock('./RunTimeline', () => ({
  RunTimeline: 'RunTimeline',
  buildRunTimeline: () => [],
}));
vi.mock('./RecentRunList', () => ({ RecentRunList: 'RecentRunList' }));

const self = '~zod';
function record(id: string, text: string, at: number): Stored {
  return {
    botShip: self,
    lensId: id,
    payload: {
      schemaVersion: 1,
      ownerField: 'preserve this envelope',
      lens: {
        lensId: id,
        status: 'completed',
        updatedAt: at,
        thinkingStream: [
          {
            client: 'tab',
            episode: '0v1',
            step: 'shown',
            seq: 1,
            sequence: 1,
            surface: 'conversation',
            at: '~2026.12.8..15.20.01',
            text,
          },
        ],
      } as ContextLens,
    },
  };
}
function save(row: Stored) {
  state.records.set(row.botShip + '/' + row.lensId, row);
}
let renderer: ReactTestRenderer | undefined;
const renderPanel = (events: ContextLensEvent[] = []) => {
  const element = <ContextLensPanel events={events} streamStatus="connected" />;
  act(() => {
    if (renderer) renderer.update(element);
    else renderer = create(element);
  });
};
const host = (type: string) =>
  renderer!.root.find((node) => (node.type as unknown) === type);
const copy = () => {
  act(() =>
    renderer!.root
      .findByProps({ testID: 'LensCopyRawPayloadButton' })
      .props.onPress()
  );
  return JSON.parse(state.copied);
};
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  state.recent = [];
  state.records.clear();
  state.copied = '';
  state.refresh.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  vi.unstubAllGlobals();
});

test('the default view copies the entire self-bot owner envelope and keeps its fallback for a gateway-only run', () => {
  const owner = record('one', 'Owner observed', 10);
  const event: ContextLensEvent = {
    at: 20,
    seq: 7,
    phase: 'finished',
    lens: { ...owner.payload.lens, thinkingStream: undefined },
  };
  renderPanel([event]);
  expect(copy()).toEqual(JSON.parse(JSON.stringify(event)));
  state.recent = [owner];
  save(owner);
  renderPanel([event]);
  expect(copy()).toEqual(owner.payload);
  expect(host('RunInspector').props.lens.thinkingStream).toEqual(
    owner.payload.lens.thinkingStream
  );
});

test.each(['before', 'after'] as const)(
  'a pinned run keeps its owner key when its record arrives %s selection and later ages out of recent runs',
  (arrival) => {
    const pinned = record('one', 'Initial', 10);
    const other = record('two', 'Other run', 20);
    const event: ContextLensEvent = {
      at: 10,
      seq: 1,
      phase: 'finished',
      lens: { ...pinned.payload.lens, thinkingStream: undefined },
    };
    if (arrival === 'before') {
      state.recent = [pinned];
      save(pinned);
    }
    renderPanel([event]);
    const recent = host('RecentRunList');
    act(() => recent.props.onSelectRun(recent.props.runs[0]));
    if (arrival === 'after') {
      state.recent = [pinned];
      save(pinned);
      renderPanel([event]);
    }
    const revised = record('one', 'Late display receipt', 30);
    save(revised);
    save(other);
    state.recent = [other];
    renderPanel();
    expect(copy()).toEqual(revised.payload);
    expect(host('RunInspector').props.lens).toEqual(revised.payload.lens);
  }
);
