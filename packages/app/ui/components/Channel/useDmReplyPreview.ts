import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';

import type {
  ConversationComputingState,
  ShipComputingState,
} from './useConversationComputingState';

// The native list fades in new posts. A streamed reply is already visible.
export const ReportDmPreview = createContext<
  ((active: boolean) => void) | null
>(null);

const PREVIEW_TTL_MS = 8000;
type Preview = NonNullable<ShipComputingState['replyPreview']> & {
  peer: string;
  postId: string;
};

function usePreviewIsFresh(since: number | undefined) {
  const expires = since ? since + PREVIEW_TTL_MS : 0;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const remaining = expires - Date.now();
      if (remaining <= 0 || remaining > 2 * PREVIEW_TTL_MS) return () => {};
      const timer = setTimeout(onChange, remaining);
      return () => clearTimeout(timer);
    },
    [expires]
  );
  return useSyncExternalStore(
    subscribe,
    () => {
      const remaining = expires - Date.now();
      return remaining > 0 && remaining <= 2 * PREVIEW_TTL_MS;
    },
    () => false
  );
}

/**
 * Keep a prefix through the normal thinking → post gap. Never carry text
 * across conversations, outgoing messages or a newer computing cycle.
 */
export function useDmReplyPreview(
  peer: string,
  postId: string | undefined,
  computing: ConversationComputingState | null
) {
  const ship = computing?.ships.length === 1 ? computing.ships[0] : undefined;
  const incoming = ship?.ship === peer ? ship.replyPreview : undefined;
  const [last, setLast] = useState<Preview | null>(null);
  const report = useContext(ReportDmPreview);

  if (!postId || (computing && !incoming) || (last && last.peer !== peer)) {
    if (last) setLast(null);
  } else if (
    incoming &&
    (last?.id !== incoming.id ||
      (last.postId === postId &&
        incoming.since >= last.since &&
        incoming.text.startsWith(last.text) &&
        (last.text !== incoming.text || last.since !== incoming.since)))
  ) {
    setLast({ ...incoming, peer, postId });
  }

  const fresh = usePreviewIsFresh(last?.since);
  const visible = fresh && last?.peer === peer && last.postId === postId;
  useLayoutEffect(() => {
    if (!visible || !report) return;
    report(true);
    return () => report(false);
  }, [visible, report]);

  return visible ? last.text : null;
}
