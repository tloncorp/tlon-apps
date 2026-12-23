import React from 'react';
import { ReactTestRenderer, act, create } from 'react-test-renderer';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import type { ConversationComputingState } from './useConversationComputingState';
import { ThinkingState } from './ThinkingState';

const mocks = vi.hoisted(() => ({
  computing: null as ConversationComputingState | null,
  optimistic: false,
  fontScale: 1,
  inspect: vi.fn(),
  owned: [] as string[],
}));

vi.mock('@tloncorp/shared', () => ({
  useOptimisticThinking: () => mocks.optimistic,
}));

vi.mock('./useConversationComputingState', () => ({
  useConversationComputingState: () => mocks.computing,
}));

vi.mock('../../contexts/channel', () => ({
  useChannelActivity: () => undefined,
  useThinkingAction: () => mocks.inspect,
  useChannelBotShips: () => mocks.owned,
}));
vi.mock('../Avatar', () => ({ ContactAvatar: 'ContactAvatar' }));
vi.mock('@tloncorp/ui', () => ({
  Text: 'Text',
  mobileTypeStyles: { '$label/m': { lineHeight: 20 } },
}));
vi.mock('react-native', () => ({
  Pressable: 'Pressable',
  useWindowDimensions: () => ({
    fontScale: mocks.fontScale,
    width: 390,
    height: 844,
    scale: 3,
  }),
}));
vi.mock('tamagui', () => ({
  AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
  Spinner: 'Spinner',
  View: 'View',
  XStack: 'XStack',
}));

const computing = (): ConversationComputingState => ({
  ships: [
    { ship: '~bot', label: 'Thinking...', toolCalls: [], activeToolCalls: [] },
  ],
  label: 'Thinking...',
  toolCalls: [],
  activeToolCalls: [],
});

