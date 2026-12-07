import type { RuntimeEnv } from 'openclaw/plugin-sdk/runtime';

import {
  type GroupContextGroup,
  parseGroupChannels,
} from '../group-context.js';
import type { Foreigns } from '../urbit/foreigns.js';
import { isGroupAdminShip, parseGroupSections } from '../workspace-layout.js';
import { formatChangesDate } from './utils.js';
import { stringList } from './group-channels.js';

export async function fetchGroupChanges(
  api: { scry: (path: string) => Promise<unknown> },
  runtime: RuntimeEnv,
  daysAgo = 5
) {
  try {
    const changeDate = formatChangesDate(daysAgo);
    const changes = await api.scry(`/groups-ui/v8/changes/${changeDate}.json`);
    return changes || null;
  } catch (error: any) {
    runtime.error?.(
      `[tlon] Failed to fetch changes (falling back to full init): ${error?.message ?? String(error)}`
    );
    return null;
  }
}

export interface InitData {
  channels: string[];
  channelToGroup: Map<string, string>;
  /** Map from channel nest to human-readable channel title */
  channelNames: Map<string, string>;
  /** Map from group flag to human-readable group title */
  groupNames: Map<string, string>;
  /**
   * Per group: the bot's roles (its seat's `roles`) and the admin roles
   * (`admins`), for the channel readability filter. Empty unless `botShip`
   * was given, and absent for a group where the bot has no seat.
   */
  groupRoles: Map<string, { botSects: string[]; bloc: string[] }>;
  /** Per group: its title and every channel (all kinds) with its readers. */
  groupContexts: Map<string, GroupContextGroup>;
  foreigns: Foreigns | null;
  /** Nests of every channel joined in `%channels`; null when unknown. */
  joinedChannels: Set<string> | null;
}

function extractTitle(value: unknown): string | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const metadata = value as {
    meta?: { title?: unknown };
    title?: unknown;
  };
  const title = metadata.meta?.title ?? metadata.title;
  return typeof title === 'string' && title.trim() ? title.trim() : undefined;
}

/**
 * Fetch groups-ui init data, returning channels, per-group roles and foreigns.
 * This is a single scry that provides both channel discovery and pending invites.
 */
