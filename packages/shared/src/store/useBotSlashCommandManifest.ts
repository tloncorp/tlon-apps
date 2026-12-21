import * as api from '@tloncorp/api';
import { useMemo, useSyncExternalStore } from 'react';

import * as db from '../db';
import * as domain from '../domain';
import { useChannelHasBotPost, useContact } from './dbHooks';
import { useIsVirtualBot } from './virtualBots';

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

// Whether the user owns a bot: it is a moon of the user's ship, or in the
// trusted set of the user's %steward. Not owning it is known only when the
// desk serves the trusted set and that set has been read. A bot the desk
// cannot vouch for, and that is not a moon, is 'unknown'.
export type BotOwnership = 'owner' | 'non-owner' | 'unknown';

export function botOwnership(args: {
  botShipId: string;
  currentUserId: string;
  deskServesTrustedBots: boolean | null;
  trustedBots: readonly string[] | undefined;
}): BotOwnership {
  const { botShipId, currentUserId, deskServesTrustedBots, trustedBots } = args;
  if (api.isMoonOfUser(botShipId, currentUserId)) {
    return 'owner';
  }
  if (deskServesTrustedBots !== true || !trustedBots) {
    return 'unknown';
  }
  const bot = api.preSig(botShipId.toLowerCase());
  return trustedBots.some((trusted) => api.preSig(trusted) === bot)
    ? 'owner'
    : 'non-owner';
}

function useBotOwnership(botShipId: string | null): BotOwnership {
  const deskServesTrustedBots = useSyncExternalStore(
    api.onDeskSupportsStewardBotsChange,
    api.getDeskSupportsStewardBotsState
  );
  const { value: trustedBots, isLoading } = db.stewardBots.useStorageItem();
  const { value: trustedBotsRead, isLoading: readLoading } =
    db.stewardBotsRead.useStorageItem();
  // Until the ship has answered once, the stored set is its default and says
  // nothing about who owns the bot.
  const known = !isLoading && !readLoading && trustedBotsRead;
  const currentUserId = api.getCurrentUserId();
  return useMemo(
    () =>
      botShipId
        ? botOwnership({
            botShipId,
            currentUserId,
            deskServesTrustedBots,
            trustedBots: known ? trustedBots : undefined,
          })
        : 'unknown',
    [botShipId, currentUserId, deskServesTrustedBots, known, trustedBots]
  );
}

// A Harness bot's commands are offered in a DM only. The popup inserts a
// command without a mention, and a Harness bot hears an unmentioned channel
// message only in some channels, so outside a DM the command could be
// dropped silently.
export function isHarnessBotDm(
  botInfo: string | null | undefined,
  channelType: db.Channel['type'] | undefined
): boolean {
  return (
    channelType === 'dm' && domain.parseBotInfo(botInfo)?.harness === 'harness'
  );
}

/**
 * The bot of a DM, when the bot claims to run Harness and the user owns it:
 * the conversations whose popup shows the list the bot publishes.
 */
export function useOwnedHarnessBotDm(
  channel: db.Channel | null | undefined
): string | null {
  const botShipId =
    channel?.type === 'dm' && channel.contactId ? channel.contactId : null;
  const owned = useBotOwnership(botShipId) === 'owner';
  const virtual = useIsVirtualBot(
    api.getCurrentUserId(),
    owned ? botShipId : null
  );
  const { data: contact } = useContact({
    id: botShipId ?? '',
    enabled: owned,
  });
  return botShipId &&
    owned &&
    (virtual || isHarnessBotDm(contact?.botInfo, channel?.type))
    ? botShipId
    : null;
}

const HARNESS_NON_OWNER_MANIFEST: domain.SlashCommandManifest = {
  ...domain.STATIC_MANIFESTS.harness,
  commands: domain.STATIC_MANIFESTS.harness.commands.filter(
    (option) => !option.ownerOnly
  ),
};

