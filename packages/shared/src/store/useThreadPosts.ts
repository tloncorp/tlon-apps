import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import * as db from '../db';
import { syncThreadPosts } from './sync';
import {
  ThreadViewSnapshot,
  monitorThreadCatchup,
} from './threadSyncTelemetry';
import { useKeyFromQueryDeps } from './useKeyFromQueryDeps';

export const useThreadPosts = ({
  postId,
  channelId,
  authorId,
  syncEnabled = true,
}: {
  postId: string;
  authorId: string;
  channelId: string;
  /**
   * Fetching a thread rewrites every reply it returns, which keeps JS busy
   * for hundreds of milliseconds on a long thread. A screen that can show
   * the thread from the cache holds the fetch until it has.
   */
  syncEnabled?: boolean;
}) => {
  useEffect(() => {
    if (!syncEnabled) {
      return;
    }
    // TODO: Check if necessary, based on unreads or reply count
    syncThreadPosts({
      postId,
      authorId,
      channelId,
      trigger: 'thread_open',
    }).catch(() => {
      // syncThreadPosts records the failure; don't leave an unhandled rejection.
    });
  }, [authorId, channelId, postId, syncEnabled]);

  return useQuery({
    queryKey: [
      ['thread', postId, authorId, channelId],
      useKeyFromQueryDeps(db.getThreadPosts),
    ],
    queryFn: () => db.getThreadPosts({ parentId: postId, channelId }),
  });
};

/** Reports the committed query and list inputs without modifying either cache. */
export function useThreadCatchupTelemetry({
  postId,
  channelId,
  active,
  isForeground,
  view,
}: {
  postId: string;
  channelId: string;
  active: boolean;
  isForeground: () => boolean;
  view: ThreadViewSnapshot;
}) {
  const latest = useRef({ view, active, isForeground });
  const monitor = useRef<ReturnType<typeof monitorThreadCatchup> | null>(null);
  const previousThread = useRef<string | null>(null);
  const activationTrigger = useRef<'focus' | 'foreground'>('focus');
  useEffect(() => {
    latest.current = { view, active, isForeground };
    if (!active)
      activationTrigger.current = isForeground() ? 'focus' : 'foreground';
    monitor.current?.update();
  }, [view, active, isForeground]);
  useEffect(() => {
    if (!active) return;
    const threadKey = JSON.stringify([channelId, postId]);
    monitor.current = monitorThreadCatchup(
      { channelId, postId },
      () => db.getThreadPostDiagnostics({ parentId: postId, channelId }),
      () => latest.current.view,
      () => latest.current.active && latest.current.isForeground(),
      previousThread.current === threadKey ? activationTrigger.current : 'focus'
    );
    previousThread.current = threadKey;
    return () => {
      monitor.current?.stop();
      monitor.current = null;
    };
  }, [active, postId, channelId]);
}
