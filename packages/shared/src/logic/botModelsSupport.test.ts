import { describe, expect, test } from 'vitest';

import {
  BOT_MODELS_MIN_GROUPS_VERSION,
  deskVersionSupportsBotModels,
} from './botModelsSupport';

describe('deskVersionSupportsBotModels', () => {
  test('supports the minimum release and anything above it', () => {
    expect(deskVersionSupportsBotModels(BOT_MODELS_MIN_GROUPS_VERSION)).toBe(
      true
    );
    expect(deskVersionSupportsBotModels('12.7.1')).toBe(true);
    expect(deskVersionSupportsBotModels('13.0.0')).toBe(true);
  });

  test('refuses the releases below it', () => {
    expect(deskVersionSupportsBotModels('12.6.0')).toBe(false);
    expect(deskVersionSupportsBotModels('12.5.0')).toBe(false);
    expect(deskVersionSupportsBotModels('12.2.0')).toBe(false);
  });

  test('refuses a version it cannot fully parse rather than guessing', () => {
    expect(deskVersionSupportsBotModels('12.7.0 dirty')).toBe(false);
    expect(deskVersionSupportsBotModels(null)).toBe(false);
    expect(deskVersionSupportsBotModels(undefined)).toBe(false);
  });
});
