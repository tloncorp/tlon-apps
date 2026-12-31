import { PokeAckTimeoutError } from '../http-api';
import type * as ub from '../urbit';
import { encodeString } from '../urbit/utils';
import { mintRequestId } from './bucketsApi';
import {
  pokeRequest,
  scryRequest,
  steward,
  subscribeOnceRequest,
  subscribeRequest,
} from './requests';
import {
  type ReplacementLanding,
  getClientGeneration,
  onClientSessionChange,
  unsubscribe,
} from './urbit';

export type StewardModelChoice = ub.StewardModelChoice;
export type StewardModels = ub.StewardModels;
export type StewardModelsEntries = ub.StewardModelsEntries;
export type StewardModelsError = ub.StewardModelsError;

export type StewardModelsUpdate =
  | { type: 'set'; ship: string; models: StewardModels }
  | { type: 'gone'; ship: string }
  | { type: 'unknown' };

/**
 * The default and pinned models of every bot the user's own %steward
 * mirrors, and its own, keyed by `~ship`. Refused with DeskUnsupportedError
 * on a desk that does not serve them.
 */
export async function getStewardModels(): Promise<StewardModelsEntries> {
  return scryRequest(steward.models)<StewardModelsEntries>({});
}

function toModelsUpdate(update: ub.StewardModelsUpdate): StewardModelsUpdate {
  if ('set' in update) {
    return { type: 'set', ship: update.set.ship, models: update.set.models };
  }
  if ('gone' in update) {
    return { type: 'gone', ship: update.gone.ship };
  }
  return { type: 'unknown' };
}

/**
 * Changes to the entries getStewardModels reads. Like the commands feed it
 * sends nothing on subscribe: subscribe, read, and apply what arrived during
 * the read on top. `onRejected` and `onQuit` are as for
 * subscribeToStewardCommands.
 */
export function subscribeToStewardModels(
  onUpdate: (update: StewardModelsUpdate, id?: number) => void,
  onRejected?: (error: unknown) => void,
  onQuit?: (landed?: ReplacementLanding) => void
): Promise<number> {
  return subscribeRequest(steward.modelsFeed)<ub.StewardModelsUpdate>(
    {},
    (update, id) => onUpdate(toModelsUpdate(update), id),
    onRejected,
    { onQuit }
  );
}

export type StewardModelEditResult = ub.StewardModelsResponse['body'];

/**
 * Why a change got no answer from the bot.
 * - `nack`: refused, or never sent; nothing reached the bot.
 * - `timeout`: no answer by the deadline, or no acknowledgement of the poke.
 * - `lost`: the answer's watch ended first, or the poke failed in a way that
 *   leaves its delivery unknown.
 * - `aborted`: the caller canceled, or the session it was made in ended.
 *
 * Every reason but `nack` may leave the change applied.
 */
export type StewardModelEditFailure = 'nack' | 'timeout' | 'lost' | 'aborted';

export class StewardModelEditError extends Error {
  constructor(
    readonly reason: StewardModelEditFailure,
    /** The client has already reported the failure with trackError. */
    readonly reported: boolean,
    options?: { cause?: unknown }
  ) {
    super(`Model change ${reason}`, options);
    this.name = 'StewardModelEditError';
  }
}

// The bot answers `expired` to a command older than 45 seconds.
const EDIT_DEADLINE_MS = 60_000;

/**
 * Sets the model of one of `bot`'s conversations, or with `choice` null
 * returns it to the bot's default, and resolves with the bot's answer. The
 * answer arrives once on a request path, so the poke goes out only after the
 * ship has accepted the watch on it, and is never sent twice. Throws
 * StewardModelEditError when no answer arrives.
 */