export async function fetchInitData(
  api: {
    scry: (
      path: string,
      options?: { signal?: AbortSignal }
    ) => Promise<unknown>;
  },
  runtime: RuntimeEnv,
  options?: { signal?: AbortSignal; botShip?: string }
): Promise<InitData> {
  try {
    const initData = (await api.scry('/groups-ui/v7/init.json', {
      signal: options?.signal,
    })) as any;

    const channels: string[] = [];
    const channelToGroup = new Map<string, string>();
    const channelNames = new Map<string, string>();
    const groupNames = new Map<string, string>();
    const groupRoles = new Map<
      string,
      { botSects: string[]; bloc: string[] }
    >();
    const groupContexts = new Map<string, GroupContextGroup>();
    const rawGroups =
      initData?.groups && typeof initData.groups === 'object'
        ? (initData.groups as Record<string, any>)
        : null;
    // `/groups-ui/v7/init.json` serves v9 groups, which omit `blob`. Fetch
    // `/groups/v3/groups.json` (v11 groups) best-effort so saved workspace
    // layouts (`mainChat` and `pins`) are loaded on startup and refreshes;
    // older desks without `/v3/groups` fall back to no blobs.
    let v3Groups: Record<string, { blob?: unknown }> | null = null;
    if (rawGroups && Object.keys(rawGroups).length > 0) {
      try {
        const fetched = await api.scry('/groups/v3/groups.json', {
          signal: options?.signal,
        });
        if (fetched && typeof fetched === 'object' && !Array.isArray(fetched)) {
          v3Groups = fetched as Record<string, { blob?: unknown }>;
        }
      } catch (err) {
        if (
          options?.signal?.aborted ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          throw options?.signal?.reason ?? err;
        }
        // Older Groups desk or transient failure: fall back cleanly.
      }
    }
    if (rawGroups) {
      for (const [groupFlag, groupData] of Object.entries(rawGroups)) {
        if (groupData && typeof groupData === 'object') {
          // Extract group title from metadata
          const title = extractTitle(groupData);
          if (title) {
            groupNames.set(groupFlag, title);
          }
          const rawBlob =
            v3Groups && groupFlag in v3Groups
              ? v3Groups[groupFlag]?.blob
              : groupData.blob;
          const blob =
            typeof rawBlob === 'string'
              ? rawBlob
              : rawBlob === null
                ? null
                : undefined;
          const parsedSections = parseGroupSections(groupData);
          let botRoles: { botSects: string[]; bloc: string[] } | undefined;
          let botIsAdmin: boolean | undefined;
          let botJoined: boolean | undefined;
          if (options?.botShip) {
            const seat = groupData.seats?.[options.botShip];
            const bloc = stringList(groupData.admins);
            if (seat && typeof seat === 'object') {
              const botSects = stringList(seat.roles);
              botRoles = { botSects, bloc };
              groupRoles.set(groupFlag, botRoles);
              botJoined =
                typeof seat.joined === 'number' ? seat.joined > 0 : true;
              botIsAdmin = isGroupAdminShip({
                botShip: options.botShip,
                flag: groupFlag,
                botRoles: botSects,
                adminRoles: bloc,
              });
            } else {
              botJoined = false;
              botIsAdmin = isGroupAdminShip({
                botShip: options.botShip,
                flag: groupFlag,
              });
            }
          }
          groupContexts.set(groupFlag, {
            ...(title ? { title } : {}),
            ...(blob !== undefined ? { blob } : {}),
            ...parsedSections,
            channels: parseGroupChannels(groupData.channels),
            ...(botIsAdmin !== undefined ? { botIsAdmin } : {}),
            ...(botJoined !== undefined ? { botJoined } : {}),
            ...(botRoles ? { roles: botRoles } : {}),
          });
          if (groupData.channels) {
            for (const [channelNest, channelData] of Object.entries(
              groupData.channels
            )) {
              if (
                channelNest.startsWith('chat/') ||
                channelNest.startsWith('heap/') ||
                channelNest.startsWith('diary/')
              ) {
                channels.push(channelNest);
                channelToGroup.set(channelNest, groupFlag);
                const channelTitle = extractTitle(channelData);
                if (channelTitle) {
                  channelNames.set(channelNest, channelTitle);
                }
              }
            }
          }
        }
      }
    }

    const foreigns = (initData?.foreigns as Foreigns) || null;
    // `groups` lists every channel in a group's map, joined or not; the
    // `%channels` init lists only the joined ones.
    const joined = initData?.channel?.channels;
    const joinedChannels =
      joined && typeof joined === 'object' && !Array.isArray(joined)
        ? new Set(Object.keys(joined))
        : null;

    return {
      channels,
      channelToGroup,
      channelNames,
      groupNames,
      groupRoles,
      groupContexts,
      foreigns,
      joinedChannels,
    };
  } catch (error: any) {
    if (
      options?.signal?.aborted ||
      (error instanceof Error && error.name === 'AbortError')
    ) {
      throw options?.signal?.reason ?? error;
    }
    runtime.error?.(
      `[tlon] Init data fetch failed: ${error?.message ?? String(error)}`
    );
    return {
      channels: [],
      channelToGroup: new Map(),
      channelNames: new Map(),
      groupNames: new Map(),
      groupRoles: new Map(),
      groupContexts: new Map(),
      foreigns: null,
      joinedChannels: null,
    };
  }
}

export async function fetchAllChannels(
  api: { scry: (path: string) => Promise<unknown> },
  runtime: RuntimeEnv
): Promise<string[]> {
  const { channels } = await fetchInitData(api, runtime);
  return channels;
}
