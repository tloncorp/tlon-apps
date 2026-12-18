import * as api from '@tloncorp/api';
import type * as db from '@tloncorp/shared/db';
import * as store from '@tloncorp/shared/store';
import {
  type ReactElement,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { BotFeedbackSheet } from '../../ChatMessage/BotFeedbackSheet';
import { useBotFeedback } from '../../ChatMessage/BotFeedbackRow';
import { useShowsContextLens } from '../ContextLens/ContextLensButton';
import { getOwnContextLensStamp } from '../ContextLens/lensPost';

/** The controls under a reply from the user's own bot (BotFeedbackRow). */
export type NativeFeedback = {
  /** The button that opens the bot run behind the reply. */
  lens: boolean;
  /** Thumbs up and down, for the user's Tlon-hosted bot only. */
  rate: boolean;
  rating: api.BotReplyFeedbackRating | null;
};

export type NativeFeedbackLookup = (post: db.Post) => NativeFeedback | null;

export type NativeFeedbackPress = {
  postId: string;
  id: 'lens' | api.BotReplyFeedbackRating;
};

type FeedbackHandlers = Pick<ReturnType<typeof useBotFeedback>, 'handleRating'>;

/**
 * The feedback rows for the native list, as ChatMessage mounts BotFeedbackRow.
 * Pass `lookupFeedback` to buildNativeMessageRows, render `controllers` beside
 * the list (each draws only its details sheet), and send the list's presses
 * on those controls to `pressFeedback`.
 */
export function useNativeFeedback(
  posts: db.Post[],
  currentUserId: string,
  onPressBotRun?: (post: db.Post) => void
): {
  lookupFeedback: NativeFeedbackLookup;
  controllers: ReactElement[];
  pressFeedback: (press: NativeFeedbackPress) => void;
} {
  const { data: ownedBotShips } = store.useContextLensBotShips();
  const [results, setResults] = useState(
    () => new Map<string, NativeFeedback>()
  );
  const handlers = useRef(new Map<string, FeedbackHandlers>());

  const feedbackPosts = useMemo(
    () =>
      posts.filter(
        (post) =>
          ((post.type === 'chat' || post.type === 'reply') &&
            api.isBotUserIdForUser(post.authorId, currentUserId)) ||
          Boolean(
            onPressBotRun && getOwnContextLensStamp(post, ownedBotShips ?? [])
          )
      ),
    [currentUserId, onPressBotRun, ownedBotShips, posts]
  );

  const report = useCallback((postId: string, result: NativeFeedback) => {
    setResults((previous) => new Map(previous).set(postId, result));
  }, []);

  const register = useCallback(
    (postId: string, feedbackHandlers: FeedbackHandlers | null) => {
      if (feedbackHandlers) {
        handlers.current.set(postId, feedbackHandlers);
      } else {
        handlers.current.delete(postId);
      }
    },
    []
  );

  const lookupFeedback = useCallback<NativeFeedbackLookup>(
    (post) => results.get(post.id) ?? null,
    [results]
  );

  const postsById = useMemo(
    () => new Map(feedbackPosts.map((post) => [post.id, post])),
    [feedbackPosts]
  );

  const pressFeedback = useCallback(
    (press: NativeFeedbackPress) => {
      if (press.id === 'lens') {
        const post = postsById.get(press.postId);
        if (post) onPressBotRun?.(post);
        return;
      }
      void handlers.current.get(press.postId)?.handleRating(press.id);
    },
    [onPressBotRun, postsById]
  );

  const controllers = useMemo(
    () =>
      feedbackPosts.map((post) => (
        <FeedbackController
          key={post.id}
          post={post}
          currentUserId={currentUserId}
          canOpenRun={Boolean(onPressBotRun)}
          onResult={report}
          register={register}
        />
      )),
    [currentUserId, feedbackPosts, onPressBotRun, register, report]
  );

  return { lookupFeedback, controllers, pressFeedback };
}

const FeedbackController = memo(function FeedbackController({
  post,
  currentUserId,
  canOpenRun,
  onResult,
  register,
}: {
  post: db.Post;
  currentUserId: string;
  canOpenRun: boolean;
  onResult: (postId: string, result: NativeFeedback) => void;
  register: (postId: string, handlers: FeedbackHandlers | null) => void;
}) {
  const feedback = useBotFeedback(post, currentUserId);
  const lens = useShowsContextLens(post) && canOpenRun;
  const { canRate, rating } = feedback;
  useEffect(() => {
    onResult(post.id, { lens, rate: canRate, rating });
  }, [canRate, lens, onResult, post.id, rating]);
  // Presses go to this render's handlers.
  useEffect(() => {
    register(post.id, feedback);
  });
  useEffect(() => () => register(post.id, null), [post.id, register]);
  return <BotFeedbackSheet {...feedback.sheet} />;
});
