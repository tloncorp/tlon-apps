/**
 * One slash command a bot publishes: `name` has no leading slash, and `hint`
 * is left out when the command takes no input.
 */
export interface StewardCommand {
  name: string;
  description: string;
  hint?: string;
  ownerOnly: boolean;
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
