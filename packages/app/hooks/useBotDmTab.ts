import { isDmChannelId } from '@tloncorp/api/client';
import { createDevLogger } from '@tloncorp/shared';
import * as store from '@tloncorp/shared/store';
import { useEffect } from 'react';

import { useCurrentUserId } from './useCurrentUser';

const logger = createDevLogger('useBotDmTab', false);

export type BotDmTab =
  | { enabled: false; isLoading: boolean }
  | { enabled: true; isLoading: false; channelId: string };

/**
 * Whether the first bottom tab — the user's conversation with their bot —
 * should be shown, and what it opens.
 *
 * The tab exists while the user has a bot (`useOwnBot`). It must not wait
 * for the DM's channel row: the tab renders the DM by id, and onboarding
 * lands in it before the row has synced — a tab registered only once the row
 * arrives would leave that landing with no screen to reach. A DM's channel id
 * is the other party's id, so the bot's user id addresses the conversation
 * directly, whatever ship runs it.
 *
 * `isLoading` is true while the bot flags are still loading and `enabled` is
 * only their default; a screen that must target the tab waits on it.
 */
export function useBotDmTab(): BotDmTab {
  const currentUserId = useCurrentUserId();
  const { botId, isLoading } = store.useOwnBot(currentUserId);

  if (!botId) {
    return { enabled: false, isLoading };
  }

  return { enabled: true, isLoading: false, channelId: botId };
}

/**
 * Gives the bot DM a row before it opens. Leave chat deletes the row, but the
 * entry points stay while the ship trusts the bot, and ChannelScreen renders
 * nothing without one. Like opening any other DM, this creates a pending row
 * when there is none; the real DM replaces it when it syncs.
 */
export async function ensureBotDmChannel(channelId: string) {
  try {
    await store.upsertDmChannel({ participants: [channelId] });
  } catch (error) {
    logger.trackError('Failed to create the bot DM channel', error);
  }
}

// A direct link can open on a different device before a bot's first
// message exists. Only create the same local pending row as Message would
// for an exact member of this account's virtual roster. No message is sent.
export function useVirtualBotDmLink(owner: string, missing: string | null) {
  const candidate = missing && isDmChannelId(missing) ? missing : null;
  const roster = store.useVirtualBotIds(owner, !!candidate);
  const target = candidate && roster?.includes(candidate) ? candidate : null;
  useEffect(() => {
    if (owner && target) void ensureBotDmChannel(target);
  }, [owner, target]);
}
