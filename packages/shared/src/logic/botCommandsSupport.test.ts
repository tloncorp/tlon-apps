import { describe, expect, test } from 'vitest';

import {
  BOT_COMMANDS_MIN_GROUPS_VERSION,
  deskVersionSupportsBotCommands,
} from './botCommandsSupport';

describe('deskVersionSupportsBotCommands', () => {
  test('supports the minimum release and anything above it', () => {
    expect(
      deskVersionSupportsBotCommands(BOT_COMMANDS_MIN_GROUPS_VERSION)
    ).toBe(true);
    expect(deskVersionSupportsBotCommands('12.7.1')).toBe(true);
    expect(deskVersionSupportsBotCommands('13.0.0')).toBe(true);
  });

  test('refuses the releases below it', () => {
    expect(deskVersionSupportsBotCommands('12.6.0')).toBe(false);
    expect(deskVersionSupportsBotCommands('12.5.0')).toBe(false);
    expect(deskVersionSupportsBotCommands('12.2.0')).toBe(false);
  });

  test('refuses a version it cannot fully parse rather than guessing', () => {
    expect(deskVersionSupportsBotCommands('12.7.0 dirty')).toBe(false);
    expect(deskVersionSupportsBotCommands(null)).toBe(false);
    expect(deskVersionSupportsBotCommands(undefined)).toBe(false);
  });
});
