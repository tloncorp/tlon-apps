/**
 * `tlon_pin_channel` and `tlon_unpin_channel` tools, plus live main-chat
 * lookup for `channels delete` protection.
 *
 * Migrated from %harness (`packages/harness/desk/lib/harness-tlon-group-tool.hoon`
 * and `packages/harness/desk/app/harness-tlon.hoon`). Writes `pins` into the
 * group's blob via `%group-action-5`, keeping all other config fields intact.
 */
import { readFileSync } from 'node:fs';
import type { SsrFPolicy } from 'openclaw/plugin-sdk/ssrf-runtime';

import {
  extractMetaTitle,
  isRecord,
  stringList,
} from './monitor/group-channels.js';
import { locateOwnerShipConfig } from './owner-ship-config.js';
import { sharedMap, sharedSlot } from './shared-state.js';
import { authenticate } from './urbit/auth.js';
import { scryUrbitPath } from './urbit/channel-ops.js';
import { UrbitHttpError } from './urbit/errors.js';
import {
  type WorkspaceChannel,
  type WorkspaceGroup,
  isGroupAdminShip,
  parseGroupSections,
  readWorkspaceNest,
  resolveMainChat,
  withWorkspacePin,
} from './workspace-layout.js';

export const MAIN_CHAT_DELETE_REJECTED_MESSAGE =
  "rejected: that channel is its workspace's main chat, which the app opens on. An admin has to make another chat the main chat in the app before it can be deleted.";

export const MAIN_CHAT_DELETE_UNVERIFIED_MESSAGE =
  "rejected: could not read the acting ship's groups to verify whether that channel is its workspace's main chat; try again once the ship is reachable.";

export type MainChatCheckResult = 'main_chat' | 'not_main_chat' | 'unverified';

export interface WorkspaceShipApi {
  botShip: string;
  /** Scry `/groups/v3/groups.json` (throws UrbitHttpError 404 on older Groups desks). */
  scryGroupsV3: (opts?: { timeoutMs?: number }) => Promise<unknown>;
  /** Poke `%groups` with `%group-action-5` `%blob`. */
  pokeGroupBlob: (flag: string, blob: string | null) => Promise<unknown>;
  /** Optional local cache notification after a successful blob write. */
  onBlobUpdated?: (flag: string, blob: string | null) => void;
}

type UnresolvedBlobWrite = {
  baseBlob: string | null;
  expectedBlob: string | null;
  at: number;
};

const DEFAULT_CONFIRM_TIMEOUT_MS = 5_000;
const DEFAULT_CONFIRM_POLL_INTERVAL_MS = 200;
const DEFAULT_UNRESOLVED_TTL_MS = 30_000;

const shipApiSlot = sharedSlot<WorkspaceShipApi>('workspace.shipApi');
const pinQueueSlot = sharedSlot<Promise<void>>('workspace.pinQueue');
const unresolvedPinWrites = sharedMap<string, UnresolvedBlobWrite>(
  'workspace.unresolvedPinWrites'
);

async function waitForBlobConfirmation(
  shipApi: WorkspaceShipApi,
  flag: string,
  expectedBlob: string | null,
  opts: {
    timeoutMs: number;
    pollIntervalMs: number;
    now: () => number;
    sleep: (ms: number) => Promise<void>;
  }
): Promise<boolean> {
  const deadline = opts.now() + opts.timeoutMs;
  while (true) {
    const remainingBefore = deadline - opts.now();
    if (remainingBefore <= 0) return false;
    try {
      const raw = await shipApi.scryGroupsV3({ timeoutMs: remainingBefore });
      if (opts.now() > deadline) return false;
      const entry = parseV3Groups(raw, shipApi.botShip).find(
        (g) => g.flag === flag
      );
      if (entry && (entry.group.blob ?? null) === expectedBlob) {
        return true;
      }
    } catch {
      // Retry until deadline on transient scry error.
    }
    const remainingAfter = deadline - opts.now();
    if (remainingAfter <= 0) return false;
    await opts.sleep(Math.min(opts.pollIntervalMs, remainingAfter));
  }
}

