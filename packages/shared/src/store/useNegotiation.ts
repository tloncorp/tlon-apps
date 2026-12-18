import { useQuery } from '@tanstack/react-query';
import * as api from '@tloncorp/api';
import {
  channels,
  chat,
  groups,
  pokeRequest,
  scryRequest,
  subscribeRequest,
} from '@tloncorp/api/client/requests';
import {
  MatchingEvent,
  MatchingResponse,
} from '@tloncorp/api/urbit/negotiation';
import { debounce } from 'lodash';
import { useCallback, useEffect, useMemo } from 'react';

import { queryClient } from '../db';
import { createDevLogger } from '../debug';
import { getClientGeneration } from './session';

const logger = createDevLogger('useNegotiation', false);

// The agents whose protocol version the client negotiates.
export type NegotiatedApp = 'groups' | 'chat' | 'channels';

async function watchNegotiation(
  app: NegotiatedApp,
  handler: (event: MatchingEvent) => void,
  onRejected: (error: unknown) => void
) {
  switch (app) {
    case 'groups':
      return subscribeRequest(groups.negotiateNotify)({}, handler, onRejected);
    case 'chat':
      return subscribeRequest(chat.negotiateNotify)({}, handler, onRejected);
    case 'channels':
      return subscribeRequest(channels.negotiateNotify)(
        {},
        handler,
        onRejected
      );
  }
}

function scryNegotiation(app: NegotiatedApp) {
  switch (app) {
    case 'groups':
      return scryRequest(groups.negotiateStatus)<MatchingResponse>({});
    case 'chat':
      return scryRequest(chat.negotiateStatus)<MatchingResponse>({});
    case 'channels':
      return scryRequest(channels.negotiateStatus)<MatchingResponse>({});
  }
}

// Each desk app publishes one feed covering all hosts. Urbit replays it on
// reconnect, so it belongs to the login, not an individual channel screen.
const watchedGeneration = new Map<NegotiatedApp, number>();

function ensureNegotiationWatch(app: NegotiatedApp, queryKey: string[]) {
  const generation = getClientGeneration();
  if (watchedGeneration.get(app) === generation) return;
  watchedGeneration.set(app, generation);

  const invalidate = debounce(
    () => {
      if (generation === getClientGeneration()) {
        queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
      }
    },
    300,
    { leading: true, trailing: true }
  );

  const onEvent = (event: MatchingEvent | null) => {
    if (generation !== getClientGeneration()) return;
    if (event) {
      queryClient.setQueryData<MatchingResponse>(
        queryKey,
        (prev) =>
          prev && { ...prev, [event.gill]: event.match ? 'match' : 'clash' }
      );
    }
    invalidate();
  };
  const onRejected = (error: unknown) => {
    if (watchedGeneration.get(app) !== generation) return;
    watchedGeneration.delete(app);
    invalidate.cancel();
    logger.trackError('Failed to watch negotiations', { app, error });
  };
  watchNegotiation(app, onEvent, onRejected).catch(onRejected);
}

export function useNegotiation(
  app: NegotiatedApp,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const queryKey = useMemo(() => ['negotiation', app], [app]);

  useEffect(() => {
    if (enabled) ensureNegotiationWatch(app, queryKey);
  }, [app, enabled, queryKey]);

  return useQuery<MatchingResponse>({
    queryKey,
    enabled,
    staleTime: 5000,
    queryFn: () => scryNegotiation(app),
  });
}

export function useNegotiate(ship: string, app: NegotiatedApp, agent: string) {
  const { data, ...rest } = useNegotiation(app);

  if (rest.isLoading || rest.isError || data === undefined) {
    return { ...rest, status: 'await', matchedOrPending: true };
  }

  const isInData = `${ship}/${agent}` in data;
  const status = data[`${ship}/${agent}`];
  const matchedOrPending =
    data[`${ship}/${agent}`] === 'match' ||
    data[`${ship}/${agent}`] === 'await';

  if (isInData) {
    return {
      ...rest,
      status,
      matchedOrPending,
    };
  }

  return { ...rest, status: 'await', matchedOrPending: true };
}

export function useNegotiateMulti(
  ships: string[],
  app: NegotiatedApp,
  agent: string,
  { allowHttpCompletion = false } = {}
) {
  const { data, ...rest } = useNegotiation(app);
  const httpEnabled =
    allowHttpCompletion &&
    app === 'chat' &&
    api.getExperimentalHttpPostRequests();
  const { data: supportsHttp } = useQuery({
    queryKey: [
      'requestResultSupport',
      api.getClientGeneration(),
      app,
      ships,
      data,
    ],
    enabled: httpEnabled && ships.length > 0,
    staleTime: 0,
    retry: false,
    queryFn: async () => {
      try {
        return await api.supportsHttpWrite(
          `chat/ships/${ships.map(encodeURIComponent).join('/')}`
        );
      } catch (error) {
        logger.trackError('Failed to check group DM completion support', error);
        throw error;
      }
    },
  });

  // One capable recipient can complete a group write while others are offline.
  // The write itself rechecks support before selecting its transport.
  const hasClash = ships.some((ship) => data?.[`${ship}/${agent}`] === 'clash');
  if (httpEnabled && supportsHttp && !hasClash) {
    return { ...rest, matchedOrPending: true };
  }
  if (rest.isLoading || rest.isError || data === undefined) {
    return { ...rest, matchedOrPending: true };
  }

  const us = api.getCurrentUserId();

  const shipKeys = ships
    .filter((ship) => ship !== us)
    .map((ship) => `${ship}/${agent}`);

  const allShipsMatchOrPending = shipKeys.every(
    (ship) => ship in data && (data[ship] === 'match' || data[ship] === 'await')
  );

  const haveAllNegotiations = shipKeys.every((ship) => ship in data);

  return {
    ...rest,
    matchedOrPending: allShipsMatchOrPending && haveAllNegotiations,
  };
}

export function useGroupsNegotiationClashes({
  enabled = true,
}: { enabled?: boolean } = {}): string[] {
  const { data } = useNegotiation('groups', { enabled });
  return useMemo(() => {
    if (!data) return [];
    return Object.entries(data)
      .filter(([key, status]) => status === 'clash' && key.endsWith('/groups'))
      .map(([key]) => key.replace('/groups', ''));
  }, [data]);
}

// Only %chat accepts the chat-negotiate mark.
export function useForceNegotiationUpdate(ships: string[], app: 'chat') {
  const { data } = useNegotiation(app);
  const unknownShips = useMemo(
    () =>
      ships.filter(
        (ship) =>
          !data ||
          !(`${ship}/${app}` in data) ||
          data[`${ship}/${app}`] !== 'match'
      ),
    [ships, app, data]
  );
  const negotiateUnknownShips = useCallback(async (shipsToCheck: string[]) => {
    const responses: Promise<number | undefined>[] = [];
    shipsToCheck.forEach((ship) => {
      responses.push(pokeRequest(chat.negotiate)(ship));
    });
    await Promise.all(responses);
  }, []);

  useEffect(() => {
    if (unknownShips.length > 0) {
      negotiateUnknownShips(unknownShips);
    }
  }, [unknownShips, negotiateUnknownShips]);
}
