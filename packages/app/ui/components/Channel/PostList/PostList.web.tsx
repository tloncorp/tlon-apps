import { useMutableCallback } from '@tloncorp/shared';
import { isEqual, memoize } from 'lodash';
import * as React from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { View } from 'react-native';

import { ScrollAnchor } from '../Scroller';
import { PostList as PostListFlatList } from './PostListFlatList';
import { getPostListScopeKey } from './postListInitialization';
import {
  PostListComponent,
  getPostListKey,
  usePostListBottomCallbacks,
} from './shared';
import { WebScrollPosition } from './webScrollPosition';

const isWithinAnchorDistance = (distance: number) => distance < 100;
const IS_FIREFOX = navigator.userAgent.includes('Firefox');
// https://caniuse.com/css-overflow-anchor
const ANCHORS_SCROLLING = CSS.supports('overflow-anchor', 'auto');
// No scroll event for this long means the list has stopped.
const SCROLL_END_MS = 150;
// Keep the ChatMessageActions trigger from changing scroll height on hover.
const rowStyle = { contain: 'layout' };

export const PostList: PostListComponent = React.forwardRef(
  (props, forwardedRef) => {
    return props.numColumns === 1 ? (
      <PostListSingleColumn {...props} ref={forwardedRef} />
    ) : (
      <PostListFlatList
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

const PostListSingleColumn: PostListComponent = React.forwardRef(
  (
    {
      anchor,
      channel,
      // collectionLayoutType,
      contentContainerStyle,
      hasNewerPosts = false,
      anchorToEnd = false,
      onEndReached,
      onEndReachedThreshold = 1,
      onInitialScrollPending,
      onInitialScrollCompleted,
      onScrolledToBottom,
      onScrolledToBottomThreshold = 1,
      onScrolledAwayFromBottom,
      onStartReached,
      onStartReachedThreshold = 1,
      rows: orderedRows,
      renderEmptyComponent,
      renderItem,
      scrollEnabled = true,
      style,
      listHeaderComponent,
      listBottomComponent,
    },
    forwardedRef
  ) => {
    const scrollerRef = useRef<HTMLDivElement | null>(null);
    const scrollerContentContainerRef = useRef<HTMLDivElement>(null);

    const orderedData = orderedRows;
    // See `WebScrollPosition`.
    const laysOutFromEnd = anchorToEnd && !ANCHORS_SCROLLING;

    const hasInFlightPost = React.useMemo(
      () =>
        orderedData.some(
          (x) =>
            x.kind === 'post' &&
            (x.post.deliveryStatus === 'pending' ||
              x.post.deliveryStatus === 'enqueued')
        ),
      [orderedData]
    );
    const position = useWebScrollPosition({
      scrollerRef,
      contentRef: scrollerContentContainerRef,
      anchorToEnd,
      // - If we don't have all the newest posts, we want to wait to autoscroll
      //   to the newer messages until we've loaded everything - otherwise, we'll
      //   scroll on each page that comes in, which is jarring.
      // - However, we opt out of this behavior if the user sends a message
      //   before load is completed: we definitely want to show and scroll to any
      //   newly-sent message, regardless of channel load state. (If this case is
      //   triggered during a long "catch up" load, we'll autoscroll on each page
      //   load until the channel is fully loaded. It'd be better to only scroll
      //   to the sent message once, but I don't see a robust way of doing that.)
      followsEdge: !hasNewerPosts || hasInFlightPost,
    });

    useScrollToAnchorOnMount({
      anchor,
      scrollerRef,
      position,
      onScrollCompleted: onInitialScrollCompleted,
      onScrollPending: onInitialScrollPending,
      contentKey: `${orderedData.length}:${orderedData[0] ? getPostListKey(orderedData[0]) : ''}:${orderedData.length ? getPostListKey(orderedData[orderedData.length - 1]) : ''}`,
      initializationKey: getPostListScopeKey(channel.id, anchor),
    });

    const scrollHeight = useContentHeight(scrollerContentContainerRef.current);
    useBoundaryCallbacks({
      element: scrollerRef.current,
      laysOutFromEnd,
      onEndReached,
      onEndReachedThreshold,
      onStartReached,
      onStartReachedThreshold,
      // A short page can add posts without growing the full-height container.
      scrollerContentKey: `${scrollHeight}:${orderedData.length}`,
    });

    const [insideScrolledToBottomBoundary] = useScrollBoundary(
      scrollerRef.current,
      {
        isNearBoundary: anchorToEnd
          ? isWithinAnchorDistance
          : withinViewportRatioOfBoundary(onScrolledToBottomThreshold),
        side: 'bottom',
        laysOutFromEnd,
      }
    );
    usePostListBottomCallbacks(insideScrolledToBottomBoundary, {
      onScrolledToBottom,
      onScrolledAwayFromBottom,
    });

    React.useImperativeHandle(forwardedRef, () => ({
      scrollToStart: ({ animated = true }) => {
        if (scrollerRef.current) {
          position.current?.letGo();
          scrollerRef.current.scrollTo({
            top: laysOutFromEnd ? -scrollerRef.current.scrollHeight : 0,
            behavior: animated ? 'smooth' : 'instant',
          });
        }
      },
      scrollToEnd: ({ animated = true }) => {
        if (anchorToEnd) {
          position.current?.followEdge({ animated });
        } else if (scrollerRef.current) {
          position.current?.letGo();
          scrollerRef.current.scrollTo({
            top: scrollerRef.current.scrollHeight,
            behavior: animated ? 'smooth' : 'instant',
          });
        }
      },
      scrollToPost: ({ postId, animated = true }) => {
        const element = scrollerContentContainerRef.current?.querySelector(
          `[data-postid="${postId}"]`
        ) as HTMLElement | null;
        if (element) {
          position.current?.letGo();
          element.scrollIntoView({
            block: 'center',
            behavior: animated ? 'smooth' : 'instant',
          });
        }
      },
    }));

    const rows = React.useMemo(
      () =>
        orderedData.map((item, index) => (
          <div
            key={getPostListKey(item)}
            data-postid={item.kind === 'post' ? item.post.id : undefined}
            style={rowStyle}
          >
            {renderItem({ item, index })}
          </div>
        )),
      [orderedData, renderItem]
    );

    return (
      <View style={[{ flex: 1 }, style]}>
        <div
          ref={scrollerRef}
          style={{
            flex: 1,
            overflowY: scrollEnabled ? 'auto' : 'hidden',
            ...(laysOutFromEnd
              ? { display: 'flex', flexDirection: 'column-reverse' }
              : null),
          }}
        >
          <div
            ref={scrollerContentContainerRef}
            style={{
              display: 'flex',
              minHeight: '100%',
              flexShrink: 0,
              flexDirection: 'column',
              alignItems: 'stretch',
              justifyContent: anchorToEnd ? 'flex-end' : 'flex-start',
            }}
          >
            <View style={contentContainerStyle}>
              {listHeaderComponent}
              {rows}

              {orderedData.length === 0 && (
                <View style={{ flex: 1 }}>{renderEmptyComponent?.()}</View>
              )}
              {listBottomComponent}
            </View>
          </div>
        </div>
      </View>
    );
  }
);
PostListSingleColumn.displayName = 'PostListSingleColumn';

function distanceFromBoundary(
  element: HTMLElement,
  side: 'top' | 'bottom',
  laysOutFromEnd: boolean
) {
  const { scrollTop } = element;
  const scrollable = element.scrollHeight - element.clientHeight;
  const fromTop = laysOutFromEnd ? scrollable + scrollTop : scrollTop;
  return side === 'top' ? fromTop : scrollable - fromTop;
}

/**
 * Returns a tuple of:
 * 0. a boolean which is true if `element` is scrolled within
 *    `boundaryRatio * element.clientHeight` of `side`, else false
 * 1. a function that can be used to get the current value of (0), in case it
 *    has changed since last render
 *
 * ```ts
 * const [isNearTop, checkIsNearTop] = useScrollBoundary(
 *   scroller,
 *   { boundaryRatio: 0.2, side: 'top' }
 * );
 *
 * useEffect(() => {
 *   // using `checkIsNearTop()` here avoids running the effect if the scroll
 *   // position has changed since the effect was enqueued
 *   if (checkIsNearTop()) {
 *     // do something
 *   }
 * }, [
 *   // it's still necessary to include `isNearTop` in the dependency array
 *   // since `checkIsNearTop` doesn't change identity when `isNearTop` does
 *   isNearTop,
 *   checkIsNearTop
 * ]);
 * ```
 *
 * Without using the `checkIsNearTop` function, hooks triggering on
 * `isNearTop` that change the scroll contents are likely to incorrectly
 * double-trigger.
 */
function useScrollBoundary(
  element: HTMLElement | null,
  {
    isNearBoundary,
    side,
    laysOutFromEnd,
  }: {
    isNearBoundary: (distance: number, viewportHeight: number) => boolean;
    side: 'top' | 'bottom';
    laysOutFromEnd: boolean;
  }
) {
  const checkInsideBoundary = React.useCallback(() => {
    if (element == null) {
      return null;
    }
    return isNearBoundary(
      distanceFromBoundary(element, side, laysOutFromEnd),
      element.clientHeight
    );
  }, [element, side, isNearBoundary, laysOutFromEnd]);

  const [insideBoundary, setInsideBoundary] = React.useState(
    () => checkInsideBoundary() ?? false
  );
  useEffect(() => {
    if (element == null) {
      return;
    }
    const handleScroll = () => {
      setInsideBoundary(checkInsideBoundary() ?? false);
    };
    element.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => {
      element.removeEventListener('scroll', handleScroll);
    };
  }, [element, checkInsideBoundary]);
  return [insideBoundary, checkInsideBoundary] as const;
}

/** Gives the scroller its one owner; see `WebScrollPosition`. */
function useWebScrollPosition({
  scrollerRef,
  contentRef,
  anchorToEnd,
  followsEdge,
}: {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  contentRef: React.RefObject<HTMLDivElement | null>;
  anchorToEnd: boolean;
  followsEdge: boolean;
}) {
  const positionRef = useRef<WebScrollPosition | null>(null);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    const position = new WebScrollPosition(
      scroller,
      content,
      () => content.firstElementChild?.children ?? [],
      {
        anchorsScrolling: ANCHORS_SCROLLING,
        // Firefox triggers a mysterious scroll on the next keypress after the
        // list's height changes with the composer's, which would unstick it
        // from the bottom. Leaving it alone hides the end of the chat while
        // drafting, but keeps to the bottom after the send.
        ignoresFrameResize: IS_FIREFOX,
      }
    );
    positionRef.current = position;
    let end: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      position.onScroll();
      clearTimeout(end);
      end = setTimeout(() => position.onScrollEnd(), SCROLL_END_MS);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const observer = new ResizeObserver(() => position.onResize());
    observer.observe(scroller);
    observer.observe(content);
    return () => {
      observer.disconnect();
      clearTimeout(end);
      scroller.removeEventListener('scroll', onScroll);
      positionRef.current = null;
    };
  }, [scrollerRef, contentRef]);

  useLayoutEffect(() => {
    if (!positionRef.current) return;
    positionRef.current.edge = anchorToEnd ? 'end' : 'start';
    positionRef.current.followsEdge = followsEdge;
  }, [anchorToEnd, followsEdge]);

  return positionRef;
}

function useScrollToAnchorOnMount({
  anchor,
  scrollerRef,
  position,
  onScrollCompleted,
  onScrollPending,
  contentKey,
  initializationKey,
}: {
  anchor: ScrollAnchor | null | undefined;
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  position: React.RefObject<WebScrollPosition | null>;
  onScrollCompleted?: () => void;
  onScrollPending?: () => void;
  contentKey: string | number;
  initializationKey: string;
}) {
  const needsInitialScrollRef = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useLayoutEffect(() => {
    needsInitialScrollRef.current = true;
    onScrollPending?.();
  }, [initializationKey, onScrollPending]);

  // Timeout fallback: give up after 5s if anchor element never appears
  useEffect(() => {
    if (!anchor?.postId || !needsInitialScrollRef.current) {
      return;
    }
    const scroller = scrollerRef.current;
    const cancelPendingAnchor = () => {
      needsInitialScrollRef.current = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        [
          'ArrowUp',
          'ArrowDown',
          'PageUp',
          'PageDown',
          'Home',
          'End',
          ' ',
        ].includes(event.key)
      ) {
        cancelPendingAnchor();
      }
    };
    const onScrollbarPress = (event: PointerEvent) => {
      if (event.target === scroller) cancelPendingAnchor();
    };
    timeoutRef.current = setTimeout(() => {
      if (needsInitialScrollRef.current) {
        // Keep looking for the target until the reader takes over scrolling.
        scroller?.addEventListener('wheel', cancelPendingAnchor, {
          passive: true,
        });
        scroller?.addEventListener('touchmove', cancelPendingAnchor, {
          passive: true,
        });
        scroller?.addEventListener('pointerdown', onScrollbarPress);
        scroller?.addEventListener('keydown', onKeyDown);
        onScrollCompleted?.();
      }
    }, 5000);
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      scroller?.removeEventListener('wheel', cancelPendingAnchor);
      scroller?.removeEventListener('touchmove', cancelPendingAnchor);
      scroller?.removeEventListener('pointerdown', onScrollbarPress);
      scroller?.removeEventListener('keydown', onKeyDown);
    };
  }, [anchor?.postId, initializationKey, onScrollCompleted, scrollerRef]);

  // Main scroll effect — re-runs when contentKey changes (as new posts render)
  useLayoutEffect(() => {
    if (!needsInitialScrollRef.current) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;

    if (!anchor) {
      position.current?.followEdge();
      needsInitialScrollRef.current = false;
      onScrollCompleted?.();
      return;
    }

    const anchorElement = scroller.querySelector(
      `[data-postid="${anchor.postId}"]`
    );
    if (anchorElement) {
      anchorElement.scrollIntoView({ block: 'center', behavior: 'instant' });
      position.current?.holdRow(anchorElement);
      needsInitialScrollRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      onScrollCompleted?.();
    }
    // else: element not in DOM yet — do nothing, wait for next contentKey change
  }, [scrollerRef, position, anchor, onScrollCompleted, contentKey]);
}

