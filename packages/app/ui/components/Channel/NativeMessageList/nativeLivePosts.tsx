import type * as db from '@tloncorp/shared/db';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useLivePost } from '../../../../hooks/useLivePost';
import type { ConversationRow } from '../PostList/shared';
import { nativeRowKey } from './messageRows';

/** Rows watched beyond those on screen, on each side. */
const MARGIN = 15;
/** Watched before the list reports what is on screen: the newest. */
const INITIAL = 30;

/**
 * Each post near the screen as the database has it now, as Scroller's rows
 * read theirs with useLivePost: a reply count, a reaction or an edit made
 * elsewhere shows without the channel's list of posts being fetched again.
 * `watchers` must be rendered; `setVisible` takes the list's visible rows.
 */
export function useNativeLivePosts(rows: ConversationRow[]) {
  const [visible, setVisibleRange] = useState<{
    first: string;
    last: string;
  } | null>(null);
  const [live, setLive] = useState<ReadonlyMap<string, db.Post>>(new Map());

  const setVisible = useCallback((first: string, last: string) => {
    setVisibleRange((previous) =>
      previous?.first === first && previous.last === last
        ? previous
        : { first, last }
    );
  }, []);

  const watched = useMemo(() => {
    const indexOf = (key: string) =>
      rows.findIndex((row) => nativeRowKey(row) === key);
    const first = visible ? indexOf(visible.first) : -1;
    const last = visible ? indexOf(visible.last) : -1;
    const near =
      first < 0 || last < 0
        ? rows.slice(-INITIAL)
        : rows.slice(
            Math.max(0, Math.min(first, last) - MARGIN),
            Math.max(first, last) + MARGIN + 1
          );
    return near.flatMap((row) => (row.kind === 'post' ? [row.post] : []));
  }, [rows, visible]);

  const report = useCallback((post: db.Post) => {
    setLive((previous) =>
      previous.get(post.id) === post
        ? previous
        : new Map(previous).set(post.id, post)
    );
  }, []);

  const liveRows = useMemo(() => {
    const now = (post: db.Post) => live.get(post.id) ?? post;
    return rows.map((row) =>
      row.kind === 'post'
        ? {
            ...row,
            post: now(row.post),
            previous: row.previous && now(row.previous),
          }
        : row
    );
  }, [live, rows]);

  const watchers = watched.map((post) => (
    <LivePostWatcher key={post.id} post={post} onChange={report} />
  ));

  return { liveRows, watchers, setVisible };
}

function LivePostWatcher({
  post,
  onChange,
}: {
  post: db.Post;
  onChange: (post: db.Post) => void;
}) {
  const live = useLivePost(post);
  // Always reported, so a newer post from the list replaces an older live one.
  useEffect(() => {
    onChange(live);
  }, [live, onChange]);
  return null;
}
