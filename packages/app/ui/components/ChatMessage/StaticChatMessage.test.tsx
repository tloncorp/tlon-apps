import {
  convertContent,
  type PostContent,
} from '@tloncorp/api/client/postContent';
import type { Post } from '@tloncorp/shared/db';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { expect, it, vi } from 'vitest';

import { setupReactTestEnvironment } from '../../../test/sheetTestUtils';

import { StaticChatMessage } from './StaticChatMessage';

const { platform, renderBody } = vi.hoisted(() => ({
  platform: { OS: 'android' },
  renderBody: vi.fn(),
}));
vi.mock('react-native', () => ({ Platform: platform }));
vi.mock('@tloncorp/shared', () => ({ createDevLogger: () => ({}) }));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('@tloncorp/shared/logic', () => ({}));
vi.mock('@tloncorp/ui', () => ({ Pressable: 'Pressable', Text: 'Text' }));
vi.mock('tamagui/linear-gradient', () => ({
  LinearGradient: 'LinearGradient',
}));
vi.mock('tamagui', () => ({
  YStack: 'YStack',
  XStack: 'XStack',
  View: 'View',
  isWeb: false,
}));
vi.mock('../../../constants', () => ({
  CHAT_IMAGE_MAX_WINDOW_HEIGHT_FRACTION: 0.5,
  CHAT_REF_LIKE_MAX_WIDTH: 600,
}));
vi.mock('../../../utils/mediaViewer', () => ({}));
vi.mock('../AuthorRow', () => ({}));
vi.mock('../PostContent/A2UIBlock', () => ({ A2UIBlock: 'Card' }));
vi.mock('../PostContent/a2uiRenderability', () => ({}));
vi.mock('../PostContent/contentUtils', () => ({
  usePostContent: (post: Post) => convertContent(post.content, post.blob),
}));
vi.mock('../PostContent/ContentRenderer', () => ({
  createContentRenderer:
    ({ blockSettings }: { blockSettings: { code: { highlight?: boolean } } }) =>
    ({ content }: { content: PostContent }) => {
      renderBody(content, blockSettings.code.highlight);
      return null;
    },
}));
vi.mock('../SentTimeText', () => ({}));
vi.mock('./ChatMessageDeliveryStatus', () => ({}));
vi.mock('./ChatMessageHighlight', () => ({}));
vi.mock('./ChatMessageReplySummary', () => ({}));
vi.mock('./ReactionsDisplay', () => ({}));
vi.mock('./useA2UIPostContext', () => ({}));

setupReactTestEnvironment();

function post(id: string, story: unknown[]) {
  return { id, type: 'chat', content: JSON.stringify(story) } as Post;
}

const code = (text: string) => ({
  block: { code: { lang: 'javascript', code: text } },
});
const longStory = [{ inline: ['a'.repeat(799) + '😀' + 'b'.repeat(9000)] }];

it('defers the rich body for each oversized Android row until individually expanded', () => {
  platform.OS = 'android';
  renderBody.mockClear();
  const posts = [
    post('text', longStory),
    post('many', Array(6).fill(code('run();'))),
    post('large', Array(2).fill(code('run();'.repeat(200)))),
    post('blocks', Array(40).fill({ inline: ['line'] })),
  ];
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <>
        {posts.map((item) => (
          <StaticChatMessage key={item.id} post={item} hideSentAtTimestamp />
        ))}
      </>
    );
  });
  expect(renderBody).not.toHaveBeenCalled();
  const buttons = tree.root.findAllByProps({ role: 'button' });
  expect(buttons).toHaveLength(posts.length);
  expect(tree.root.findAllByProps({ size: '$body' })[0].children).toEqual([
    'a'.repeat(799) + '…',
  ]);

  act(() => buttons[1].props.onPress());
  expect(renderBody).toHaveBeenCalledTimes(1);
  expect(renderBody).toHaveBeenCalledWith(
    convertContent(posts[1].content, null),
    false
  );
  expect(buttons[1].props['aria-expanded']).toBe(true);
  const perform = (actionName: string) =>
    act(() => {
      buttons[1].props.onAccessibilityAction({ nativeEvent: { actionName } });
    });
  perform('collapse');
  expect(buttons[1].props['aria-expanded']).toBe(false);
  perform('expand');
  expect(buttons[1].props['aria-expanded']).toBe(true);
  act(() => tree.unmount());
});

it('collapses a recycled Android row when the next post is also large', () => {
  platform.OS = 'android';
  const row = (id: string) => (
    <StaticChatMessage post={post(id, longStory)} hideSentAtTimestamp />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(row('first'));
  });
  act(() => tree.root.findByProps({ role: 'button' }).props.onPress());
  renderBody.mockClear();
  act(() => tree.update(row('second')));
  expect(renderBody).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it.each(['android', 'ios', 'web'])(
  'renders ordinary messages directly and limits previews to Android (%s)',
  (os) => {
    platform.OS = os;
    renderBody.mockClear();
    const item = post('normal', [code('run();')]);
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(<StaticChatMessage post={item} hideSentAtTimestamp />);
    });
    expect(renderBody).toHaveBeenCalledTimes(1);
    expect(renderBody).toHaveBeenCalledWith(
      convertContent(item.content, null),
      undefined
    );
    act(() =>
      tree.update(
        <StaticChatMessage post={post('long', longStory)} hideSentAtTimestamp />
      )
    );
    expect(renderBody).toHaveBeenCalledTimes(os === 'android' ? 1 : 2);
    act(() => tree.unmount());
  }
);
