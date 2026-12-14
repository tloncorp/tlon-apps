import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  getSearchIndexStatus,
  searchIndex,
  type IndexedHit,
  type IndexedSource,
} from '@tloncorp/api';
import { useEffect, useMemo, useRef, useState } from 'react';

import * as db from '../db';
import { createDevLogger } from '../debug';
import { deskVersionSupportsSearch } from '../logic/searchSupport';
import { useDebouncedValue } from '../logic/utilHooks';
import {
  combineSearchHits,
  matchesScope,
  resolveSearchMentions,
  searchTerms,
  type SearchFilters,
} from './searchResults';
import { useKeyFromQueryDeps } from './useKeyFromQueryDeps';

const logger = createDevLogger('universal search', false);
const pageSize = 50;
const burstDelay = 40;
const correctionDelay = 25;
const shipDelay = 170;
const emptyDelay = 250;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useUniversalSearch(
  user: string,
  input: string,
  filters: SearchFilters
) {
  const { value: info } = db.appInfo.useStorageItem();
  const support = deskVersionSupportsSearch(info?.groupsVersion);
  const { query, words, phrase } = searchTerms(input);
  const [pagination, setPagination] = useState({ query: '', limit: pageSize });
  const limit = pagination.query === query ? pagination.limit : pageSize;
  const directory = useQuery({
    queryKey: [
      'searchDirectory',
      useKeyFromQueryDeps(db.getSearchDirectory),
      user,
    ],
    queryFn: () => db.getSearchDirectory(user),
    gcTime: 0,
  });
  const lookup = resolveSearchMentions(query, directory.data?.people ?? []);
  const rooms =
    directory.data?.rooms.filter((room) => matchesScope(room, filters)) ?? [];
  const fileIds = rooms.filter((r) => r.type === 'buckets').map((r) => r.id);
  const noteIds = rooms.filter((r) => r.type === 'notes').map((r) => r.id);
  const ids = rooms
    .filter((r) => r.type !== 'notes' && r.type !== 'buckets')
    .map((r) => r.id);
  const from = filters.from.toLowerCase().trim().replace(/^@/, '');
  const authors = from
    ? (directory.data?.people
        .filter((p) =>
          (p.id + ' ' + (p.name ?? '')).toLowerCase().includes(from)
        )
        .map((p) => p.id) ?? [])
    : null;
  const active = !!query && !!directory.data && !directory.isFetching;
  const files = useQuery({
    queryKey: [
      'searchFiles',
      useKeyFromQueryDeps(db.getSearchFiles),
      user,
      fileIds,
    ],
    queryFn: () => db.getSearchFiles(fileIds),
    enabled: active && !!fileIds.length,
    gcTime: 0,
  });
  // Fast typing can queue a full SQLite scan per character and briefly
  // paint matches for a prefix. Coalesce bursts without delaying a query
  // that was already present when the screen opened.
  const localQuery = useDebouncedValue(query, burstDelay);
  const waitingForLocal =
    localQuery !== query && !!(ids.length || noteIds.length);
  const params = {
    ids,
    everywhere:
      filters.kind === 'all' && !filters.groupId && !filters.channelId,
    words: lookup ? lookup.split(' ') : [],
    since: filters.since,
    authors,
    limit: limit + 1,
  };
  const messages = useQuery({
    queryKey: [
      'searchMessages',
      useKeyFromQueryDeps(db.getSearchMessages),
      user,
      params,
    ],
    queryFn: () => db.getSearchMessages(params),
    enabled: active && !waitingForLocal && !!ids.length,
    gcTime: 0,
  });
  const noteParams = { ids: noteIds, words, limit: limit + 1 };
  const notes = useQuery({
    queryKey: [
      'searchNotesLocal',
      useKeyFromQueryDeps(db.getSearchNotes),
      user,
      noteParams,
    ],
    queryFn: () => db.getSearchNotes(noteParams),
    enabled: active && !waitingForLocal && !!noteIds.length,
    gcTime: 0,
  });
  const needShip = active && support && !!(ids.length || noteIds.length);
  const source: IndexedSource | undefined =
    filters.kind === 'dms'
      ? 'chat'
      : filters.kind === 'notes'
        ? 'notes'
        : filters.kind === 'messages'
          ? 'channels'
          : undefined;
  // Give the ship a head start on SQLite for terms eligible for
  // single-edit correction (+nearby in desk/lib/search.hoon).
  const canCorrect =
    !phrase && words.some((word) => /^[a-z]{5,11}$/.test(word));
  const pendingCorrections = useRef(new Set<ReturnType<typeof searchIndex>>());
  // A fast miss for a prefix like "serac" can finish between keystrokes.
  // Wait for a pause before showing an empty state, but never hold matches.
  // Clearing and retyping the same word is a new edit, too.
  const edit = useMemo(() => ({ query }), [query]);
  const settled =
    useDebouncedValue(edit, canCorrect ? emptyDelay : shipDelay) === edit;
  const shipReady = canCorrect || (!waitingForLocal && settled);
  const status = useQuery({
    queryKey: ['searchStatus', user],
    queryFn: getSearchIndexStatus,
    enabled: needShip,
    retry: false,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data?.pending || q.state.data?.rebuilding ? 2500 : false,
  });
  const partial = !!(status.data?.pending || status.data?.rebuilding);
  const request = {
    source,
    scope: filters.channelId ?? filters.groupId,
    author: authors?.length === 1 ? authors[0] : undefined,
    since: filters.since,
  };
  const remote = useInfiniteQuery({
    queryKey: [
      'searchIndex',
      useKeyFromQueryDeps(db.getSearchMessages),
      user,
      lookup,
      request,
      useKeyFromQueryDeps(db.getSearchNotes),
      partial,
      ids,
      noteIds,
    ],
    enabled: needShip && shipReady,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      if (!canCorrect || pageParam !== 0)
        return searchIndex(lookup, pageParam, request);

      // Dispatch directly after the typing burst, without waiting for the
      // SQLite render. A superseded query must not start a new request.
      await wait(correctionDelay);
      if (signal.aborted) throw signal.reason;
      const pending = pendingCorrections.current;
      if (pending.size >= 2) {
        // Let a slow ship catch up. A failed or hung prefix must not
        // prevent the latest query from running after the usual pause.
        await Promise.race([
          wait(shipDelay - correctionDelay),
          ...pending,
        ]).catch(() => undefined);
        if (signal.aborted) throw signal.reason;
      }
      const lookupPage = searchIndex(lookup, pageParam, request);
      pending.add(lookupPage);
      return lookupPage.finally(() => pending.delete(lookupPage));
    },
    getNextPageParam: (page) => page.next,
    retry: false,
    gcTime: 0,
  });
  const error =
    directory.error ||
    files.error ||
    messages.error ||
    notes.error ||
    remote.error ||
    status.error;
  useEffect(() => {
    if (error)
      logger.trackError(
        'Search request failed',
        new Error('Search unavailable')
      );
  }, [error]);
  const hits = useMemo(() => {
    if (!active || !directory.data) return [];
    const local: IndexedHit[] = (messages.data ?? []).map((p) => ({
      ...p,
      kind: 'message',
      context: '',
      score: 0,
      snippet: p.snippet ?? '',
      title: p.title ?? '',
      parentId: p.parentId ?? undefined,
      parentAuthor: p.parentAuthor ?? undefined,
    }));
    for (const note of notes.data ?? [])
      local.push({
        ...note,
        channelId: 'notes/' + note.flag,
        kind: 'note',
        context: '',
        score: 0,
        time: note.time ?? 0,
      });
    return combineSearchHits(
      directory.data,
      filters,
      input,
      files.data ?? [],
      needShip && !remote.isRefetching
        ? (remote.data?.pages.flatMap((p) => p.hits) ?? [])
        : [],
      local
    );
  }, [
    active,
    directory.data,
    messages.data,
    notes.data,
    files.data,
    remote.data,
    remote.isRefetching,
    needShip,
    input,
    filters,
  ]);
  const loading =
    waitingForLocal ||
    directory.isFetching ||
    messages.isFetching ||
    notes.isFetching ||
    files.isFetching ||
    remote.isFetching ||
    (needShip && !shipReady) ||
    (needShip && !settled && !hits.length && !error);
  const more = !!(
    remote.hasNextPage ||
    hits.length > limit ||
    (messages.data?.length ?? 0) > limit ||
    (notes.data?.length ?? 0) > limit
  );
  return {
    results: hits.slice(0, limit),
    rooms: directory.data?.rooms ?? [],
    partial,
    limited: !support && !!(ids.length || noteIds.length),
    loading,
    more,
    error,
    loadMore: () => {
      setPagination({ query, limit: limit + pageSize });
      if (remote.hasNextPage && !remote.isFetching) void remote.fetchNextPage();
    },
    retry: () => {
      for (const request of [directory, files, messages, notes, remote, status])
        if (request.error) void request.refetch();
    },
  };
}
