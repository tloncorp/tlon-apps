import type * as ub from '../urbit';
import { scryRequest, steward, subscribeRequest } from './requests';
import type { ReplacementLanding } from './urbit';

export type StewardCommand = ub.StewardCommand;
export type StewardCommandArg = ub.StewardCommandArg;
export type StewardCommandArgType = ub.StewardCommandArgType;
export type StewardSubcommand = ub.StewardSubcommand;
export type StewardCommandLists = ub.StewardCommandLists;

export type StewardCommandsUpdate =
  | { type: 'set'; ship: string; commands: StewardCommand[] }
  | { type: 'gone'; ship: string }
  | { type: 'unknown' };

/**
 * Every slash command list the user's own %steward holds: its own and each
 * trusted bot's, keyed by `~ship`. Refused with DeskUnsupportedError on a
 * desk older than 12.7.0.
 */
export async function getStewardCommandLists(): Promise<StewardCommandLists> {
  return scryRequest(steward.commands)<StewardCommandLists>({});
}

function toCommandsUpdate(
  update: ub.StewardCommandsUpdate
): StewardCommandsUpdate {
  if ('set' in update) {
    return {
      type: 'set',
      ship: update.set.ship,
      commands: update.set.commands,
    };
  }
  if ('gone' in update) {
    return { type: 'gone', ship: update.gone.ship };
  }
  return { type: 'unknown' };
}

/**
 * Changes to the lists getStewardCommandLists reads. The feed sends nothing
 * on subscribe, so a caller subscribes first, reads, and applies what arrived
 * during the read on top. Resolves with the subscription id once the channel
 * has the watch; a fact's id follows a channel reset, which replays the watch
 * under a new one. `onRejected` hears a watch the ship turns down after this
 * has resolved, and `onQuit` a watch that ended and was opened again, after
 * which changes made in between are not sent. It is handed the new watch's
 * ReplacementLanding.
 */
export function subscribeToStewardCommands(
  onUpdate: (update: StewardCommandsUpdate, id?: number) => void,
  onRejected?: (error: unknown) => void,
  onQuit?: (landed?: ReplacementLanding) => void
): Promise<number> {
  return subscribeRequest(steward.commandsFeed)<ub.StewardCommandsUpdate>(
    {},
    (update, id) => onUpdate(toCommandsUpdate(update), id),
    onRejected,
    { onQuit }
  );
}
