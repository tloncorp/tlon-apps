import { ChannelAction } from '@tloncorp/shared';
import type * as db from '@tloncorp/shared/db';
import {
  type ReactElement,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';

import {
  type NativeMessageMenuSelection,
  useNativeMessageMenu,
} from '../../ChatMessage/nativeMessageMenu';
import type { NativeMessageListHandle } from './NativeMessageList.types';

type MenuCallbacks = {
  postActionIds: ChannelAction.Id[];
  canReact: boolean;
  onReply?: (post: db.Post) => void;
  onEdit?: (post: db.Post) => void;
  onViewReactions?: (post: db.Post) => void;
  onViewBotRun?: (post: db.Post) => void;
  onShowEmojiPicker?: (post: db.Post) => void;
};

/**
 * The message menu for native rows, as ChatMessage's MessageContextMenu
 * gives each React message: when a row is held, a controller builds that
 * post's menu with the same hook and the list presents it. Pass
 * `requestMenu` and `selectMenu` to the list's onLongPressRow and
 * onMenuSelect, and render `controller` beside it. On Android the list only
 * reports the hold, and `onLongPressPost` opens the app's own actions.
 */
export function useNativeRowMenu({
  posts,
  listRef,
  onLongPressPost,
  ...callbacks
}: MenuCallbacks & {
  posts: db.Post[];
  listRef: RefObject<NativeMessageListHandle | null>;
  onLongPressPost?: (post: db.Post) => void;
}): {
  requestMenu: (postId: string, kind: 'menu' | 'reactions') => void;
  selectMenu: (postId: string, selection: NativeMessageMenuSelection) => void;
  controller: ReactElement | null;
} {
  const postsById = useMemo(
    () => new Map(posts.map((post) => [post.id, post])),
    [posts]
  );
  // The held post, kept until the next hold, since a chosen action can
  // still be running after the menu closes.
  const [held, setHeld] = useState<{ postId: string; press: number } | null>(
    null
  );
  const select = useRef<{
    postId: string;
    onSelect: (selection: NativeMessageMenuSelection) => void;
  } | null>(null);
  const { onViewReactions } = callbacks;

  const requestMenu = useCallback(
    (postId: string, kind: 'menu' | 'reactions') => {
      const post = postsById.get(postId);
      if (!post) return;
      if (kind === 'reactions') {
        onViewReactions?.(post);
        return;
      }
      // Android's list has no menu of its own: the app's actions open over it,
      // as they do for a React message.
      if (Platform.OS === 'android') {
        onLongPressPost?.(post);
        return;
      }
      setHeld((previous) => ({ postId, press: (previous?.press ?? 0) + 1 }));
    },
    [onLongPressPost, onViewReactions, postsById]
  );

  const register = useCallback(
    (
      postId: string,
      onSelect: (selection: NativeMessageMenuSelection) => void
    ) => {
      select.current = { postId, onSelect };
    },
    []
  );

  const selectMenu = useCallback(
    (postId: string, selection: NativeMessageMenuSelection) => {
      if (select.current?.postId === postId) {
        select.current.onSelect(selection);
      }
    },
    []
  );

  const post = held ? postsById.get(held.postId) : undefined;
  const controller = post ? (
    <RowMenuController
      key={held?.press}
      post={post}
      listRef={listRef}
      register={register}
      {...callbacks}
    />
  ) : null;

  return { requestMenu, selectMenu, controller };
}

function RowMenuController({
  post,
  listRef,
  register,
  onEdit,
  onShowEmojiPicker,
  ...callbacks
}: MenuCallbacks & {
  post: db.Post;
  listRef: RefObject<NativeMessageListHandle | null>;
  register: (
    postId: string,
    onSelect: (selection: NativeMessageMenuSelection) => void
  ) => void;
}) {
  const menu = useNativeMessageMenu({
    post,
    ...callbacks,
    onEdit: onEdit && (() => onEdit(post)),
    onShowEmojiPicker: onShowEmojiPicker && (() => onShowEmojiPicker(post)),
  });
  const { onSelect } = menu;
  // Selections go to this render's handler.
  useEffect(() => {
    register(post.id, onSelect);
  });
  // Presented once, as the press that asked for it is still held.
  const presented = useRef(false);
  useEffect(() => {
    if (presented.current) return;
    presented.current = true;
    void listRef.current?.presentMenu(post.id, {
      actions: menu.actions,
      reactions: menu.reactions,
      moreReactionsToken: menu.moreReactionsToken,
      alignment: menu.alignment,
      previewBackgroundColor: menu.previewBackgroundColor,
      menuBackgroundColor: menu.menuBackgroundColor,
      menuForegroundColor: menu.menuForegroundColor,
      menuDestructiveColor: menu.menuDestructiveColor,
    });
  });
  return null;
}
