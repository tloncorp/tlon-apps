import { forwardRef } from 'react';

import type {
  NativeMessageListHandle,
  NativeMessageListProps,
} from './NativeMessageList.types';

/** Web has no native message list. */
export const isNativeMessageListAvailable = false;

export const NativeMessageList = forwardRef<
  NativeMessageListHandle,
  NativeMessageListProps
>(function NativeMessageList() {
  return null;
});