export function editStewardModel({
  bot,
  address,
  choice,
  signal,
}: {
  bot: string;
  address: string;
  choice: StewardModelChoice | null;
  signal?: AbortSignal;
}): Promise<StewardModelEditResult> {
  if (signal?.aborted) {
    return Promise.reject(new StewardModelEditError('aborted', false));
  }
  const requestId = mintRequestId();
  const action: ub.StewardModelEdit = choice
    ? { set: { address, choice } }
    : { clear: { address } };
  const cancellation = new AbortController();
  const generation = getClientGeneration();

  return new Promise<StewardModelEditResult>((resolve, reject) => {
    let settled = false;
    let poked = false;
    // Set once the watch has ended on its own, which a reset does to every
    // subscription at once. Its id may then name another subscription, so it
    // is not unsubscribed.
    let watchEnded = false;
    let watching: Promise<number> | undefined;

    const settle = (outcome: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      signal?.removeEventListener('abort', onAbort);
      stopWatchingSession();
      cancellation.abort();
      outcome();
      // unsubscribe goes to whichever client is configured when it is sent,
      // and on a client from another session the id may name one of its
      // subscriptions.
      void watching
        ?.then((id) =>
          unsubscribe(
            id,
            () => !watchEnded && getClientGeneration() === generation
          )
        )
        .catch(() => {});
    };
    const fail = (
      reason: StewardModelEditFailure,
      reported: boolean,
      cause?: unknown
    ) =>
      settle(() =>
        reject(new StewardModelEditError(reason, reported, { cause }))
      );
    const onAbort = () => fail('aborted', false);
    const deadline = setTimeout(() => fail('timeout', false), EDIT_DEADLINE_MS);
    signal?.addEventListener('abort', onAbort, { once: true });
    // The edit does not outlive the session it began in: a logout ends the
    // watch without a quit, and the poke would go to the account that
    // replaced it.
    const stopWatchingSession = onClientSessionChange(() =>
      fail('aborted', false)
    );

    try {
      watching = subscribeRequest(
        steward.modelsRequest
      )<ub.StewardModelsResponse>(
        { bot, requestId },
        (fact) => settle(() => resolve(fact.body)),
        (error) => {
          // The client reports a refused watch. Once the poke is out, the
          // change may have been made with its answer dropped.
          watchEnded = true;
          fail(poked ? 'lost' : 'nack', true, error);
        },
        {
          oneShot: true,
          signal: cancellation.signal,
          onQuit: () => {
            watchEnded = true;
            fail('lost', false);
          },
        }
      );
    } catch (error) {
      // The request guard refuses before anything is sent.
      watching = Promise.reject(error);
    }

    watching.then(
      async () => {
        // A kick, a reset or the end of the session while the watch's request
        // was out has already settled this.
        if (settled) return;
        poked = true;
        try {
          await pokeRequest(steward.modelsAction)(
            { edit: { requestId, bot, action } },
            { signal: cancellation.signal, sendOnce: true }
          );
        } catch (error) {
          if (cancellation.signal.aborted) return;
          // The client reports every failed poke. Eyre passes the ship's
          // refusal on as its rendered error, not as an Error.
          if (error instanceof PokeAckTimeoutError) {
            fail('timeout', true, error);
          } else if (!(error instanceof Error)) {
            fail('nack', true, error);
          } else {
            fail('lost', true, error);
          }
        }
      },
      (error) => {
        if (!cancellation.signal.aborted) fail('nack', false, error);
      }
    );
  });
}

export type BotModelCatalogEntry = ub.StewardCatalogEntry;
export type BotModelCatalogProblem = ub.StewardCatalogProblem;

/** The bot's reason for answering a catalog read with no list. */
export interface BotModelCatalogFailure {
  type: 'error';
  problem: BotModelCatalogProblem;
  message: string;
}

export type BotModelOffer =
  | { type: 'providers'; providers: string[]; zdr: boolean }
  | BotModelCatalogFailure;

export type BotModelListing =
  | {
      type: 'models';
      provider: string;
      models: BotModelCatalogEntry[];
      partial: boolean;
      zdr: boolean;
    }
  | BotModelCatalogFailure;

