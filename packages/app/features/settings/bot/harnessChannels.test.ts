import * as api from '@tloncorp/api';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  getChannelPolicy,
  harnessChannelLabel,
  indexHarnessChannels,
} from './harnessChannels';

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
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('distinguishes a missing spec from a confirmed OpenClaw bot', async () => {
    vi.spyOn(api, 'getTlawnBotInfo')
      .mockResolvedValueOnce({
        specAvailable: false,
        enabled: false,
        disableOpenclaw: false,
      })
      .mockResolvedValueOnce({
        specAvailable: true,
        enabled: true,
        disableOpenclaw: false,
      })
      .mockResolvedValueOnce({
        specAvailable: true,
        enabled: true,
        disableOpenclaw: true,
      });
    const permissions = vi
      .spyOn(api, 'getTlawnHarnessPermissions')
      .mockResolvedValue({
        enabled: true,
        response: 'mentions',
        channels: [],
      });
    await expect(getChannelPolicy('zod')).resolves.toBe('error');
    await expect(getChannelPolicy('zod')).resolves.toBeNull();
    expect(permissions).not.toHaveBeenCalled();
    await expect(getChannelPolicy('zod')).resolves.toMatchObject({
      response: 'mentions',
    });
    expect(permissions).toHaveBeenCalledWith('zod');
  });

  it('shows known departures and unjoined groups before inherited replies', () => {
    expect(harnessChannelLabel(policy, key, false, false, 'departed')).toBe(
      'Paused'
    );
    expect(harnessChannelLabel(policy, key, false, false, 'not-member')).toBe(
      'Not joined'
    );
    expect(harnessChannelLabel(policy, key, false, false, 'unknown')).toBe(
      'Default · Mentions'
    );
  });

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
