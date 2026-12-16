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
  startedAt: number;
};

// The list cell and iOS viewport need updates while the rest of the
// message list (including the follow-ups) can keep its identity.
export const ActiveDmReply = createContext<Preview | null>(null);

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
 * The bot's stream owns the preview. Another outgoing message (including
 * confirmation of an optimistic send) cannot complete that stream. Both
 * the presence stamp and the saved reply's sentAt come from the peer.
 */
export function useDmReplyPreview(
  peer: string,
  enabled: boolean,
  latestReplySentAt: number | undefined,
  computing: ConversationComputingState | null
) {
  const ship = computing?.ships.length === 1 ? computing.ships[0] : undefined;
  const incoming = ship?.ship === peer ? ship.replyPreview : undefined;
  const [last, setLast] = useState<Preview | null>(null);

  // A queued request may renew the plain thinking lease before SQLite
  // publishes the previous answer. A tool phase still replaces the text.
  const waitingForPost =
    ship?.ship === peer &&
    !ship.activeToolCalls.length &&
    ship.label === 'Thinking...';
  if (
    !enabled ||
    (computing && !incoming && !waitingForPost) ||
    (last && last.peer !== peer)
  ) {
    if (last) setLast(null);
  } else if (incoming && (!last || incoming.since >= last.since)) {
    if (last?.id !== incoming.id) {
      setLast({ ...incoming, peer, startedAt: incoming.since });
    } else if (
      incoming.text.startsWith(last.text) &&
      (last.text !== incoming.text || last.since !== incoming.since)
    ) {
      setLast({ ...last, ...incoming });
    }
  }

  const fresh = usePreviewIsFresh(last?.since);
  // A queued turn can start without an intervening presence clear. Compare
  // with the first prefix, so late updates cannot resurrect a saved reply.
  const visible =
    fresh &&
    last?.peer === peer &&
    (latestReplySentAt == null || latestReplySentAt < last.startedAt);
  return visible ? last : null;
}

export function useReportDmPreview(visible: boolean) {
  const report = useContext(ReportDmPreview);
  useLayoutEffect(() => {
    if (!visible || !report) return;
    report(true);
    return () => report(false);
  }, [visible, report]);
}
