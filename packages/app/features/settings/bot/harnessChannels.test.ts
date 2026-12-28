import { describe, expect, it } from 'vitest';

import { harnessChannelLabel, indexHarnessChannels } from './harnessChannels';

const key = 'chat/~zod/lobby';
const policy = indexHarnessChannels({
  enabled: true,
  response: 'mentions',
  channels: [
    { channel: 'chat/~zod/quiet', response: 'off', everyone: false },
    { channel: 'chat/~zod/general', response: 'all', everyone: true },
  ],
});

describe('Harness channel replies', () => {
  it('distinguishes two channels omitted by chat config', () => {
    expect(harnessChannelLabel(policy, key, false, false)).toBe(
      'Default · Mentions'
    );
    expect(harnessChannelLabel(policy, 'chat/~zod/quiet', false, false)).toBe(
      'Off for others'
    );
  });

  it('uses the configured default and honors the global switch', () => {
    expect(
      harnessChannelLabel({ ...policy, response: 'all' }, key, false, false)
    ).toBe('Default · All messages');
    expect(
      harnessChannelLabel({ ...policy, enabled: false }, key, true, true)
    ).toBe('Replies disabled');
  });

  it('previews disabling, undoing, and adding a rule', () => {
    const general = 'chat/~zod/general';
    expect(harnessChannelLabel(policy, general, false, true)).toBe(
      'Off for others'
    );
    expect(harnessChannelLabel(policy, general, true, true)).toBe(
      'All messages'
    );
    expect(harnessChannelLabel(policy, key, true, false)).toBe('Mentions');
  });

  it('does not claim the bot is off when the policy is unavailable', () => {
    expect(harnessChannelLabel('error', key, false, false)).toBe('Unavailable');
  });
});
