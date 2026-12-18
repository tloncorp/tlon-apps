import type * as db from '@tloncorp/shared/db';
import { type ReactNode, useMemo } from 'react';

import type { A2UIActionCompletion } from '../../../contexts/componentsKits';
import { BrowserCardBlock } from '../../../../features/browser/BrowserCard';
import { useA2UIPostContext } from '../../ChatMessage/useA2UIPostContext';
import { ContentContext, usePostContent } from '../../PostContent/contentUtils';
import type { NativeMessageRow } from './messageRows';

/**
 * Develop's BrowserCard for each browser card the rows keep space for, keyed
 * as the rows name them, for the list to host in place. It is the React card
 * itself, live preview and flows included, with the content context
 * StaticChatMessage gives it.
 */
export function useNativeBrowserCards(
  rows: NativeMessageRow[],
  posts: db.Post[],
  a2uiActionCompletions?: ReadonlyMap<string, A2UIActionCompletion>
): ReadonlyMap<string, ReactNode> {
  return useMemo(() => {
    const postsById = new Map(posts.map((post) => [post.id, post]));
    const cards = new Map<string, ReactNode>();
    for (const row of rows) {
      const post = postsById.get(row.key);
      if (!post) continue;
      for (const block of row.blocks) {
        if (block.type !== 'hosted') continue;
        cards.set(
          block.key,
          <HostedBrowserCard
            key={block.key}
            post={post}
            block={block.block}
            a2uiActionCompletion={a2uiActionCompletions?.get(post.id)}
          />
        );
      }
    }
    return cards;
  }, [a2uiActionCompletions, posts, rows]);
}

function HostedBrowserCard({
  post,
  block,
  a2uiActionCompletion,
}: {
  post: db.Post;
  block: Extract<
    NativeMessageRow['blocks'][number],
    { type: 'hosted' }
  >['block'];
  a2uiActionCompletion?: A2UIActionCompletion;
}) {
  const postContent = usePostContent(post);
  const { allowBrowserHandoff } = useA2UIPostContext({
    post,
    postContent,
    a2uiActionCompletion,
  });
  return (
    <ContentContext.Provider
      canUseBrowserCards={allowBrowserHandoff}
      browserCardBot={allowBrowserHandoff ? post.authorId : undefined}
    >
      <BrowserCardBlock block={block} />
    </ContentContext.Provider>
  );
}
