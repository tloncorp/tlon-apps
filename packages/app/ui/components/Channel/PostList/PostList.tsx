import { KeyboardAwareLegendList } from '@legendapp/list/keyboard';
import { type LegendListRef } from '@legendapp/list/react-native';
import { AnimatedLegendList } from '@legendapp/list/reanimated';
import { NavigationContext } from '@react-navigation/native';
import { layoutForType } from '@tloncorp/shared';
import * as React from 'react';
import {
  Platform,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import {
  KeyboardChatScrollView,
  KeyboardController,
  type KeyboardChatScrollViewProps,
  useReanimatedKeyboardAnimation,
} from 'react-native-keyboard-controller';
import {
  type DerivedValue,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';

import { flattenViewStyle } from '../../../utils/flattenViewStyle';

import {
  useConversationComposerHeight,
  useConversationScrollEndAnchor,
  useConversationScrollViewNativeID,
  useScrollDirectionTracker,
} from '../../../contexts/scroll';
import {
  useConversationBottomInset,
  useConversationComposerLayout,
  useIsConversationDocked,
} from '../ConversationLayout';
import { ConversationViewport } from '../ConversationViewport';
import { useFloatingComposer } from './useFloatingComposer';
import { PostList as PostListFlatList } from './PostListFlatList';
import { usePostArrivalAnimation } from './usePostArrivalAnimation';
import { useComposerSendTransition } from './useComposerSendTransition';
import {
  getPostListAnchorKey,
  getPostListInitialization,
  getPostListScopeKey,
} from './postListInitialization';
import {
  PostListComponent,
  PostListComponentProps,
  PostListMethods,
  PostWithNeighbors,
  describeWindowChange,
  getPostListKey,
  getPostRowType,
  usePostListBottomCallbacks,
  usesConversationPostList,
} from './shared';
import {
  type ScrollDiagnosticsTimeline,
  useLegendListScrollDiagnostics,
} from './useScrollDiagnostics';

const ANCHOR_RESOLUTION_TIMEOUT_MS = 2_000;
const ESTIMATED_ITEM_SIZE = 120;
// Match LegendList's visible-first buffer so opening at the newest Android
// post does not mount a second batch of offscreen rows before showing it.
const ANDROID_OPEN_DRAW_DISTANCE = 50;
// How far ahead rows are rendered once the reader has scrolled the list. A
// fast fling outruns LegendList's default 250 pt and shows blank space.
// Switching as the first drag starts avoids rendering that buffer on open.
const SCROLLED_DRAW_DISTANCE = 750;
const MAX_ANCHOR_SETTLE_ATTEMPTS = 2;
const ANCHOR_SETTLE_TOLERANCE = 2;
const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

// Keep the native anchor attached across end-following and history modes.
// Toggling it during an iOS gesture can reuse a stale native anchor frame and
// jump to the start. LegendList still decides when data/size changes adjust it.
const conversationMaintainVisibleContentPosition = { minIndexForVisible: 0 };

/**
 * Scrolls a conversation to its end.
 *
 * Where native layout bottom-aligns a conversation shorter than its list
 * (`minHeight: '100%'` on the docked iOS list), LegendList still lays its rows
 * out from the top, so the end it scrolls to leaves them under the keyboard.
 * The scroll view's own end accounts for both, so it is used while the rows
 * fit. A longer conversation has nothing to align, and LegendList, which knows
 * where rows that have not reached the screen yet will be, is used.
 */
function scrollConversationToEnd(
  listRef: React.RefObject<LegendListRef | null>,
  {
    animated,
    nativeBottomAligned,
    bottomInset,
  }: { animated: boolean; nativeBottomAligned: boolean; bottomInset: number }
): Promise<void> | undefined {
  const list = listRef.current;
  if (!list) {
    return undefined;
  }
  if (nativeBottomAligned) {
    const { contentLength, scrollLength } = list.getState();
    if (contentLength - bottomInset <= scrollLength + 1) {
      // LegendList types the native ref as the bare ScrollView component
      // class; at runtime it is the instance with its scroll methods.
      const scrollView = list.getNativeScrollRef() as
        | ScrollViewInstance
        | undefined;
      scrollView?.scrollToEnd({ animated });
      return Promise.resolve();
    }
  }
  return list.scrollToEnd({ animated });
}

// The docked iOS viewport keeps its frame while the keyboard moves; the scroll
// view animates its bottom inset and offset alongside the translated composer.
function useDockedConversationScrollView(
  listRef: React.RefObject<LegendListRef | null>,
  keyboardLiftBehavior: KeyboardChatScrollViewProps['keyboardLiftBehavior'],
  keyboardOffset: number,
  bottomInsetRef: React.RefObject<number>,
  contentHeightRef: React.RefObject<number>
) {
  const onContentInsetChange = React.useCallback(
    (inset: { top: number; bottom: number; left: number; right: number }) => {
      bottomInsetRef.current = inset.bottom;
      listRef.current?.reportContentInset(inset);
    },
    [bottomInsetRef, listRef]
  );
  return React.useCallback(
    (props: React.ComponentProps<typeof KeyboardChatScrollView>) => (
      <KeyboardChatScrollView
        {...props}
        onContentSizeChange={(width: number, height: number) => {
          contentHeightRef.current = height;
          props.onContentSizeChange?.(width, height);
        }}
        maintainVisibleContentPosition={
          conversationMaintainVisibleContentPosition
        }
        keyboardLiftBehavior={keyboardLiftBehavior}
        offset={keyboardOffset}
        onContentInsetChange={onContentInsetChange}
      />
    ),
    [
      contentHeightRef,
      keyboardLiftBehavior,
      keyboardOffset,
      onContentInsetChange,
    ]
  );
}

function useConversationKeyboardListProps(
  composerContentInset: DerivedValue<number>
) {
  return React.useMemo(() => {
    if (Platform.OS === 'ios') {
      // iOS keeps the viewport fixed, so the list owns keyboard and composer
      // insets and commits them with the preserving content offset.
      return {
        contentInsetEndAdjustment: composerContentInset,
        keyboardDismissMode: 'interactive' as const,
      };
    }

    return {
      contentInsetEndAdjustment: undefined,
      keyboardDismissMode: 'on-drag' as const,
    };
  }, [composerContentInset]);
}

// Whether this list's screen is the one in front. Without a navigator (a
// fixture), it always is.
function useIsScreenFocused() {
  const navigation = React.useContext(NavigationContext);
  const subscribe = React.useCallback(
    (onStoreChange: () => void) => {
      if (!navigation) {
        return () => {};
      }
      const offFocus = navigation.addListener('focus', onStoreChange);
      const offBlur = navigation.addListener('blur', onStoreChange);
      return () => {
        offFocus();
        offBlur();
      };
    },
    [navigation]
  );
  const getSnapshot = React.useCallback(
    () => navigation?.isFocused() ?? true,
    [navigation]
  );
  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function useLegendListIsNearEnd(
  listRef: React.RefObject<LegendListRef | null>,
  isEmpty: boolean
) {
  // LegendList reports an empty list as away from its end, and keeps doing
  // so until it has measured the first row that arrives. A list that was
  // empty is at its end, so the first row is followed there instead of being
  // held where the empty list's offset left it.
  const heldForEmpty = React.useRef(isEmpty);
  React.useLayoutEffect(() => {
    if (isEmpty) {
      heldForEmpty.current = true;
    }
  }, [isEmpty]);
  const subscribe = React.useCallback(
    (onStoreChange: () => void) =>
      listRef.current?.getState().listen('isNearEnd', () => {
        if ((listRef.current?.getState().data.length ?? 0) > 0) {
          heldForEmpty.current = false;
        }
        onStoreChange();
      }) ?? (() => {}),
    [listRef]
  );
  const getSnapshot = React.useCallback(
    () =>
      heldForEmpty.current || (listRef.current?.getState().isNearEnd ?? true),
    [listRef]
  );

  return React.useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

// How long a list resting at its end is held there after older posts land
// above it, while those rows are measured.
const HISTORY_RESHAPE_HOLD_END_MS = 500;

// Room kept below a conversation's rows while a send waits for its message.
// The composer shrinks as it is cleared and the list grows by the lines it
// gave back. A list resting at its end would then end above its new bottom,
// and the scroll view would pull the offset back, dropping the rows. With this
// much room below them they stay put. More than the five lines the composer
// can grow by.
const SEND_ALIGNMENT_SLACK = 200;
// How long an Android send's end waits for LegendList to take the viewport
// the shrunk composer left before releasing its held rows anyway.
const SEND_HOLD_LAYOUT_WAIT_MS = 100;

/**
 * Whether this render changes the top of the loaded window (older posts
 * arriving above, or posts dropped from the top as a cached page is replaced
 * by a fresh one), and whether the list was resting at its end when it did:
 * with a new newest post as well (`followsEnd`), or with only the top
 * changing (`holdsEnd`).
 * Posts are in visual order, oldest first.
 */
function useHistoryReshape(posts: PostWithNeighbors[], isNearEnd: boolean) {
  const [previous, setPrevious] = React.useState(() => ({
    posts,
    changesTop: false,
    followsEnd: false,
    holdsEnd: false,
  }));
  let { changesTop, followsEnd, holdsEnd } = previous;
  if (previous.posts !== posts) {
    const change = describeWindowChange(previous.posts, posts);
    changesTop = change.changesTop;
    followsEnd = change.changesTop && change.changesEnd && isNearEnd;
    // A hold lasts until it is released. A later change that leaves the end
    // alone (a reaction, a reply count, the fill's next read) must not cut it
    // short while the rows that landed are still being measured.
    holdsEnd =
      !change.changesEnd &&
      ((change.changesTop && isNearEnd) || previous.holdsEnd);
    setPrevious({ posts, changesTop, followsEnd, holdsEnd });
  }
  const release = React.useCallback(
    () =>
      setPrevious((current) =>
        current.changesTop || current.holdsEnd
          ? {
              ...current,
              changesTop: false,
              followsEnd: false,
              holdsEnd: false,
            }
          : current
      ),
    []
  );
  // The list anchors on the data change it is handed in the same render, so
  // anchoring is only needed for that change.
  React.useEffect(() => {
    if (!changesTop) {
      return;
    }
    const frame = requestAnimationFrame(() =>
      setPrevious((current) =>
        current.changesTop
          ? { ...current, changesTop: false, followsEnd: false }
          : current
      )
    );
    return () => cancelAnimationFrame(frame);
  }, [changesTop]);
  // The rows that landed go on being measured for a few frames after that.
  React.useEffect(() => {
    if (!holdsEnd) {
      return;
    }
    const timeout = setTimeout(release, HISTORY_RESHAPE_HOLD_END_MS);
    return () => clearTimeout(timeout);
  }, [holdsEnd, release]);
  return { changesTop, followsEnd, holdsEnd, release };
}

function runImperativeScroll(
  scroll: () => Promise<void> | undefined,
  onSettled?: () => void
) {
  const attempt = () => {
    try {
      return scroll() ?? Promise.resolve();
    } catch (error) {
      return Promise.reject(error);
    }
  };

  void attempt().then(onSettled, () => {
    // LegendList can reject while data or measurements are changing. Retry
    // once after the next layout opportunity and contain a second failure.
    requestAnimationFrame(() => {
      void attempt()
        .catch(() => {})
        .then(onSettled);
    });
  });
}

type IndexedAnchorPosition = {
  index: number;
  viewPosition: number;
  viewOffset: number;
};
type AnchorPosition = 'end' | IndexedAnchorPosition;

function isSameAnchorPosition(
  left: AnchorPosition | undefined,
  right: AnchorPosition | undefined
) {
  return (
    left === right ||
    (typeof left === 'object' &&
      typeof right === 'object' &&
      left.index === right.index &&
      left.viewPosition === right.viewPosition &&
      left.viewOffset === right.viewOffset)
  );
}

export const PostList: PostListComponent = React.forwardRef(
  (props, forwardedRef) => {
    return usesConversationPostList(props) ? (
      <ConversationPostList {...props} ref={forwardedRef} />
    ) : (
      <PostListFlatList
        // FlatList rows may retain their layouts when selection changes, so a
        // fresh selected anchor needs a fresh measurement/scroll attempt.
        key={
          props.anchor?.type === 'selected' ? props.anchor.postId : undefined
        }
        {...props}
        ref={forwardedRef}
      />
    );
  }
);
PostList.displayName = 'PostList';

/**
 * LegendList-backed implementation for upright native conversations. Callers
 * provide posts in visual order so every renderer shares one coordinate
 * system. Initial positioning has three phases: use estimates at mount, apply
 * the exact position after initial layout, then correct for content changes
 * until the user scrolls.
 */
const ConversationPostList: PostListComponent = React.forwardRef(
  (props, forwardedRef) => {
    const initialization = useConversationListInitialization(props);
    const { onInitialScrollPending } = props;
    const attemptRef = React.useRef<PostListMethods>(null);
    React.useLayoutEffect(() => {
      onInitialScrollPending?.();
    }, [initialization.mountKey, onInitialScrollPending]);
    React.useImperativeHandle(
      forwardedRef,
      () => ({
        scrollToStart: (options) => attemptRef.current?.scrollToStart(options),
        scrollToEnd: (options) => attemptRef.current?.scrollToEnd(options),
        scrollToPost: (options) => attemptRef.current?.scrollToPost(options),
      }),
      []
    );

    return (
      <ConversationPostListAttempt
        // Each resolution gets a fresh positioning attempt. This keeps its
        // refs and reveal state scoped to the same key that remounts the list.
        key={initialization.mountKey}
        {...props}
        {...initialization}
        ref={attemptRef}
      />
    );
  }
);
ConversationPostList.displayName = 'ConversationPostList';

type ConversationListInitialization = {
  anchorIndex: number;
  didTimeoutWaitingForAnchor: boolean;
  isInitialAnchorReady: boolean;
  mountKey: string;
};

function useConversationListInitialization({
  anchor,
  channel,
  isLoading = false,
  postsWithNeighbors,
}: Pick<
  PostListComponentProps,
  'anchor' | 'channel' | 'isLoading' | 'postsWithNeighbors'
>): ConversationListInitialization {
  const anchorIndex = React.useMemo(() => {
    if (!anchor?.postId) {
      return -1;
    }

    return postsWithNeighbors.findIndex(
      ({ post }) => post.id === anchor.postId
    );
  }, [anchor?.postId, postsWithNeighbors]);
  const anchorKey = getPostListAnchorKey(anchor);
  const anchorScopeKey = getPostListScopeKey(channel.id, anchor);
  const [timedOutAnchorScopeKey, setTimedOutAnchorScopeKey] = React.useState<
    string | null
  >(null);
  const didTimeoutWaitingForAnchor = timedOutAnchorScopeKey === anchorScopeKey;
  const {
    mountKey: anchorResolutionMountKey,
    isAnchorReady: isInitialAnchorReady,
    shouldStartAnchorTimeout,
  } = getPostListInitialization({
    anchorKey,
    anchorIndex,
    didTimeoutWaitingForAnchor,
    isLoading,
  });

  React.useEffect(() => {
    if (!shouldStartAnchorTimeout) {
      return;
    }

    // Query failures switch ChannelScreen back to newest mode. A cache-backed
    // query can appear settled while its around-cursor fetch and cache updates
    // are still arriving, so wait briefly before falling back here.
    const timeout = setTimeout(() => {
      setTimedOutAnchorScopeKey(anchorScopeKey);
    }, ANCHOR_RESOLUTION_TIMEOUT_MS);
    return () => clearTimeout(timeout);
  }, [anchorScopeKey, shouldStartAnchorTimeout]);

  React.useLayoutEffect(() => {
    setTimedOutAnchorScopeKey(null);
  }, [anchorScopeKey]);

  return {
    anchorIndex,
    didTimeoutWaitingForAnchor,
    isInitialAnchorReady,
    mountKey: `${channel.id}:${anchorResolutionMountKey}`,
  };
}

type ConversationPostListAttemptProps = PostListComponentProps &
  ConversationListInitialization;

function useConversationAnchorTarget({
  anchor,
  anchorIndex,
  anchorToEnd,
  contentInsets,
  didTimeoutWaitingForAnchor,
  diagnosticsRef,
  listRef,
  scrollToEnd,
}: Pick<
  ConversationPostListAttemptProps,
  | 'anchor'
  | 'anchorIndex'
  | 'anchorToEnd'
  | 'contentInsets'
  | 'didTimeoutWaitingForAnchor'
> & {
  diagnosticsRef: React.RefObject<ScrollDiagnosticsTimeline | null>;
  listRef: React.RefObject<LegendListRef | null>;
  scrollToEnd: () => Promise<void> | undefined;
}) {
  const initialScrollIndex = React.useMemo<IndexedAnchorPosition | undefined>(
    () =>
      anchorIndex === -1 || didTimeoutWaitingForAnchor
        ? undefined
        : {
            index: anchorIndex,
            viewPosition: anchor?.type === 'unread' ? 0 : 0.5,
            // The first loaded post already sits below the header, on the
            // content's top padding. Asking for it the header's height further
            // down asks for an offset above the top, which the list cannot
            // reach and only gives up on after its fallback wait, holding the
            // conversation hidden that long.
            viewOffset:
              anchor?.type === 'unread' && anchorIndex > 0
                ? (contentInsets?.top ?? 0)
                : 0,
          },
    [anchor?.type, anchorIndex, contentInsets?.top, didTimeoutWaitingForAnchor]
  );
  const anchorPosition: AnchorPosition | undefined =
    anchorToEnd && (!anchor?.postId || didTimeoutWaitingForAnchor)
      ? 'end'
      : initialScrollIndex;
  const latestAnchorPositionRef = React.useRef(anchorPosition);
  const appliedAnchorPositionRef = React.useRef<AnchorPosition | undefined>(
    undefined
  );

  React.useLayoutEffect(() => {
    latestAnchorPositionRef.current = anchorPosition;
  }, [anchorPosition]);

  // LegendList uses initialScrollIndex to get near the target from estimates.
  // Once it has measured the initial rows, this applies the exact position.
  const applyAnchorPosition = React.useCallback(async () => {
    const target = latestAnchorPositionRef.current;
    const diagnostics = diagnosticsRef.current;
    if (target === 'end') {
      diagnostics?.note('position', 'applying exact position: end');
      diagnostics?.expect('anchor positioning');
      await scrollToEnd();
      appliedAnchorPositionRef.current = target;
      diagnostics?.expectLanding(target);
      return true;
    }

    if (!target) {
      return false;
    }

    diagnostics?.note(
      'position',
      `applying exact position: index ${target.index}, viewPosition ${target.viewPosition}, viewOffset ${target.viewOffset}`
    );
    diagnostics?.expect('anchor positioning');
    await listRef.current?.scrollToIndex({ ...target, animated: false });
    appliedAnchorPositionRef.current = target;
    diagnostics?.expectLanding(target);
    return true;
  }, [diagnosticsRef, listRef, scrollToEnd]);

  /**
   * How far the post the list opened on sits from where it was asked to be,
   * in points (positive: lower on screen). Zero when the list cannot move it
   * closer: at its end with the post lower, or at its start with it higher.
   */
  const anchorDrift = React.useCallback(() => {
    const target = latestAnchorPositionRef.current;
    const state = listRef.current?.getState();
    if (typeof target !== 'object' || !state) {
      return 0;
    }
    const size = state.sizeAtIndex(target.index);
    // Row positions start below the content's top padding, the header's
    // height; the requested offset is measured from the top of the screen.
    const top =
      state.positionAtIndex(target.index) -
      state.scroll +
      (contentInsets?.top ?? 0);
    const wanted =
      (target.viewPosition ?? 0) * (state.scrollLength - size) +
      (target.viewOffset ?? 0);
    const drift = top - wanted;
    if ((drift > 0 && state.isAtEnd) || (drift < 0 && state.scroll <= 0)) {
      return 0;
    }
    return drift;
  }, [contentInsets?.top, listRef]);

  // Rows that come into view with the exact position are measured a frame
  // later, and one far off its estimate can move the post the list opened on
  // before it is shown; near the end nothing else corrects that. Check once
  // the new rows have laid out, and apply the position again if it moved.
  const settleAnchorPosition = React.useCallback(async () => {
    // The end is held by end-following, not by this position.
    if (typeof latestAnchorPositionRef.current !== 'object') {
      return;
    }
    for (let attempt = 0; attempt < MAX_ANCHOR_SETTLE_ATTEMPTS; attempt++) {
      await nextFrame();
      await nextFrame();
      const drift = anchorDrift();
      if (Math.abs(drift) <= ANCHOR_SETTLE_TOLERANCE) {
        return;
      }
      diagnosticsRef.current?.note(
        'position',
        `the post it opened on moved ${Math.round(drift)} after layout; applying the position again`
      );
      await applyAnchorPosition();
    }
  }, [anchorDrift, applyAnchorPosition, diagnosticsRef]);

  /** Whether the post the list opened on is anywhere in the viewport. */
  const isAnchorOnScreen = React.useCallback(() => {
    const target = latestAnchorPositionRef.current;
    const state = listRef.current?.getState();
    if (typeof target !== 'object' || !state) {
      return false;
    }
    const top = state.positionAtIndex(target.index) - state.scroll;
    return (
      top + state.sizeAtIndex(target.index) > 0 && top < state.scrollLength
    );
  }, [listRef]);

  return {
    anchorPosition,
    appliedAnchorPositionRef,
    applyAnchorPosition,
    initialScrollIndex,
    isAnchorOnScreen,
    settleAnchorPosition,
  };
}

function useInitialConversationScroll({
  anchorTarget,
  isInitialAnchorReady,
  isLoading,
  itemCount,
  listRef,
  onInitialScrollCompleted,
}: {
  anchorTarget: ReturnType<typeof useConversationAnchorTarget>;
  isInitialAnchorReady: boolean;
  isLoading: boolean;
  itemCount: number;
  listRef: React.RefObject<LegendListRef | null>;
  onInitialScrollCompleted?: () => void;
}) {
  const attemptIsActiveRef = React.useRef(true);
  const didStartInitialScrollRef = React.useRef(false);
  const initialScrollFrameRef = React.useRef<number | undefined>(undefined);
  const userHasScrolledRef = React.useRef(false);
  const [hasUserScrolled, setHasUserScrolled] = React.useState(false);
  const [didFinishInitialScroll, setDidFinishInitialScroll] =
    React.useState(false);
  const {
    anchorPosition,
    appliedAnchorPositionRef,
    applyAnchorPosition,
    isAnchorOnScreen,
    settleAnchorPosition,
  } = anchorTarget;

  const finishInitialScroll = React.useCallback(() => {
    setDidFinishInitialScroll(true);
    onInitialScrollCompleted?.();
  }, [onInitialScrollCompleted]);
  const completeInitialScroll = React.useCallback(() => {
    if (!isInitialAnchorReady || didStartInitialScrollRef.current) {
      return;
    }
    didStartInitialScrollRef.current = true;
    void applyAnchorPosition()
      .then(() => (attemptIsActiveRef.current ? settleAnchorPosition() : null))
      .then(() => {
        if (attemptIsActiveRef.current) {
          finishInitialScroll();
        }
      })
      .catch(() => {
        // A same-mount measurement race must not leave the list hidden. Reveal
        // the estimated position; the correction effect gets one exact retry.
        if (attemptIsActiveRef.current) {
          finishInitialScroll();
        }
      });
  }, [
    applyAnchorPosition,
    finishInitialScroll,
    isInitialAnchorReady,
    settleAnchorPosition,
  ]);

  // LegendList has no settled-layout callback: onLoad fires before its
  // next-frame buffer expansion. Wait for that expansion on lists that use it
  // before applying the exact target from measured row sizes.
  const scheduleInitialScroll = React.useCallback(() => {
    if (initialScrollFrameRef.current !== undefined) {
      cancelAnimationFrame(initialScrollFrameRef.current);
    }
    // onLoad means LegendList has laid out the rows and finished its own
    // initial scroll. A second scrollToEnd queues a native commit even when
    // the last row already occupies the exact requested position.
    const finishAtMeasuredEnd = () => {
      if (
        Platform.OS !== 'android' ||
        anchorPosition !== 'end' ||
        !isInitialAnchorReady ||
        didStartInitialScrollRef.current
      )
        return false;
      const state = listRef.current?.getState();
      if (
        !state?.isAtEnd ||
        itemCount === 0 ||
        state.end !== itemCount - 1 ||
        state.scrollLength <= 0 ||
        state.contentLength <= 0
      )
        return false;
      const endOffset = Math.max(0, state.contentLength - state.scrollLength);
      if (Math.abs(endOffset - state.scroll) > 1) return false;
      didStartInitialScrollRef.current = true;
      appliedAnchorPositionRef.current = 'end';
      finishInitialScroll();
      return true;
    };
    if (finishAtMeasuredEnd()) return;
    initialScrollFrameRef.current = requestAnimationFrame(() => {
      // Android end opens retain the visible-first buffer until a drag. With
      // no next-frame expansion, apply the measured end after the first frame.
      if (Platform.OS === 'android' && anchorPosition === 'end') {
        initialScrollFrameRef.current = undefined;
        if (!finishAtMeasuredEnd()) completeInitialScroll();
        return;
      }
      initialScrollFrameRef.current = requestAnimationFrame(() => {
        initialScrollFrameRef.current = undefined;
        completeInitialScroll();
      });
    });
  }, [
    anchorPosition,
    appliedAnchorPositionRef,
    completeInitialScroll,
    finishInitialScroll,
    isInitialAnchorReady,
    itemCount,
    listRef,
  ]);

  React.useLayoutEffect(() => {
    attemptIsActiveRef.current = true;
    return () => {
      attemptIsActiveRef.current = false;
      if (initialScrollFrameRef.current !== undefined) {
        cancelAnimationFrame(initialScrollFrameRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (
      !isInitialAnchorReady ||
      isLoading ||
      itemCount !== 0 ||
      didStartInitialScrollRef.current
    ) {
      return;
    }

    // LegendList defers onLoad when initialScrollAtEnd has no data to target.
    // A settled empty conversation has no position to reconcile, so reveal it.
    didStartInitialScrollRef.current = true;
    finishInitialScroll();
  }, [finishInitialScroll, isInitialAnchorReady, isLoading, itemCount]);

  React.useEffect(() => {
    if (
      !didFinishInitialScroll ||
      userHasScrolledRef.current ||
      !anchorPosition ||
      isSameAnchorPosition(anchorPosition, appliedAnchorPositionRef.current)
    ) {
      return;
    }
    // The anchored post's index moves when posts arrive around it, and the
    // list's own anchoring keeps it where the reader sees it. Scrolling to its
    // new index then only moved a post that was already on screen, by however
    // far the new placement differed from where it had settled. So the
    // position is only applied again if the post did not stay in view.
    const applied = appliedAnchorPositionRef.current;
    if (
      typeof applied === 'object' &&
      typeof anchorPosition === 'object' &&
      applied.index !== anchorPosition.index
    ) {
      appliedAnchorPositionRef.current = anchorPosition;
      // The list lays the new rows out over the next frame.
      const frame = requestAnimationFrame(() => {
        if (!userHasScrolledRef.current && !isAnchorOnScreen()) {
          void applyAnchorPosition().catch(() => {});
        }
      });
      return () => cancelAnimationFrame(frame);
    }

    void applyAnchorPosition().catch(() => {
      // The list may unmount while a later anchor correction is in flight.
    });
  }, [
    anchorPosition,
    appliedAnchorPositionRef,
    applyAnchorPosition,
    didFinishInitialScroll,
    isAnchorOnScreen,
  ]);

  const markUserScrolled = React.useCallback(() => {
    userHasScrolledRef.current = true;
    setHasUserScrolled(true);
  }, []);

  return {
    didFinishInitialScroll,
    hasUserScrolled,
    markUserScrolled,
    scheduleInitialScroll,
  };
}

const ConversationPostListAttempt = React.forwardRef<
  PostListMethods,
  ConversationPostListAttemptProps
>(
  (
    {
      postsWithNeighbors,
      scrollEnabled = true,
      anchorToEnd = false,
      contentContainerStyle,
      style,
      renderItem,
      renderEmptyComponent,
      onStartReached,
      onStartReachedThreshold,
      onEndReached,
      onEndReachedThreshold,
      anchor,
      channel,
      collectionLayoutType,
      onInitialScrollCompleted,
      onScrolledToBottom,
      onScrolledToBottomThreshold = 1,
      onScrolledAwayFromBottom,
      listHeaderComponent,
      listBottomComponent,
      contentInsets = { top: 0, bottom: 0 },
      isLoading = false,
      hasNewerPosts = false,
      anchorIndex,
      didTimeoutWaitingForAnchor,
      isInitialAnchorReady,
      mountKey,
    },
    forwardedRef
  ) => {
    const listRef = React.useRef<LegendListRef>(null);
    const docked = useIsConversationDocked();
    // The docked scroll view's bottom inset (the keyboard), as last reported.
    const dockedBottomInsetRef = React.useRef(0);
    // The docked scroll view's content height, as native layout last sized it.
    const dockedContentHeightRef = React.useRef(0);
    const nativeBottomAligned = docked && anchorToEnd && Platform.OS === 'ios';
    const scrollToConversationEnd = React.useCallback(
      (animated = false) =>
        scrollConversationToEnd(listRef, {
          animated,
          nativeBottomAligned,
          bottomInset: dockedBottomInsetRef.current,
        }),
      [nativeBottomAligned]
    );
    // ConversationViewport follows content growth natively on iOS; a second
    // JS scrollToEnd would restart the motion toward a stale end. Behind
    // another screen it is out of the window and follows nothing, so the list
    // keeps its own end there: rows still change (a reply count on the post a
    // thread was opened from, posts arriving), and going back would otherwise
    // show the newest ones under the composer, or a jump to an end not yet
    // laid out.
    const screenIsFocused = useIsScreenFocused();
    const nativeFollowsEnd = docked && Platform.OS === 'ios' && screenIsFocused;
    const composerLayout = useConversationComposerLayout();
    const floating = docked && composerLayout.floating;
    const historyNavigationRequested = React.useRef(false);
    const overlayHeight = floating ? composerLayout.height : 0;
    // While a send waits for its message, a short conversation stays aligned
    // to the height its list had when the send began (see `pinSendAlignment`).
    const [sendAlignment, setSendAlignment] = React.useState<{
      height: number;
      newestKey: string | null;
    } | null>(null);
    // Rows run oldest to newest, so a new last key is a row arriving at the end.
    const newestRow = postsWithNeighbors[postsWithNeighbors.length - 1];
    const newestRowKey = newestRow ? getPostListKey(newestRow) : null;
    // A conversation shown while it was still empty has no first screen to
    // scroll to. LegendList would run its initial scroll to the end when the
    // first row arrives, and that end leaves out the keyboard: the row would
    // drop behind it and glide back up. The list follows its end instead.
    const readyWhileEmpty =
      isInitialAnchorReady && postsWithNeighbors.length === 0;
    const [shownEmpty, setShownEmpty] = React.useState(readyWhileEmpty);
    if (readyWhileEmpty && !shownEmpty) {
      setShownEmpty(true);
    }
    // The render that adds the message aligns to the full height again.
    const sendAlignedHeight =
      sendAlignment && sendAlignment.newestKey === newestRowKey
        ? sendAlignment.height
        : null;
    // Android holds the send until it ends, once the composer has shrunk (see
    // `BareChatInput`), not just until the message renders. The message can
    // render first, and the scroll view's content height takes the new row a
    // few frames later; were the slack gone when the composer gives its lines
    // back, the taller viewport would pass the end of that content and
    // Android would clamp the offset, dropping the rows. The end scroll that
    // ends the send leaves out the slack, so holding it moves nothing.
    const sendHeld =
      Platform.OS === 'ios'
        ? sendAlignedHeight !== null
        : sendAlignment !== null;
    const listContentStyle = React.useMemo(() => {
      const basePaddingBottom =
        (flattenViewStyle(contentContainerStyle)?.paddingBottom as number) ?? 0;
      const extraPaddingBottom =
        overlayHeight + (sendHeld ? SEND_ALIGNMENT_SLACK : 0);
      return [
        contentContainerStyle,
        // Let native layout bottom-align short conversations. LegendList's
        // default top spacer waits for JS onLayout on every keyboard frame.
        docked && anchorToEnd && Platform.OS === 'ios'
          ? {
              minHeight:
                sendAlignedHeight === null
                  ? ('100%' as const)
                  : sendAlignedHeight + SEND_ALIGNMENT_SLACK,
            }
          : undefined,
        extraPaddingBottom
          ? { paddingBottom: basePaddingBottom + extraPaddingBottom }
          : undefined,
      ];
    }, [
      anchorToEnd,
      contentContainerStyle,
      docked,
      overlayHeight,
      sendAlignedHeight,
      sendHeld,
    ]);
    const ConversationList = docked
      ? AnimatedLegendList
      : KeyboardAwareLegendList;
    const composerContentInset = useSharedValue(0);
    const composerCollapsibleInset = useSharedValue(0);
    const { progress: keyboardProgress } = useReanimatedKeyboardAnimation();
    // The composer keeps its bottom-chrome padding in its measured height, but
    // an open keyboard covers that chrome and the composer slides down over it.
    // Interpolate that part away on keyboard progress so the list never strands
    // it as a gap, and so the inset moves with the keyboard instead of snapping
    // when it settles.
    const listComposerInset = useDerivedValue(
      () =>
        composerContentInset.value -
        composerCollapsibleInset.value * keyboardProgress.value
    );
    const conversationKeyboardListProps =
      useConversationKeyboardListProps(listComposerInset);
    const {
      register: registerConversationComposerHeight,
      registerSend: registerComposerSend,
      sentMessageShown: composerSentMessageShown,
    } = useConversationComposerHeight();
    const postsWithNeighborsRef = React.useRef(postsWithNeighbors);
    const scrollViewNativeID = useConversationScrollViewNativeID();
    const bottomInset = useConversationBottomInset();
    const reduceMotion = useReducedMotion();
    const collectionLayout = React.useMemo(
      () => layoutForType(collectionLayoutType),
      [collectionLayoutType]
    );
    const pendingComposerCollapsibleInset = React.useRef(0);
    const applyConversationComposerHeight = React.useCallback(
      (height: number) => {
        // KeyboardAwareLegendList owns inset reporting, including the keyboard
        // height. This shared value only supplies the composer's contribution.
        composerContentInset.set(height);
        composerCollapsibleInset.set(pendingComposerCollapsibleInset.current);
      },
      [composerContentInset, composerCollapsibleInset]
    );
    const {
      active: composerSendActive,
      begin: beginComposerSend,
      finish: finishComposerSend,
      isActive: isComposerSendActive,
      reportHeight: reportComposerSendHeight,
      cancelFollowing: cancelComposerSendFollowing,
    } = useComposerSendTransition(
      listRef,
      applyConversationComposerHeight,
      (docked || Platform.OS === 'ios') &&
        !floating &&
        anchorToEnd &&
        !hasNewerPosts,
      !reduceMotion,
      !nativeFollowsEnd
    );
    const reportConversationComposerHeight = React.useCallback(
      (height: number, collapsibleInset = 0) => {
        pendingComposerCollapsibleInset.current = collapsibleInset;
        reportComposerSendHeight(height);
      },
      [reportComposerSendHeight]
    );
    const renderDockedConversationScrollView = useDockedConversationScrollView(
      listRef,
      composerSendActive ? 'never' : 'whenAtEnd',
      bottomInset,
      dockedBottomInsetRef,
      dockedContentHeightRef
    );
    // A coordinated send keeps a docked conversation's rows where they are
    // while it waits for its message. The composer gives back its extra lines
    // at once and the list grows; left to follow it, the rows would drop, then
    // rise for the message a few frames later. Held, they rise once: on iOS in
    // the render that adds the message, on Android as the send ends (see
    // `sendHeld`).
    // On iOS the pin replaces `minHeight: '100%'`, so it takes the height
    // native layout gave the content. That is not LegendList's scrollLength:
    // the composer's extra lines are an inset there, not part of the frame
    // the percentage resolves against, and pinning to it lifts the rows.
    const pinSendAlignment = React.useCallback(() => {
      const height = nativeBottomAligned
        ? dockedContentHeightRef.current
        : listRef.current?.getState().scrollLength;
      if (!isComposerSendActive() || !docked || !anchorToEnd || !height) {
        return;
      }
      const posts = postsWithNeighborsRef.current;
      const newest = posts[posts.length - 1];
      const newestKey = newest ? getPostListKey(newest) : null;
      // A send that begins while one is still pinned keeps its height; the
      // content has grown by the pin's own slack since.
      setSendAlignment((pinned) =>
        pinned && pinned.newestKey === newestKey
          ? pinned
          : { height, newestKey }
      );
    }, [anchorToEnd, docked, isComposerSendActive, nativeBottomAligned]);
    // Android releases the held send only once LegendList has the viewport
    // the shrunk composer left. Its layout event can trail the native resize;
    // released before it, a short conversation's end padding is worked out
    // for the old viewport, lifting the rows for a frame before they drop.
    const sendHoldRelease = React.useRef<{
      wait?: ReturnType<typeof setTimeout>;
    } | null>(null);
    const releaseSendHold = React.useCallback(() => {
      clearTimeout(sendHoldRelease.current?.wait);
      sendHoldRelease.current = null;
      setSendAlignment(null);
    }, []);
    const cancelSendHoldRelease = React.useCallback(() => {
      clearTimeout(sendHoldRelease.current?.wait);
      sendHoldRelease.current = null;
    }, []);
    React.useEffect(() => cancelSendHoldRelease, [cancelSendHoldRelease]);
    const endSendHold = React.useCallback(() => {
      if (Platform.OS === 'ios') {
        setSendAlignment(null);
        return;
      }
      const list = listRef.current;
      const nativeViewport = (
        list?.getNativeScrollRef() as
          | { getBoundingClientRect?: () => { height: number } }
          | undefined
      )?.getBoundingClientRect?.().height;
      const scrollLength = list?.getState().scrollLength;
      if (
        nativeViewport === undefined ||
        scrollLength === undefined ||
        Math.abs(nativeViewport - scrollLength) < 1
      ) {
        releaseSendHold();
        return;
      }
      cancelSendHoldRelease();
      sendHoldRelease.current = {
        wait: setTimeout(releaseSendHold, SEND_HOLD_LAYOUT_WAIT_MS),
      };
    }, [cancelSendHoldRelease, releaseSendHold]);
    React.useLayoutEffect(
      () =>
        registerComposerSend({
          begin: () => {
            historyNavigationRequested.current = false;
            cancelSendHoldRelease();
            beginComposerSend();
            pinSendAlignment();
          },
          finish: () => {
            // On iOS usually already released by the render that showed the
            // message.
            endSendHold();
            finishComposerSend();
          },
          isActive: isComposerSendActive,
        }),
      [
        beginComposerSend,
        cancelSendHoldRelease,
        endSendHold,
        finishComposerSend,
        isComposerSendActive,
        pinSendAlignment,
        registerComposerSend,
      ]
    );
    React.useLayoutEffect(() => {
      if (docked || Platform.OS !== 'ios') {
        return;
      }
      return registerConversationComposerHeight(
        reportConversationComposerHeight
      );
    }, [
      docked,
      registerConversationComposerHeight,
      reportConversationComposerHeight,
    ]);
    // The diagnostics need the scroll handler, which is built after the anchor
    // target, so the anchor target reaches them through a ref.
    const diagnosticsRef = React.useRef<ScrollDiagnosticsTimeline | null>(null);
    const anchorTarget = useConversationAnchorTarget({
      anchor,
      anchorIndex,
      anchorToEnd,
      contentInsets,
      didTimeoutWaitingForAnchor,
      diagnosticsRef,
      listRef,
      scrollToEnd: scrollToConversationEnd,
    });
    const {
      didFinishInitialScroll,
      hasUserScrolled,
      markUserScrolled: markInitialUserScrolled,
      scheduleInitialScroll,
    } = useInitialConversationScroll({
      anchorTarget,
      isInitialAnchorReady,
      isLoading,
      itemCount: postsWithNeighbors.length,
      listRef,
      onInitialScrollCompleted,
    });
    const followsViewportEnd = React.useRef(false);
    const userNavigationActive = React.useRef(false);
    // Worklet scroll reports can reach JS after the drag-end callback. Retain
    // the navigation intent until a send or explicit return-to-end replaces it.
    const isBrowsingHistory = React.useCallback(
      () => historyNavigationRequested.current,
      []
    );
    const finishUserNavigation = React.useCallback(() => {
      userNavigationActive.current = false;
    }, []);
    const markUserScrolled = React.useCallback(() => {
      followsViewportEnd.current = false;
      userNavigationActive.current = true;
      historyNavigationRequested.current = true;
      cancelComposerSendFollowing();
      markInitialUserScrolled();
    }, [cancelComposerSendFollowing, markInitialUserScrolled]);
    const { initialScrollIndex } = anchorTarget;
    React.useLayoutEffect(() => {
      postsWithNeighborsRef.current = postsWithNeighbors;
    }, [postsWithNeighbors]);
    // Nothing else re-anchors an empty conversation: LegendList skips its end
    // alignment and maintainScrollAtEnd without rows, and the composer inset
    // reaction can run before the scroll view has reported its size. Rest the
    // empty content at its end (offset 0, or the keyboard height while one is
    // open) whenever its frame or content size settles.
    const holdsEndRef = React.useRef(false);
    // Keeps an empty conversation, or one held at its end while older rows are
    // measured above it, at its end as its content changes height.
    const settleConversationAtEnd = React.useCallback(() => {
      if (holdsEndRef.current && postsWithNeighborsRef.current.length > 0) {
        // Reported from the list's own layout, before the native content has
        // grown, so the list's scroll, which targets its own size, is used for
        // a conversation longer than its list.
        void scrollToConversationEnd();
        return;
      }
      if (postsWithNeighborsRef.current.length > 0) {
        return;
      }
      // LegendList types the native ref as the bare ScrollView component class;
      // at runtime it is the ScrollView instance with its scroll methods.
      const scrollView = listRef.current?.getNativeScrollRef() as
        | ScrollViewInstance
        | undefined;
      scrollView?.scrollToEnd({ animated: false });
    }, [scrollToConversationEnd]);
    const onScrollPositionChange = useFloatingComposer(
      listRef,
      docked,
      didFinishInitialScroll,
      isComposerSendActive,
      isBrowsingHistory,
      hasNewerPosts,
      anchorTarget.anchorPosition === 'end'
    );
    const { onScroll: handleScroll, isAtBottom: isWithinBottomThreshold } =
      useScrollDirectionTracker({
        atBottomThreshold: onScrolledToBottomThreshold,
        bottomAtEnd: true,
        onScrollPositionChange: docked ? onScrollPositionChange : undefined,
      });
    // LegendList recalculates this when scrolling, content, or row measurements
    // change. React Native onScroll can retain an intermediate value while the
    // initial anchor settles, briefly showing the scroll-to-bottom control.
    const isNearEnd = useLegendListIsNearEnd(
      listRef,
      postsWithNeighbors.length === 0
    );
    const historyReshape = useHistoryReshape(postsWithNeighbors, isNearEnd);
    const isReshapingTop = historyReshape.changesTop;
    const releaseHistoryReshape = historyReshape.release;
    // A fresh page that also brought newer posts to a list resting at its end
    // goes straight to the new end, rather than having the viewport animate
    // through rows that have not been drawn.
    // A list still hidden is placed by its opening scroll, as with holding
    // the end below.
    const reshapeFollowsEnd =
      historyReshape.followsEnd &&
      didFinishInitialScroll &&
      anchorToEnd &&
      !hasNewerPosts;
    // A list resting at its end is held there while the rows that landed
    // above it are measured. Left to anchoring alone, the end was lost when a
    // row above measured shorter than its estimate: the scroll view clamped
    // its offset to the shorter content, the list's next correction never
    // landed, and the newest message dropped below the composer until the
    // viewport sprang back to it. A list still hidden is placed by its opening
    // scroll instead, which a scroll of its own would cut short.
    const holdsEnd =
      historyReshape.holdsEnd &&
      didFinishInitialScroll &&
      anchorToEnd &&
      !hasNewerPosts &&
      !floating;
    // Past the anchoring frame, the viewport stops following the end so it
    // does not animate through what the rows above gain or lose.
    const reshapeHoldsEnd = holdsEnd && !isReshapingTop;
    React.useLayoutEffect(() => {
      holdsEndRef.current = holdsEnd;
    }, [holdsEnd]);
    React.useLayoutEffect(() => {
      // Rows measured while the anchoring frame was still running are taken
      // back as it ends.
      if (reshapeHoldsEnd) {
        void scrollToConversationEnd();
      }
    }, [reshapeHoldsEnd, scrollToConversationEnd]);
    const getRowKeys = React.useCallback(
      () => postsWithNeighbors.map(getPostListKey),
      [postsWithNeighbors]
    );
    // A send the list coordinates ends in the commit that shows its message
    // (see `BareChatInput`).
    const previousNewestRowKey = React.useRef(newestRowKey);
    React.useLayoutEffect(() => {
      if (previousNewestRowKey.current === newestRowKey) {
        return;
      }
      previousNewestRowKey.current = newestRowKey;
      if (isComposerSendActive()) {
        composerSentMessageShown();
      }
    }, [composerSentMessageShown, isComposerSendActive, newestRowKey]);
    // A docked list's frame ends above the composer, but keeps its height while
    // the keyboard rises over it (the scroll view takes the keyboard as an
    // inset), so the keyboard and a floating composer cover it. Otherwise the
    // list sits behind both the composer and the keyboard.
    const getBottomCover = React.useCallback(() => {
      const keyboard =
        Platform.OS === 'ios' && KeyboardController.isVisible()
          ? Math.max(0, (KeyboardController.state()?.height ?? 0) - bottomInset)
          : 0;
      return (docked ? overlayHeight : listComposerInset.get()) + keyboard;
    }, [bottomInset, docked, listComposerInset, overlayHeight]);
    const {
      timeline: diagnostics,
      observe: observeDiagnostics,
      onMomentumScrollBegin: noteMomentumScrollBegin,
      onMomentumScrollEnd: noteMomentumScrollEnd,
      onScrollBeginDrag: noteScrollBeginDrag,
      onScrollEndDrag: noteScrollEndDrag,
      ...scrollDiagnostics
    } = useLegendListScrollDiagnostics({
      channelId: channel.id,
      getBottomCover,
      getKeys: getRowKeys,
      initialTopPadding:
        (flattenViewStyle(contentContainerStyle)?.paddingTop as number) ?? 0,
      listRef,
      mountInfo: mountKey,
      scrollHandler: handleScroll,
    });
    React.useLayoutEffect(() => {
      diagnosticsRef.current = diagnostics;
    }, [diagnostics]);
    const renderAnimatedItem = usePostArrivalAnimation({
      posts: postsWithNeighbors,
      renderItem,
      // Posts that arrive while another screen covers this one were never
      // seen arriving; they should be in place, not fading in, on the way
      // back.
      enabled:
        screenIsFocused &&
        anchorToEnd &&
        didFinishInitialScroll &&
        isNearEnd &&
        !isLoading &&
        !hasNewerPosts &&
        !reduceMotion,
    });
    const previousViewportHeight = React.useRef(0);
    const handleLayout = React.useCallback(
      (event: LayoutChangeEvent) => {
        const previousHeight = previousViewportHeight.current;
        const height = event.nativeEvent.layout.height;
        previousViewportHeight.current = height;
        if (sendHoldRelease.current) {
          releaseSendHold();
        }
        settleConversationAtEnd();
        if (
          !docked ||
          Platform.OS === 'ios' ||
          floating ||
          !anchorToEnd ||
          hasNewerPosts ||
          !previousHeight ||
          height === previousHeight ||
          userNavigationActive.current ||
          isComposerSendActive()
        ) {
          return;
        }
        const state = listRef.current?.getState();
        // Compare against the OLD viewport: LegendList has already updated its
        // dimensions by the time it calls us. Resizing should only follow the
        // latest message, not use the wider threshold intended for incoming rows.
        if (state && state.contentLength - state.scroll - previousHeight <= 2) {
          followsViewportEnd.current = true;
        }
        // Native scroll events can trail consecutive layout frames. Retain
        // the end anchor until the user chooses a different reading position.
        if (followsViewportEnd.current) {
          // LegendList's native scroll ref is an instance, not the RN component type.
          const scrollView = listRef.current?.getNativeScrollRef() as
            | ScrollViewInstance
            | undefined;
          scrollView?.scrollToEnd({ animated: false });
        }
      },
      [
        anchorToEnd,
        docked,
        floating,
        hasNewerPosts,
        isComposerSendActive,
        releaseSendHold,
        settleConversationAtEnd,
      ]
    );
    const maintainScrollAtEnd = React.useMemo(
      () =>
        !nativeFollowsEnd &&
        anchorToEnd &&
        !floating &&
        !hasNewerPosts &&
        !composerSendActive
          ? {
              animated:
                didFinishInitialScroll && !reduceMotion && screenIsFocused,
              // The keyboard and composer already animate the viewport. Follow
              // each resize immediately instead of starting another animation.
              on: docked
                ? {
                    dataChange: true,
                    footerLayout: true,
                    itemLayout: true,
                    layout: false,
                  }
                : undefined,
            }
          : false,
      [
        anchorToEnd,
        composerSendActive,
        docked,
        floating,
        nativeFollowsEnd,
        didFinishInitialScroll,
        hasNewerPosts,
        reduceMotion,
        screenIsFocused,
      ]
    );
    const conversationScrollEndAnchor = useConversationScrollEndAnchor();
    const shouldRestoreEndAnchorRef = React.useRef(false);
    const endAnchorHandler = React.useMemo(
      () => ({
        capture: () => {
          shouldRestoreEndAnchorRef.current =
            listRef.current?.getState().isNearEnd ?? false;
        },
        restore: () => {
          if (!shouldRestoreEndAnchorRef.current) {
            return;
          }
          shouldRestoreEndAnchorRef.current = false;
          runImperativeScroll(() => scrollToConversationEnd());
        },
      }),
      [scrollToConversationEnd]
    );
    React.useLayoutEffect(() => {
      if (!conversationScrollEndAnchor) {
        return;
      }
      return conversationScrollEndAnchor.register(endAnchorHandler);
    }, [conversationScrollEndAnchor, endAnchorHandler]);
    // The list is hidden while its initial anchor settles, so do not publish
    // transient geometry that could show external scroll chrome first. Until
    // the first user-driven navigation, LegendList's settled state also guards
    // against a stale intermediate React Native scroll event.
    const isAtBottom =
      !didFinishInitialScroll ||
      (!hasUserScrolled && isNearEnd) ||
      isWithinBottomThreshold;
    // Disable LegendList's data and size corrections while following the latest
    // posts. The iOS native anchor stays attached via our scroll renderer.
    // `undefined` still enables size anchoring: native MVCP can jump to the
    // new end before the animated scroll runs, particularly on Android.
    // History keeps its visible post anchored; empty lists have no post to
    // preserve as the header and composer settle. A change at the top of the
    // window (older posts landing, or a cached page trimmed) away from the end
    // is anchored, and the iOS viewport stops following for any such change:
    // following would animate through the height the rows above gained or
    // lost.
    // Sent with the commit that brings the new rows, so no frame shows them
    // laid out around the old offset.
    React.useLayoutEffect(() => {
      if (
        !reshapeFollowsEnd ||
        historyNavigationRequested.current ||
        isComposerSendActive()
      ) {
        return;
      }
      runImperativeScroll(() => scrollToConversationEnd());
    }, [isComposerSendActive, reshapeFollowsEnd, scrollToConversationEnd]);
    const maintainVisibleContentPosition =
      postsWithNeighbors.length === 0
        ? false
        : collectionLayout.shouldMaintainVisibleContentPosition &&
            // The rows in view stay put when the top of the window changes,
            // unless the list is leaving them for its new end anyway.
            ((isReshapingTop && !reshapeFollowsEnd) ||
              !(
                anchorToEnd &&
                !hasNewerPosts &&
                ((!floating && isNearEnd) || composerSendActive)
              ))
          ? true
          : false;
    usePostListBottomCallbacks(isAtBottom, {
      onScrolledToBottom,
      onScrolledAwayFromBottom,
    });
    const isListHidden = !(
      isInitialAnchorReady &&
      (didFinishInitialScroll || (isLoading && postsWithNeighbors.length === 0))
    );
    React.useLayoutEffect(() => {
      if (!scrollDiagnostics.enabled) {
        return;
      }
      observeDiagnostics(isListHidden, {
        anchorIndex,
        composerSendActive,
        didFinishInitialScroll,
        docked,
        floating,
        hasNewerPosts,
        hasUserScrolled,
        insetBottom: contentInsets.bottom,
        insetTop: contentInsets.top,
        isAtBottom,
        isInitialAnchorReady,
        isLoading,
        isNearEnd,
        maintainScrollAtEnd: maintainScrollAtEnd !== false,
        maintainVisibleContentPosition,
        nativeFollowsEnd,
        scrollEnabled,
      });
    });
    const runNotedScroll = React.useCallback(
      (
        description: string,
        animated: boolean | undefined,
        scroll: () => Promise<void> | undefined
      ) => {
        diagnostics.note('scroll', `imperative ${description}`);
        diagnostics.expect('imperative scroll', animated ? 800 : 300);
        runImperativeScroll(scroll, finishUserNavigation);
      },
      [diagnostics, finishUserNavigation]
    );

    React.useImperativeHandle(
      forwardedRef,
      (): PostListMethods => ({
        scrollToStart: (opts) => {
          markUserScrolled();
          runNotedScroll('scroll to start', opts.animated, () =>
            listRef.current?.scrollToOffset({
              offset: 0,
              animated: opts.animated,
            })
          );
        },
        scrollToEnd: (opts) => {
          markUserScrolled();
          historyNavigationRequested.current = false;
          runNotedScroll('scroll to end', opts.animated, () =>
            scrollToConversationEnd(opts.animated ?? false)
          );
        },
        scrollToPost: ({ postId, animated, viewPosition }) => {
          markUserScrolled();
          runNotedScroll(`scroll to post ${postId}`, animated, () => {
            const index = postsWithNeighborsRef.current.findIndex(
              ({ post }) => post.id === postId
            );
            if (index === -1) {
              return undefined;
            }
            return listRef.current?.scrollToIndex({
              index,
              animated,
              viewPosition,
            });
          });
        },
      }),
      [markUserScrolled, runNotedScroll, scrollToConversationEnd]
    );

    const openingDrawDistance =
      Platform.OS === 'android' && anchorTarget.anchorPosition === 'end'
        ? ANDROID_OPEN_DRAW_DISTANCE
        : undefined;
    const list = (
      <ConversationList<PostWithNeighbors>
        ref={listRef}
        renderScrollComponent={
          docked && Platform.OS === 'ios'
            ? renderDockedConversationScrollView
            : undefined
        }
        dataKey={channel.id}
        data={postsWithNeighbors}
        keyboardShouldPersistTaps="handled"
        keyExtractor={getPostListKey}
        renderItem={renderAnimatedItem}
        getItemType={getPostRowType}
        estimatedItemSize={ESTIMATED_ITEM_SIZE}
        drawDistance={
          anchorToEnd && hasUserScrolled
            ? SCROLLED_DRAW_DISTANCE
            : openingDrawDistance
        }
        // Chat rows are stateful and highly variable-height; recycling them can
        // briefly reuse stale row state and measurements for another post.
        recycleItems={!anchorToEnd}
        alignItemsAtEnd={anchorToEnd}
        // Where LegendList bottom-aligns a short conversation itself (not on
        // iOS, where native layout does), its padding is held too while a send
        // is held: it would follow the composer down as the list grows, then
        // rise for the message.
        holdAlignItemsAtEndPadding={Platform.OS !== 'ios' && sendHeld}
        initialScrollAtEnd={
          anchorToEnd &&
          isInitialAnchorReady &&
          initialScrollIndex === undefined &&
          !readyWhileEmpty &&
          !shownEmpty
        }
        initialScrollIndex={initialScrollIndex}
        maintainScrollAtEnd={maintainScrollAtEnd}
        // A2UI rows can change by more than a small fraction of the viewport.
        // Keep the normal chat end anchor across those remeasurements whenever
        // the list was within one viewport of the latest message. Far-away
        // history remains unaffected by the threshold.
        maintainScrollAtEndThreshold={
          anchorToEnd && !hasNewerPosts ? 1 : undefined
        }
        maintainVisibleContentPosition={maintainVisibleContentPosition}
        ListEmptyComponent={renderEmptyComponent}
        ListHeaderComponent={listHeaderComponent}
        ListFooterComponent={listBottomComponent}
        contentContainerStyle={listContentStyle}
        {...(docked
          ? {
              keyboardDismissMode:
                conversationKeyboardListProps.keyboardDismissMode,
            }
          : {
              ...conversationKeyboardListProps,
              keyboardLiftBehavior: composerSendActive
                ? ('never' as const)
                : ('whenAtEnd' as const),
              keyboardOffset: bottomInset,
            })}
        // A docked list ends above the composer. The legacy iOS keyboard
        // wrapper supplies its own indicator clearance.
        scrollIndicatorInsets={{
          top: contentInsets.top,
          bottom: docked
            ? overlayHeight
            : Platform.OS === 'ios'
              ? 0
              : bottomInset,
        }}
        automaticallyAdjustsScrollIndicatorInsets={false}
        scrollEnabled={scrollEnabled}
        style={[{ flex: 1 }, style, isListHidden ? { opacity: 0 } : undefined]}
        // The iOS v1 bridge discovers this underlying UIScrollView through the
        // React Native testID/accessibilityIdentifier mapping, then validates
        // the attachment at low frequency in case Screens replaces the view.
        testID={scrollViewNativeID}
        onLoad={scheduleInitialScroll}
        onLayout={handleLayout}
        onContentSizeChange={settleConversationAtEnd}
        {...scrollDiagnostics.listProps}
        onScroll={scrollDiagnostics.onScroll}
        onScrollBeginDrag={() => {
          noteScrollBeginDrag();
          markUserScrolled();
          releaseHistoryReshape();
        }}
        onScrollEndDrag={() => {
          noteScrollEndDrag();
          finishUserNavigation();
        }}
        onMomentumScrollBegin={() => {
          noteMomentumScrollBegin();
          userNavigationActive.current = true;
        }}
        onMomentumScrollEnd={() => {
          noteMomentumScrollEnd();
          finishUserNavigation();
        }}
        onStartReached={onStartReached}
        onStartReachedThreshold={onStartReachedThreshold}
        onEndReached={onEndReached}
        onEndReachedThreshold={onEndReachedThreshold}
      />
    );

    return (
      <ConversationViewport
        anchorToEnd={
          docked &&
          anchorToEnd &&
          !floating &&
          !hasNewerPosts &&
          !composerSendActive &&
          !isReshapingTop &&
          !reshapeHoldsEnd
        }
        newestRowKey={newestRowKey}
      >
        {list}
      </ConversationViewport>
    );
  }
);

ConversationPostListAttempt.displayName = 'ConversationPostListAttempt';
