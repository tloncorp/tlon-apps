import * as api from '@tloncorp/api';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';

import { createStewardMirror } from '../automations/stewardMirror';

export const botCommandListsQueryKey = ['botCommandLists'] as const;

const commandLists = createStewardMirror<api.StewardCommand[]>({
  name: 'bot command lists',
  queryKey: botCommandListsQueryKey,
  subscribe: (onUpdate, onRejected, onQuit) =>
    api.subscribeToStewardCommands(
      (update, id) =>
        onUpdate(
          update.type === 'set'
            ? { type: 'set', ship: update.ship, entry: update.commands }
            : update,
          id
        ),
      onRejected,
      onQuit
    ),
  read: () => api.getStewardCommandLists(),
  isSupported: () => api.getDeskSupportsBotCommandsState(),
});

/**
 * The command list a Harness bot published, as the user's own ship mirrors
 * it, while a DM with a bot the user owns is open. Undefined elsewhere, and
 * until a read has succeeded, which leaves the popup on the static list; after
 * that, a failed read keeps the list last read. Nothing is sent until sync
 * start has set the capability flag to true.
 */
export function useBotCommandList(
  channel: db.Channel | null | undefined
): api.StewardCommand[] | undefined {
  const supported = store.useDeskSupportsBotCommands() === true;
  const bot = store.useOwnedHarnessBotDm(channel);
  const enabled = supported && bot !== null;
  const lists = commandLists.useEntries(enabled);
  return enabled && bot && lists ? lists[api.preSig(bot)] : undefined;
}
