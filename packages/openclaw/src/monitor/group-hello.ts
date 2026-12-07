/**
 * Post a one-line greeting in a workspace's main chat once the bot finishes
 * joining the group and its main chat.
 *
 * Mirrors `++await-hello`, `++hello-wake`, and `++greet` in
 * `packages/harness/desk/app/harness-tlon.hoon` and `harness-tlon-project.hoon`.
 */
import { UrbitHttpError } from '../urbit/errors.js';
import {
  WORKSPACE_HELLO_TEXT,
  type WorkspaceChannel,
  parseGroupSections,
  resolveMainChat,
} from '../workspace-layout.js';
import { extractMetaTitle, isRecord, stringList } from './group-channels.js';

const DEFAULT_MAX_TRIES = 30;
const DEFAULT_INTERVAL_MS = 10_000;

/**
 * Resolve the main chat nest to greet in `flag`, or `null` while the bot's
 * seat or main chat join is still in progress.
 */
export function resolveGreetMainChat(params: {
  botShip: string;
  flag: string;
  groupsV3: unknown;
}): string | null {
  if (!isRecord(params.groupsV3)) return null;
  const entry = params.groupsV3[params.flag];
  if (!isRecord(entry)) return null;

  const seats = isRecord(entry.seats) ? entry.seats : null;
  const seat = seats ? seats[params.botShip] : null;
  if (!isRecord(seat)) return null;
  if (typeof seat.joined !== 'number' || seat.joined <= 0) return null;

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
  const blob =
    typeof entry.blob === 'string'
      ? entry.blob
      : entry.blob === null
        ? null
        : undefined;
  const main = resolveMainChat({
    ...(blob !== undefined ? { blob } : {}),
    ...parseGroupSections(entry),
    channels,
  });
  if (!main) return null;

  const activeChannels = stringList(entry['active-channels']);
  if (!activeChannels.includes(main)) return null;
  return main;
}

export interface GroupHelloScheduler {
  schedule(flag: string): void;
  stop(): void;
}

export function createGroupHelloScheduler(deps: {
  botShip: string;
  scryGroupsV3: () => Promise<unknown>;
  postHello: (nest: string, text: string) => Promise<unknown>;
  abortSignal?: AbortSignal;
  maxTries?: number;
  intervalMs?: number;
  log?: (msg: string) => void;
  error?: (msg: string) => void;
}): GroupHelloScheduler {
  const maxTries = deps.maxTries ?? DEFAULT_MAX_TRIES;
  const intervalMs = deps.intervalMs ?? DEFAULT_INTERVAL_MS;
  const activeTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let stopped = false;

  const cancelFlag = (flag: string) => {
    const timer = activeTimers.get(flag);
    if (timer !== undefined) {
      clearTimeout(timer);
      activeTimers.delete(flag);
    }
  };

  const poll = (flag: string, attempt: number) => {
    if (stopped || deps.abortSignal?.aborted) {
      cancelFlag(flag);
      return;
    }
    const timer = setTimeout(async () => {
      activeTimers.delete(flag);
      if (stopped || deps.abortSignal?.aborted) return;
      let groupsV3: unknown;
      try {
        groupsV3 = await deps.scryGroupsV3();
      } catch (err) {
        if (err instanceof UrbitHttpError && err.status === 404) {
          return;
        }
        if (attempt + 1 < maxTries) {
          poll(flag, attempt + 1);
        }
        return;
      }

      const main = resolveGreetMainChat({
        botShip: deps.botShip,
        flag,
        groupsV3,
      });
      if (!main) {
        if (attempt + 1 < maxTries) {
          poll(flag, attempt + 1);
        }
        return;
      }

      try {
        await deps.postHello(main, WORKSPACE_HELLO_TEXT);
        deps.log?.(`[tlon] Posted workspace hello in ${main} (${flag})`);
      } catch (err) {
        deps.error?.(
          `[tlon] Failed to post workspace hello in ${main} (${flag}): ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }, intervalMs);
    activeTimers.set(flag, timer);
  };

  return {
    schedule(flag) {
      if (stopped || deps.abortSignal?.aborted) return;
      if (activeTimers.has(flag)) return;
      poll(flag, 0);
    },
    stop() {
      stopped = true;
      for (const timer of activeTimers.values()) {
        clearTimeout(timer);
      }
      activeTimers.clear();
    },
  };
}
