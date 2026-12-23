import type { VirtualBot } from '@tloncorp/api';

// Navigation headers can hide their subtitle on both web and native.
// A scoped edit must still identify its recipient when that happens.
export function planetBotLabel(bot: VirtualBot, roster: VirtualBot[]) {
  const name = bot.nickname.trim();
  const key = name.normalize().toLowerCase();
  if (
    !name ||
    roster.some(
      (other) =>
        other.id !== bot.id &&
        other.nickname.trim().normalize().toLowerCase() === key
    )
  ) {
    return bot.id;
  }
  return name;
}

export function planetBotHeading(
  title: string,
  bot?: VirtualBot,
  roster: VirtualBot[] = []
) {
  return bot ? `${planetBotLabel(bot, roster)} · ${title}` : title;
}
