import type * as db from '@tloncorp/shared/db';
import { useCallback, useMemo } from 'react';

import { useNavigation } from '../../../contexts/navigation';
import { modifyOwnReaction } from '../../ChatMessage/ReactionsDisplay';
import type { NativeFeedbackPress } from './nativeFeedback';

/**
 * A press on one of a message's own controls in the native list:
 * - `author`: the avatar or name (id: the author)
 * - `reaction`: a reaction chip (id: its value)
 * - `replies`: the reply summary
 * - `retry`: a failed send's retry
 * - `reveal`: a hidden or blocked message's "Show anyway"
 * - `feedback`: a bot reply's thumbs or bot run (id: up, down or lens)
 * - `open`: a block or inline run (id: "<kind><US><value>", kind one of
 *   image, video, url, mention, ref)
 */
export type NativeRowPress = {
  postId: string;
  control:
    | 'author'
    | 'reaction'
    | 'replies'
    | 'retry'
    | 'reveal'
    | 'feedback'
    | 'open';
  id: string;
};

/**
 * What each press on a native row does, as ChatMessage and the components
 * in it do: profiles, links and references through the navigation context,
 * reactions through the store, and the rest through these callbacks.
 */
export function useNativeRowPresses({
  posts,
  currentUserId,
  canReact,
  onPressImage,
  onPressVideo,
  onPressReplies,
  onPressRetry,
  onReveal,
  pressReference,
  pressFeedback,
}: {
  posts: db.Post[];
  currentUserId: string;
  /** Whether the user may react here (ReactionsDisplay's canWrite). */
  canReact: boolean;
  onPressImage?: (post: db.Post, uri?: string) => void;
  onPressVideo?: (post: db.Post, src: string) => void;
  onPressReplies?: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  /** "Show anyway": draw this hidden or blocked message after all. */
  onReveal?: (postId: string) => void;
  /** useNativeReferences' pressReference. */
  pressReference?: (key: string) => void;
  /** useNativeFeedback's pressFeedback. */
  pressFeedback?: (press: NativeFeedbackPress) => void;
}): (press: NativeRowPress) => void {
  const { onGoToUserProfile, openExternalLink } = useNavigation();
  const postsById = useMemo(
    () => new Map(posts.map((post) => [post.id, post])),
    [posts]
  );
  return useCallback(
    (press: NativeRowPress) => {
      const post = postsById.get(press.postId);
      if (!post) return;
      switch (press.control) {
        case 'author':
          onGoToUserProfile?.(press.id);
          return;
        case 'reaction':
          if (canReact) modifyOwnReaction(post, press.id, currentUserId);
          return;
        case 'replies':
          onPressReplies?.(post);
          return;
        case 'retry':
          void onPressRetry?.(post);
          return;
        case 'reveal':
          onReveal?.(post.id);
          return;
        case 'feedback':
          pressFeedback?.({
            postId: post.id,
            id: press.id as NativeFeedbackPress['id'],
          });
          return;
        case 'open': {
          const separator = press.id.indexOf('\u001f');
          const kind = press.id.slice(0, separator);
          const value = press.id.slice(separator + 1);
          switch (kind) {
            case 'image':
              onPressImage?.(post, value);
              return;
            case 'video':
              onPressVideo?.(post, value);
              return;
            case 'url':
              void openExternalLink(value);
              return;
            case 'mention':
              onGoToUserProfile?.(value);
              return;
            case 'ref':
              pressReference?.(value);
              return;
          }
        }
      }
    },
    [
      canReact,
      currentUserId,
      onGoToUserProfile,
      onPressImage,
      onPressReplies,
      onPressRetry,
      onPressVideo,
      onReveal,
      openExternalLink,
      postsById,
      pressFeedback,
      pressReference,
    ]
  );
}
