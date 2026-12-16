import { ChannelAction } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { useMemo } from 'react';
import { useTheme } from 'tamagui';

import { useCurrentUserId } from '../../contexts/appDataContext';
import useOnEmojiSelect from '../../hooks/useOnEmojiSelect';
import { useReactionDetails } from '../../utils/postUtils';
import {
  MessageMenuActionId,
  useMessageActionModel,
} from './ChatMessageActions/MessageActions';
import {
  resolveReactionSlot,
  selectFrequentEmojis,
  selectLastReactionSlot,
} from './ChatMessageActions/quickEmojis';
import type { MessageContextMenuProps } from './MessageContextMenu.types';

export interface NativeMessageMenuReaction {
  value: string;
  selected: boolean;
  token: string;
}

export type NativeMessageMenuSelection = {
  kind: 'action' | 'reaction' | 'moreReactions';
  value: string;
  token: string;
};

const noop = () => {};
const runImmediately = (action: () => void) => action();

/**
 * The message menu's model for a post: its actions and quick reactions, its
 * colours, and what a selection does. Shared by MessageContextMenu and the
 * native message list, which presents the same menu from its own rows.
 */
export function useNativeMessageMenu({
  post,
  postActionIds,
  canReact,
  onReply,
  onEdit,
  onViewReactions,
  onViewBotRun,
  onShowEmojiPicker,
}: Omit<MessageContextMenuProps, 'children' | 'enabled' | 'previewKey'> & {
  postActionIds: ChannelAction.Id[];
  canReact: boolean;
}) {
  const theme = useTheme();
  const currentUserId = useCurrentUserId();
  const reactionDetails = useReactionDetails(
    post.reactions ?? [],
    currentUserId
  );
  const emojiUsage = db.emojiUsage.useValue();
  const frequentReactions = useMemo(
    () => selectFrequentEmojis(db.sortEmojisByUsage(emojiUsage)),
    [emojiUsage]
  );
  const onEmojiSelect = useOnEmojiSelect(post, noop);
  const { actions, contentKey, performAction } = useMessageActionModel({
    post,
    postActionIds,
    dismiss: noop,
    runAfterDismiss: runImmediately,
    onReply,
    onEdit,
    onViewReactions,
    onViewBotRun,
  });

  const selectedReaction = reactionDetails.self.didReact
    ? reactionDetails.self.value
    : undefined;
  const reactionSlots = useMemo(() => {
    if (!canReact) {
      return [];
    }
    const lastReaction = selectLastReactionSlot(
      frequentReactions,
      selectedReaction
    );
    return [...frequentReactions, lastReaction].map((slot) => {
      const reaction = resolveReactionSlot(slot, selectedReaction);
      return {
        ...reaction,
        token: JSON.stringify([
          post.id,
          'reaction',
          reaction.value,
          reaction.actionValue,
          selectedReaction,
          canReact,
        ]),
      };
    });
  }, [canReact, frequentReactions, post.id, selectedReaction]);
  const reactions = useMemo<NativeMessageMenuReaction[]>(
    () =>
      reactionSlots.map(
        ({ actionValue: _actionValue, ...reaction }) => reaction
      ),
    [reactionSlots]
  );
  const moreReactionsToken = canReact
    ? JSON.stringify([post.id, 'moreReactions'])
    : undefined;
  const alignment = post.authorId === currentUserId ? 'trailing' : 'leading';
  const previewBackgroundColor = theme.secondaryBackground.val;
  const menuBackgroundColor = theme.secondaryBackground.val;
  const menuForegroundColor = theme.primaryText.val;
  const menuDestructiveColor = theme.negativeActionText.val;
  const onSelect = (selection: NativeMessageMenuSelection) => {
    const { kind, value, token } = selection;
    if (kind === 'action') {
      performAction(value as MessageMenuActionId, token);
    } else if (kind === 'reaction') {
      const reaction = reactionSlots.find(
        (candidate) => candidate.value === value && candidate.token === token
      );
      if (reaction) {
        onEmojiSelect(reaction.actionValue);
      }
    } else if (token === moreReactionsToken) {
      onShowEmojiPicker?.();
    }
  };

  return {
    actions,
    contentKey,
    reactions,
    moreReactionsToken,
    alignment,
    previewBackgroundColor,
    menuBackgroundColor,
    menuForegroundColor,
    menuDestructiveColor,
    onSelect,
  } as const;
}
