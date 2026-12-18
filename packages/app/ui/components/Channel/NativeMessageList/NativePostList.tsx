import { forwardRef } from 'react';

import type { PostListMethods } from '../PostList/shared';
import type { NativePostListProps } from './NativePostList.types';

export type { NativePostListProps };

// The native list exists on iOS only. Keeping its row builder out of other
// bundles keeps web's syntax highlighting in its own lazy chunk.
export const NativePostList = forwardRef<PostListMethods, NativePostListProps>(
  function NativePostList() {
    return null;
  }
);
