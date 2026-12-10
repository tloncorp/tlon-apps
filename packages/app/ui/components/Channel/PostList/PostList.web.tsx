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
  PostWithNeighbors,
  usePostListBottomCallbacks,
} from './shared';

const FORCE_MANUAL_SCROLL_ANCHORING: boolean = false;
const isWithinAnchorDistance = (distance: number) => distance < 100;
const IS_FIREFOX = navigator.userAgent.includes('Firefox');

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
      postsWithNeighbors,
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

    const orderedData = postsWithNeighbors;

    useScrollToAnchorOnMount({
      anchor,
      scrollerRef,
      anchorToEnd,
      onScrollCompleted: onInitialScrollCompleted,
      onScrollPending: onInitialScrollPending,
      contentKey: `${orderedData.length}:${orderedData[0]?.post.id ?? ''}:${orderedData[orderedData.length - 1]?.post.id ?? ''}`,
      initializationKey: getPostListScopeKey(channel.id, anchor),
    });

    useManualScrollAnchoring({
      scrollerRef,
      scrollerContentContainerRef,
      scrollerContentsKey: orderedData,
      needsAnchoring: React.useCallback(
        (
          prev: typeof orderedData,
          next: typeof orderedData,
          scrollTop: number
        ) => {
          // https://caniuse.com/css-overflow-anchor
          const supportsScrollAnchoring = FORCE_MANUAL_SCROLL_ANCHORING
            ? false
            : CSS.supports('overflow-anchor', 'auto');

          if (supportsScrollAnchoring) {
            // If the browser natively implements scroll anchoring, use that
            // implementation whenever possible. The case that browser-based
            // scroll anchoring doesn't cover is when the user is already scrolled
            // all the way to the top and more content loads in at the top (e.g.
            // backfilling): in this case, we need to manually anchor the scroll.
            return (
              scrollTop === 0 && prev.at(0)?.post.id !== next.at(0)?.post.id
            );
          } else {
            // If native scroll anchoring isn't available, manually anchor
            // scroll every time the scroll height changes.
            //
            // We still only want to change scroll position when content above
            // the viewport changed (pushing content down) - we avoid jumping
            // in other cases by referencing a visible "anchor item", using the
            // below `getAnchorItem`.
            return true;
          }
        },
        []
      ),

      getAnchorItem: React.useCallback(() => {
        const scroller = scrollerRef.current!;
        const container =
          scrollerContentContainerRef.current!.firstElementChild!;
        const rows = container.children;
        // Rows are rendered in visual order. Find the row crossing the top
        // without scanning the entire loaded history on every scroll.
        let low = 0;
        let high = rows.length;
        const top = scroller.getBoundingClientRect().top;
        while (low < high) {
          const middle = (low + high) >>> 1;
          if (rows[middle].getBoundingClientRect().bottom <= top) {
            low = middle + 1;
          } else {
            high = middle;
          }
        }
        const item = rows[low] as HTMLElement | undefined;
        return item?.dataset.postid
          ? { key: item.dataset.postid, offset: item.offsetTop }
          : null;
      }, []),
    });

    const scrollHeight =
      useTrackContentRect(scrollerContentContainerRef.current)?.height ?? 0;
    useBoundaryCallbacks({
      element: scrollerRef.current,
      onEndReached,
      onEndReachedThreshold,
      onStartReached,
      onStartReachedThreshold,
      scrollerContentKey: scrollHeight,
    });

    const [insideScrolledToBottomBoundary] = useScrollBoundary(
      scrollerRef.current,
      {
        isNearBoundary: anchorToEnd
          ? isWithinAnchorDistance
          : withinViewportRatioOfBoundary(onScrolledToBottomThreshold),
        side: 'bottom',
      }
    );
    usePostListBottomCallbacks(insideScrolledToBottomBoundary, {
      onScrolledToBottom,
      onScrolledAwayFromBottom,
    });

    const viewportHeight =
      useTrackContentRect(scrollerRef.current)?.height ?? 0;

    const scrollerContentsKey = useIdentityHash(
      scrollHeight,
      orderedData,
      // HACK: When the viewport shrinks in height, the browser prioritizes
      // anchoring the content at the top of the viewport - so the content at
      // the bottom of the viewport gets hidden "under the fold." To avoid
      // this, we want to trigger "stick-to-anchor-edge" when the viewport
      // height changes. This works for Chrome and Safari.
      //
      // Firefox triggers a mysterious scroll on the next keypress after
      // the viewport height changes, which causes the scroll to unstick from
      // bottom - not great!
      // On Firefox, if we just avoid sticking to bottom while viewport is
      // resizing, we keep stuck to the bottom _after_ the send (although the
      // chat gets hidden during drafting), which is better than unsticking.
      IS_FIREFOX ? undefined : viewportHeight
    );
    const hasInFlightPost = React.useMemo(
      () =>
        postsWithNeighbors.some(
          (x) =>
            x.post.deliveryStatus === 'pending' ||
            x.post.deliveryStatus === 'enqueued'
        ),
      [postsWithNeighbors]
    );
    useStickToAnchorEdge({
      scrollerContentsKey,
      scrollerRef,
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
      disable: hasNewerPosts && !hasInFlightPost,
    });

    React.useImperativeHandle(forwardedRef, () => ({
      scrollToStart: ({ animated = true }) => {
        if (scrollerRef.current) {
          scrollerRef.current.scrollTo({
            top: 0,
            behavior: animated ? 'smooth' : 'instant',
          });
        }
      },
      scrollToEnd: ({ animated = true }) => {
        if (scrollerRef.current) {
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
          element.scrollIntoView({
            block: 'center',
            behavior: animated ? 'smooth' : 'instant',
          });
        }
      },
    }));

    return (
      <View style={[{ flex: 1 }, style]}>
        <div
          ref={scrollerRef}
          style={{
            flex: 1,
            overflowY: scrollEnabled ? 'auto' : 'hidden',
            overflowAnchor: FORCE_MANUAL_SCROLL_ANCHORING ? 'none' : undefined,
          }}
        >
          <div
            ref={scrollerContentContainerRef}
            style={{
              display: 'flex',
              minHeight: '100%',
              flexDirection: 'column',
              alignItems: 'stretch',
              justifyContent: anchorToEnd ? 'flex-end' : 'flex-start',
            }}
          >
            <View style={contentContainerStyle}>
              {listHeaderComponent}
              {orderedData.map((item, index) => (
                <PostListItem key={item.post.id} item={item} index={index}>
                  {renderItem({ item, index })}
                </PostListItem>
              ))}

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

function PostListItem({
  item,
  index,
  children,
}: React.PropsWithChildren<{
  item: PostWithNeighbors;
  index: number;
}>) {
  return (
    <div
      data-postid={item.post.id}
      // Used when determining minVisibleIndex
      data-itemindex={index}
      style={{
        // Without this, our ChatMessageActions trigger button can add to the
        // scroll height, causing jumps to scroll height on message hover.
        contain: 'layout',
      }}
    >
      {children}
    </div>
  );
}

function isElementScrolledNearTop(
  element: HTMLElement,
  isNearBoundary: (distance: number, viewportHeight: number) => boolean
): boolean {
  const distanceFromTop = element.scrollTop;
  const viewportHeight = element.clientHeight;
  const isNearTop = isNearBoundary(distanceFromTop, viewportHeight);
  return isNearTop;
}
function isElementScrolledNearBottom(
  element: HTMLElement,
  isNearBoundary: (distance: number, viewportHeight: number) => boolean
): boolean {
  const distanceFromBottom =
    element.scrollHeight - (element.scrollTop + element.clientHeight);
  const viewportHeight = element.clientHeight;
  const isNearBottom = isNearBoundary(distanceFromBottom, viewportHeight);
  return isNearBottom;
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
  }: {
    isNearBoundary: (distance: number, viewportHeight: number) => boolean;
    side: 'top' | 'bottom';
  }
) {
  const checkInsideBoundary = React.useCallback(() => {
    if (element == null) {
      return null;
    }
    const check =
      side === 'top' ? isElementScrolledNearTop : isElementScrolledNearBottom;
    return check(element, isNearBoundary);
  }, [element, side, isNearBoundary]);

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

class ManualScrollAnchorCoordinator<ContentKey, ItemKey> {
  private resizeObserver: ResizeObserver | null = null;

  /**
   * Value of content key when scroll offset was last applied.
   * Since `null` could be a valid `ContentKey` value, use an ad-hoc box type - null is empty.
   */
  private previousKey: [ContentKey] | null = null;
  private currentKey: [ContentKey] | null = null;

  private anchorItem: { offset: number; key: ItemKey } | null = null;

  constructor(
    public scroller: HTMLElement,
    public contentContainer: HTMLElement,
    public checkNeedsAnchor: (
      prevKey: ContentKey,
      nextKey: ContentKey,
      /** Scroll offset of anchoring scroll element */
      scrollTop: number
    ) => boolean,

    /** Return info about a list item that should maintain its visible position
     * in case of a scroll height change (ideally the currently "most visible" item). */
    public getAnchorItem: () => {
      /** How far from the top of the scroll (i.e. `offsetTop`) is this item? */
      offset: number;
      key: ItemKey;
    } | null,
    public getItemOffsetAtKey: (key: ItemKey) => number | null
  ) {}

  setContentKey(contentKey: ContentKey) {
    this.currentKey = [contentKey];
  }

  install() {
    if (this.contentContainer == null) {
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === this.contentContainer) {
          this.checkAndApplyScrollOffset();
        }
      }
    });
    resizeObserver.observe(this.contentContainer);

    this.resizeObserver = resizeObserver;

    this.updateAnchorItem();
    this.scroller.addEventListener('scroll', this.updateAnchorItem, {
      passive: true,
    });
  }

  uninstall() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.scroller.removeEventListener('scroll', this.updateAnchorItem);
    this.previousKey = null;
  }

  private updateAnchorItem = () => {
    this.anchorItem = this.getAnchorItem();
  };

  private checkAndApplyScrollOffset() {
    const previousKey = this.previousKey;
    const currentKey = this.currentKey;
    this.previousKey = currentKey;

    if (
      previousKey == null ||
      currentKey == null ||
      this.scroller == null ||
      this.checkNeedsAnchor == null
    ) {
      return;
    }

    const needsAnchor = this.checkNeedsAnchor(
      previousKey[0],
      currentKey[0],
      this.scroller.scrollTop
    );

    if (needsAnchor) {
      // To determine the scroll offset to apply, we'll find the change in
      // position of the `anchorItem` that we recorded on the last pass of
      // `checkAndApplyScrollOffset`. Scrolling by that amount should make
      // `anchorItem` maintain its position w.r.t. the viewport.
      const prevAnchorItem = this.anchorItem;

      if (prevAnchorItem != null) {
        // y-position of the previously-stored anchor item
        const prevAnchorCurrentOffset = this.getItemOffsetAtKey(
          prevAnchorItem.key
        );
        if (prevAnchorCurrentOffset != null) {
          const scrollHeightChange =
            prevAnchorCurrentOffset - prevAnchorItem.offset;

          this.scroller.scrollBy({
            top: scrollHeightChange,
            behavior: 'instant',
          });
        }
      }
    }

    // Store info about an anchor item that we'll use on next manual anchor.
    this.updateAnchorItem();
  }
}

