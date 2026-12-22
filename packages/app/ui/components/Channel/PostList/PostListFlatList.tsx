import * as React from 'react';
import { useMemo } from 'react';
import { Platform, type ScrollViewInstance } from 'react-native';
import { KeyboardChatScrollView } from 'react-native-keyboard-controller';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useConversationScrollViewNativeID,
  useScrollDirectionTracker,
} from '../../../contexts/scroll';
import { useAnchorScrollLock } from '../useAnchorScrollLock';
import {
  PostListComponent,
  PostListMethods,
  type ConversationRow,
  findPostRowIndex,
  getPostListKey,
  usePostListBottomCallbacks,
} from './shared';

function getPostId(row: ConversationRow) {
  if (row.kind === 'activity') {
    return getPostListKey(row);
  }
  const { post } = row;
  return post.id;
}

/**
 * The scroll view of a post's page. Its composer rises over the list with the
 * keyboard, so the list makes the same room below its comments, and moves up
 * with the composer when it was showing the last one.
 */
function CommentsScrollView(
  props: React.ComponentProps<typeof KeyboardChatScrollView>
) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardChatScrollView
      {...props}
      keyboardLiftBehavior="whenAtEnd"
      offset={bottom}
    />
  );
}

function renderCommentsScrollView(
  props: React.ComponentProps<typeof KeyboardChatScrollView>
) {
  return <CommentsScrollView {...props} />;
}

