import { forwardRef } from 'react';

import type {
  NativeMessageListHandle,
  NativeMessageListProps,
} from './NativeMessageList.types';

/** The native message list exists on iOS only for now. */
export const isNativeMessageListAvailable = false;

export const NativeMessageList = forwardRef<
  NativeMessageListHandle,
  NativeMessageListProps
>(function NativeMessageList() {
  return null;
});
