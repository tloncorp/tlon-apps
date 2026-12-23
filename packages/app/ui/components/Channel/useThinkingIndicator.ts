import { useOptimisticThinking } from '@tloncorp/shared';
import { useEffect, useRef, useState } from 'react';

import { useChannelActivity } from '../../contexts/channel';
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

function includesIndexedBot(
  status: ConversationComputingState,
  local?: string[]
) {
  return status.ships.some(({ ship }) => local?.includes(ship));
}

/**
 * The indicator shows briefly after sending a bot DM, while a bot reports
 * computing, for a caller's forced label, and after computing ends
 * until the bot's reply lands (or two seconds pass), so the indicator does
 * not drop out in the gap before the reply appears. An open inspector
 * supplies the definitive active set for the owner's virtual bots.
 *
 * The thinking row and the bot bauble both read this, so they agree.
 */
export function useThinkingIndicator({
  conversationId,
  threadId,
  latestPostId,
  latestPostAuthorId,
  forcedLabel,
}: {
  conversationId: string;
  threadId?: string;
  latestPostId?: string;
  latestPostAuthorId?: string;
  forcedLabel?: string;
}): ThinkingIndicator {
  const activity = useChannelActivity(conversationId, threadId);
  const optimisticThinking = useOptimisticThinking(conversationId, threadId);
  const indexed = activity?.local;
  const computingState = useConversationComputingState(
    conversationId,
    threadId,
    activity
  );
  const scope = JSON.stringify([conversationId, threadId]);
  const previousPost = useRef({ scope, id: latestPostId });
  const [hold, setHold] = useState<{
    scope: string;
    status: ConversationComputingState;
    pending: string[];
    lastId?: string;
  } | null>(null);

  // Keep the two-second delivery bridge only for bots still awaiting a
  // response. A newer post from a human cannot dismiss it. Scope and id
  // are compared synchronously so switching conversations cannot flash
  // a previous contact's status or add a frame of empty footer.
  const current =
    hold?.scope === scope && !includesIndexedBot(hold.status, indexed)
      ? hold
      : null;
  const waiting = current?.pending.filter(
    (ship) => current.lastId === latestPostId || ship !== latestPostAuthorId
  );
  const bridging =
    !computingState && current && waiting?.length ? current.status : null;
  useEffect(() => {
    const previous = previousPost.current;
    previousPost.current = { scope, id: latestPostId };
    const reply =
      previous.scope === scope && previous.id !== latestPostId
        ? latestPostAuthorId
        : undefined;
    setHold((prior) => {
      const same =
        prior?.scope === scope && !includesIndexedBot(prior.status, indexed)
          ? prior
          : null;
      if (!computingState) {
        if (!same || !same.pending.length) return null;
        if (!reply || !same.pending.includes(reply)) return same;
        const pending = same.pending.filter((ship) => ship !== reply);
        return pending.length
          ? { ...same, pending, lastId: latestPostId }
          : null;
      }
      if (includesIndexedBot(computingState, indexed)) return null;
      if (same?.status === computingState && same.lastId === latestPostId)
        return same;
      const pending = computingState.ships
        .map((bot) => bot.ship)
        .filter(
          (ship) =>
            ship !== reply &&
            (!same ||
              !same.status.ships.some((bot) => bot.ship === ship) ||
              same.pending.includes(ship))
        );
      return { scope, status: computingState, pending, lastId: latestPostId };
    });
  }, [computingState, scope, latestPostId, latestPostAuthorId, indexed]);

  useEffect(() => {
    if (!bridging) return;
    const timer = setTimeout(() => setHold(null), 2000);
    return () => clearTimeout(timer);
  }, [bridging]);

  const status = computingState ?? bridging;
  return {
    visible: Boolean(forcedLabel || optimisticThinking || status),
    label: status?.label ?? forcedLabel ?? 'Thinking...',
    computingState: status,
  };
}
