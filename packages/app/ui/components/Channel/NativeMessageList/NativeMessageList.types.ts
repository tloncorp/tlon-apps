import type { ReactNode } from 'react';
import type { NativeCardPress } from './nativeCards';
import type { MessageMenuActionDescriptor } from '../../ChatMessage/ChatMessageActions/MessageActions';
import type {
  NativeMessageMenuReaction,
  NativeMessageMenuSelection,
} from '../../ChatMessage/nativeMessageMenu';
import type { NativeRowPress } from './nativeRowPresses';
import type {
  NativeVoiceMemoPlayback,
  NativeVoiceMemoScrub,
} from './nativeVoiceMemos';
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
  /** At the end, or easing there. */
  isAtEnd: boolean;
  /** Within a screen of the end, where PostList counts itself at the bottom. */
  isNearEnd: boolean;
};

export type NativeMessageListProps = {
  /** Oldest first. */
  rows: NativeMessageRow[];
  /** Drawn after the last row, scrolling with it (a thinking indicator). */
  footer?: ReactNode;
  /**
   * React content drawn between a row's divider and its message, by row key.
   * Rows with some name it in `before`, and keep its height free.
   */
  contentBefore?: ReadonlyMap<string, ReactNode>;
  /**
   * React blocks drawn inside rows, by the key of the `hosted` block that
   * keeps their space (a bot's browser card).
   */
  hostedBlocks?: ReadonlyMap<string, ReactNode>;
  /** By contact id, for the authors in `rows`. */
  avatars?: Record<string, NativeAvatar>;
  /** The row a chat opens on; it opens at the end without one. */
  initialAnchor?: { key: string; position: 'top' | 'center' } | null;
  /**
   * The last row is the conversation's newest, so the list follows rows that
   * arrive after it. False while newer pages are still to load: a page landing
   * below leaves the reader where they are. On by default.
   */
  followsEnd?: boolean;
  topInset?: number;
  /** Space the composer covers above the safe area or the keyboard. */
  bottomInset?: number;
  /**
   * What the composer keeps below itself with the keyboard up (its sticky
   * view's opened offset), so the list rises as far as the composer does.
   */
  keyboardOpenedOffset?: number;
  /**
   * Rows shown highlighted, as ChatMessageHighlight shows a message: each from
   * when its key first appears here.
   */
  highlightKeys?: string[];
  /** False holds the list still (while a post is edited). */
  scrollEnabled?: boolean;
  /** Rows that just arrived, faded in when they first appear. */
  arrivals?: NativeMessageListArrival[];
  onStartReached?: () => void;
  onEndReached?: () => void;
  onVisibleRowsChange?: (rows: NativeMessageListVisibleRows) => void;
  onPressRow?: (key: string) => void;
  /** A bot card's control was tapped (useNativeCards' pressCard). */
  onPressCard?: (press: NativeCardPress) => void;
  /** One of a message's own controls was tapped (useNativeRowPresses). */
  onPressControl?: (press: NativeRowPress) => void;
  /** The voice memo being played, drawn with its progress. */
  voiceMemo?: NativeVoiceMemoPlayback | null;
  /** A voice memo's waveform is being dragged along. */
  onScrubVoiceMemo?: (scrub: NativeVoiceMemoScrub) => void;
  /**
   * A message was held: show its menu with `presentMenu`, or for a reaction
   * chip, who reacted (useNativeRowMenu).
   */
  onLongPressRow?: (postId: string, kind: 'menu' | 'reactions') => void;
  /** Something was chosen in a message's menu. */
  onMenuSelect?: (
    postId: string,
    selection: NativeMessageMenuSelection
  ) => void;
  onLayoutReport?: (report: NativeMessageListLayoutReport) => void;
};

/** MessageContextMenu's props, for a menu the list presents itself. */
export type NativeMessageMenu = {
  actions: MessageMenuActionDescriptor[];
  reactions: NativeMessageMenuReaction[];
  moreReactionsToken?: string;
  alignment: 'leading' | 'trailing';
  previewBackgroundColor: string;
  menuBackgroundColor: string;
  menuForegroundColor: string;
  menuDestructiveColor: string;
};

export type NativeMessageListHandle = {
  /** Shows a held message's menu; false when it was let go meanwhile. */
  presentMenu: (postId: string, menu: NativeMessageMenu) => Promise<boolean>;
  scrollToEnd: (animated: boolean) => Promise<void>;
  /**
   * The newest messages, not loaded yet, are about to replace these: the rows
   * leave upwards and the newest rise in once they land.
   */
  jumpToNewest: () => Promise<void>;
  /**
   * Holds the rows still while the composer shrinks for a send, until the
   * sent message lands; false ends the hold and eases to the end.
   */
  holdForSend: (hold: boolean) => Promise<void>;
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

/** A row's fade-in, in milliseconds (usePostArrivalAnimation's timing). */
export type NativeMessageListArrival = {
  key: string;
  delay: number;
  duration: number;
};