// Pass this to useDeduplicateInvocationBy().resetDeduplicateInvocation() to
// force the next invocation of the guarded callback to be called.
const KEY_TO_PASSTHROUGH_NEXT_INVOCATION = Symbol();

/**
 * Calls appropriate callback when approaching boundary. Guards against
 * calling a callback twice for the same content size (i.e. only asks for more
 * content after the content has changed).
 *
 * Here's RN's implementation of this logic:
 * https://github.com/facebook/react-native/blob/18f4db44ef109668dc1e59180dd4ed8bf275e6f5/packages/virtualized-lists/Lists/VirtualizedList.js#L1519
 */
function useBoundaryCallbacks({
  element,
  laysOutFromEnd,
  onEndReached,
  onEndReachedThreshold,
  onStartReached,
  onStartReachedThreshold,
  scrollerContentKey,
}: {
  element: HTMLElement | null;
  laysOutFromEnd: boolean;
  onEndReached?: () => void;
  onEndReachedThreshold: number;
  onStartReached?: () => void;
  onStartReachedThreshold: number;
  /**
   * should change when the content of the scroller changes.
   */
  scrollerContentKey: unknown;
}) {
  // Enabling pagination after a preview need not change the scroll height.
  const canLoadStart = !!onStartReached;
  const canLoadEnd = !!onEndReached;
  const onStartReachedGuarded = useDeduplicateInvocationBy(
    () => scrollerContentKey,
    isEqual,
    onStartReached ?? null
  );
  const [reachedStart, getReachedStart] = useScrollBoundary(element, {
    isNearBoundary: withinViewportRatioOfBoundary(onStartReachedThreshold),
    side: 'top',
    laysOutFromEnd,
  });
  useEffect(() => {
    if (canLoadStart && getReachedStart()) {
      onStartReachedGuarded?.();
    } else {
      // If user scrolled away from the boundary, make sure we always allow the
      // next invocation (i.e. we never skip it).
      // https://github.com/facebook/react-native/blob/18f4db44ef109668dc1e59180dd4ed8bf275e6f5/packages/virtualized-lists/Lists/VirtualizedList.js#L1598-L1605
      onStartReachedGuarded.resetDeduplicateInvocation(
        KEY_TO_PASSTHROUGH_NEXT_INVOCATION
      );
    }
  }, [
    canLoadStart,
    getReachedStart,
    reachedStart,
    onStartReachedGuarded,

    // Perhaps surprisingly, we do want to trigger on `scrollerContentKey` to
    // handle the first few page loads. Without this dep, the following situation
    // can occur:
    // 1. List opens on a tall viewport, so that we immediately trigger an
    //   `onStartReached` (based on scroll position) to load more content
    // 2. More content is added to the scroll, increasing its content height -
    //   but even with the new content, there's not enough height for the
    //   viewport to scroll "away" from start (i.e. `scrollHeight <
    //   viewportHeight * (1 + onStartReachedThreshold)`)
    // 3. No matter how the user scrolls, `reachedStart` will always be true,
    //   so `onStartReachedGuarded` will never be called again
    scrollerContentKey,
  ]);

  const onEndReachedGuarded = useDeduplicateInvocationBy(
    () => scrollerContentKey,
    isEqual,
    onEndReached ?? null
  );
  const [reachedEnd, getReachedEnd] = useScrollBoundary(element, {
    isNearBoundary: withinViewportRatioOfBoundary(onEndReachedThreshold),
    side: 'bottom',
    laysOutFromEnd,
  });
  useEffect(() => {
    if (canLoadEnd && getReachedEnd()) {
      onEndReachedGuarded?.();
    } else {
      // If user scrolled away from the boundary, make sure we always allow the
      // next invocation (i.e. we never skip it).
      onEndReachedGuarded.resetDeduplicateInvocation(
        KEY_TO_PASSTHROUGH_NEXT_INVOCATION
      );
    }
  }, [
    canLoadEnd,
    getReachedEnd,
    reachedEnd,
    onEndReachedGuarded,
    // this is needed - see comment in in corresponding "reached start" code above
    scrollerContentKey,
  ]);
}