describe('ThinkingState', () => {
  beforeAll(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  });

  afterAll(() => {
    delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT;
  });

  beforeEach(() => {
    mocks.computing = null;
    mocks.optimistic = false;
    mocks.fontScale = 1;
    mocks.inspect.mockClear();
    mocks.owned = [];
  });

  it('opens the inspector only for an owned participant reporting work', async () => {
    let renderer: ReactTestRenderer;
    mocks.computing = computing();
    const render = async (owned: string[]) => {
      mocks.owned = owned;
      const el = <ThinkingState conversationId="~bot" channelType="dm" />;
      await act(async () => {
        if (renderer) renderer.update(el);
        else renderer = create(el);
      });
      return renderer!.root.findByProps({ testID: 'ConversationThinking' })
        .props;
    };
    expect((await render(['~other'])).onPress).toBeUndefined();
    const button = await render(['~bot']);
    expect(button.accessibilityRole).toBe('button');
    button.onPress();
    expect(mocks.inspect).toHaveBeenCalledTimes(1);
    act(() => renderer!.unmount());
  });

  it('shows optimistic thinking without holding the row after expiry', () => {
    const row = () => <ThinkingState conversationId="~bot" channelType="dm" />;
    let renderer!: ReactTestRenderer;
    mocks.optimistic = true;
    act(() => {
      renderer = create(row());
    });
    const labels = () =>
      renderer.root
        .findAll((node) => (node.type as unknown) === 'Text')
        .map((node) => node.props.children);
    expect(labels()).toEqual(['Thinking...']);

    mocks.optimistic = false;
    act(() => renderer.update(row()));
    expect(labels()).toEqual([]);
    act(() => renderer.unmount());
  });

  it('sizes the visible row for two label lines at the device font scale', async () => {
    const rowHeightAt = async (fontScale: number) => {
      mocks.fontScale = fontScale;
      mocks.computing = computing();
      let renderer: ReactTestRenderer;
      await act(async () => {
        renderer = create(
          <ThinkingState conversationId="chat" channelType="chat" />
        );
      });
      const height = renderer!.root.find(
        (node) => (node.type as unknown) === 'View'
      ).props.height;
      act(() => renderer!.unmount());
      return height;
    };

    expect(await rowHeightAt(1)).toBe(52);
    expect(await rowHeightAt(2)).toBeGreaterThanOrEqual(2 * 20 * 2);
  });

  it('resizes the row when the font scale changes while mounted', async () => {
    const rowHeight = (renderer: ReactTestRenderer) =>
      renderer.root.find((node) => (node.type as unknown) === 'View').props
        .height;
    mocks.computing = computing();
    let renderer: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ThinkingState conversationId="chat" channelType="chat" />
      );
    });
    expect(rowHeight(renderer!)).toBe(52);

    mocks.fontScale = 2;
    await act(async () => {
      renderer!.update(
        <ThinkingState conversationId="chat" channelType="chat" />
      );
    });
    expect(rowHeight(renderer!)).toBeGreaterThanOrEqual(2 * 20 * 2);
    act(() => renderer!.unmount());
  });

  it('does not mount an animated spinner while hidden', async () => {
    let renderer: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ThinkingState conversationId="chat" channelType="chat" />
      );
    });

    expect(
      renderer!.root.findAll((node) => (node.type as unknown) === 'Spinner')
    ).toHaveLength(0);
    expect(
      renderer!.root.find((node) => (node.type as unknown) === 'View').props
        .height
    ).toBe(0);
    act(() => renderer!.unmount());
  });

  it('holds only for the remaining bot and drops the hold on a thread or DM switch', async () => {
    let renderer: ReactTestRenderer;
    const render = async (
      id: string,
      author: string,
      channel = 'chat',
      threadId?: string
    ) => {
      const element = (
        <ThinkingState
          conversationId={channel}
          threadId={threadId}
          channelType="chat"
          latestPostId={id}
          latestPostAuthorId={author}
        />
      );
      await act(async () => {
        if (renderer) renderer.update(element);
        else renderer = create(element);
      });
      return renderer!.root.find((node) => (node.type as unknown) === 'View')
        .props.height;
    };
    const both = computing();
    const second = { ...both.ships[0], ship: '~two' };
    mocks.computing = { ...both, ships: [...both.ships, second] };
    expect(await render('0', '~ten')).toBe(52);
    expect(await render('1', '~bot')).toBe(52);
    mocks.computing = { ...both, ships: [second] };
    expect(await render('1', '~bot')).toBe(52);
    mocks.computing = null;
    expect(await render('1', '~bot')).toBe(52);
    expect(await render('2', '~ten')).toBe(52);
    expect(await render('3', '~two')).toBe(0);
    mocks.computing = computing();
    await render('3', '~two', 'chat', '5');
    mocks.computing = null;
    expect(await render('3', '~two', 'chat', '5')).toBe(52);
    expect(await render('3', '~two', 'chat', '6')).toBe(0);
    mocks.computing = computing();
    await render('3', '~two', '~bot');
    mocks.computing = null;
    expect(await render('3', '~two', '~two')).toBe(0);
    act(() => renderer!.unmount());
  });

  it('collapses when a response arrives before overlapping computing ends', async () => {
    let renderer: ReactTestRenderer;
    mocks.computing = computing();
    await act(async () => {
      renderer = create(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-0"
          latestPostAuthorId="~ten"
        />
      );
    });

    mocks.computing = null;
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-0"
          latestPostAuthorId="~ten"
        />
      );
    });

    mocks.computing = computing();
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-0"
          latestPostAuthorId="~ten"
        />
      );
    });

    // The response can land before presence clears; it still completes the
    // active cycle and must not leave the footer held for its timeout.
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-1"
          latestPostAuthorId="~bot"
        />
      );
    });
    mocks.computing = null;
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-1"
          latestPostAuthorId="~bot"
        />
      );
    });

    expect(
      renderer!.root.find((node) => (node.type as unknown) === 'View').props
        .height
    ).toBe(0);
    act(() => renderer!.unmount());
  });

  it('uses the preceding idle post when thinking and its response render together', async () => {
    let renderer: ReactTestRenderer;
    await act(async () => {
      renderer = create(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-0"
          latestPostAuthorId="~ten"
        />
      );
    });

    mocks.computing = computing();
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-1"
          latestPostAuthorId="~bot"
        />
      );
    });
    mocks.computing = null;
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-1"
          latestPostAuthorId="~bot"
        />
      );
    });

    expect(
      renderer!.root.find((node) => (node.type as unknown) === 'View').props
        .height
    ).toBe(0);
    act(() => renderer!.unmount());
  });

  it('remembers a response when a later member post becomes latest', async () => {
    let renderer: ReactTestRenderer;
    mocks.computing = computing();
    await act(async () => {
      renderer = create(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-0"
          latestPostAuthorId="~ten"
        />
      );
    });

    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-1"
          latestPostAuthorId="~bot"
        />
      );
    });
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-2"
          latestPostAuthorId="~other"
        />
      );
    });
    mocks.computing = null;
    await act(async () => {
      renderer!.update(
        <ThinkingState
          conversationId="chat"
          channelType="chat"
          latestPostId="post-2"
          latestPostAuthorId="~other"
        />
      );
    });

    expect(
      renderer!.root.find((node) => (node.type as unknown) === 'View').props
        .height
    ).toBe(0);
    act(() => renderer!.unmount());
  });
});
