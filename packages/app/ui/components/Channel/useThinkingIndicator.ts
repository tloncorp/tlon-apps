import { useEffect, useRef, useState } from 'react';

import {
  type ConversationComputingState,
  useConversationComputingState,
} from './useConversationComputingState';

export type ThinkingIndicator = {
  /** Whether the conversation reads as "thinking" right now. */
  visible: boolean;
  label: string;
  computingState: ConversationComputingState | null;
};

/**
 * When a conversation shows its thinking indicator. It shows while a bot
 * reports computing, for a caller's forced label, and after computing ends
 * until the bot's reply lands (or two seconds pass), so the indicator does
 * not drop out in the gap before the reply appears.
 *
 * The thinking row and the bot bauble both read this, so they agree.
 */
export function useThinkingIndicator({
  conversationId,
  latestPostId,
  latestPostAuthorId,
  savedReplies,
  forcedLabel,
}: {
  conversationId: string;
  latestPostId?: string;
  latestPostAuthorId?: string;
  savedReplies?: ReadonlyMap<string, unknown>;
  forcedLabel?: string;
}): ThinkingIndicator {
  const computingState = useConversationComputingState(conversationId);
  // A named hold belongs to one DM turn. An ordinary computing status
  // has no ID and keeps the existing responder-based behavior.
  const [holdUntilResponse, setHoldUntilResponse] = useState<boolean | string>(
    false
  );
  const [responseObserved, setResponseObserved] = useState(false);
  const postIdWhenThinkingStarted = useRef<string | undefined>(latestPostId);
  const latestPostIdWhileIdle = useRef<string | undefined>(latestPostId);
  const expectedResponders = useRef<Set<string>>(new Set());
  const wasComputing = useRef(false);
  const activeReply = useRef<string | undefined>(undefined);
  const collapseTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // During a preview, only the matching answer ends the hold. A separate
  // command result can be the latest message from that same bot.
  const responseHasArrived =
    holdUntilResponse &&
    (typeof holdUntilResponse === 'string' && savedReplies
      ? savedReplies.has(holdUntilResponse)
      : responseObserved ||
        (latestPostId !== postIdWhenThinkingStarted.current &&
          (expectedResponders.current.size === 0 ||
            (latestPostAuthorId != null &&
              expectedResponders.current.has(latestPostAuthorId)))));

  useEffect(() => {
    if (computingState) {
      expectedResponders.current = new Set(
        computingState.ships.map((state) => state.ship)
      );
      const replyId =
        computingState.ships.length === 1
          ? computingState.ships[0].replyPreview?.id
          : undefined;
      if (replyId && activeReply.current !== replyId) {
        // Several answers can share one computing lease. Each new stream
        // needs its own hold through the gap between clear and delivery.
        activeReply.current = replyId;
        postIdWhenThinkingStarted.current = latestPostId;
        setResponseObserved(false);
        setHoldUntilResponse(replyId);
      } else if (!wasComputing.current) {
        postIdWhenThinkingStarted.current = latestPostIdWhileIdle.current;
        setResponseObserved(
          latestPostId !== latestPostIdWhileIdle.current &&
            (expectedResponders.current.size === 0 ||
              (latestPostAuthorId != null &&
                expectedResponders.current.has(latestPostAuthorId)))
        );
        setHoldUntilResponse(true);
      } else if (
        latestPostId !== postIdWhenThinkingStarted.current &&
        (expectedResponders.current.size === 0 ||
          (latestPostAuthorId != null &&
            expectedResponders.current.has(latestPostAuthorId)))
      ) {
        setResponseObserved(true);
      }
      wasComputing.current = true;
      if (collapseTimeout.current) {
        clearTimeout(collapseTimeout.current);
        collapseTimeout.current = null;
      }
      return;
    }
    wasComputing.current = false;
    activeReply.current = undefined;
    latestPostIdWhileIdle.current = latestPostId;
    if (responseHasArrived) {
      if (collapseTimeout.current) {
        clearTimeout(collapseTimeout.current);
        collapseTimeout.current = null;
      }
      setHoldUntilResponse(false);
      return;
    }

    if (holdUntilResponse && !collapseTimeout.current) {
      collapseTimeout.current = setTimeout(() => {
        collapseTimeout.current = null;
        setHoldUntilResponse(false);
      }, 2_000);
    }
  }, [
    responseHasArrived,
    computingState,
    holdUntilResponse,
    latestPostAuthorId,
    latestPostId,
  ]);

  useEffect(() => {
    return () => {
      if (collapseTimeout.current) clearTimeout(collapseTimeout.current);
    };
  }, []);

  const visible =
    Boolean(forcedLabel) ||
    Boolean(computingState) ||
    (Boolean(holdUntilResponse) && !responseHasArrived);

  return {
    visible,
    label: forcedLabel ?? computingState?.label ?? 'Thinking...',
    computingState,
  };
}