/**
 * Given a key getter and an action, returns a function that samples the key
 * getter whenever the action is invoked, and only runs the action if the key
 * has changed since the last invocation.
 * Returned callback returns true if the action was successfully called, or
 * false if it was deduplicated.
 *
 * ```ts
 * // `throttled` will only be run at max once per second
 * const throttled = useDeduplicateInvocationBy(
 *   () => Math.floor(Date.now() / 1000),
 *   doSomething
 * )
 * ```
 */
function useDeduplicateInvocationBy<Key>(
  getKey: () => Key,
  shouldSkip: (prev: Key, curr: Key) => boolean,
  callback: ((key: Key) => void) | null
): (() => boolean) & { resetDeduplicateInvocation: (key: Key) => void } {
  const lastKeyRef = useRef<[Key] | null>(null);
  // @ts-expect-error - resetDeduplicateInvocation is added below; idk how to do this in one step
  const out: (() => boolean) & {
    resetDeduplicateInvocation: (key: Key) => void;
  } = useMutableCallback(
    React.useCallback(() => {
      if (callback == null) {
        return false;
      }
      const key = getKey();
      if (
        lastKeyRef.current != null &&
        shouldSkip(lastKeyRef.current[0], key)
      ) {
        return false; // Callback already called for this key
      }
      lastKeyRef.current = [key];
      callback?.(key);
      return true; // Callback successfully called
    }, [getKey, callback, shouldSkip])
  );
  out.resetDeduplicateInvocation = React.useCallback((key: Key) => {
    lastKeyRef.current = [key];
  }, []);
  return out;
}

function useContentHeight(element: HTMLElement | null) {
  const [height, setHeight] = React.useState(0);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setHeight(entry.contentRect.height);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return height;
}

/**
 * Returns a function for `useScrollBoundary`'s `isNearBoundary` that checks
 * if the distance to the boundary is within `viewportRatio * viewportHeight`.
 * Useful for matching the behavior of `VirtualizedList`'s
 * `onStartReachedThreshold` and `onEndReachedThreshold`, which are expressed as
 * ratios of the viewport height.
 */
const withinViewportRatioOfBoundary = memoize(
  (viewportRatio: number) =>
    (distance: number, viewportHeight: number): boolean =>
      distance / viewportHeight <= viewportRatio
);
