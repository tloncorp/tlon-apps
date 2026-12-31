/**
 * What one declared argument may be: the rest of the message (`line`), one
 * word, a number, a ship, one exact word (`tell`), one of several types in
 * order of preference (`fork`), or one of several subcommands (`cmd`). A bot
 * may send a type this client does not know.
 */
export type StewardCommandArgType =
  | 'line'
  | 'word'
  | 'numb'
  | 'ship'
  | { tell: string }
  | { fork: StewardCommandArgType[] }
  | { cmd: StewardSubcommand[] };

/**
 * One declared argument; `help` says what it is in a few words. A `live`
 * argument also takes values only the bot knows, read from it on demand; a
 * bot that predates live values sends no key.
 */
export interface StewardCommandArg {
  type: StewardCommandArgType;
  help: string;
  optional: boolean;
  live?: boolean;
}

/**
 * A subcommand: its name, what it does, and its own arguments, which run to
 * the end of the message.
 */
export interface StewardSubcommand {
  name: string;
  description: string;
  args: StewardCommandArg[];
}

/**
 * One slash command a bot publishes: `name` has no leading slash, and `hint`
 * is left out when the command takes no input. `args` declares its arguments
 * in order; a bot that predates declarations sends none. A heavier `weight`
 * is listed earlier; a bot that predates weights sends none, which is 0.
 */
export interface StewardCommand {
  name: string;
  description: string;
  hint?: string;
  ownerOnly: boolean;
  args?: StewardCommandArg[];
  weight?: number;
}

/**
 * Every list the ship holds, keyed by `~ship`, each in the bot's order. An
 * absent key means the ship has never synced one; an empty list means the bot
 * has no commands.
 */
export type StewardCommandLists = Record<string, StewardCommand[]>;

export type StewardCommandsUpdate =
  | { set: { ship: string; commands: StewardCommand[] } }
  | { gone: { ship: string } };

/**
 * One value a bot offers for a live argument, typed as the argument it
 * fills: a `numb` is a number, a `ship` has its sig. A bot may send a type
 * this client does not know. `help` is left out when empty.
 */
export interface StewardCompletionValue {
  type: 'word' | 'numb' | 'ship' | 'line';
  value: string | number;
  help?: string;
}

/**
 * The bot's values for one live argument, or why there are none:
 * `unavailable` when the bot did not answer, `invalid` when its answer was
 * too large to pass on.
 */
export type StewardCommandsAnswer =
  | { values: StewardCompletionValue[] }
  | { error: 'unavailable' | 'invalid' };
