import { createContext, useContext } from 'react';

import type { NativeHeaderTitleStore } from '../ui/components/ScreenHeader/nativeTitle';

/**
 * How a screen's native header lays it out: content runs under a see-through
 * one, starts below an opaque one, or draws its own when hidden.
 */
export type NativeHeaderMode = 'transparent' | 'opaque' | 'hidden';

export interface NativeHeaderHost {
  declare: (id: string, options: object, paused: boolean) => void;
  withdraw: (id: string) => void;
  /**
   * One title renderer for the screen, so React keeps what titles have in
   * common, such as a group avatar, as the header passes between parts.
   */
  title: { key: string; store: NativeHeaderTitleStore };
}

const NativeHeaderHostContext = createContext<NativeHeaderHost | null>(null);
export const NativeHeaderHostProvider = NativeHeaderHostContext.Provider;
export const useNativeHeaderHostContext = () =>
  useContext(NativeHeaderHostContext);

const NativeHeaderPausedContext = createContext(false);

/**
 * Holds back the native header of what it wraps, while something over it on
 * the same screen has the header.
 */
export const NativeHeaderPausedProvider = NativeHeaderPausedContext.Provider;
export const useNativeHeaderPaused = () =>
  useContext(NativeHeaderPausedContext);
