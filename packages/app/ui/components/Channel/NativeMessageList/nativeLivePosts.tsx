import type * as db from '@tloncorp/shared/db';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useLivePost } from '../../../../hooks/useLivePost';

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
export function useNativeLivePosts(posts: db.Post[]) {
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
    const first = visible ? posts.findIndex((p) => p.id === visible.first) : -1;
    const last = visible ? posts.findIndex((p) => p.id === visible.last) : -1;
    if (first < 0 || last < 0) return posts.slice(-INITIAL);
    return posts.slice(
      Math.max(0, Math.min(first, last) - MARGIN),
      Math.max(first, last) + MARGIN + 1
    );
  }, [posts, visible]);

  const report = useCallback((post: db.Post) => {
    setLive((previous) =>
      previous.get(post.id) === post
        ? previous
        : new Map(previous).set(post.id, post)
    );
  }, []);

  const livePosts = useMemo(
    () => posts.map((post) => live.get(post.id) ?? post),
    [live, posts]
  );

  const watchers = watched.map((post) => (
    <LivePostWatcher key={post.id} post={post} onChange={report} />
  ));

  return { livePosts, watchers, setVisible };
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