function serializePinMutation<T>(fn: () => Promise<T>): Promise<T> {
  const previous = pinQueueSlot.get() ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(fn);
  pinQueueSlot.set(
    next.then(
      () => undefined,
      () => undefined
    )
  );
  return next;
}

export function publishWorkspaceShipApi(api: WorkspaceShipApi): void {
  shipApiSlot.set(api);
}

/** Reference-checked so a replacement monitor's API is never clobbered. */
export function unpublishWorkspaceShipApi(api: WorkspaceShipApi): void {
  if (shipApiSlot.get() === api) {
    shipApiSlot.set(null);
  }
}

export function getWorkspaceShipApi(): WorkspaceShipApi | undefined {
  return shipApiSlot.get() ?? undefined;
}

export const pinChannelToolMetadata = {
  name: 'tlon_pin_channel',
  label: 'Tlon Pin Channel',
  description:
    "Pin a channel to its workspace's main chat (shown for everyone who can open it, at most 8 pins). Group host or admin only; never the main chat itself.",
  promptSnippet:
    "`tlon_pin_channel`: pin a channel to its workspace's main chat",
  promptGuidelines: [],
};

export const unpinChannelToolMetadata = {
  name: 'tlon_unpin_channel',
  label: 'Tlon Unpin Channel',
  description:
    "Unpin a channel from its workspace's main chat. Group host or admin only.",
  promptSnippet:
    "`tlon_unpin_channel`: unpin a channel from its workspace's main chat",
  promptGuidelines: [],
};

export const workspacePinToolParameters = {
  type: 'object',
  properties: {
    channel: {
      type: 'string',
      description:
        'Channel ID (nest), e.g. "chat/~host/name", "heap/~host/photos", "notes/~host/log", or "buckets/~host/files".',
    },
  },
  required: ['channel'],
  additionalProperties: false,
} as const;

type ParsedV3Group = {
  flag: string;
  group: WorkspaceGroup;
  botRoles: string[];
  adminRoles: string[];
};

function parseV3Groups(raw: unknown, botShip: string): ParsedV3Group[] {
  if (!isRecord(raw)) return [];
  const out: ParsedV3Group[] = [];
  for (const [flag, entry] of Object.entries(raw)) {
    if (!isRecord(entry)) continue;
    const rawChannels = isRecord(entry.channels) ? entry.channels : {};
    const channels: WorkspaceChannel[] = Object.entries(rawChannels).map(
      ([nest, ch]) => ({
        nest,
        ...(extractMetaTitle(ch) ? { title: extractMetaTitle(ch) } : {}),
        readers: stringList(isRecord(ch) ? ch.readers : []),
        ...(isRecord(ch) && typeof ch.added === 'number'
          ? { added: ch.added }
          : {}),
      })
    );
    const seats = isRecord(entry.seats) ? entry.seats : {};
    const seat = seats[botShip];
    const botRoles = isRecord(seat) ? stringList(seat.roles) : [];
    const adminRoles = stringList(entry.admins);
    const blob =
      typeof entry.blob === 'string'
        ? entry.blob
        : entry.blob === null
          ? null
          : undefined;
    out.push({
      flag,
      group: {
        ...(extractMetaTitle(entry) ? { title: extractMetaTitle(entry) } : {}),
        ...(blob !== undefined ? { blob } : {}),
        ...parseGroupSections(entry),
        channels,
      },
      botRoles,
      adminRoles,
    });
  }
  return out;
}

function isUnsupportedGroupsError(error: unknown): boolean {
  return error instanceof UrbitHttpError && error.status === 404;
}

function textResult(text: string, error = false) {
  return {
    content: [{ type: 'text' as const, text }],
    details: error ? { status: 'error', error: text } : undefined,
  };
}

/**
 * Scry `/groups/v3/groups.json` on the owner's ship using the provisioned
 * `$TLON_SKILL_DIR/ships/<owner>.json` credentials. Returns `undefined` when no
 * owner config is provisioned (caller may fall back to the bot's ship).
 */
