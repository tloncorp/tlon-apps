import { AnalyticsEvent, trackEvent } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import { useCallback, useMemo } from 'react';

import { useNavigation } from '../../../contexts/navigation';
import { modifyOwnReaction } from '../../ChatMessage/ReactionsDisplay';
import type { NativeFeedbackPress } from './nativeFeedback';
import type { NativeMediaFrame } from './nativeViewerTrigger';

/**
 * A press on one of a message's own controls in the native list:
 * - `author`: the avatar or name (id: the author)
 * - `reaction`: a reaction chip (id: its value)
 * - `replies`: the reply summary
 * - `retry`: a failed send's retry
 * - `reveal`: a hidden or blocked message's "Show anyway"
 * - `feedback`: a bot reply's thumbs or bot run (id: up, down or lens)
 * - `open`: a block or inline run (id: "<kind><US><value>", kind one of
 *   image, video, url, file, mention, groupmention, ref)
 * - `copy`: a code block's Copy (id: which of the message's code blocks)
 * - `voicememo`: a voice memo's play button (id: its file)
 * - `seek`: a tap on a voice memo's waveform (id:
 *   "<fraction><US><seconds><US><file>")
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
    | 'open'
    | 'voicememo'
    | 'seek'
    | 'copy';
  id: string;
  /** Where pressed media is, in the list's coordinates (`open` only). */
  frame?: NativeMediaFrame;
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
  pressVoiceMemo,
  onCopyCode,
}: {
  posts: db.Post[];
  currentUserId: string;
  /** Whether the user may react here (ReactionsDisplay's canWrite). */
  canReact: boolean;
  onPressImage?: (
    post: db.Post,
    uri?: string,
    frame?: NativeMediaFrame
  ) => void;
  onPressVideo?: (post: db.Post, src: string, frame?: NativeMediaFrame) => void;
  onPressReplies?: (post: db.Post) => void;
  onPressRetry?: (post: db.Post) => Promise<void>;
  /** "Show anyway": draw this hidden or blocked message after all. */
  onReveal?: (postId: string) => void;
  /** useNativeReferences' pressReference. */
  pressReference?: (key: string) => void;
  /** useNativeFeedback's pressFeedback. */
  pressFeedback?: (press: NativeFeedbackPress) => void;
  /** useNativeVoiceMemos' pressVoiceMemo. */
  pressVoiceMemo?: (control: 'voicememo' | 'seek', id: string) => void;
  /** A code block's Copy: which of the post's code blocks. */
  onCopyCode?: (post: db.Post, index: number) => void;
}): (press: NativeRowPress) => void {
  const { onGoToUserProfile, onGoToGroupSettings, openExternalLink } =
    useNavigation();
  const postsById = useMemo(
    () => new Map(posts.map((post) => [post.id, post])),
    [posts]
  );
  return useCallback(
    (press: NativeRowPress) => {
      const post = postsById.get(press.postId);
      if (!post) return;
      switch (press.control) {
        case 'voicememo':
        case 'seek':
          pressVoiceMemo?.(press.control, press.id);
          return;
        case 'copy':
          onCopyCode?.(post, Number(press.id));
          return;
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
          // As StaticChatMessage's handleRetryPressed.
          onPressRetry?.(post).catch((e) => {
            console.error('Failed to retry post', e);
          });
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
              onPressImage?.(post, value, press.frame);
              return;
            case 'video':
              onPressVideo?.(post, value, press.frame);
              return;
            case 'url':
              trackEvent(AnalyticsEvent.ExternalLinkOpened);
              void openExternalLink(value);
              return;
            case 'file':
              // As FileUploadPreview: tracked once it has opened.
              void openExternalLink(value).then(() =>
                trackEvent(AnalyticsEvent.FileOpened)
              );
              return;
            case 'mention':
              onGoToUserProfile?.(value);
              return;
            case 'groupmention':
              onGoToGroupSettings?.();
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
      onCopyCode,
      onGoToGroupSettings,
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
      pressVoiceMemo,
    ]
  );
}
