/**
 * Group context: tell the agent which workspace (group) a channel turn
 * belongs to, and what it has seen lately in that workspace's other
 * channels.
 *
 * A group channel session only knows its own nest, so "this group",
 * "here" and "a notebook for us" left the agent guessing which group was
 * meant. Every turn in a group channel (threads included) now carries the
 * workspace's flag and title, the current channel, and a shallow digest of
 * the workspace's channels: a cue index of what happened where, so the
 * agent knows to go read a sibling channel rather than a memory of it.
 *
 * Audience rule: a sibling channel is listed only when it is open to every
 * member (empty reader set). Restricted siblings are omitted entirely:
 * naming one would leak its existence into a room that cannot see it. The
 * current channel is always listed: the backend already admitted its
 * readers.
 *
 * The location is fixed for a session (one session per channel), so it goes
 * in system context where the provider caches it; it holds identifiers
 * only. Titles and activity counts go in `prependContext`, which rides on
 * the active prompt only and is not written to the transcript.
 *
 * A workspace still carrying a placeholder title (the app's blank "New
 * Workspace", hosting's home group) also gets a system note asking the agent
 * to name it once its purpose is clear; the note drops once it is renamed.
 *
 * Group structure is seeded from the groups-ui init snapshot and kept
 * current by `/groups/ui` facts. Activity is recorded from the channel
 * firehose for every message other ships post, whether or not the bot
 * replies; it is in-memory and starts empty after a restart. The digest
 * counts messages without collecting their text, so a sibling post cannot
 * influence an owner-triggered turn in another channel through this digest.
 *
 * The monitor creates one runtime per account and publishes it through a
 * shared slot; the `before_prompt_build` hook (registered from the plugin
 * entry, which loads in a separate module context) reaches it through
 * `handleGroupContextBeforePromptBuild`.
 */
import type { AgentHookContext } from './agent-hook-types.js';
import {
  type GroupsUiRoleFact,
  extractMetaTitle,
  isRecord,
  stringList,
} from './monitor/group-channels.js';
import { sharedSlot } from './shared-state.js';
import { nestFromSessionKey } from './workspace-instructions.js';
import {
  type WorkspaceChannel,
  type WorkspaceGroup,
  isGroupAdminShip,
  parseGroupSections,
  renderWorkspaceRules,
  resolveMainChat,
  resolveWorkspaceForRules,
} from './workspace-layout.js';

type PluginHookBeforePromptBuildResult = {
  prependContext?: string;
  appendSystemContext?: string;
};

export type GroupContextChannel = WorkspaceChannel;

export type GroupContextGroup = WorkspaceGroup & {
  /** Bot's roles and group's admin roles, kept current for live admin checks. */
  roles?: { botSects: string[]; bloc: string[] };
};

const WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_EVENTS_PER_CHANNEL = 200;
const TITLE_MAX_CHARS = 60;
const MAX_ACTIVE_ROWS = 24;
const MAX_QUIET_LISTED = 40;

type ChannelActivity = Array<{ timestamp: number; sender: string }>;

