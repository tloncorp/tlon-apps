import { describe, expect, test } from 'vitest';

import {
  COMMAND_COMPLETIONS_MIN_GROUPS_VERSION,
  deskVersionSupportsCommandCompletions,
} from './commandCompletionsSupport';

describe('deskVersionSupportsCommandCompletions', () => {
  test('supports the minimum release and anything above it', () => {
    expect(
      deskVersionSupportsCommandCompletions(
        COMMAND_COMPLETIONS_MIN_GROUPS_VERSION
      )
    ).toBe(true);
    expect(deskVersionSupportsCommandCompletions('12.7.1')).toBe(true);
    expect(deskVersionSupportsCommandCompletions('13.0.0')).toBe(true);
  });

  test('refuses the releases below it', () => {
    expect(deskVersionSupportsCommandCompletions('12.6.0')).toBe(false);
    expect(deskVersionSupportsCommandCompletions('12.2.0')).toBe(false);
  });

  test('refuses a version it cannot fully parse rather than guessing', () => {
    expect(deskVersionSupportsCommandCompletions('12.7.0 dirty')).toBe(false);
    expect(deskVersionSupportsCommandCompletions(null)).toBe(false);
  });
});