export const PostList: PostListComponent = React.forwardRef(
  (
    {
      rows,
      collectionLayoutType,
      scrollEnabled = true,
      numColumns,
      contentContainerStyle,
      columnWrapperStyle,
      style,
      renderItem,
      renderEmptyComponent,
      onStartReached,
      onStartReachedThreshold,
      onEndReached,
      onEndReachedThreshold,
      anchor,
      onInitialScrollCompleted,
      onScrolledToBottom,
      onScrolledToBottomThreshold = 1,
      onScrolledAwayFromBottom,
      listHeaderComponent,
      listBottomComponent,
    },
    forwardedRef
  ) => {
    const listRef =
      React.useRef<React.ElementRef<typeof Animated.FlatList>>(null);
    // A gallery or notebook post's page: the post, then its comments.
    const showsComments = collectionLayoutType === 'compact-list-bottom-to-top';
    const scrollViewNativeID = useConversationScrollViewNativeID();
    const selectedAnchor = anchor?.type === 'selected' ? anchor : null;
    const insets = useSafeAreaInsets();
    const scrollIndicatorInsets = React.useMemo(() => {
      return {
        top: 0,
        bottom: insets.bottom,
      };
    }, [insets.bottom]);

    const {
      readyToDisplayPosts,
      // setNeedsScrollToAnchor,
      // setDidAnchorSearchTimeout,
      scrollerItemProps: anchorScrollLockScrollerItemProps,
      flatlistProps: anchorScrollLockFlatlistProps,
    } = useAnchorScrollLock({
      posts: rows.flatMap((x) => (x.kind === 'post' ? [x.post] : [])),
      anchor: selectedAnchor,
      flatListRef: listRef,
      columnsCount: numColumns,
    });

    React.useEffect(() => {
      if (readyToDisplayPosts) {
        onInitialScrollCompleted?.();
      }
    }, [readyToDisplayPosts, onInitialScrollCompleted]);

    const { onScroll: handleScroll, isAtBottom } = useScrollDirectionTracker({
      atBottomThreshold: onScrolledToBottomThreshold,
    });
    usePostListBottomCallbacks(isAtBottom, {
      onScrolledToBottom,
      onScrolledAwayFromBottom,
    });

    const renderItemWithExtraProps = React.useCallback<typeof renderItem>(
      ({ item, index }) =>
        renderItem({
          item: {
            ...item,
            ...anchorScrollLockScrollerItemProps,
          },
          index,
        }),
      [anchorScrollLockScrollerItemProps, renderItem]
    );

    // FlatList's own scrollToEnd leaves out the room the scroll view makes for
    // the keyboard.
    const scrollToContentEnd = React.useCallback((animated?: boolean) => {
      const scrollView = listRef.current?.getNativeScrollRef() as
        | ScrollViewInstance
        | null
        | undefined;
      scrollView?.scrollToEnd({ animated });
    }, []);

    // The content only reaches as far as the rows drawn so far, so a scroll to
    // the end carries on as more are drawn, until the reader takes over.
    const followsEndRef = React.useRef<{ animated?: boolean } | null>(null);
    const handleContentSizeChange = React.useCallback(() => {
      if (followsEndRef.current) {
        scrollToContentEnd(followsEndRef.current.animated);
      }
    }, [scrollToContentEnd]);
    const handleAnchorScrollBeginDrag =
      anchorScrollLockFlatlistProps.onScrollBeginDrag;
    const handleScrollBeginDrag = React.useCallback(() => {
      followsEndRef.current = null;
      handleAnchorScrollBeginDrag();
    }, [handleAnchorScrollBeginDrag]);

    React.useImperativeHandle(
      forwardedRef,
      (): PostListMethods => ({
        scrollToStart: (opts) => {
          followsEndRef.current = null;
          if (listRef.current) {
            listRef.current.scrollToOffset({
              offset: 0,
              animated: opts.animated,
            });
          }
        },
        scrollToEnd: (opts) => {
          followsEndRef.current = opts;
          scrollToContentEnd(opts.animated);
        },
        scrollToPost: ({ postId, animated, viewPosition }) => {
          followsEndRef.current = null;
          const rawIndex = findPostRowIndex(rows, postId);
          if (listRef.current && rawIndex !== -1) {
            listRef.current.scrollToIndex({
              index:
                numColumns > 1 ? Math.floor(rawIndex / numColumns) : rawIndex,
              animated,
              viewPosition,
            });
          }
        },
      })
    );

    const listStyle = useMemo(() => {
      return [style, readyToDisplayPosts ? null : { opacity: 0 }];
    }, [readyToDisplayPosts, style]);

    return (
      <Animated.FlatList<ConversationRow>
        ref={listRef}
        testID={scrollViewNativeID}
        data={rows}
        scrollEnabled={scrollEnabled}
        renderItem={renderItemWithExtraProps}
        ListEmptyComponent={renderEmptyComponent}
        // A comment keeps its row when the host confirms it.
        keyExtractor={showsComments ? getPostListKey : getPostId}
        {...(showsComments
          ? {
              renderScrollComponent: renderCommentsScrollView,
              keyboardDismissMode:
                Platform.OS === 'ios' ? 'interactive' : 'on-drag',
              keyboardShouldPersistTaps: 'handled',
            }
          : {
              keyboardDismissMode: 'on-drag',
              // Conversation composers float above these fallback notebook/gallery
              // lists, so iOS must add the keyboard to the scrollable inset too.
              automaticallyAdjustKeyboardInsets: Platform.OS === 'ios',
            })}
        contentContainerStyle={contentContainerStyle}
        columnWrapperStyle={
          // FlatList raises an error if `columnWrapperStyle` is provided
          // with numColumns=1, even if the style is empty
          Object.keys(columnWrapperStyle || {}).length === 0
            ? undefined
            : columnWrapperStyle
        }
        ListFooterComponent={listBottomComponent}
        ListHeaderComponent={listHeaderComponent}
        maxToRenderPerBatch={15}
        windowSize={11}
        numColumns={numColumns}
        style={listStyle}
        onEndReached={onEndReached}
        onEndReachedThreshold={onEndReachedThreshold}
        onStartReached={onStartReached}
        onStartReachedThreshold={onStartReachedThreshold}
        scrollIndicatorInsets={scrollIndicatorInsets}
        automaticallyAdjustsScrollIndicatorInsets={false}
        onScroll={handleScroll}
        onContentSizeChange={handleContentSizeChange}
        {...anchorScrollLockFlatlistProps}
        onScrollBeginDrag={handleScrollBeginDrag}
      />
    );
  }
);
PostList.displayName = 'PostListFlatList';