export async function scryOwnerShipGroupsV3(
  ownerShip: string,
  opts: {
    env?: NodeJS.ProcessEnv;
    ssrfPolicy?: SsrFPolicy;
  } = {}
): Promise<unknown> {
  const located = locateOwnerShipConfig(ownerShip, { env: opts.env });
  if (located.kind !== 'found') return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(located.configPath, 'utf8'));
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const baseUrl = typeof parsed.url === 'string' ? parsed.url.trim() : '';
  if (!baseUrl) return undefined;
  let cookie = typeof parsed.cookie === 'string' ? parsed.cookie.trim() : '';
  if (!cookie) {
    const code = typeof parsed.code === 'string' ? parsed.code.trim() : '';
    if (!code) return undefined;
    cookie = await authenticate(baseUrl, code, { ssrfPolicy: opts.ssrfPolicy });
  }
  return scryUrbitPath(
    { baseUrl, cookie, ssrfPolicy: opts.ssrfPolicy },
    {
      path: '/groups/v3/groups.json',
      auditContext: 'tlon-owner-main-chat-check',
    }
  );
}

/**
 * Check whether `nest` is the resolved main chat of any group on the acting
 * ship. Fails open (`'not_main_chat'`) only when the Groups desk predates blobs
 * (404 on `/v3/groups`); fails closed (`'unverified'`) whenever the live read
 * fails, except when cached group context already knows `nest` is a main chat.
 */
export async function isWorkspaceMainChatLive(
  nest: string,
  deps?: {
    actAs?: 'owner' | 'bot';
    actingShip?: string;
    scryOwnerGroupsV3?: (ownerShip: string) => Promise<unknown>;
    getShipApi?: () => WorkspaceShipApi | undefined;
    fallback?: (nest: string) => boolean;
  }
): Promise<MainChatCheckResult> {
  const validNest = readWorkspaceNest(nest);
  if (!validNest) return 'not_main_chat';

  if (deps?.actAs === 'owner' && deps.actingShip && deps.scryOwnerGroupsV3) {
    try {
      const ownerGroups = await deps.scryOwnerGroupsV3(deps.actingShip);
      if (ownerGroups === undefined) {
        return 'unverified';
      }
      const groups = parseV3Groups(ownerGroups, deps.actingShip);
      for (const { group } of groups) {
        if (!group.channels.some((ch) => ch.nest === validNest)) continue;
        if (resolveMainChat(group) === validNest) return 'main_chat';
      }
      return 'not_main_chat';
    } catch (error) {
      if (isUnsupportedGroupsError(error)) {
        return 'not_main_chat';
      }
      return 'unverified';
    }
  }

  const fallbackResult = (): MainChatCheckResult =>
    deps?.fallback?.(validNest) ? 'main_chat' : 'unverified';

  const shipApi = (deps?.getShipApi ?? getWorkspaceShipApi)();
  if (!shipApi) {
    return fallbackResult();
  }
  let raw: unknown;
  try {
    raw = await shipApi.scryGroupsV3();
  } catch (error) {
    if (isUnsupportedGroupsError(error)) {
      return 'not_main_chat';
    }
    return fallbackResult();
  }
  const groups = parseV3Groups(raw, shipApi.botShip);
  for (const { group } of groups) {
    if (!group.channels.some((ch) => ch.nest === validNest)) continue;
    if (resolveMainChat(group) === validNest) return 'main_chat';
  }
  return 'not_main_chat';
}