function useManualScrollAnchoring<Data>({
  scrollerRef,
  scrollerContentContainerRef,
  scrollerContentsKey,
  needsAnchoring: checkNeedsAnchor,
  getAnchorItem,
}: {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  scrollerContentContainerRef: React.RefObject<HTMLDivElement | null>;
  /** This value must change when the scroll height of the scroller changes */
  scrollerContentsKey: Data;
  needsAnchoring: (
    prevKey: Data,
    nextKey: Data,
    /** Scroll offset of anchoring scroll element */
    scrollTop: number
  ) => boolean;
  /** See `ManualScrollAnchorCoordinator.getAnchorItem` */
  getAnchorItem: () => { offset: number; key: string } | null;
}) {
  const coordinator = useRef(
    new ManualScrollAnchorCoordinator(
      scrollerRef.current!,
      scrollerContentContainerRef.current!,
      checkNeedsAnchor,
      getAnchorItem,
      (key) => {
        const item = scrollerContentContainerRef.current!.querySelector(
          `[data-postid="${key}"]`
        );
        if (!(item instanceof HTMLElement)) {
          return null;
        }
        return item.offsetTop;
      }
    )
  );

  useEffect(() => {
    const coord = coordinator.current;
    coord.scroller = scrollerRef.current!;
    coord.contentContainer = scrollerContentContainerRef.current!;
    coord.install();
    return () => coord.uninstall();
  }, [scrollerContentContainerRef, scrollerRef]);

  coordinator.current?.setContentKey(scrollerContentsKey);
}

