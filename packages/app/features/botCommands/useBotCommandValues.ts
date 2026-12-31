import { skipToken, useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import type {
  SlashCommandLiveArgument,
  SlashCommandLiveValues,
} from '@tloncorp/shared/domain';
import * as store from '@tloncorp/shared/store';
import { useEffect, useMemo } from 'react';

import { useCurrentUserId } from '../../hooks/useCurrentUser';
import { READ_OPTIONS } from '../botModels/useBotModelCatalog';

const logger = createDevLogger('botCommandValues', false);

/** The bot whose live argument values are read, and the conversation. */
export interface BotCommandValuesSource {
  bot: string;
  /** The owner's DM as the bot writes it. */
  address: string;
}

/**
 * Where live argument values can be read: the owner's DM with a Harness bot
 * they own, as for useBotCommandList, on a desk that reads them. Null
 * elsewhere.
 */
export function useBotCommandValuesSource(
  channel: db.Channel | null | undefined
): BotCommandValuesSource | null {
  const listsSupported = store.useDeskSupportsBotCommands() === true;
  const valuesSupported = store.useDeskSupportsCommandCompletions() === true;
  const supported = listsSupported && valuesSupported;
  const bot = store.useOwnedHarnessBotDm(channel);
  const currentUserId = useCurrentUserId();
  return useMemo(
    () =>
      supported && bot
        ? { bot: api.preSig(bot), address: `dm/${api.preSig(currentUserId)}` }
        : null,
    [supported, bot, currentUserId]
  );
}

/** Reports a read that failed in a way the client has not reported. */
async function reportFailure<T>(read: Promise<T>): Promise<T> {
  try {
    return await read;
  } catch (error) {
    const known = error instanceof api.BotCommandValuesError;
    if (!known || (!error.reported && error.reason !== 'aborted')) {
      logger.trackError('Bot command values read failed', {
        reason: known ? error.reason : undefined,
        errorMessage: known ? undefined : String(error),
      });
    }
    throw error;
  }
}

/**
 * The values the bot offers for the live argument at the cursor, read while
 * `enabled`: the last answer for that argument, kept for the session and
 * returned at once, or `loading` while a first read is out. Undefined when
 * there is no live argument, no source, or no answer after a failed read.
 * A read starts each time the cursor enters the argument and none while it
 * stays there. The read is not tied to the popup: it finishes and fills the
 * cache even after the popup has closed.
 */
export function useBotCommandValues({
  source,
  argument,
  enabled,
}: {
  source: BotCommandValuesSource | null;
  argument: SlashCommandLiveArgument | null;
  enabled: boolean;
}): SlashCommandLiveValues | undefined {
  const target = enabled && source && argument ? { source, argument } : null;
  const queryKey = target
    ? ([
        'botCommandValues',
        target.source.bot,
        target.source.address,
        target.argument.names,
        target.argument.index,
      ] as const)
    : (['botCommandValues', null] as const);
  const query = useQuery({
    queryKey,
    // No abort signal is taken, so the read outlives the popup.
    queryFn: target
      ? () =>
          reportFailure(
            api.getBotCommandValues({
              bot: target.source.bot,
              address: target.source.address,
              names: target.argument.names,
              index: target.argument.index,
            })
          )
      : skipToken,
    ...READ_OPTIONS,
    // Reads start on entering the argument, below, and nowhere else.
    enabled: false,
  });

  const entry = target ? JSON.stringify(queryKey) : null;
  const { refetch } = query;
  useEffect(() => {
    // A read already out for this argument is joined, not restarted.
    if (entry) void refetch({ cancelRefetch: false });
  }, [entry, refetch]);

  if (!target) return undefined;
  if (query.data) return query.data;
  return query.isError && !query.isFetching ? undefined : 'loading';
}