export function createWorkspacePinToolExecutor(
  pinning: boolean,
  deps?: {
    getShipApi?: () => WorkspaceShipApi | undefined;
    now?: () => number;
    sleep?: (ms: number) => Promise<void>;
    confirmTimeoutMs?: number;
    confirmPollIntervalMs?: number;
    unresolvedTtlMs?: number;
  }
) {
  const now = deps?.now ?? Date.now;
  const sleep =
    deps?.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const confirmTimeoutMs = deps?.confirmTimeoutMs ?? DEFAULT_CONFIRM_TIMEOUT_MS;
  const confirmPollIntervalMs =
    deps?.confirmPollIntervalMs ?? DEFAULT_CONFIRM_POLL_INTERVAL_MS;
  const unresolvedTtlMs = deps?.unresolvedTtlMs ?? DEFAULT_UNRESOLVED_TTL_MS;
  return async function execute(_id: string, params: unknown) {
    const channelRaw = isRecord(params) ? params.channel : undefined;
    const nest = readWorkspaceNest(channelRaw);
    if (!nest) {
      return textResult(
        'error: channel must be a channel ID like chat/~ship/name; use channels groups for it',
        true
      );
    }

    const shipApi = (deps?.getShipApi ?? getWorkspaceShipApi)();
    if (!shipApi) {
      return textResult(
        'error: the Tlon connection is not ready yet; try again shortly',
        true
      );
    }

    return serializePinMutation(async () => {
      let rawGroups: unknown;
      try {
        rawGroups = await shipApi.scryGroupsV3();
      } catch (error) {
        if (isUnsupportedGroupsError(error)) {
          return textResult(
            "error: this ship's Groups predates workspace settings, so its pins can only change in the app",
            true
          );
        }
        return textResult(
          `error: could not read groups from ship: ${error instanceof Error ? error.message : String(error)}`,
          true
        );
      }

      const matches = parseV3Groups(rawGroups, shipApi.botShip).filter(
        (entry) => entry.group.channels.some((ch) => ch.nest === nest)
      );
      if (matches.length !== 1) {
        return textResult(
          'error: that channel is not in exactly one of your groups; use channels groups for its exact ID',
          true
        );
      }

      const { flag, group, botRoles, adminRoles } = matches[0]!;
      if (
        !isGroupAdminShip({
          botShip: shipApi.botShip,
          flag,
          botRoles,
          adminRoles,
        })
      ) {
        return textResult(
          `error: only an admin of ${flag} can change its pins`,
          true
        );
      }

      if (pinning && resolveMainChat(group) === nest) {
        return textResult(
          'error: that is the main chat; pins are the other channels shown on it',
          true
        );
      }

      const unresolved = unresolvedPinWrites.get(flag);
      if (unresolved) {
        const currentBlob = group.blob ?? null;
        if (
          currentBlob === unresolved.expectedBlob ||
          currentBlob !== unresolved.baseBlob ||
          now() - unresolved.at >= unresolvedTtlMs
        ) {
          unresolvedPinWrites.delete(flag);
        } else {
          return textResult(
            'error: an earlier pin change for this workspace is still waiting for host confirmation; wait a moment and try again',
            true
          );
        }
      }

      const liveNests = new Set(group.channels.map((ch) => ch.nest));
      const next = withWorkspacePin(group.blob, nest, pinning, liveNests);
      switch (next.kind) {
        case 'same':
          return textResult(
            pinning ? 'ok: already pinned' : 'ok: was not pinned'
          );
        case 'full':
          return textResult(
            'error: the main chat already has 8 pins; unpin one first',
            true
          );
        case 'foreign':
          return textResult(
            "error: this workspace's settings are in a form this tool does not write; change its pins in the app",
            true
          );
        case 'ok': {
          try {
            await shipApi.pokeGroupBlob(flag, next.blob);
          } catch (error) {
            return textResult(
              `error: failed to update pins for ${flag}: ${error instanceof Error ? error.message : String(error)}`,
              true
            );
          }
          const confirmed = await waitForBlobConfirmation(
            shipApi,
            flag,
            next.blob,
            {
              timeoutMs: confirmTimeoutMs,
              pollIntervalMs: confirmPollIntervalMs,
              now,
              sleep,
            }
          );
          if (!confirmed) {
            unresolvedPinWrites.set(flag, {
              baseBlob: group.blob ?? null,
              expectedBlob: next.blob,
              at: now(),
            });
            return textResult(
              pinning
                ? 'error: pin request was sent, but the update was not confirmed on the ship in time; check the workspace and retry if needed'
                : 'error: unpin request was sent, but the update was not confirmed on the ship in time; check the workspace and retry if needed',
              true
            );
          }
          shipApi.onBlobUpdated?.(flag, next.blob);
          return textResult(
            pinning
              ? 'accepted: pinned to the main chat; it shows for everyone who can open it'
              : 'accepted: unpinned from the main chat'
          );
        }
      }
    });
  };
}

export const _testing = {
  clearShipApiSlot: () => {
    shipApiSlot.set(null);
    pinQueueSlot.set(null);
    unresolvedPinWrites.clear();
  },
};