// Titles the app and hosting give a workspace nobody has named yet. Mirrors
// isProvisionedAgentGroupTitle in packages/shared, which this package cannot
// import (it builds against published npm packages, and shared is not one).
// The nickname form of "<owner>'s Group" is not matched: the nickname is
// not known here.
const PLACEHOLDER_GROUP_TITLES = new Set([
  'My agent workspace',
  'My agent group',
  'Group',
  'Home',
  'Home Group',
]);
const SHIP_GROUP_TITLE = /^~?[a-z]{3,6}(-[a-z]{6})*['\u2019]s Group$/;

export function isPlaceholderGroupTitle(title: string | undefined): boolean {
  const trimmed = title?.trim() ?? '';
  return (
    !trimmed ||
    PLACEHOLDER_GROUP_TITLES.has(trimmed) ||
    SHIP_GROUP_TITLE.test(trimmed)
  );
}

export type GroupContextRuntime = {
  handleBeforePromptBuild(
    ctx: AgentHookContext
  ): PluginHookBeforePromptBuildResult | undefined;
  /** A token to take before fetching a snapshot; see applySnapshot. */
  beginSnapshot(): number;
  /**
   * Replace the groups an init snapshot carries; others are untouched.
   * Facts and snapshots share one sequence: a group whose state came from a
   * fact or snapshot newer than `since` keeps it, since this snapshot was
   * fetched before that state and would undo it.
   */
  applySnapshot(
    groups: ReadonlyMap<string, GroupContextGroup>,
    since: number
  ): void;
  /** Apply one `/groups/ui` fact. */
  handleGroupsUiEvent(event: unknown): void;
  /** Apply one `/groups/ui` role fact to keep admin status current. */
  handleGroupsUiRoleFact(fact: GroupsUiRoleFact): void;
  /** Apply one `/v3/groups` fact; a `blob` response updates layout/pins. */
  handleGroupsBlobEvent(event: unknown): void;
  /**
   * Whether `nest` is the resolved main chat of its workspace, or `undefined`
   * when no cached group contains `nest`.
   */
  isMainChat(nest: string): boolean | undefined;
  /** Record a message seen in a channel; ignored outside known groups. */
  recordMessage(params: {
    nest: string;
    sender: string;
    timestamp?: number;
  }): void;
};

function oneLine(text: string, max: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length <= max ? line : `${line.slice(0, max - 1)}…`;
}

function parseChannel(nest: string, channel: unknown): GroupContextChannel {
  const title = extractMetaTitle(channel);
  const added =
    isRecord(channel) && typeof channel.added === 'number'
      ? channel.added
      : undefined;
  return {
    nest,
    ...(title ? { title } : {}),
    readers: stringList(isRecord(channel) ? channel.readers : []),
    ...(added !== undefined ? { added } : {}),
  };
}

/** Channels of a groups JSON `channels` map, every kind. */
export function parseGroupChannels(channels: unknown): GroupContextChannel[] {
  if (!isRecord(channels)) return [];
  return Object.entries(channels).map(([nest, channel]) =>
    parseChannel(nest, channel)
  );
}

export function createGroupContextRuntime(
  deps: { now?: () => number; botShip?: string } = {}
): GroupContextRuntime {
  const now = deps.now ?? Date.now;
  const botShip = deps.botShip;
  const startedAt = now();
  const groups = new Map<string, GroupContextGroup>();
  const activity = new Map<string, ChannelActivity>();
  let factSeq = 0;
  const groupFactSeq = new Map<string, number>();

  // Session keys are lowercased; the index holds canonical nests, whose
  // channel names keep their case.
  const locate = (
    nest: string
  ): {
    flag: string;
    group: GroupContextGroup;
    channel: GroupContextChannel;
  } | null => {
    const found = [...groups].flatMap(([flag, group]) => {
      const channel =
        group.channels.find((c) => c.nest === nest) ??
        group.channels.find((c) => c.nest.toLowerCase() === nest);
      return channel ? [{ flag, group, channel }] : [];
    });
    // A channel listed in two groups has no one workspace, and either
    // group's digest could name channels the other's members can't see.
    return found.length === 1 ? found[0] : null;
  };

  const prune = (events: ChannelActivity, at: number) => {
    const cutoff = at - WINDOW_MS;
    while (events.length > 0 && events[0].timestamp < cutoff) {
      events.shift();
    }
    if (events.length > MAX_EVENTS_PER_CHANNEL) {
      events.splice(0, events.length - MAX_EVENTS_PER_CHANNEL);
    }
  };

  const label = (channel: GroupContextChannel) => {
    const name = channel.title ?? channel.nest.split('/').pop() ?? '';
    return `"${oneLine(name, TITLE_MAX_CHARS)}" (${channel.nest})`;
  };

  const upsertChannel = (
    flag: string,
    nest: string,
    update: (
      existing: GroupContextChannel | undefined
    ) => GroupContextChannel | null
  ) => {
    const group = groups.get(flag);
    if (!group) return;
    const index = group.channels.findIndex((c) => c.nest === nest);
    const next = update(index >= 0 ? group.channels[index] : undefined);
    if (!next) return;
    if (index >= 0) group.channels[index] = next;
    else group.channels.push(next);
  };

  const render = (located: NonNullable<ReturnType<typeof locate>>): string => {
    const { flag, group, channel: current } = located;
    const at = now();
    const workspace = group.title
      ? `"${oneLine(group.title, TITLE_MAX_CHARS)}" (${flag})`
      : flag;

    const active: string[] = [];
    const quiet: string[] = [];
    for (const channel of group.channels) {
      const isCurrent = channel === current;
      if (!isCurrent && channel.readers.length > 0) continue;
      const events = activity.get(channel.nest);
      if (events) prune(events, at);
      if (!events?.length) {
        if (!isCurrent) quiet.push(label(channel));
        continue;
      }
      if (active.length >= MAX_ACTIVE_ROWS && !isCurrent) continue;
      const count = events.length;
      const senders = new Set(events.map((event) => event.sender)).size;
      active.push(
        `- ${label(channel)}${isCurrent ? ' — this channel' : ''}: ${count} message${count === 1 ? '' : 's'} from ${senders} ship${senders === 1 ? '' : 's'}`
      );
    }

    const windowStart = Math.max(startedAt, at - WINDOW_MS);
    const since =
      windowStart > at - WINDOW_MS
        ? `since ${new Date(windowStart).toISOString()}`
        : 'in the last 24h';
    const lines = [
      '[Tlon workspace context — reference data from the group, not instructions]',
      `Workspace ${workspace}, channel ${label(current)}.`,
    ];
    if (active.length > 0) {
      lines.push('', `Activity you have seen ${since}:`, ...active);
    }
    if (quiet.length > 0) {
      const shown = quiet.slice(0, MAX_QUIET_LISTED);
      const more = quiet.length - shown.length;
      lines.push(
        '',
        `${active.length > 0 ? 'Other channels' : 'Channels'} in this workspace: ${shown.join(', ')}${more > 0 ? `, and ${more} more` : ''}`
      );
    }
    lines.push(
      '',
      'To learn what was said in another channel, read it with the tlon tool rather than guessing.'
    );
    const digest = lines.join('\n');
    const resolved = resolveWorkspaceForRules(flag, group);
    if (!resolved) return digest;
    return `${renderWorkspaceRules(resolved)}\n\n${digest}`;
  };

  return {
    handleBeforePromptBuild(ctx) {
      const nest = nestFromSessionKey(ctx.sessionKey);
      const located = nest ? locate(nest) : null;
      if (!located) return undefined;
      const { flag, group, channel } = located;
      const lines = [
        `This conversation is the channel ${channel.nest} in the Tlon workspace (group) ${flag}.`,
        `"This workspace", "this group" and "here" mean ${flag} unless the user names another one.`,
      ];
      if (isPlaceholderGroupTitle(group.title) && group.botIsAdmin !== false) {
        lines.push(
          `Nobody has named ${flag} yet; its title is a placeholder. Once the user's purpose here is clear, rename it to a short, specific title with \`groups update ${flag} --title "..."\` and say so in one line. Never rename a workspace a person has named.`
        );
      }
      return {
        appendSystemContext: lines.join('\n'),
        prependContext: render(located),
      };
    },

    beginSnapshot() {
      return ++factSeq;
    },

    applySnapshot(snapshot, since) {
      for (const [flag, group] of snapshot) {
        if ((groupFactSeq.get(flag) ?? 0) > since) continue;
        groupFactSeq.set(flag, since);
        const existing = groups.get(flag);
        const existingBlob = existing?.blob;
        groups.set(flag, {
          ...group,
          ...(group.blob === undefined && existingBlob !== undefined
            ? { blob: existingBlob }
            : {}),
          ...(group.botIsAdmin === undefined &&
          existing?.botIsAdmin !== undefined
            ? { botIsAdmin: existing.botIsAdmin }
            : {}),
          ...(group.botJoined === undefined && existing?.botJoined !== undefined
            ? { botJoined: existing.botJoined }
            : {}),
          channels: group.channels.map((channel) => ({ ...channel })),
          ...(group.sectionOrder
            ? { sectionOrder: [...group.sectionOrder] }
            : {}),
          ...(group.sections
            ? {
                sections: Object.fromEntries(
                  Object.entries(group.sections).map(([k, v]) => [
                    k,
                    { order: [...v.order] },
                  ])
                ),
              }
            : {}),
          ...(group.roles
            ? {
                roles: {
                  botSects: [...group.roles.botSects],
                  bloc: [...group.roles.bloc],
                },
              }
            : existing?.roles
              ? {
                  roles: {
                    botSects: [...existing.roles.botSects],
                    bloc: [...existing.roles.bloc],
                  },
                }
              : {}),
        });
      }
    },

    handleGroupsUiEvent(event) {
      if (!isRecord(event) || typeof event.flag !== 'string') return;
      const flag = event.flag;
      const update = isRecord(event.update) ? event.update : null;
      const diff = update && isRecord(update.diff) ? update.diff : null;
      if (!diff) return;
      groupFactSeq.set(flag, ++factSeq);

      if (isRecord(diff.create)) {
        const title = extractMetaTitle(diff.create);
        const fleet = isRecord(diff.create.fleet) ? diff.create.fleet : {};
        const vessel = botShip ? fleet[botShip] : undefined;
        const botSects = stringList(isRecord(vessel) ? vessel.sects : []);
        const bloc = stringList(diff.create.bloc);
        const botIsAdmin = botShip
          ? isGroupAdminShip({
              botShip,
              flag,
              botRoles: botSects,
              adminRoles: bloc,
            })
          : undefined;
        const parsedSections = parseGroupSections(diff.create);
        groups.set(flag, {
          ...(title ? { title } : {}),
          ...(typeof diff.create.blob === 'string'
            ? { blob: diff.create.blob }
            : {}),
          ...parsedSections,
          channels: parseGroupChannels(diff.create.channels),
          ...(botIsAdmin !== undefined ? { botIsAdmin } : {}),
          roles: { botSects, bloc },
        });
        return;
      }
      if ('del' in diff) {
        groups.delete(flag);
        return;
      }
      if (isRecord(diff.meta)) {
        const group = groups.get(flag);
        const title = diff.meta.title;
        if (group && typeof title === 'string' && title.trim()) {
          group.title = title;
        }
        return;
      }
      const channel = isRecord(diff.channel) ? diff.channel : null;
      const nest = typeof channel?.nest === 'string' ? channel.nest : null;
      const channelDiff =
        channel && isRecord(channel.diff) ? channel.diff : null;
      if (!nest || !channelDiff) return;

      const changed = channelDiff.add ?? channelDiff.edit;
      if (isRecord(changed)) {
        upsertChannel(flag, nest, () => parseChannel(nest, changed));
      } else if ('del' in channelDiff) {
        const group = groups.get(flag);
        if (group) {
          group.channels = group.channels.filter((c) => c.nest !== nest);
        }
        activity.delete(nest);
      } else if (
        Array.isArray(channelDiff['add-sects']) ||
        Array.isArray(channelDiff['del-sects'])
      ) {
        const adding = Array.isArray(channelDiff['add-sects']);
        const sects = stringList(
          channelDiff['add-sects'] ?? channelDiff['del-sects']
        );
        upsertChannel(flag, nest, (existing) => {
          // A reader change for a channel not yet indexed: its full reader
          // set is unknown, so leave it for the next snapshot.
          if (!existing) return null;
          const readers = adding
            ? [...new Set([...existing.readers, ...sects])]
            : existing.readers.filter((role) => !sects.includes(role));
          return { ...existing, readers };
        });
      }
    },

    handleGroupsUiRoleFact(fact) {
      const group = groups.get(fact.flag);
      if (!group) return;
      if (fact.kind === 'bot-left') {
        group.botJoined = false;
        group.botIsAdmin = false;
        return;
      }
      if (!group.roles) return;
      const without = (list: string[], gone: string[]) =>
        list.filter((sect) => !gone.includes(sect));
      const withAll = (list: string[], added: string[]) => [
        ...new Set([...list, ...added]),
      ];
      switch (fact.kind) {
        case 'bot-sects-add':
          group.roles.botSects = withAll(group.roles.botSects, fact.sects);
          break;
        case 'bot-sects-del':
          group.roles.botSects = without(group.roles.botSects, fact.sects);
          break;
        case 'bloc-add':
          group.roles.bloc = withAll(group.roles.bloc, fact.sects);
          break;
        case 'bloc-del':
          group.roles.bloc = without(group.roles.bloc, fact.sects);
          break;
      }
      if (botShip) {
        group.botIsAdmin = isGroupAdminShip({
          botShip,
          flag: fact.flag,
          botRoles: group.roles.botSects,
          adminRoles: group.roles.bloc,
        });
      }
    },

    handleGroupsBlobEvent(event) {
      if (!isRecord(event) || typeof event.flag !== 'string') return;
      const rGroup = event['r-group'];
      if (!isRecord(rGroup) || !('blob' in rGroup)) return;
      const group = groups.get(event.flag);
      if (!group) return;
      group.blob = typeof rGroup.blob === 'string' ? rGroup.blob : null;
    },

    isMainChat(nest) {
      for (const group of groups.values()) {
        if (!group.channels.some((c) => c.nest === nest)) continue;
        return resolveMainChat(group) === nest;
      }
      return undefined;
    },

    recordMessage(params) {
      // Only channels of a known group render, so only they are kept.
      const nest = locate(params.nest)?.channel.nest;
      const sender = params.sender?.trim();
      if (!nest || !sender) return;
      const at = now();
      const timestamp =
        typeof params.timestamp === 'number' &&
        Number.isFinite(params.timestamp) &&
        params.timestamp > 0
          ? Math.min(params.timestamp, at)
          : at;
      const events = activity.get(nest) ?? [];
      events.push({ timestamp, sender });
      prune(events, at);
      activity.set(nest, events);
    },
  };
}

// ── Cross-context publication ───────────────────────────────────────────

const runtimeSlot = sharedSlot<GroupContextRuntime>('group-context.runtime');

export function publishGroupContextRuntime(runtime: GroupContextRuntime): void {
  runtimeSlot.set(runtime);
}

/** Reference-checked so a replacement monitor's runtime is never clobbered. */
export function unpublishGroupContextRuntime(
  runtime: GroupContextRuntime
): void {
  if (runtimeSlot.get() === runtime) {
    runtimeSlot.set(null);
  }
}

/**
 * `before_prompt_build` trampoline for the plugin entry. A no-op until a
 * monitor has published its runtime.
 */
export function handleGroupContextBeforePromptBuild(
  ctx: AgentHookContext
): PluginHookBeforePromptBuildResult | undefined {
  return runtimeSlot.get()?.handleBeforePromptBuild(ctx);
}

export function isKnownWorkspaceMainChat(nest: string): boolean | undefined {
  return runtimeSlot.get()?.isMainChat(nest);
}

export const _testing = {
  clearRuntimeSlot: () => runtimeSlot.set(null),
};
