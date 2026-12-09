import { getBotUserIdForUser, getCurrentUserIsHosted } from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { Platform } from 'react-native';

import { useShipHasHostedBot } from '../utils/botSettings';
import { useCurrentUserId } from './useCurrentUser';

export type BotDmTab =
  | { enabled: false; isLoading: boolean }
  | { enabled: true; isLoading: false; channelId: string };

/**
 * Whether the first bottom tab — the user's conversation with their bot —
 * should be shown, and what it opens.
 *
 * The tab exists for a hosted user whose bot is enabled. Web may have no
 * Hosting session to say so, so there the user's own ship's trust of the bot
 * counts too. It must not wait for the DM's channel row: the tab renders the
 * DM by id, and onboarding lands in it before the row has synced — a tab
 * registered only once the row arrives would leave that landing with no
 * screen to reach. A DM's channel id is the other party's id, so the bot's
 * user id addresses the conversation directly.
 *
 * `isLoading` is true while the hosted-bot flag is still loading and `enabled`
 * is only its default; a screen that must target the tab waits on it.
 */
export function useBotDmTab(): BotDmTab {
  const currentUserId = useCurrentUserId();
  const isHostedUser = getCurrentUserIsHosted();
  const { value: botEnabled, isLoading } =
    db.hostingBotEnabled.useStorageItem();
  const shipHasHostedBot = useShipHasHostedBot(currentUserId);
  const channelId = getBotUserIdForUser(currentUserId);
  const hasBot = botEnabled || (Platform.OS === 'web' && shipHasHostedBot);

  if (!isHostedUser || !hasBot || !channelId) {
    return { enabled: false, isLoading: isHostedUser && isLoading };
  }

  return { enabled: true, isLoading: false, channelId };
}
