import * as api from '@tloncorp/api';

import { type BotGroupMembership, normalizeChannelRuleKey } from './helpers';

export const channelPolicyKey = (ship: string) =>
  ['tlonbot', 'channel-policy', ship] as const;

// The bot's profile may not be cached. Hosting routes chat settings by
// the running bot's spec and reports an unavailable spec as a 200.
export async function getChannelPolicy(ship: string) {
  const info = await api.getTlawnBotInfo(ship);
  if (!info.specAvailable || !info.enabled) return 'error' as const;
  return info.disableOpenclaw ? api.getTlawnHarnessPermissions(ship) : null;
}

export function indexChannelPolicy(
  policy: Awaited<ReturnType<typeof getChannelPolicy>>
) {
  if (policy === null || policy === 'error') return policy;
  return indexHarnessChannels(policy);
}

export function indexHarnessChannels(policy: api.TlawnHarnessPermissions) {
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
  hadRule: boolean,
  membership: BotGroupMembership = 'member'
) {
  if (membership === 'departed') return 'Paused';
  if (membership === 'not-member') return 'Not joined';
  if (policy === 'loading') return 'Checking…';
  if (policy === 'error') return 'Unavailable';
  if (!policy.enabled) return 'Replies disabled';

  // Harness chat-channels saves a new rule as mentions and an omitted
  // existing rule as off. An untouched omission keeps its native policy.
  if (hasRule !== hadRule) return hasRule ? labels.mentions : labels.off;
  const response = policy.channels.get(key);
  return response ? labels[response] : `Default · ${labels[policy.response]}`;
}
