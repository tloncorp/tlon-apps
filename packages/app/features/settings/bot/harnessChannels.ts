import type { TlawnHarnessPermissions } from '@tloncorp/api';

import { normalizeChannelRuleKey } from './helpers';

export const harnessPermissionsKey = (ship: string) =>
  ['tlonbot', 'harness-permissions', ship] as const;

export function indexHarnessChannels(policy: TlawnHarnessPermissions) {
  return {
    enabled: policy.enabled,
    response: policy.response,
    channels: new Map(
      policy.channels.map(({ channel, response }) => [
        normalizeChannelRuleKey(channel),
        response,
      ])
    ),
  };
}

type ChannelPolicy =
  | ReturnType<typeof indexHarnessChannels>
  | 'loading'
  | 'error';

const labels = {
  mentions: 'Mentions',
  all: 'All messages',
  // An owner can still be heard in a channel with an off rule.
  off: 'Off for others',
};

export function harnessChannelLabel(
  policy: ChannelPolicy,
  key: string,
  hasRule: boolean,
  hadRule: boolean
) {
  if (policy === 'loading') return 'Checking…';
  if (policy === 'error') return 'Unavailable';
  if (!policy.enabled) return 'Replies disabled';

  // Harness chat-channels saves a new rule as mentions and an omitted
  // existing rule as off. An untouched omission keeps its native policy.
  if (hasRule !== hadRule) return hasRule ? labels.mentions : labels.off;
  const response = policy.channels.get(key);
  return response ? labels[response] : `Default · ${labels[policy.response]}`;
}
