import {
  type ConversationBotRun,
  type PresenceStatus,
  serializeComputingStatus,
} from '@tloncorp/api';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';

import { ChannelProvider } from '../../../contexts/channel';
import { useThinkingIndicator } from '../useThinkingIndicator';
import {
  isRunning,
  laggingRunSource,
  useConversationRunIndex,
} from './useConversationRunIndex';

const chat = 'chat/~zod/team';
const bots = ['~jim', '~quill', '~scout', '~wayne'];
const model = vi.hoisted(() => ({
  current: [] as PresenceStatus[],
  query: {
    data: undefined as ConversationBotRun[] | undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
  contacts: {},
}));
vi.mock('@tloncorp/shared', () => ({
  useConversationPresence: () => model.current,
  useOptimisticThinking: () => false,
}));
vi.mock('@tloncorp/shared/store', () => ({
  useVirtualBotIds: () => bots,
  useConversationBotRuns: () => model.query,
}));
vi.mock('../../../contexts/appDataContext', () => ({
  useContactIndex: () => model.contacts,
  useCalm: () => ({ disableNicknames: true }),
  useCurrentUserId: () => '~zod',
}));
vi.mock('../../contactNameResolver', () => ({
  resolveContactNameProps: ({ contactId }: { contactId: string }) => ({
    children: contactId,
  }),
}));

function present(ship: string, parentId: string | null = null): PresenceStatus {
  const blob = JSON.parse(
    serializeComputingStatus({ thinking: true, toolCalls: [] })
  );
  return {
    key: { context: '/channel/' + chat, ship, topic: 'computing' },
    display: {
      icon: null,
      text: 'Reading files',
      blob: JSON.stringify({ ...blob, threads: [{ parentId, toolCalls: [] }] }),
    },
    timing: { since: 0, timeout: '~s30' },
    contextId: chat,
  };
}
function run(
  botShip: string,
  status: ConversationBotRun['status'] = 'running',
  threadId: string | null = null
): ConversationBotRun {
  return {
    botShip,
    status,
    threadId,
    lensId: 'virtual-0v1',
    conversation: chat,
    preview: 'private',
    createdAt: 1,
    ownerListen: false,
  };
}

let view: ReactTestRenderer | undefined;
let thinking: string[], running: string[], label: string;
function Readout(_props: { thinking: string[]; label: string }) {
  return null;
}
function Indicator({
  channelId,
  threadId,
}: {
  running: string[];
  channelId: string;
  threadId?: string;
}) {
  const indicator = useThinkingIndicator({
    conversationId: channelId,
    threadId,
  });
  return (
    <Readout
      label={indicator.label}
      thinking={indicator.computingState?.ships.map((item) => item.ship) ?? []}
    />
  );
}
function Both({
  focused,
  threadId,
  channelId,
}: {
  focused: boolean;
  threadId?: string;
  channelId: string;
}) {
  const index = useConversationRunIndex(chat, undefined, focused);
  return (
    <ChannelProvider value={null} activity={index.activity}>
      <Indicator
        running={index.rows.filter(isRunning).map((r) => r.botShip)}
        channelId={channelId}
        threadId={threadId}
      />
    </ChannelProvider>
  );
}
function render(focused = true, threadId?: string, channelId = chat) {
  act(() => {
    const element = (
      <Both focused={focused} threadId={threadId} channelId={channelId} />
    );
    if (view) view.update(element);
    else view = create(element);
  });
  running = view!.root.findByType(Indicator).props.running;
  ({ thinking, label } = view!.root.findByType(Readout).props);
}
beforeAll(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
});
afterAll(() => {
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
    .IS_REACT_ACT_ENVIRONMENT;
});
beforeEach(() => {
  model.current = bots.map((b) => present(b));
  model.query.data = bots.map((b) => run(b));
  model.query.isError = false;
  model.query.isLoading = false;
  model.query.refetch.mockClear();
});
afterEach(() => {
  act(() => view?.unmount());
  view = undefined;
});

