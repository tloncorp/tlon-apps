import * as api from '@tloncorp/api';
import * as db from '@tloncorp/shared/db';
import { Linking, Platform } from 'react-native';

export const BOT_SETTINGS_URL = 'https://tlon.network/tlonbot';

export function shipHasHostedBot(bots: string[], currentUserId: string) {
  return bots.some((bot) => api.isBotUserIdForUser(bot, currentUserId));
}

// Whether the user's own ship trusts their hosted bot moon. Hosting keeps that
// trust in step with whether the bot is enabled, so web, which may have no
// Hosting session to ask, reads it from the ship.
export function useShipHasHostedBot(currentUserId: string) {
  const bots = db.stewardBots.useValue();
  return shipHasHostedBot(bots, currentUserId);
}

/**
 * Whether the user has a bot. The ship's %steward trust answers on every
 * platform without a Hosting session. Hosting's flag also counts: Hosting
 * sign-in and onboarding write it before the steward bots first sync, and it
 * is the only signal on desks without steward bots.
 *
 * `isLoading` is true while either stored value is still being read.
 */
export function useOwnBot(currentUserId: string) {
  const isHostedUser = api.getCurrentUserIsHosted();
  const { value: bots, isLoading: botsLoading } =
    db.stewardBots.useStorageItem();
  const { value: hostingBotEnabled, isLoading: hostingLoading } =
    db.hostingBotEnabled.useStorageItem();
  const shipTrustsBot = bots.some((bot) =>
    api.isBotUserIdForUser(bot, currentUserId)
  );
  return {
    hasBot: shipTrustsBot || (isHostedUser && hostingBotEnabled),
    isLoading: botsLoading || (isHostedUser && hostingLoading),
  };
}

export function openExternalBotSettings() {
  if (Platform.OS === 'web') {
    window.open(BOT_SETTINGS_URL, '_blank', 'noopener,noreferrer');
    return;
  }

  Linking.openURL(BOT_SETTINGS_URL);
}
