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
import { ReportDmPreview } from './useDmReplyPreview';

const mocks = vi.hoisted(() => ({
  computing: null as ConversationComputingState | null,
  fontScale: 1,
}));

vi.mock('./useConversationComputingState', () => ({
  useConversationComputingState: () => mocks.computing,
}));

vi.mock('../AuthorRow', () => ({ default: 'AuthorRow' }));
vi.mock('../Avatar', () => ({ ContactAvatar: 'ContactAvatar' }));
vi.mock('@tloncorp/ui', () => ({
  Text: 'Text',
  mobileTypeStyles: { '$label/m': { lineHeight: 20 } },
}));
vi.mock('react-native', () => ({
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
    mocks.fontScale = 1;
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

  function preview(text: string, id = 'turn/1', since = Date.now()) {
    const state = computing();
    state.ships[0].replyPreview = { text, id, since };
    return state;
  }

  function mountDm() {
    const report = vi.fn();
    let renderer: ReactTestRenderer;
    function tree(
      props: Partial<React.ComponentProps<typeof ThinkingState>> = {}
    ) {
      return (
        <ReportDmPreview.Provider value={report}>
          <ThinkingState
            conversationId="~bot"
            channelType="dm"
            latestPostId="question"
            latestPostAuthorId="~me"
            allowReplyPreview
            {...props}
          />
        </ReportDmPreview.Provider>
      );
    }
    act(() => {
      renderer = create(tree());
    });
    return {
      report,
      text: () =>
        renderer.root
          .findAll((node) => (node.type as unknown) === 'Text')
          .map((node) => node.props.children),
      rerender: (props?: Partial<React.ComponentProps<typeof ThinkingState>>) =>
        act(() => renderer.update(tree(props))),
      close: () => act(() => renderer.unmount()),
    };
  }

  it('extends a single preview, holds it through clear, and removes it with the reply', () => {
    mocks.computing = preview('First');
    const dm = mountDm();
    expect(dm.text()).toEqual(['First']);
    mocks.computing = preview('First words');
    dm.rerender();
    expect(dm.text()).toEqual(['First words']);
    mocks.computing = preview('First');
    dm.rerender();
    expect(dm.text()).toEqual(['First words']);
    mocks.computing = null;
    dm.rerender();
    expect(dm.text()).toEqual(['First words']);
    dm.rerender({
      latestPostId: 'answer',
      latestPostAuthorId: '~bot',
      allowReplyPreview: false,
    });
    expect(dm.text()).toEqual([]);
    expect(dm.report.mock.calls).toEqual([[true], [false]]);
    dm.close();
  });

  it('does not carry a prefix across an outgoing message, a tool phase, or a DM switch', () => {
    mocks.computing = preview('One');
    const dm = mountDm();
    dm.rerender({ latestPostId: 'question2' });
    expect(dm.text()).toEqual(['Thinking...']);
    mocks.computing = preview('Two', 'turn/2');
    dm.rerender({ latestPostId: 'question2' });
    expect(dm.text()).toEqual(['Two']);
    mocks.computing = computing();
    dm.rerender({ latestPostId: 'question2' });
    expect(dm.text()).toEqual(['Thinking...']);
    mocks.computing = preview('Next', 'turn/3');
    dm.rerender();
    expect(dm.text()).toEqual(['Next']);
    dm.rerender({ conversationId: '~nec' });
    expect(dm.text()).toEqual(['Thinking...']);
    dm.close();
  });

  it('keeps history, threads, forced labels, multi-ship status and channels on the old path', () => {
    mocks.computing = preview('One');
    const dm = mountDm();
    dm.rerender({ allowReplyPreview: false });
    expect(dm.text()).toEqual(['Thinking...']);
    dm.rerender({ forcedLabel: 'Connecting' });
    expect(dm.text()).toEqual(['Connecting']);
    dm.rerender({ channelType: 'chat' });
    expect(dm.text()).toEqual(['Thinking...']);
    mocks.computing = preview('Two');
    mocks.computing.ships.push({ ...computing().ships[0], ship: '~other' });
    dm.rerender();
    expect(dm.text()).toEqual(['Thinking...']);
    dm.close();
  });

  it('expires disconnected text, including on first mount after reconnect', () => {
    vi.useFakeTimers();
    try {
      mocks.computing = preview('First');
      const dm = mountDm();
      act(() => {
        vi.advanceTimersByTime(6000);
      });
      mocks.computing = preview('First words');
      dm.rerender();
      act(() => {
        vi.advanceTimersByTime(2100);
      });
      expect(dm.text()).toEqual(['First words']);
      act(() => {
        vi.advanceTimersByTime(6000);
      });
      expect(dm.text()).toEqual(['Thinking...']);
      dm.close();
      const later = mountDm();
      expect(later.text()).toEqual(['Thinking...']);
      later.close();
    } finally {
      vi.useRealTimers();
    }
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
