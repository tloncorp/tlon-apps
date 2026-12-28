import type * as db from '@tloncorp/shared/db';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, expect, test, vi } from 'vitest';

import { BotFeedbackRow } from './BotFeedbackRow';

const { vote, send } = vi.hoisted(() => ({
  vote: vi.fn(),
  send: vi.fn(),
}));
vi.mock('@tloncorp/api', () => ({ isBotUserIdForUser: () => true }));
vi.mock('@tloncorp/shared/store', () => ({
  getBotReplyMessageId: () => 'message',
  useBotReplyFeedback: () => ({}),
  changeBotReplyFeedback: vote,
  submitBotReplyFeedbackDetails: send,
}));
vi.mock('@tloncorp/ui', () => ({
  Icon: 'Icon',
  Text: 'Text',
  Pressable: 'Pressable',
  Button: 'Button',
  useIsWindowNarrow: () => false,
  useToast: () => vi.fn(),
}));
vi.mock('tamagui', () => ({ XStack: 'XStack', YStack: 'YStack' }));
vi.mock('../../../hooks/useTelemetry', () => ({ useTelemetry: () => ({}) }));
vi.mock('../../utils', () => ({ triggerHaptic: vi.fn() }));
vi.mock('../Channel/ContextLens/ContextLensButton', () => ({
  ContextLensButton: () => null,
}));
vi.mock('../Form', () => ({
  TextInput: 'TextInput',
  ToggleGroupInput: 'ToggleGroupInput',
}));
vi.mock('../ActionSheet', () => ({
  ActionSheet: Object.assign(
    ({ open, children }: React.PropsWithChildren<{ open: boolean }>) =>
      open ? children : null,
    {
      ScrollableContent: 'Scroll',
      FormBlock: 'Form',
    }
  ),
}));

let view: ReactTestRenderer;
afterEach(() => {
  act(() => view?.unmount());
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

test('a failed vote and a rating change preserve the draft and clear incompatible categories', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let reject!: (error: Error) => void;
  vote.mockImplementationOnce(
    () =>
      new Promise<void>((_, fail) => {
        reject = fail;
      })
  );
  act(() => {
    view = create(
      <BotFeedbackRow
        post={{ authorId: 'bot' } as db.Post}
        currentUserId="user"
      />
    );
  });
  const byId = (testID: string) => view.root.findByProps({ testID }).props;
  const draft = 'Please keep this comment';
  act(() => byId('BotFeedbackDown').onPress({ stopPropagation: vi.fn() }));
  act(() => byId('BotFeedbackDetails').onChangeText(draft));
  expect(byId('BotFeedbackDone').disabled).toBe(true);
  await act(async () => reject(new Error('offline')));
  expect(byId('BotFeedbackDetails').value).toBe(draft);
  expect(byId('BotFeedbackDone').label).toBe('Retry rating');
  await act(async () => byId('BotFeedbackDone').onPress());
  expect(vote).toHaveBeenCalledTimes(2);
  expect(send).not.toHaveBeenCalled();
  act(() =>
    view.root.findByProps({ accessibilityLabel: 'Incorrect' }).props.onPress()
  );
  await act(async () =>
    view.root.findByProps({ variant: 'inset' }).props.onChange('up')
  );
  expect(byId('BotFeedbackDetails').value).toBe(draft);
  send.mockRejectedValueOnce(new Error('offline'));
  await act(async () => byId('BotFeedbackDone').onPress());
  expect(byId('BotFeedbackDetails').value).toBe(draft);
  await act(async () => byId('BotFeedbackDone').onPress());
  expect(send).toHaveBeenLastCalledWith(
    expect.objectContaining({
      rating: 'up',
      categories: [],
      details: draft,
    })
  );
  expect(
    view.root.findAllByProps({ testID: 'BotFeedbackDetails' })
  ).toHaveLength(0);
});
