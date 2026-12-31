import {
  type UseQueryResult,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { providerLabel } from '../settings/bot/constants';
import {
  type BotModelCatalog,
  type BotModelProvider,
  type CatalogFailure,
  LINES,
  partialListingLine,
} from './botModelSheetSections';

const logger = createDevLogger('botModelCatalog', false);

const botModelCatalogQueryKeys = {
  offer: (bot: string, address: string) =>
    ['botModelCatalog', bot, address, 'providers'] as const,
  listing: (bot: string, address: string, provider: string, zdr: boolean) =>
    ['botModelCatalog', bot, address, 'models', provider, zdr] as const,
};

// A list read once is kept for the session and shown at once when the sheet
// opens again, then read again behind it on every open, since the bot's
// settings can change it at any time. The sheet is mounted only while open,
// so a mount is an open, and nothing else starts a read: not focus, not
// reconnect, and a failed read waits for Retry, as each one already waited
// out the bot's deadline. Reads are never paused offline, so none can start
// after the sheet is dismissed; offline, a read fails on its own.
export const READ_OPTIONS = {
  staleTime: Infinity,
  refetchOnMount: 'always',
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  networkMode: 'always',
  gcTime: Infinity,
  retry: false,
} as const;

/**
 * Reports a read that failed in a way the client has not reported: anything
 * but an error of the read's own class that is already reported or aborted.
 */
export async function reportReadFailure<T>(
  read: Promise<T>,
  known: new (...args: never[]) => { reason: string; reported: boolean },
  log: Pick<ReturnType<typeof createDevLogger>, 'trackError'>,
  message: string
): Promise<T> {
  try {
    return await read;
  } catch (error) {
    const isKnown = error instanceof known;
    if (!isKnown || (!error.reported && error.reason !== 'aborted')) {
      log.trackError(message, {
        reason: isKnown ? error.reason : undefined,
        errorMessage: isKnown ? undefined : String(error),
      });
    }
    throw error;
  }
}

const reportFailure = <T>(read: Promise<T>) =>
  reportReadFailure(
    read,
    api.BotModelReadError,
    logger,
    'Bot model catalog read failed'
  );

/** The bot's reason for answering with no list, as the sheet says it. */
function answerLine(answer: api.BotModelCatalogFailure): string {
  switch (answer.problem) {
    case 'unavailable':
      return LINES.unavailable;
    case 'refused':
      return answer.message || LINES.failed;
    case 'invalid':
      return LINES.failed;
  }
}

/**
 * Why the latest settled read brought no list, if it did not. A read that
 * failed outright keeps any earlier data beside its error, so the error is
 * asked first. Nothing is said while a read is out.
 */
function latestFailure(
  query: UseQueryResult<{ type: string } | api.BotModelCatalogFailure>,
  onRetry: () => void
): CatalogFailure | null {
  if (query.isFetching) return null;
  if (query.isError) return { message: LINES.failed, onRetry };
  const data = query.data;
  return data?.type === 'error'
    ? { message: answerLine(data as api.BotModelCatalogFailure), onRetry }
    : null;
}

const toPickerModel = (
  entry: api.BotModelCatalogEntry
): api.TlawnProviderModel => ({
  id: entry.id,
  name: entry.name,
  ...(entry.price ? { pricing: entry.price } : {}),
});

/**
 * What `bot` can switch the conversation at `address` to, read from the bot
 * while `enabled`: the providers it offers, then each one's models. A
 * listing must agree with the offer on zero data retention; one that does
 * not is read once more, with the offer, and is shown as failed if it still
 * does not, never as eligible. A list kept from an earlier read stays shown
 * when a later read fails, with that failure beside it. `models` are the
 * listed models by provider, for naming them elsewhere.
 */
export function useBotModelCatalog({
  bot,
  address,
  enabled,
}: {
  bot: string;
  address: string;
  enabled: boolean;
}): {
  catalog: BotModelCatalog;
  models: Record<string, api.TlawnProviderModel[]>;
} {
  const queryClient = useQueryClient();
  const offerQuery = useQuery({
    queryKey: botModelCatalogQueryKeys.offer(bot, address),
    queryFn: ({ signal }) =>
      reportFailure(api.getBotModelProviders({ bot, address, signal })),
    enabled,
    ...READ_OPTIONS,
  });
  const offer =
    offerQuery.data?.type === 'providers' ? offerQuery.data : undefined;
  const offered = useMemo(() => offer?.providers ?? [], [offer]);
  const listingQueries = useQueries({
    queries: offered.map((provider) => ({
      queryKey: botModelCatalogQueryKeys.listing(
        bot,
        address,
        provider,
        offer?.zdr ?? false
      ),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        reportFailure(
          api.getBotModelListing({ bot, provider, address, signal })
        ),
      enabled,
      ...READ_OPTIONS,
    })),
  });

  // The providers whose listing disagrees with the offer on zero data
  // retention. Each gets one more read of both while the sheet is open;
  // after that it shows as failed, and Retry allows one more.
  const disagreeingKey = offered
    .filter((provider, index) => {
      const data = listingQueries[index]?.data;
      return data?.type === 'models' && offer && data.zdr !== offer.zdr;
    })
    .join(' ');
  const [rereads, setRereads] = useState<
    Readonly<Record<string, 'reading' | 'read'>>
  >({});
  // Bumped when the sheet closes, the guard turns off or the conversation
  // changes, so a re-read that settles afterwards starts nothing.
  const lifetime = useRef(0);
  useEffect(() => {
    lifetime.current += 1;
    return () => {
      lifetime.current += 1;
    };
  }, [address, bot, enabled]);
  const refetchOffer = offerQuery.refetch;
  useEffect(() => {
    const fresh = disagreeingKey
      .split(' ')
      .filter((provider) => provider && !rereads[provider]);
    if (fresh.length === 0 || !offer || !enabled) return;
    const started = lifetime.current;
    const live = () => lifetime.current === started;
    const mark = (status: 'reading' | 'read') =>
      setRereads((current) => ({
        ...current,
        ...Object.fromEntries(fresh.map((provider) => [provider, status])),
      }));
    mark('reading');
    // A changed offer keys new listings. An unchanged one means the listing
    // was the stale side. Only listings still on screen are read.
    void refetchOffer()
      .then((result) =>
        live() &&
        result.data?.type === 'providers' &&
        result.data.zdr === offer.zdr
          ? Promise.all(
              fresh.map((provider) =>
                queryClient.refetchQueries({
                  queryKey: botModelCatalogQueryKeys.listing(
                    bot,
                    address,
                    provider,
                    offer.zdr
                  ),
                  exact: true,
                  type: 'active',
                })
              )
            )
          : undefined
      )
      .finally(() => {
        if (live()) mark('read');
      });
  }, [
    address,
    bot,
    disagreeingKey,
    enabled,
    offer,
    queryClient,
    refetchOffer,
    rereads,
  ]);

  const retryListing = useCallback(
    (provider: string, zdr: boolean) => {
      void queryClient.refetchQueries({
        queryKey: botModelCatalogQueryKeys.listing(bot, address, provider, zdr),
        exact: true,
        type: 'active',
      });
    },
    [address, bot, queryClient]
  );

  const providers = offered.map((id, index): BotModelProvider => {
    const query = listingQueries[index];
    const data = query?.data;
    const base = { id, label: providerLabel(id), models: [], loading: false };
    if (data?.type === 'models' && offer && data.zdr !== offer.zdr) {
      return rereads[id] === 'read'
        ? {
            ...base,
            failure: {
              message: LINES.failed,
              // Forgetting the re-read starts another.
              onRetry: () =>
                setRereads((current) =>
                  Object.fromEntries(
                    Object.entries(current).filter(([key]) => key !== id)
                  )
                ),
            },
          }
        : { ...base, loading: true, failure: null };
    }
    const failure = query
      ? latestFailure(query, () => retryListing(id, offer?.zdr ?? false))
      : null;
    if (data?.type === 'models') {
      return {
        ...base,
        models: data.models.map(toPickerModel),
        note: data.partial ? partialListingLine(id) : undefined,
        failure,
      };
    }
    return failure
      ? { ...base, failure }
      : { ...base, loading: true, failure: null };
  });

  const models = Object.fromEntries(
    providers.map((provider) => [provider.id, provider.models])
  );

  const offerFailure = latestFailure(offerQuery, () => void refetchOffer());
  let catalog: BotModelCatalog;
  if (offer) {
    catalog = {
      kind: 'offer',
      zdr: offer.zdr,
      providers,
      failure: offerFailure,
    };
  } else if (offerFailure) {
    catalog = { kind: 'failed', ...offerFailure };
  } else {
    catalog = { kind: 'loading' };
  }
  return { catalog, models };
}