/**
 * Why a catalog read got no answer at all.
 * - `nack`: the owner's ship refused the watch, or it was never sent.
 * - `timeout`: no answer within the read's deadline.
 * - `lost`: the watch was closed before an answer came.
 * - `aborted`: the caller canceled.
 */
export type BotModelReadFailure = 'nack' | 'timeout' | 'lost' | 'aborted';

export class BotModelReadError extends Error {
  constructor(
    readonly reason: BotModelReadFailure,
    /** The client has already reported the failure. */
    readonly reported: boolean,
    options?: { cause?: unknown }
  ) {
    super(`Model catalog read ${reason}`, options);
    this.name = 'BotModelReadError';
  }
}

// How long a read through the owner's %steward waits for the bot's answer.
export const BOT_READ_TIMEOUT_MS = 30_000;

/**
 * Runs a one-answer read of a bot through the owner's %steward, turning a
 * missing answer into the error `fail` makes for its reason.
 */
export async function readFromBot<T>(
  read: () => Promise<T>,
  signal: AbortSignal | undefined,
  fail: (
    reason: BotModelReadFailure,
    reported: boolean,
    cause?: unknown
  ) => Error
): Promise<T> {
  if (signal?.aborted) throw fail('aborted', false);
  // A desk known not to serve the read refuses it here, unsent.
  const answer = read();
  try {
    return await answer;
  } catch (error) {
    if (signal?.aborted) throw fail('aborted', false, error);
    // subscribeOnce rejects with these two strings. It counts a timeout and
    // reports any other failure itself, but not a quit.
    if (error === 'timeout') throw fail('timeout', true, error);
    if (error === 'quit') throw fail('lost', false, error);
    throw fail('nack', true, error);
  }
}

const catalogFailure = (
  reason: BotModelReadFailure,
  reported: boolean,
  cause?: unknown
) => new BotModelReadError(reason, reported, { cause });

function toFailure(answer: ub.StewardCatalogError): BotModelCatalogFailure {
  return {
    type: 'error',
    problem: answer.error.type,
    message: answer.error.message,
  };
}

/**
 * What the conversation at `address` on `bot` can be switched to, asked of
 * the bot through the owner's own %steward. Resolves with the bot's answer,
 * which may be its reason for giving none; throws BotModelReadError when no
 * answer arrives.
 */
export async function getBotModelProviders({
  bot,
  address,
  signal,
}: {
  bot: string;
  address: string;
  signal?: AbortSignal;
}): Promise<BotModelOffer> {
  const answer = await readFromBot(
    () =>
      subscribeOnceRequest(
        steward.modelsCatalogProviders
      )<ub.StewardCatalogOffer>(
        { bot, requestId: mintRequestId(), address: encodeString(address) },
        BOT_READ_TIMEOUT_MS,
        undefined,
        { signal }
      ),
    signal,
    catalogFailure
  );
  if ('error' in answer) return toFailure(answer);
  return { type: 'providers', ...answer.providers };
}

/**
 * The models `provider` lists for the conversation at `address` on `bot`,
 * asked as getBotModelProviders asks.
 */
export async function getBotModelListing({
  bot,
  provider,
  address,
  signal,
}: {
  bot: string;
  provider: string;
  address: string;
  signal?: AbortSignal;
}): Promise<BotModelListing> {
  const answer = await readFromBot(
    () =>
      subscribeOnceRequest(
        steward.modelsCatalogListing
      )<ub.StewardCatalogListing>(
        {
          bot,
          requestId: mintRequestId(),
          provider: encodeString(provider),
          address: encodeString(address),
        },
        BOT_READ_TIMEOUT_MS,
        undefined,
        { signal }
      ),
    signal,
    catalogFailure
  );
  if ('error' in answer) return toFailure(answer);
  return { type: 'models', ...answer.models };
}
