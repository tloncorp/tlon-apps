import { hashKey, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  getChannelPosts,
  getInitialPosts,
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
  mergeChannelPreview,
  messageHit,
  recentMessages,
  searchPreview,
  searchPreviewKey,
} from './recentSearch';
import {
  combineSearchHits,
  matchesScope,
  resolveSearchMentions,
  searchTerms,
  type SearchFilters,
} from './searchResults';
import { canCorrectWord } from './searchText';
import { useCurrentSession } from './session';
import { useKeyFromQueryDeps } from './useKeyFromQueryDeps';

const logger = createDevLogger('universal search', false);
const pageSize = 50;
const firstPageSize = 5;
const burstDelay = 40;
const correctionDelay = 25;
const shipDelay = 170;
const emptyDelay = 250;
const scopedEmptyDelay = 375;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useUniversalSearch(
  user: string,
  input: string,
  filters: SearchFilters,
  { prefetchChannel = false, disableNicknames = false, enabled = true } = {}
) {
  const { value: info } = db.appInfo.useStorageItem();
  const support = deskVersionSupportsSearch(info?.groupsVersion);
  const directory = useQuery({
    queryKey: [
      'searchDirectory',
      useKeyFromQueryDeps(db.getSearchDirectory),
      user,
    ],
    queryFn: () => db.getSearchDirectory(user),
    enabled,
    gcTime: 0,
  });
  const { query, words, phrase, lookup, mentions } = useMemo(() => {
    const terms = searchTerms(input);
    return {
      ...terms,
      ...resolveSearchMentions(terms.query, directory.data?.people ?? []),
    };
  }, [input, directory.data?.people]);
  const [pagination, setPagination] = useState({ query: '', limit: pageSize });
  const limit = pagination.query === query ? pagination.limit : pageSize;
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
  // Start once when search opens. The ordinary chat-list snapshot includes
  // replies that the channel heads omit. Don't add work to login or request
  // a new snapshot per keystroke. It's optional, so a miss mustn't block
  // local search or the ship's full index.
  const preview = useQuery({
    queryKey: searchPreviewKey(user),
    enabled: enabled && support && !!ids.length,
    queryFn: async () =>
      searchPreview(await getInitialPosts({ channelCount: 4, postCount: 3 })),
    retry: false,
    gcTime: 0,
  });
  // Limit the deeper preview to a single explicitly selected chat.
  // Keep only search excerpts while this scope is open. Neither typing
  // nor the full-index request waits for this optional page.
  const channelId =
    prefetchChannel &&
    support &&
    (filters.channelId || filters.groupId) &&
    ids.length === 1 &&
    rooms.some((room) => room.id === ids[0] && room.type === 'chat')
      ? ids[0]
      : undefined;
  const outline = useQuery({
    queryKey: ['searchChannelPreview', user, channelId],
    enabled: enabled && !!channelId,
    queryFn: async () => {
      if (!channelId) return null;
      const { posts } = await getChannelPosts({
        channelId,
        mode: 'newest',
        count: 200,
        includeReplies: false,
        skipGapFill: true,
      });
      return {
        channelId,
        rows: searchPreview(posts),
        postIds: posts.map((post) => post.id),
      };
    },
    retry: false,
    gcTime: 0,
  });
  // Neither preview carries the ship's hidden IDs. Until init arrives,
  // keep local search working with SQLite rows alone.
  const hiddenPostIds = useCurrentSession()?.hiddenPostIds;
  const includePreview = hiddenPostIds !== undefined;
  const recent = useQuery({
    queryKey: [
      'recentSearchMessages',
      useKeyFromQueryDeps(db.getRecentSearchMessages),
      user,
      ids,
      preview.dataUpdatedAt,
      outline.dataUpdatedAt,
      includePreview,
    ],
    enabled: enabled && !!ids.length,
    queryFn: () =>
      db.getRecentSearchMessages({
        ids,
        preview: includePreview
          ? mergeChannelPreview(preview.data ?? [], outline.data)
          : [],
      }),
    // A snapshot is an addition to the same user's saved rows. Scope and
    // visibility are checked again against the current directory on merge.
    placeholderData: (previous, previousQuery) =>
      includePreview && previousQuery?.queryKey[2] === user
        ? previous
        : undefined,
    retry: false,
    gcTime: 0,
  });
  const findRecent = useMemo(
    () => recentMessages(recent.data ?? []),
    [recent.data]
  );
  const files = useQuery({
    queryKey: [
      'searchFiles',
      useKeyFromQueryDeps(db.getSearchFiles),
      user,
      fileIds,
    ],
    queryFn: () => db.getSearchFiles(fileIds),
    enabled: enabled && active && !!fileIds.length,
    gcTime: 0,
  });
  // Fast typing can queue a full SQLite scan per character and briefly
  // paint matches for a prefix. Coalesce bursts without delaying a query
  // that was already present when the screen opened.
  const localQuery = useDebouncedValue(query, burstDelay);
  const waitingForLocal =
    localQuery !== query && !!(ids.length || noteIds.length);
  // Short prefixes match too many rows. In an expanded chat preview
  // even a long prefix can paint a different message (e.g. "schedule"
  // while typing "scheduled"). Give that preview the same pause as SQLite.
  const deferRecent = waitingForLocal && (query.length < 5 || !!channelId);
  const params = {
    ids,
    everywhere:
      filters.kind === 'all' && !filters.groupId && !filters.channelId,
    words: lookup ? lookup.split(' ') : [],
    since: filters.since,
    authors,
    from,
  };
  const scope = hashKey([user, params]);
  const messageDeps = useKeyFromQueryDeps(db.getSearchMessages);
  const noteDeps = useKeyFromQueryDeps(db.getSearchNotes);
  // The change listener reads only the dependency set at queryKey[1].
  const indexDeps = useMemo(
    () => new Set([...messageDeps, ...noteDeps]),
    [messageDeps, noteDeps]
  );
  const messages = useQuery({
    queryKey: ['searchMessages', messageDeps, scope, limit],
    queryFn: () => db.getSearchMessages({ ...params, limit: limit + 1 }),
    placeholderData: (rows, previous) =>
      previous?.queryKey[2] === scope ? rows : undefined,
    enabled: enabled && active && !waitingForLocal && !!ids.length,
    gcTime: 0,
  });
  const noteParams = {
    ids: noteIds,
    words,
    since: filters.since,
    authors,
    from,
  };
  const noteScope = hashKey([user, noteParams]);
  const notes = useQuery({
    queryKey: ['searchNotesLocal', noteDeps, noteScope, limit],
    queryFn: () => db.getSearchNotes({ ...noteParams, limit: limit + 1 }),
    placeholderData: (rows, previous) =>
      previous?.queryKey[2] === noteScope ? rows : undefined,
    enabled: enabled && active && !waitingForLocal && !!noteIds.length,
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
  const canCorrect = !phrase && words.some(canCorrectWord);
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
    enabled: enabled && needShip,
    retry: false,
    gcTime: 0,
    refetchInterval: (q) =>
      q.state.data?.pending || q.state.data?.rebuilding ? 2500 : false,
  });
  const partial = !!(status.data?.pending || status.data?.rebuilding);
  // Keep author filtering client-side so a substring From filter matching one
  // contact name still surfaces unprofiled ship IDs that contain the same text.
  const request = {
    source,
    scope: filters.channelId ?? filters.groupId,
    since: filters.since,
  };
  const remoteQuery = source === 'notes' ? query : lookup;
  const remote = useInfiniteQuery({
    queryKey: [
      'searchIndex',
      indexDeps,
      user,
      remoteQuery,
      request,
      partial,
      ids,
      noteIds,
    ],
    enabled: enabled && needShip && shipReady,
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }) => {
      const count =
        pageParam === 0 ? firstPageSize : pageSize - (pageParam % pageSize);
      if (!canCorrect || pageParam !== 0)
        return searchIndex(remoteQuery, pageParam, request, count);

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
      const lookupPage = searchIndex(remoteQuery, pageParam, request, count);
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
    if (error || recent.error || preview.error || outline.error)
      logger.trackError(
        'Search request failed',
        new Error('Search unavailable')
      );
  }, [error, recent.error, preview.error, outline.error]);
  const hits = useMemo(() => {
    if (!active || !directory.data) return [];
    const local: IndexedHit[] = [
      ...(messages.data ?? []).map(messageHit),
      ...(deferRecent ? [] : findRecent(lookup, phrase)),
    ];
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
      needShip && !remote.isRefetching && !remote.isRefetchError
        ? (remote.data?.pages.flatMap((p) => p.hits) ?? [])
        : [],
      local,
      { mentions, hiddenPostIds, disableNicknames }
    );
  }, [
    active,
    directory.data,
    deferRecent,
    findRecent,
    lookup,
    mentions,
    hiddenPostIds,
    disableNicknames,
    phrase,
    messages.data,
    notes.data,
    files.data,
    remote.data,
    remote.isRefetching,
    remote.isRefetchError,
    needShip,
    input,
    filters,
  ]);
  // The first five can collapse to fewer rows after membership, phrase
  // or author filtering. Fill that first screen even without a scroll.
  const { hasNextPage, isFetching, fetchNextPage } = remote;
  const firstPage = enabled && remote.data?.pages.length === 1;
  useEffect(() => {
    if (
      needShip &&
      settled &&
      firstPage &&
      hasNextPage &&
      !isFetching &&
      !remote.error &&
      hits.length < firstPageSize
    ) {
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    needShip,
    settled,
    firstPage,
    hasNextPage,
    isFetching,
    remote.error,
    hits.length,
    fetchNextPage,
  ]);
  // On Android the native field can show the last letter one frame before
  // JS receives it. A miss for the preceding prefix can flash at a normal
  // typing pace (~300 ms between keys). Only hold the final empty state.
  // Matches, requests and filling a filtered first page keep their timing.
  const scopedMiss = channelId && canCorrect && !hits.length ? edit : null;
  const confirmedMiss = useDebouncedValue(scopedMiss, scopedEmptyDelay);
  const loading =
    waitingForLocal ||
    (active && recent.isFetching && !hits.length) ||
    directory.isFetching ||
    messages.isFetching ||
    notes.isFetching ||
    files.isFetching ||
    remote.isFetching ||
    (needShip && !shipReady) ||
    (needShip && !settled && !hits.length && !error) ||
    (!!scopedMiss &&
      scopedMiss !== confirmedMiss &&
      !remote.hasNextPage &&
      !error);
  const more = !!(
    remote.hasNextPage ||
    hits.length > limit ||
    (messages.data?.length ?? 0) > limit ||
    (notes.data?.length ?? 0) > limit
  );
  return {
    results: hits.slice(0, limit),
    rooms: directory.data?.rooms ?? [],
    directoryReady: directory.isSuccess && !directory.isFetching,
    partial,
    limited: !support && !!(ids.length || noteIds.length),
    loading,
    more,
    error,
    loadMore: () => {
      if (!firstPage || !hasNextPage)
        setPagination({ query, limit: limit + pageSize });
      if (hasNextPage && !isFetching)
        void fetchNextPage({ cancelRefetch: false });
    },
    fillFirstPage: () => {
      if (firstPage && hasNextPage && !isFetching && !remote.error)
        void fetchNextPage({ cancelRefetch: false });
    },
    retry: () => {
      for (const request of [directory, files, messages, notes, remote, status])
        if (request.error) void request.refetch();
    },
  };
}
