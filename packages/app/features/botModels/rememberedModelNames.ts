import {
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type * as api from '@tloncorp/api';
import { createDevLogger } from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import { useEffect } from 'react';

import { BASIC_PROVIDER_ID } from '../settings/bot/constants';
import { modelChoiceKey } from '../settings/bot/modelPicker';
import { listedModelTitle } from './useBotModel';

const logger = createDevLogger('botModelNames', false);

const MAX_REMEMBERED_NAMES = 50;
// The longest name a bot's catalog gives a model.
const MAX_NAME_LENGTH = 128;

type Names = [key: string, name: string][];
export type RememberedName = [key: string, name: string];

// The storage item's own query, which its writes and its reset invalidate.
const queryKey = [db.botModelNames.config.key];

/**
 * The name to remember for `choice`: the title the sheet's row gives it when
 * `models` lists it, as [provider:model, name]. Basic is named by its own
 * rule, so it has none.
 */
export function nameToRemember(
  choice: api.StewardModelChoice,
  models: Record<string, api.TlawnProviderModel[]> | undefined
): RememberedName | undefined {
  if (choice.provider === BASIC_PROVIDER_ID) return undefined;
  const name = listedModelTitle(choice, models);
  return name
    ? [modelChoiceKey(choice), name.slice(0, MAX_NAME_LENGTH)]
    : undefined;
}

const holdsAll = (names: Names, entries: RememberedName[]) => {
  const held = new Map(names);
  return entries.every(([key, name]) => held.get(key) === name);
};

/** `names` with `entries` written last, the oldest dropped past the bound. */
function withNames(names: Names, entries: RememberedName[]): Names {
  const next = new Map(names);
  for (const [key, name] of entries) {
    next.delete(key);
    next.set(key, name);
  }
  return [...next].slice(-MAX_REMEMBERED_NAMES);
}

/**
 * Remembers names for the caption, most recent last: at once in the storage
 * item's query, so a caption showing the model is named in the same frame,
 * and in storage, for after a restart. Nothing is written when every name is
 * already held.
 */
export function rememberModelNames(
  queryClient: QueryClient,
  names: (RememberedName | undefined)[]
) {
  const entries = names.filter((entry) => entry !== undefined);
  if (entries.length === 0) return;
  const cached = queryClient.getQueryData<Names>(queryKey);
  if (cached && holdsAll(cached, entries)) return;
  // Until storage has been read there is nothing to merge into here; the
  // write below refreshes the query.
  if (cached) queryClient.setQueryData(queryKey, withNames(cached, entries));
  void (async () => {
    if (holdsAll(await db.botModelNames.getValue(true), entries)) return;
    await db.botModelNames.setValue((current) => withNames(current, entries));
  })().catch((error) => {
    logger.trackError('Failed to remember bot model names', {
      errorMessage: String(error),
    });
  });
}

/**
 * Remembers the names the open sheet's list gives the conversation's model
 * and the default, once it gives them.
 */
export function useRememberListedNames(
  choices: { current: api.StewardModelChoice; default: api.StewardModelChoice },
  models: Record<string, api.TlawnProviderModel[]>
) {
  const queryClient = useQueryClient();
  const [currentKey, currentName] =
    nameToRemember(choices.current, models) ?? [];
  const [defaultKey, defaultName] =
    nameToRemember(choices.default, models) ?? [];
  useEffect(() => {
    rememberModelNames(queryClient, [
      currentKey && currentName ? [currentKey, currentName] : undefined,
      defaultKey && defaultName ? [defaultKey, defaultName] : undefined,
    ]);
  }, [currentKey, currentName, defaultKey, defaultName, queryClient]);
}

/**
 * The remembered name of `choice`. Storage is read only when there is a
 * model to name, and Basic, named by its own rule, is never looked up.
 */
export function useRememberedModelName(
  choice: api.StewardModelChoice | undefined
): string | undefined {
  const enabled = choice !== undefined && choice.provider !== BASIC_PROVIDER_ID;
  const { data } = useQuery({
    queryKey,
    queryFn: () => db.botModelNames.getValue(),
    enabled,
    // Storage changes only through the item's own writes, which invalidate
    // this query; and it is on the device, so it is read offline too.
    staleTime: Infinity,
    networkMode: 'always',
  });
  if (!enabled) return undefined;
  const key = modelChoiceKey(choice);
  return data?.find(([stored]) => stored === key)?.[1];
}
