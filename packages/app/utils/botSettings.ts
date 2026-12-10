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

export function openExternalBotSettings() {
  if (Platform.OS === 'web') {
    window.open(BOT_SETTINGS_URL, '_blank', 'noopener,noreferrer');
    return;
  }

  Linking.openURL(BOT_SETTINGS_URL);
}
