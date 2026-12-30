import type * as db from '@tloncorp/shared/db';
import { expect, test, vi } from 'vitest';

import { handleAction } from './MessageActions';

vi.hoisted(() => vi.stubGlobal('__DEV__', false));
vi.mock('@tloncorp/shared/logic', async () => ({
  ...(await import('@tloncorp/api/client/postContent')),
  postToContentReference: (await import('@tloncorp/api/client/references'))
    .postToContentReference,
}));
vi.mock('@tloncorp/shared', () => ({ ChannelAction: {} }));
vi.mock('@tloncorp/shared/db', () => ({}));
vi.mock('@tloncorp/shared/store', () => ({}));
vi.mock('@tloncorp/ui', () => ({}));
vi.mock('expo-clipboard', () => ({}));
vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
vi.mock('tamagui', () => ({ isWeb: true }));
vi.mock('../../../contexts/appDataContext', () => ({}));
vi.mock('../../../contexts/attachment', () => ({}));
vi.mock('../../../contexts/channel', () => ({}));
vi.mock('../../../utils', () => ({ triggerHaptic: vi.fn() }));
vi.mock('../../ActionList', () => ({ default: {} }));
vi.mock('../../Channel/ContextLens/lensPost', () => ({}));
vi.mock('../../ForwardPostSheet', () => ({}));
vi.mock('../../draftInputs/shared', () => ({}));
vi.mock('../MessageTextSelectionSheet', () => ({}));
vi.mock('../messageSelectionText', () => ({}));

async function quote(post: Partial<db.Post>, channel: Partial<db.Channel>) {
  const addAttachment = vi.fn();
  const draftTextTarget = {
    focusInput: vi.fn(),
    getDraft: vi.fn(),
    startDraft: vi.fn(),
    storeDraft: vi.fn(),
  };

  await handleAction({
    id: 'quote',
    post: {
      id: '170141184507',
      channelId: channel.id,
      authorId: '~ten',
      ...post,
    } as db.Post,
    uploadedFileUrls: [],
    userId: '~zod',
    channel: channel as db.Channel,
    dismiss: vi.fn(),
    addAttachment,
    draftTextTarget,
    runAfterDismiss: (action) => action(),
  });

  return { addAttachment, draftTextTarget };
}

test('quoting in a group chat focuses the composer without reloading its draft', async () => {
  const { addAttachment, draftTextTarget } = await quote(
    { textContent: 'Quote me' },
    { id: 'chat/~zod/test', type: 'chat' }
  );

  expect(addAttachment).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'reference' })
  );
  expect(addAttachment.mock.calls[0][0]).not.toHaveProperty('quotedPost');
  expect(draftTextTarget.focusInput).toHaveBeenCalledTimes(1);
  expect(draftTextTarget.startDraft).not.toHaveBeenCalled();
});

test.each([
  { id: '~ten', type: 'dm' as const },
  { id: '0v4.00000.abcde', type: 'groupDm' as const },
])(
  'quoting in a $type attaches a reference with every line',
  async (channel) => {
    const { addAttachment, draftTextTarget } = await quote(
      {
        content: JSON.stringify([{ inline: ['one'] }, { inline: ['two'] }]),
        textContent: 'one two',
      },
      channel
    );

    expect(addAttachment).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'reference',
        reference: expect.objectContaining({ channelId: channel.id }),
        quotedPost: { authorId: '~ten', text: 'one\ntwo' },
      })
    );
    expect(draftTextTarget.focusInput).toHaveBeenCalledTimes(1);
    expect(draftTextTarget.storeDraft).not.toHaveBeenCalled();
  }
);
