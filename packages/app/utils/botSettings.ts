import { Linking, Platform } from 'react-native';

export const BOT_SETTINGS_URL = 'https://tlon.network/tlonbot';

export function openExternalBotSettings() {
  if (Platform.OS === 'web') {
    window.open(BOT_SETTINGS_URL, '_blank', 'noopener,noreferrer');
    return;
  }

  Linking.openURL(BOT_SETTINGS_URL);
}