it('tracks four bots when presence clears first, then the owner list clears first', () => {
  render();
  expect(thinking).toEqual(bots);
  expect(thinking).toEqual(running);
  model.current = model.current.filter((r) => r.key.ship !== '~scout');
  render();
  expect(model.query.refetch).toHaveBeenCalledTimes(1);
  expect(thinking).toEqual(running);
  model.query.data = bots.map((b) =>
    run(b, b === '~wayne' ? 'running' : 'completed')
  );
  render();
  expect(thinking).toEqual(['~wayne']);
  expect(thinking).toEqual(running);
  model.query.data = bots.map((b) => run(b, 'completed'));
  render();
  expect(thinking).toEqual([]);
  expect(running).toEqual([]);
  model.current = [];
  render();
  expect(thinking).toEqual([]);
});

it('drops the last virtual delivery hold when Lens opens between clear and reply', () => {
  model.current = [present('~wayne')];
  render(false);
  model.current = [];
  render(false);
  expect(thinking).toEqual(['~wayne']);
  model.query.data = [run('~wayne', 'completed')];
  render();
  expect(thinking).toEqual([]);
  render(false);
  expect(thinking).toEqual([]);
});

it('distinguishes an empty list from a closed, loading or unavailable inspector', () => {
  model.current = [present('~scout')];
  model.query.data = [];
  render(false);
  expect(thinking).toEqual(['~scout']);
  model.query.isLoading = true;
  model.query.data = undefined;
  render();
  expect(thinking).toEqual(['~scout']);
  model.query.isLoading = false;
  model.query.data = [];
  render();
  expect(thinking).toEqual([]);
  model.query.isError = true;
  render();
  expect(thinking).toEqual(['~scout']);
});

it('coalesces presence changes during the first read and ignores unchanged renewals', () => {
  model.query.data = undefined;
  model.query.isLoading = true;
  render();
  model.current = [present('~scout'), present('~wayne')];
  render();
  model.current = [present('~wayne')];
  render();
  expect(model.query.refetch).not.toHaveBeenCalled();
  model.query.isLoading = false;
  model.query.data = [run('~wayne')];
  render();
  model.current = [present('~wayne')];
  render();
  expect(model.query.refetch).toHaveBeenCalledTimes(1);
  model.current = [present('~wayne', '123')];
  render();
  expect(model.query.refetch).toHaveBeenCalledTimes(2);
});

it('aggregates two active threads for one bot without copying stale tools or overriding another thread or DM', () => {
  model.current = [present('~scout')];
  model.query.data = [
    run('~scout', 'running', '123'),
    run('~scout', 'queued', '456'),
  ];
  render();
  expect(thinking).toEqual(['~scout']);
  expect(label).toBe('~scout is thinking in a thread...');
  render(true, '456');
  expect(thinking).toEqual([]);
  model.current = [present('~quill')];
  render(true, undefined, '~quill');
  expect(thinking).toEqual(['~quill']);
});

it('keeps ordinary presence and its delivery grace period independent of virtual history', () => {
  model.current = [present('~other')];
  model.query.data = [run('~jim', 'cancelled'), run('~scout', 'failed')];
  render();
  expect(thinking).toEqual(['~other']);
  model.current = [];
  render();
  expect(thinking).toEqual(['~other']);
});

it('refreshes only the lagging owner read and allows delivery after inference', () => {
  expect(laggingRunSource(run('~jim'), 'completed')).toBe('list');
  expect(laggingRunSource(run('~jim', 'completed'), 'dispatching')).toBe(
    'detail'
  );
  expect(laggingRunSource(run('~jim', 'failed'), 'tool_running')).toBe(
    'detail'
  );
  expect(laggingRunSource(run('~jim', 'completed'), 'delivering')).toBeNull();
  expect(laggingRunSource(run('~jim', 'cancelled'), 'aborted')).toBeNull();
  expect(laggingRunSource(run('~jim', 'running'), 'tool_running')).toBeNull();
});
