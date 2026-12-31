import type * as ub from '../urbit';
import { encodeString } from '../urbit/utils';
import {
  scryRequest,
  steward,
  subscribeOnceRequest,
  subscribeRequest,
} from './requests';
import {
  BOT_READ_TIMEOUT_MS,
  type BotModelReadFailure,
  readFromBot,
} from './stewardModelsApi';
import type { ReplacementLanding } from './urbit';

export type StewardCommand = ub.StewardCommand;
export type StewardCommandArg = ub.StewardCommandArg;
export type StewardCommandArgType = ub.StewardCommandArgType;
export type StewardSubcommand = ub.StewardSubcommand;
export type StewardCommandLists = ub.StewardCommandLists;
export type StewardCompletionValue = ub.StewardCompletionValue;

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

/**
 * Why a live argument's values could not be read: the reasons a catalog read
 * gets no answer, or the bot's own `unavailable` or `invalid` answer.
 */
export type BotCommandValuesFailure =
  | BotModelReadFailure
  | 'unavailable'
  | 'invalid';

export class BotCommandValuesError extends Error {
  constructor(
    readonly reason: BotCommandValuesFailure,
    /** The client has already reported the failure. */
    readonly reported: boolean,
    options?: { cause?: unknown }
  ) {
    super(`Command values read ${reason}`, options);
    this.name = 'BotCommandValuesError';
  }
}

const valuesFailure = (
  reason: BotModelReadFailure,
  reported: boolean,
  cause?: unknown
) => new BotCommandValuesError(reason, reported, { cause });

const VALUE_TYPES: ReadonlySet<string> = new Set<
  StewardCompletionValue['type']
>(['word', 'numb', 'ship', 'line']);

/**
 * The values `bot` offers for one live argument of its commands, asked of
 * the bot through the owner's own %steward for the conversation at
 * `address`. `names` are the command and any subcommands down to the
 * argument list, and `index` the argument's 1-based place in it. A value of
 * a type this client does not know is left out. Throws
 * BotCommandValuesError when the bot gives no values, and
 * DeskUnsupportedError on a desk that does not serve the read.
 */
export async function getBotCommandValues({
  bot,
  address,
  names,
  index,
  signal,
}: {
  bot: string;
  address: string;
  names: readonly string[];
  index: number;
  signal?: AbortSignal;
}): Promise<StewardCompletionValue[]> {
  const answer = await readFromBot(
    () =>
      subscribeOnceRequest(
        steward.commandsCompletions
      )<ub.StewardCommandsAnswer>(
        {
          bot,
          address: encodeString(address),
          names: names.join('/'),
          index,
        },
        BOT_READ_TIMEOUT_MS,
        undefined,
        { signal }
      ),
    signal,
    valuesFailure
  );
  if ('error' in answer) {
    throw new BotCommandValuesError(answer.error, false);
  }
  return answer.values.filter((value) => VALUE_TYPES.has(value.type));
}
