import { da, parse, render } from '@urbit/aura';

import {
  ChannelPutError,
  PokeAckTimeoutError,
  SSEBadResponseError,
  SSETimeoutError,
} from '../http-api';
import { createDevLogger } from '../lib/logger';
import * as ub from '../urbit';
import {
  pokeRequest,
  scryRequest,
  steward,
  subscribeRequest,
} from './requests';
import {
  getPresenceLensCapability,
  rememberPresenceLensCapability,
} from './presenceLensCapability';
import { BadResponseError, TimeoutError, getClientGeneration } from './urbit';

const logger = createDevLogger('lensApi', false);

// Client-facing run records use unix timestamps and camelCase ids; the wire
// shape (ub.LensRunEntry) keeps the agent's @da string and short field names.
export interface LensRun {
  botShip: string;
  lensId: string;
  complete: boolean;
  receivedAt: number;
  payload: unknown;
}

export const toLensRun = (entry: ub.LensRunEntry): LensRun => {
  return {
    botShip: entry.bot,
    lensId: entry.id,
    complete: entry.complete,
    receivedAt: parseReceived(entry.received),
    // %steward relays the run record as structured JSON, not a cord — pass
    // it through unchanged.
    payload: entry.payload,
  };
};

export const getRecentLensRuns = async (count?: number): Promise<LensRun[]> => {
  const response =
    count && count > 0
      ? await scryRequest(steward.lensRecentN)<ub.LensRecentScry>({ count })
      : await scryRequest(steward.lensRecent)<ub.LensRecentScry>({});

  return response.recent.map(toLensRun);
};

// Paginate run history backwards: pass the oldest receivedAt (@da string)
// from the last page to fetch everything at or after that cutoff.
export const getLensRunsSince = async (cutoff: string): Promise<LensRun[]> => {
  const response = await scryRequest(steward.lensSince)<ub.LensRecentScry>({
    time: cutoff,
  });

  return response.recent.map(toLensRun);
};

/**
 * One page of a scheduled task's runs on the owner ship, newest first: the
 * newest `count`, or with `before` (the `cursor` of the previous page) the
 * newest `count` older than it. `total` is how many runs of the task the
 * ship holds. `cursor` is the oldest run's `received` exactly as the ship
 * wrote it: cut to the millisecond, as `receivedAt` is, it could skip a run
 * received within the same millisecond.
 */
export const getLensCronRuns = async ({
  botShip,
  jobId,
  count,
  before,
}: {
  botShip: string;
  jobId: string;
  count: number;
  before?: string;
}): Promise<{ total: number; runs: LensRun[]; cursor?: string }> => {
  const params = { bot: botShip, job: jobId, count };
  const response = before
    ? await scryRequest(steward.lensCronPageBefore)<ub.LensCronPageScry>({
        ...params,
        before,
      })
    : await scryRequest(steward.lensCronPage)<ub.LensCronPageScry>(params);
  const { entries } = response.page;

  return {
    total: response.page.total,
    runs: entries.map(toLensRun),
    cursor: entries.at(-1)?.received,
  };
};

export const getLensRun = async (
  botShip: string,
  lensId: string
): Promise<LensRun | null> => {
  try {
    const response = await scryRequest(steward.lensRun)<{
      entry: ub.LensRunEntry;
    }>({ bot: botShip, lens: lensId });

    return toLensRun(response.entry);
  } catch (error) {
    if (error instanceof BadResponseError && error.status === 404) {
      return null;
    }

    throw error;
  }
};

/**
 * Ask the bot to re-run a failed lens run. Pokes our own %steward agent,
 * which relays the request to the bot ship; the bot's gateway re-dispatches
 * and the retry shows up as a new run.
 */
export const retryLensRun = ({
  botShip,
  lensId,
}: {
  botShip: string;
  lensId: string;
}) => pokeRequest(steward.lensAction)({ retry: { bot: botShip, id: lensId } });

export const subscribeToLensUpdates = async (
  handler: (runs: LensRun[]) => void
) => {
  const generation = getClientGeneration();
  // Older ships don't have the %steward agent; probe with a scry so a missing
  // agent skips the subscription instead of wedging sync.
  try {
    await scryRequest(steward.lensRecent)<ub.LensRecentScry>({});
  } catch (error) {
    if (error instanceof BadResponseError && error.status === 404) {
      logger.trackEvent('%steward agent missing');
      logger.warn('lens agent unavailable, skipping lens subscription');
      return null;
    }

    throw error;
  }

  if (generation !== getClientGeneration()) return null;
  return subscribeRequest(steward.lensFeed)<ub.LensUpdate>({}, (event) => {
    if (generation !== getClientGeneration()) return;
    // /v1/lens carries %entry (a stored run, for us) and %retry-requested
    // (for the bot's own gateway); only the former concerns the client.
    if ('entry' in event) {
      handler([toLensRun(event.entry)]);
    }
  });
};

function parseReceived(received: string): number {
  try {
    return Number(da.toUnix(parse('da', received)));
  } catch {
    logger.log('failed to parse lens received time', received);
    return 0;
  }
}

export type ClientPresenceReceipt = Omit<
  ub.ClientPresenceLensEvent,
  'at' | 'runs' | 'source'
> & { at: number };

export async function mayRecordPresence(bot: string): Promise<boolean> {
  const generation = getClientGeneration();
  let supported = getPresenceLensCapability();
  if (supported === null) {
    try {
      supported = await scryRequest(steward.presenceLensCapability)<boolean>(
        {}
      );
    } catch (error) {
      if (!(error instanceof BadResponseError && error.status === 404))
        throw error;
      supported = false;
    }
    rememberPresenceLensCapability(generation, supported);
  }
  if (!supported || generation !== getClientGeneration()) return false;
  return scryRequest(steward.presenceLensTrusted)<boolean>({ bot });
}

// Gall nacks are strings. Only replay an immutable receipt for a known
// transport failure; unknown errors may be local validation or a refusal.
export function isTransientPresenceReceiptError(error: unknown): boolean {
  if (
    error instanceof ChannelPutError ||
    error instanceof SSEBadResponseError ||
    error instanceof BadResponseError
  ) {
    return error.status >= 500 && error.status < 600;
  }
  if (
    error instanceof PokeAckTimeoutError ||
    error instanceof SSETimeoutError ||
    error instanceof TimeoutError
  ) {
    return true;
  }
  // Fetch reports network outages using platform-specific errors with no
  // HTTP response. TypeErrors can also indicate invalid requests.
  return (
    error instanceof TypeError &&
    /^(?:failed to fetch|fetch failed|load failed|network request failed|network unavailable|networkerror when attempting to fetch resource\.?)$/i.test(
      error.message
    )
  );
}

export function recordPresenceReceipt(event: ClientPresenceReceipt) {
  return pokeRequest(steward.presenceLensEvent)({
    ...event,
    at: render('da', da.fromUnix(event.at)),
    runs: [],
    source: 'client',
  });
}
