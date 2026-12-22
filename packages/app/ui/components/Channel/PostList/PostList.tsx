import * as React from 'react';

import { PostList as PostListFlatList } from './PostListFlatList';
import type { PostListComponent } from './shared';

/**
 * The gallery and notebook lists, and their posts' pages. Chats, DMs and
 * threads are drawn by NativePostList.
 */
export const PostList: PostListComponent = React.forwardRef(
  (props, forwardedRef) => (
    <PostListFlatList
      // FlatList rows may retain their layouts when selection changes, so a
      // fresh selected anchor needs a fresh measurement/scroll attempt.
      key={props.anchor?.type === 'selected' ? props.anchor.postId : undefined}
      {...props}
      ref={forwardedRef}
    />
  )
);
PostList.displayName = 'PostList';
