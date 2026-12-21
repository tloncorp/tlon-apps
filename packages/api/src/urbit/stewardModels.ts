/**
 * A model as a bot's harness names it: its provider name and the model id
 * within that provider.
 */
export interface StewardModelChoice {
  provider: string;
  model: string;
}

/**
 * A bot's default model and the models pinned to its conversations, keyed by
 * the conversation's address as the bot writes it (`dm/~ship`, a channel nest,
 * with a thread's suffix after it). When `partial` is false, a conversation
 * missing from `pinned` has no model of its own; when true, the bot left some
 * out and a missing one is unknown.
 */
export interface StewardModels {
  default: StewardModelChoice;
  pinned: Record<string, StewardModelChoice>;
  partial: boolean;
}

/**
 * Every entry the ship holds, keyed by `~ship`. An absent key means the ship
 * has never synced one.
 */
export type StewardModelsEntries = Record<string, StewardModels>;

export type StewardModelsUpdate =
  | { set: { ship: string; models: StewardModels } }
  | { gone: { ship: string } };

export type StewardModelEdit =
  | { set: { address: string; choice: StewardModelChoice } }
  | { clear: { address: string } };

/**
 * A client's change to one conversation's model on `bot`. `requestId` is a
 * `0v…` id the client mints, naming the request path it watches first.
 */
export type StewardModelsAction = {
  edit: { requestId: string; bot: string; action: StewardModelEdit };
};

export type StewardModelsError =
  | 'invalid'
  | 'refused'
  | 'harness-offline'
  | 'unsupported'
  | 'expired';

/**
 * The bot's answer to one change. An `ok` message is a warning, empty for
 * none.
 */
export interface StewardModelsResponse {
  requestId: string;
  body:
    | { type: 'ok'; message: string }
    | { type: 'error'; errorType: StewardModelsError; message: string };
}
