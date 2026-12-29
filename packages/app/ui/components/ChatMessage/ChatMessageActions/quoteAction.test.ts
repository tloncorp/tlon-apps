import type * as db from '@tloncorp/shared/db';
import { expect, test, vi } from 'vitest';

import { handleAction } from './MessageActions';

vi.hoisted(() => vi.stubGlobal('__DEV__', false));
vi.mock('@tloncorp/shared/logic', async () => ({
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

test('quoting in a group chat focuses the composer without reloading its draft', async () => {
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
      channelId: 'chat/~zod/test',
      authorId: '~ten',
      textContent: 'Quote me',
    } as db.Post,
    uploadedFileUrls: [],
    userId: '~zod',
    channel: { id: 'chat/~zod/test', type: 'chat' } as db.Channel,
    dismiss: vi.fn(),
    addAttachment,
    draftTextTarget,
    runAfterDismiss: (action) => action(),
  });

  expect(addAttachment).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'reference' })
  );
  expect(draftTextTarget.focusInput).toHaveBeenCalledTimes(1);
  expect(draftTextTarget.startDraft).not.toHaveBeenCalled();
});