function useStickToAnchorEdge({
  anchorToEnd,
  scrollerContentsKey,
  scrollerRef,
  disable,
}: {
  anchorToEnd: boolean;
  /** This value must change when the scroll height of the scroller changes */
  scrollerContentsKey: unknown;
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  disable: boolean;
}) {
  const shouldStickToAnchorRef = useRef(false);

  const [isAtAnchor] = useScrollBoundary(scrollerRef.current, {
    isNearBoundary: isWithinAnchorDistance,
    side: anchorToEnd ? 'bottom' : 'top',
  });

  // Use useLayoutEffect (not useEffect) so the sticky flag is updated
  // synchronously before the scroll-to-bottom layoutEffect reads it.
  // With useEffect, the flag could be set to false between renders during
  // a message burst, causing the scroll to stop tracking.
  useLayoutEffect(() => {
    shouldStickToAnchorRef.current = !disable && isAtAnchor;
  }, [isAtAnchor, disable]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!shouldStickToAnchorRef.current || scroller == null) {
      return;
    }
    scroller.scrollTo({ top: anchorToEnd ? scroller.scrollHeight : 0 });
  }, [anchorToEnd, scrollerRef, scrollerContentsKey]);
}

function useScrollToAnchorOnMount({
  anchor,
  scrollerRef,
  anchorToEnd,
  onScrollCompleted,
  onScrollPending,
  contentKey,
  initializationKey,
}: {
  anchor: ScrollAnchor | null | undefined;
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  anchorToEnd: boolean;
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
      if (anchorToEnd) {
        scroller.scrollTo({ top: scroller.scrollHeight });
      }
      needsInitialScrollRef.current = false;
      onScrollCompleted?.();
      return;
    }

    const anchorElement = scroller.querySelector(
      `[data-postid="${anchor.postId}"]`
    );
    if (anchorElement) {
      anchorElement.scrollIntoView({ block: 'center', behavior: 'instant' });
      needsInitialScrollRef.current = false;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      onScrollCompleted?.();
    }
    // else: element not in DOM yet — do nothing, wait for next contentKey change
  }, [scrollerRef, anchor, anchorToEnd, onScrollCompleted, contentKey]);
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
  onEndReached,
  onEndReachedThreshold,
  onStartReached,
  onStartReachedThreshold,
  scrollerContentKey,
}: {
  element: HTMLElement | null;
  onEndReached?: () => void;
  onEndReachedThreshold: number;
  onStartReached?: () => void;
  onStartReachedThreshold: number;
  /**
   * should change when the content of the scroller changes.
   */
  scrollerContentKey: unknown;
}) {
  const onStartReachedGuarded = useDeduplicateInvocationBy(
    () => scrollerContentKey,
    isEqual,
    onStartReached ?? null
  );
  const [reachedStart, getReachedStart] = useScrollBoundary(element, {
    isNearBoundary: withinViewportRatioOfBoundary(onStartReachedThreshold),
    side: 'top',
  });
  useEffect(() => {
    if (getReachedStart() ?? false) {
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
  });
  useEffect(() => {
    if (getReachedEnd() ?? false) {
      onEndReachedGuarded?.();
    } else {
      // If user scrolled away from the boundary, make sure we always allow the
      // next invocation (i.e. we never skip it).
      onEndReachedGuarded.resetDeduplicateInvocation(
        KEY_TO_PASSTHROUGH_NEXT_INVOCATION
      );
    }
  }, [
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

function useTrackContentRect(element: HTMLElement | null) {
  const [contentRect, setContentRect] = React.useState<DOMRectReadOnly | null>(
    null
  );
  const resizeObserver = React.useMemo(
    () =>
      new ResizeObserver((entries) => {
        for (const entry of entries) {
          if (entry.target === element) {
            setContentRect(entry.contentRect);
          }
        }
      }),
    [element]
  );
  useEffect(() => {
    if (element) {
      resizeObserver.observe(element);
      return () => resizeObserver.unobserve(element);
    }
  }, [resizeObserver, element]);
  return contentRect;
}

// returns a value with a new identity whenever any of the deps' identities change
function useIdentityHash(...deps: unknown[]): unknown {
  const [hash, newHash] = React.useReducer((x) => x + 1, 0);
  const prevDepsRef = useRef(deps);
  useEffect(() => {
    if (prevDepsRef.current.length !== deps.length) {
      prevDepsRef.current = deps;
      newHash();
      return;
    }
    for (let i = 0; i < deps.length; i++) {
      if (prevDepsRef.current[i] !== deps[i]) {
        prevDepsRef.current = deps;
        newHash();
        return;
      }
    }
  }, [deps]);
  return hash;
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