// A virtual DM uses the same Steward watch as a regular Harness DM.
// Only take command names from a valid owner-only list for this moon.
// Help text, hints and unknown commands never become local controls.
function virtualCommandNames(
  items?: readonly api.StewardCommand[] | null
): Set<string> | null {
  if (items == null) return null;
  const names = new Set<string>();
  if (!Array.isArray(items) || items.length > 64) return names;
  for (const item of items) {
    if (
      item?.ownerOnly !== true ||
      typeof item.name !== 'string' ||
      !/^[a-z][a-z0-9-]{0,31}$/.test(item.name) ||
      names.has(item.name)
    ) {
      return new Set();
    }
    names.add(item.name);
  }
  return names;
}

// The claimed harness picks the list; an absent, malformed, or unrecognized
// claim gets the OpenClaw list (getStaticSlashCommandManifest's fallback).
// The owner of a Harness bot gets the list the bot published, when there is
// one; a bot that is known not to be the user's offers no owner command.
export function selectBotSlashCommandManifest(args: {
  enabled: boolean;
  botInfo?: string | null;
  virtual?: boolean;
  channelType: db.Channel['type'] | undefined;
  ownership?: BotOwnership;
  published?: readonly api.StewardCommand[] | null;
}): domain.SlashCommandManifest | null {
  if (args.virtual) {
    if (args.channelType !== 'dm') return null;
    const allowed = virtualCommandNames(args.published);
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
  if (manifest.agent !== 'harness') {
    return manifest;
  }
  if (!isHarnessBotDm(args.botInfo, args.channelType)) {
    return null;
  }
  if (args.ownership === 'owner' && args.published) {
    return domain.buildPublishedHarnessManifest(args.published);
  }
  if (args.ownership === 'non-owner') {
    return HARNESS_NON_OWNER_MANIFEST;
  }
  return manifest;
}

// Returns the slash-command manifest for a bot conversation, or null when
// slash commands should not be offered. A channel qualifies when one holds:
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
//   - owned: the DM counterpart is a bot the user's %steward trusts, which
//     may not have posted yet either.
// Which commands are shown: bots publish an identity claim in their contact
// profile (see domain.parseBotInfo and docs/harness/bot-info.md), and the claimed
// harness selects one of the app's static command lists. An unidentified bot
// gets the OpenClaw list. A Harness bot's list is offered in DMs only: to its
// owner, the list it published (`published`, the bot's entry from the
// owner's ship) when there is one, and to a known non-owner, the static list
// without the owner's commands.
export const useBotSlashCommandManifest = (
  channel: db.Channel | null | undefined,
  // Required (not optional) so TypeScript forces the call site to thread the
  // group through; the value itself stays nullable.
  group: db.Group | null | undefined,
  published?: readonly api.StewardCommand[] | null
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
  const botShipId = resolveBotManifestShipId(channel, groupBotShipId);
  const ownership = useBotOwnership(isDm ? botShipId : null);
  // A bot the user owns may not have posted yet, as a moon may not.
  const ownedDmBot = isDm && ownership === 'owner';
  const needsBotPost = isDm && !isStructuralBotChannel && !ownedDmBot;
  const { data: hasBotPosts } = useChannelHasBotPost({
    channelId: needsBotPost ? channel?.id : null,
    authorId: needsBotPost ? channel?.contactId : null,
  });

  const enabled =
    isStructuralBotChannel || ownedDmBot || (isDm && hasBotPosts === true);

  const virtual = useIsVirtualBot(currentUserId, botShipId);
  const { data: contact } = useContact({
    id: botShipId ?? '',
    enabled: enabled && !!botShipId,
  });

  return useMemo(
    () =>
      selectBotSlashCommandManifest({
        enabled,
        virtual,
        botInfo: contact?.botInfo,
        channelType: channel?.type,
        ownership,
        published,
      }),
    [enabled, virtual, contact?.botInfo, channel?.type, ownership, published]
  );
};
