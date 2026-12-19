import * as api from '@tloncorp/api';
import { useMemo } from 'react';

import * as db from '../db';
import * as domain from '../domain';
import { useChannelHasBotPost, useContact } from './dbHooks';
import { useIsVirtualBot, useVirtualBotCommands } from './virtualBots';

type BotRoster = readonly Readonly<
  Pick<db.ChatMember, 'contactId' | 'status'>
>[];

// Every message and the composer see the same immutable React Query roster.
// A membership change replaces the array, and old rosters can be collected.
const rosterBots = new WeakMap<
  BotRoster,
  { userId: string; shipId: string | null }
>();

// Which group-channel member is the user's bot, per the membership signal:
// a joined (not merely invited) member that is a moon of the user. Returns
// the member's ship — lowercase, sigged, the exact key the contact lookup
// uses — iff exactly one member qualifies. Zero or several both resolve to
// null: several owned moons would each answer a bare command, so no command
// has a recipient and the popup is suppressed until disambiguation exists.
export function resolveGroupChannelBotShipId(args: {
  channel?: db.Channel | null;
  groupMembers?: BotRoster | null;
  currentUserId: string;
}): string | null {
  const { channel, groupMembers, currentUserId } = args;
  if (channel?.type !== 'chat' || !groupMembers?.length) return null;

  const cached = rosterBots.get(groupMembers);
  if (cached?.userId === currentUserId) return cached.shipId;

  let shipId: string | null = null;
  for (const member of groupMembers) {
    if (
      member.status === 'invited' ||
      !api.isMoonOfUser(member.contactId, currentUserId)
    )
      continue;
    if (shipId !== null) {
      shipId = null;
      break;
    }
    // The contact lookup needs an exact match, including case and sig.
    shipId = api.preSig(member.contactId.toLowerCase());
  }
  rosterBots.set(groupMembers, { userId: currentUserId, shipId });
  return shipId;
}

// The bot's identity claim lives on its own contact record. DMs carry the bot
// ship as contactId; a group chat channel resolves the single qualifying moon
// member (resolveGroupChannelBotShipId), or null when there is none — in
// which case selection stays on the default list.
export function resolveBotManifestShipId(
  channel?: db.Channel | null,
  groupBotShipId?: string | null
): string | null {
  if (channel?.type === 'dm') {
    return channel.contactId ?? null;
  }
  if (channel?.type === 'chat') {
    return groupBotShipId ?? null;
  }
  return null;
}

// The claimed harness picks the list; an absent, malformed, or unrecognized
// claim gets the OpenClaw list (getStaticSlashCommandManifest's fallback).
export function selectBotSlashCommandManifest(args: {
  enabled: boolean;
  botInfo?: string | null;
  virtual?: boolean;
  published?: readonly string[] | null;
  channelType: db.Channel['type'] | undefined;
}): domain.SlashCommandManifest | null {
  if (args.virtual) {
    if (args.channelType !== 'dm') return null;
    const allowed = args.published ? new Set(args.published) : null;
    const manifest = domain.VIRTUAL_BOT_MANIFEST;
    const commands = manifest.commands.filter(({ command }) =>
      allowed ? allowed.has(command.slice(1)) : command !== '/work'
    );
    return commands.length ? { ...manifest, commands } : null;
  }
  if (!args.enabled) {
    return null;
  }
  const manifest = domain.getStaticSlashCommandManifest(
    domain.parseBotInfo(args.botInfo)?.harness
  );
  // The popup inserts a command without a mention, and a Harness bot hears an
  // unmentioned channel message only in some channels, so outside a DM the
  // command could be dropped silently.
  if (manifest.agent === 'harness' && args.channelType !== 'dm') {
    return null;
  }
  return manifest;
}

// Returns the slash-command manifest for a bot conversation, or null when
// slash commands should not be offered. A channel qualifies when either:
//   - observed: the DM counterpart has sent bot-authored messages here. Bot
//     authorship is self-declared by the sending ship (BotProfile author on the
//     wire) — the same signal that renders the "Bot" tag on messages.
//   - structural: the DM counterpart is a moon of the user's ship (hosted
//     `~pinser-botter-*` bots and self-provisioned bots alike), or the group
//     chat channel's member list contains exactly one joined moon of the
//     user's ship. Covers bots that haven't posted yet. Several qualifying
//     moons suppress the popup (a bare command would have no single
//     recipient); the home-group chat qualifies through the same membership
//     signal.
// Which commands are shown: bots publish an identity claim in their contact
// profile (see domain.parseBotInfo and docs/harness/bot-info.md), and the claimed
// harness selects one of the app's static command lists. An unidentified bot
// gets the OpenClaw list. A Harness bot's list is offered in DMs only.
export const useBotSlashCommandManifest = (
  channel: db.Channel | null | undefined,
  // Required (not optional) so TypeScript forces the call site to thread the
  // group through; the value itself stays nullable.
  group: db.Group | null | undefined
): domain.SlashCommandManifest | null => {
  const currentUserId = api.getCurrentUserId();

  const groupBotShipId = useMemo(
    () =>
      resolveGroupChannelBotShipId({
        channel,
        groupMembers: group?.members,
        currentUserId,
      }),
    [channel, group?.members, currentUserId]
  );

  const isStructuralBotChannel = useMemo(() => {
    if (!channel) {
      return false;
    }
    return (
      api.isMoonOfUser(channel.contactId, currentUserId) || !!groupBotShipId
    );
  }, [channel, currentUserId, groupBotShipId]);

  const isDm = channel?.type === 'dm';
  const { data: hasBotPosts } = useChannelHasBotPost({
    channelId: isDm && !isStructuralBotChannel ? channel?.id : null,
    authorId: isDm && !isStructuralBotChannel ? channel?.contactId : null,
  });

  const enabled = isStructuralBotChannel || (isDm && hasBotPosts === true);

  const botShipId = resolveBotManifestShipId(channel, groupBotShipId);
  const virtual = useIsVirtualBot(currentUserId, botShipId);
  const published = useVirtualBotCommands(
    currentUserId,
    virtual && isDm ? botShipId : null
  );
  const { data: contact } = useContact({
    id: botShipId ?? '',
    enabled: enabled && !!botShipId,
  });

  return useMemo(
    () =>
      selectBotSlashCommandManifest({
        enabled,
        virtual,
        published,
        botInfo: contact?.botInfo,
        channelType: channel?.type,
      }),
    [enabled, virtual, published, contact?.botInfo, channel?.type]
  );
};
