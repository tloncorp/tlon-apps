import { forwardRef } from 'react';

import type { PostListMethods } from '../PostList/shared';
import type { NativePostListProps } from './NativePostList.types';

export type { NativePostListProps };

// The native list does not exist on web. Keeping its row builder out of web's
// bundle keeps its syntax highlighting in a lazy chunk of its own.
export const NativePostList = forwardRef<PostListMethods, NativePostListProps>(
  function NativePostList() {
    return null;
  }
);
