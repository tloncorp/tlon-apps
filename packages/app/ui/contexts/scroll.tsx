import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Dimensions, Platform } from 'react-native';
import {
  Easing,
  type SharedValue,
  runOnJS,
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { clamp } from 'react-native-reanimated';

type ScrollContextTuple = [SharedValue<number>, () => void];

export type ConversationScrollToBottomControl = {
  isLoading: boolean;
  onPress: () => void;
  visible: boolean;
};

type ConversationComposerSendHandler = {
  begin: () => void;
  finish: () => void;
  isActive: () => boolean;
};
// @ts-expect-error - No other props than value are needed
const INITIAL_VALUE: ScrollContextTuple = [{ value: 0 }, () => {}];

export const ScrollContext = createContext<ScrollContextTuple>(INITIAL_VALUE);

const defaultConversationScrollViewNativeID =
  'tlon-conversation-scroll-edge-content';
const ConversationScrollViewNativeIDContext = createContext(
  defaultConversationScrollViewNativeID
);
// Scroller owns the scroll-position state, while the composer renders the
// control so all iOS actions can share one native GlassContainer. This small
// cross-tree channel keeps that presentation detail out of both components.
const ConversationScrollToBottomContext = createContext<{
  control: ConversationScrollToBottomControl | null;
  setControl: React.Dispatch<
    React.SetStateAction<ConversationScrollToBottomControl | null>
  >;
}>({ control: null, setControl: () => {} });
const ConversationComposerSendContext = createContext<{
  registerSend: (handler: ConversationComposerSendHandler) => () => void;
  beginSend: () => void;
  finishSend: () => void;
  isSendCoordinated: () => boolean;
  // The list calls `sentMessageShown` in the commit that puts a coordinated
  // send's message on screen; the composer listens to end the send there.
  registerSentMessageShown: (handler: () => void) => () => void;
  sentMessageShown: () => void;
}>({
  registerSend: () => () => {},
  beginSend: () => {},
  finishSend: () => {},
  isSendCoordinated: () => false,
  registerSentMessageShown: () => () => {},
  sentMessageShown: () => {},
});

export const useScrollContext = () => useContext(ScrollContext);
export const useConversationScrollViewNativeID = () =>
  useContext(ConversationScrollViewNativeIDContext);
export const useConversationScrollToBottomControl = () =>
  useContext(ConversationScrollToBottomContext).control;
export const useSetConversationScrollToBottomControl = () =>
  useContext(ConversationScrollToBottomContext).setControl;
export const useConversationComposerSend = () =>
  useContext(ConversationComposerSendContext);

export const useScrollDirectionTracker = ({
  setIsAtBottom: setIsAtBottomProp,
  atBottomThreshold = 1, // multiple of screen/viewport height
}: {
  setIsAtBottom?: (isAtBottom: boolean) => void;
  atBottomThreshold?: number;
} = {}) => {
  const [scrollValue] = useScrollContext();
  const previousScrollValue = useSharedValue(0);
  const previousAtBottom = useSharedValue(true);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const viewportHeight = useViewportHeight();

  const AT_BOTTOM_THRESHOLD = useMemo(
    () => viewportHeight * atBottomThreshold,
    [viewportHeight, atBottomThreshold]
  );

  useEffect(() => {
    setIsAtBottomProp?.(isAtBottom);
  }, [isAtBottom, setIsAtBottomProp]);

  const scrollHandler = useAnimatedScrollHandler((event) => {
    const distanceFromBottom = event.contentOffset.y;

    if (
      distanceFromBottom < 0 ||
      distanceFromBottom > event.contentSize.height
    ) {
      return;
    }

    scrollValue.value = clamp(
      scrollValue.value +
        (distanceFromBottom - previousScrollValue.value) / 200,
      0,
      1
    );

    previousScrollValue.value = distanceFromBottom;

    const atBottom = distanceFromBottom <= AT_BOTTOM_THRESHOLD;

    if (previousAtBottom.value !== atBottom) {
      previousAtBottom.value = atBottom;
      runOnJS(setIsAtBottom)(atBottom);
    }
  });

  return useMemo(
    () => ({
      onScroll: scrollHandler,
      isAtBottom,
    }),
    [scrollHandler, isAtBottom]
  );
};

function useViewportHeight() {
  const [height, setHeight] = useState(
    Platform.OS === 'web' ? window.innerHeight : Dimensions.get('window').height
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      const handleResize = () => setHeight(window.innerHeight);
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }
  }, []);

  return height;
}

export const ScrollContextProvider: React.FC<React.PropsWithChildren> = ({
  children,
}) => {
  const scrollValue = useSharedValue(0);
  const composerSendHandler = useRef<ConversationComposerSendHandler | null>(
    null
  );
  const sentMessageShownHandler = useRef<(() => void) | null>(null);
  const scrollViewNativeID = `${defaultConversationScrollViewNativeID}-${useId()}`;
  const [scrollToBottomControl, setScrollToBottomControl] =
    useState<ConversationScrollToBottomControl | null>(null);

  const handleReset = useCallback(() => {
    scrollValue.value = withTiming(0, {
      duration: 150,
      easing: Easing.out(Easing.cubic),
    });
  }, [scrollValue]);

  const contextValue = useMemo(
    () => [scrollValue, handleReset] as ScrollContextTuple,
    [scrollValue, handleReset]
  );
  const scrollToBottomContextValue = useMemo(
    () => ({
      control: scrollToBottomControl,
      setControl: setScrollToBottomControl,
    }),
    [scrollToBottomControl]
  );
  const composerSendContextValue = useMemo(
    () => ({
      registerSend: (handler: ConversationComposerSendHandler) => {
        composerSendHandler.current = handler;
        return () => {
          if (composerSendHandler.current === handler) {
            composerSendHandler.current = null;
          }
        };
      },
      beginSend: () => composerSendHandler.current?.begin(),
      finishSend: () => composerSendHandler.current?.finish(),
      isSendCoordinated: () => composerSendHandler.current?.isActive() ?? false,
      registerSentMessageShown: (handler: () => void) => {
        sentMessageShownHandler.current = handler;
        return () => {
          if (sentMessageShownHandler.current === handler) {
            sentMessageShownHandler.current = null;
          }
        };
      },
      sentMessageShown: () => sentMessageShownHandler.current?.(),
    }),
    []
  );

  return (
    <ConversationScrollToBottomContext.Provider
      value={scrollToBottomContextValue}
    >
      <ConversationComposerSendContext.Provider
        value={composerSendContextValue}
      >
        <ConversationScrollViewNativeIDContext.Provider
          value={scrollViewNativeID}
        >
          <ScrollContext.Provider value={contextValue}>
            {children}
          </ScrollContext.Provider>
        </ConversationScrollViewNativeIDContext.Provider>
      </ConversationComposerSendContext.Provider>
    </ConversationScrollToBottomContext.Provider>
  );
};
