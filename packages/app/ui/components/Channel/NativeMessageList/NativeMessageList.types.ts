import type { NativeCardPress } from './nativeCards';
import type { NativeFeedbackPress } from './nativeFeedback';
import type { NativeAvatar, NativeMessageRow } from './messageRows';

export type NativeMessageListLayoutReport = {
  reason: string;
  rows: number;
  placed: boolean;
  atEnd: boolean;
  contentHeight: number;
  ms: number;
  anchorKey?: string;
  /** How far the held row moved on screen; 0 unless the list was clamped. */
  shift?: number;
  // Diagnostics: where the time went, and whether a fling survived the update.
  decodeMs?: number;
  measureMs?: number;
  measured?: number;
  reloadMs?: number;
  layoutMs?: number;
  deceleratingBefore?: number;
  deceleratingAfter?: number;
};

export type NativeMessageListVisibleRows = {
  firstKey: string;
  lastKey: string;
  isAtEnd: boolean;
};

export type NativeMessageListProps = {
  /** Oldest first. */
  rows: NativeMessageRow[];
  /** By contact id, for the authors in `rows`. */
  avatars?: Record<string, NativeAvatar>;
  /** The row a chat opens on; it opens at the end without one. */
  initialAnchor?: { key: string; position: 'top' | 'center' } | null;
  topInset?: number;
  /** Space the composer covers above the safe area or the keyboard. */
  bottomInset?: number;
  onStartReached?: () => void;
  onEndReached?: () => void;
  onVisibleRowsChange?: (rows: NativeMessageListVisibleRows) => void;
  onPressRow?: (key: string) => void;
  /** A bot card's control was tapped (useNativeCards' pressCard). */
  onPressCard?: (press: NativeCardPress) => void;
  /** A feedback control under a bot reply was tapped (useNativeFeedback). */
  onPressFeedback?: (press: NativeFeedbackPress) => void;
  onLayoutReport?: (report: NativeMessageListLayoutReport) => void;
};

export type NativeMessageListHandle = {
  scrollToEnd: (animated: boolean) => Promise<void>;
  scrollToKey: (
    key: string,
    position: 'top' | 'center',
    animated: boolean
  ) => Promise<boolean>;
  /**
   * Diagnostics: scrolls at a steady speed (points per second, negative
   * towards older messages) and resolves with frame timing.
   */
  runScrollBenchmark: (
    speed: number,
    durationMs: number
  ) => Promise<NativeMessageListScrollBenchmark>;
};

export type NativeMessageListScrollBenchmark = {
  frames: number;
  lateFrames: number;
  missedFrames: number;
  worstFrameMs: number;
  framesAtEdge: number;
  distance: number;
  refreshRate: number;
};
