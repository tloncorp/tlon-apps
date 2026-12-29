import { isValidUrl, makePrettyTimeFromMs } from '@tloncorp/api/lib/utils';
import {
  AnalyticsEvent,
  createDevLogger,
  trackEvent,
  useMutableCallback,
} from '@tloncorp/shared';
import * as db from '@tloncorp/shared/db';
import type * as cn from '@tloncorp/shared/logic';
import {
  ForwardingProps,
  GestureTrigger,
  Icon,
  Image,
  Pressable,
  Text,
  useCopy,
} from '@tloncorp/ui';
import { ImageLoadEventData } from 'expo-image';
import { clamp, throttle } from 'lodash';
import React, {
  ComponentProps,
  type ComponentPropsWithoutRef,
  type ForwardRefExoticComponent,
  type RefAttributes,
  ComponentType,
  PropsWithChildren,
  createContext,
  memo,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Linking,
  Platform,
  View as RNView,
  type ViewInstance,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import {
  ScrollView as GHScrollView,
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import { ScrollView, View, ViewStyle, XStack, YStack, styled } from 'tamagui';

import { useNowPlayingController } from '../../contexts/nowPlaying';
import { Waveform } from '../AudioRecorder/Waveform';
import { Reference } from '../ContentReference/Reference';
import {
  ContentReferenceLoaderComponent,
  ContentReferenceLoaderProps,
} from '../ContentReference/types';
import { FileUploadPreview } from '../FileUploadPreview';
import { HighlightedCode } from '../HighlightedCodeLoader';
import { VideoPreview } from '../VideoPreview';
import { A2UIBlock } from './A2UIBlock';
import { BrowserCardBlock } from '../../../features/browser/BrowserCard';
import { BlockquoteSideBorder } from './BlockquoteSideBorder';
import { InlineRenderer } from './InlineRenderer';
import {
  resolveConstrainedImageSize,
  resolveImageMaxHeight,
  shouldMeasureColumn,
} from './imageSizing';
import { ContentContext, useContentContext } from './contentUtils';

// Tamagui's native ref type names the RN component, but mounted views expose measure.
const MeasurableView = View as ForwardRefExoticComponent<
  ComponentPropsWithoutRef<typeof View> &
    RefAttributes<Pick<ViewInstance, 'measure'>>
>;

export const IsInsideReferenceContext = createContext(false);
// Provides the ContentReferenceLoader component to BlockRenderer without
// creating a circular import. Set once at the app root via ContentReferenceLoaderProvider.
// (This is a genuine circular dependency since a reference can render content that renders a reference.)
export const ContentReferenceContext =
  createContext<ContentReferenceLoaderComponent | null>(null);

export const DUMMY_WAVEFORM_VALUES = [
  1, 0.5, 1, 0.2, 0.8, 0.4, 0.6, 0.3, 0.7, 0.1, 0.9, 0.5, 1, 0.4, 0.6,
];

const WAVEFORM_CANDLE_WIDTH = 3;
const WAVEFORM_CANDLE_SPACING = 1;

export const BlockWrapper = styled(View, {
  name: 'ContentBlock',
  context: ContentContext,
  padding: '$l',
  cursor: 'default',
  variants: {
    isNotice: {
      true: {
        paddingLeft: '$4xl',
        paddingRight: '$4xl',
        width: '100%',
        alignItems: 'center',
      },
    },
    type: {} as Record<cn.BlockData['type'], ViewStyle>,
  } as const,
});

export function ListBlock({
  block,
  ...props
}: { block: cn.ListBlockData } & Omit<
  ComponentProps<typeof ListNode>,
  'node' | 'indentChildren'
>) {
  return <ListNode node={block.list} {...props} />;
}

// Contract: a tasklist list's children MAY lack a task inline — GFM permits
// mixing plain and task items, the converter preserves that faithfully, and
// remark re-merges adjacent lists so the wire cannot avoid the mixed shape.
// Such children get a plain bullet; task items draw their own checkbox via
// InlineTask, so their outer marker stays suppressed.
export function listItemMarkerType(
  listType: 'ordered' | 'unordered' | 'tasklist',
  child: cn.ListData
): 'ordered' | 'unordered' | 'tasklist' {
  if (listType !== 'tasklist') return listType;
  const hasTask = child.content.some((inline) => inline.type === 'task');
  return hasTask ? 'tasklist' : 'unordered';
}

function ListNode({
  node,
  indentChildren = false,
}: {
  node: cn.ListData;
  // A nested level is normally offset by its parent's marker column. Task
  // items draw no marker (the checkbox is inline), so their children need
  // their own indent or they render flush with the parent.
  indentChildren?: boolean;
} & ComponentProps<typeof View>) {
  return (
    <View flex={1}>
      {node.content.length ? (
        <LineRenderer trimmed={false} inlines={node.content} />
      ) : null}
      {node.children?.map((childNode, i) => {
        const markerType = listItemMarkerType(
          node.type ?? 'unordered',
          childNode
        );
        return (
          <XStack
            key={i}
            gap="$m"
            paddingLeft={indentChildren ? '$xl' : undefined}
          >
            <ListItemMarker index={i} type={markerType} />
            <ListNode
              node={childNode}
              indentChildren={markerType === 'tasklist'}
            />
          </XStack>
        );
      })}
    </View>
  );
}

function ListItemMarker({
  type,
  index,
}: {
  type: 'ordered' | 'unordered' | 'tasklist';
  index: number;
}) {
  switch (type) {
    case 'ordered':
      return <TextContent trimmed={false}>{index + 1}.</TextContent>;
    case 'unordered':
      return <TextContent trimmed={false}>•︎</TextContent>;
    case 'tasklist':
      // We return null here because the tasklist marker is rendered in the
      // InlineTask component in the InlineRenderer
      return null;
  }
}

/**
 * Renders a list of inlines as a single line of text (can be broken up by line breaks)
 */
export const LineRenderer = memo(function LineRendererComponent({
  inlines,
  ...props
}: {
  inlines: cn.InlineData[];
  color?: string;
  trimmed?: boolean;
} & ComponentProps<typeof TextContent>) {
  return (
    // Spread color prop as undefined value will override when we don't want it to
    <TextContent {...props}>
      {inlines.map((child, i) => {
        return <InlineRenderer key={i} inline={child} />;
      })}
    </TextContent>
  );
});

function TextContent(props: ComponentProps<typeof LineText>) {
  const context = useContentContext();
  const TextComponent =
    useContext(BlockRendererContext)?.renderers?.lineText ?? LineText;
  const defaultProps =
    useContext(BlockRendererContext)?.settings?.lineText ?? {};

  return (
    <TextComponent {...defaultProps} {...props} isNotice={context.isNotice} />
  );
}

export const LineText = styled(Text, {
  color: '$primaryText',
  size: '$body',
  context: ContentContext,
  userSelect: 'text',
  cursor: 'text',
  variants: {
    isNotice: {
      true: {
        color: '$tertiaryText',
        size: '$label/m',
        textAlign: 'center',
      },
    },
  } as const,
});

export function CodeBlock({
  block,
  highlight = true,
  textProps,
  ...props
}: { block: cn.CodeBlockData } & ComponentProps<typeof Reference.Frame> & {
    highlight?: boolean;
    textProps?: ComponentProps<typeof Text>;
  }) {
  const { doCopy, didCopy } = useCopy(block.content);
  const handleStartShouldSetResponder = useCallback(() => true, []);

  return (
    <Reference.Frame {...props}>
      <Reference.Header paddingVertical="$l">
        <Reference.Title>
          <Reference.TitleText>{'Code'}</Reference.TitleText>
        </Reference.Title>
        <Reference.TitleText onPress={doCopy}>
          {didCopy ? 'Copied' : 'Copy'}
        </Reference.TitleText>
      </Reference.Header>
      <ScrollView horizontal>
        <Reference.Body
          pointerEvents="auto"
          // Hack to prevent touch events from being eaten by Pressables higher
          // in the stack.
          onStartShouldSetResponder={handleStartShouldSetResponder}
        >
          <Text size={'$mono/m'} padding="$l" {...textProps}>
            {highlight ? (
              <HighlightedCode code={block.content} lang={block.lang} />
            ) : (
              block.content
            )}
          </Text>
        </Reference.Body>
      </ScrollView>
    </Reference.Frame>
  );
}

export function ParagraphBlock({
  block,
  ...props
}: { block: cn.ParagraphBlockData } & Omit<
  ComponentProps<typeof LineRenderer>,
  'inlines'
>) {
  return <LineRenderer inlines={block.content} {...props} />;
}

export function ReferenceBlock({
  block,
  ...props
}: {
  block: cn.ReferenceBlockData;
} & Omit<ContentReferenceLoaderProps, 'reference'>) {
  const isInsideReference = useContext(IsInsideReferenceContext);
  const ReferenceLoader = useContext(ContentReferenceContext);

  if (isInsideReference) {
    return null;
  }

  if (!ReferenceLoader) {
    console.warn(
      'ReferenceBlock rendered without a ReferenceLoader in context'
    );
    return null;
  }

  return <ReferenceLoader reference={block} {...props} />;
}

export function VoiceMemoBlock({
  block,
  ...props
}: { block: cn.VoiceMemoBlockData } & ComponentProps<typeof Reference.Frame>) {
  const {
    togglePlayback,
    seekTo,
    beginScrub,
    endScrub,
    progress,
    status,
    isThisSourceLoaded,
  } = useNowPlayingController({ sourceUri: block.voiceMemo.fileUri });

  const waveformWidthRef = useRef(0);
  const seekToWaveformX = useMutableCallback((x: number) => {
    const width = waveformWidthRef.current;
    // the loaded duration can be 0 before expo-audio has determined it; fall
    // back to the memo's metadata duration
    const loadedDuration =
      progress?.loadState === 'loaded' && isThisSourceLoaded
        ? progress.duration
        : 0;
    const duration =
      loadedDuration > 0 ? loadedDuration : (block.voiceMemo.duration ?? 0);
    if (duration === 0 || width <= 0) {
      return;
    }
    // The waveform draws whole candles only, so its drawn strip can be
    // narrower than the container; map the gesture over the strip so
    // positions line up with the candles. The last candle ends one spacing
    // short of the candle slots, so drop the trailing spacing.
    const candleSize = WAVEFORM_CANDLE_WIDTH + WAVEFORM_CANDLE_SPACING;
    const candleCount = Math.floor(width / candleSize);
    const drawnExtent = candleCount * candleSize - WAVEFORM_CANDLE_SPACING;
    if (drawnExtent <= 0) {
      return;
    }
    seekTo(clamp(x / drawnExtent, 0, 1) * duration);
  });

  // throttled so scrubbing doesn't spam the native player with seeks
  const throttledSeekToWaveformX = useMemo(
    () => throttle(seekToWaveformX, 100),
    [seekToWaveformX]
  );

  const seekGesture = useMemo(() => {
    const hitSlop = { top: 12, bottom: 12 };
    const tap = Gesture.Tap()
      .runOnJS(true)
      .hitSlop(hitSlop)
      .onEnd((e) => seekToWaveformX(e.x));
    const pan = Gesture.Pan()
      .runOnJS(true)
      .hitSlop(hitSlop)
      // activate on horizontal drags only, leaving vertical scrolling to the
      // channel list
      .activeOffsetX([-10, 10])
      .failOffsetY([-10, 10])
      // pause a playing memo while scrubbing, resume on release
      .onStart(() => beginScrub())
      .onUpdate((e) => throttledSeekToWaveformX(e.x))
      .onEnd((e) => {
        throttledSeekToWaveformX.cancel();
        seekToWaveformX(e.x);
      })
      .onFinalize(() => endScrub());
    return Gesture.Race(pan, tap);
  }, [seekToWaveformX, throttledSeekToWaveformX, beginScrub, endScrub]);

  const candlePlaybackPosition = useMemo(() => {
    const candleCount = block.voiceMemo.waveformPreview
      ? block.voiceMemo.waveformPreview.length
      : DUMMY_WAVEFORM_VALUES.length;
    if (
      progress?.loadState !== 'loaded' ||
      !isThisSourceLoaded ||
      progress.duration === 0
    ) {
      return 0;
    }
    return clamp(
      (progress.currentTime / progress.duration) * candleCount,
      0,
      candleCount
    );
  }, [progress, block.voiceMemo.waveformPreview, isThisSourceLoaded]);

  return (
    <Reference.Frame {...props}>
      <Reference.Header alignItems="center">
        <Reference.Title>
          <Reference.TitleText>Voice Memo</Reference.TitleText>
        </Reference.Title>

        <Reference.TitleIcon type="Wave" color="$primaryText" />
      </Reference.Header>

      <Reference.Body
        flexDirection="column"
        alignItems="stretch"
        gap="$l"
        padding="$l"
        // Reference.Body definition sets `pointerEvents: none`
        pointerEvents="auto"
      >
        <XStack gap="$xl" alignItems="center">
          <Pressable
            backgroundColor="$background"
            width="$4xl"
            aspectRatio={1}
            alignItems="center"
            justifyContent="center"
            borderRadius={8}
            cursor="pointer"
            hoverStyle={{ backgroundColor: '$positiveBackground' }}
            pressStyle={{ opacity: 0.5 }}
            onPress={() => {
              if (status === null || status === 'paused') {
                trackEvent(AnalyticsEvent.VoiceMemoPlaybackRequested);
              }
              togglePlayback();
            }}
          >
            {(() => {
              switch (status) {
                case null:
                  return <Icon type={'Play'} color="$primaryText" />;
                case 'loading':
                  return <ActivityIndicator />;
                case 'playing':
                  return <Icon type={'Stop'} color="$primaryText" />;
                case 'paused':
                  return <Icon type={'Play'} color="$primaryText" />;
              }
            })()}
          </Pressable>
          <XStack flex={1} gap={9} alignItems="center">
            <GestureDetector gesture={seekGesture}>
              <View
                flex={1}
                // expands UIKit hit testing so slop touches reach the
                // gesture handler on iOS; the gestures' own hitSlop covers
                // RNGH's bounds check (and Android)
                hitSlop={{ top: 12, bottom: 12 }}
                onLayout={(e) => {
                  waveformWidthRef.current = e.nativeEvent.layout.width;
                }}
              >
                <Waveform
                  candleWidth={WAVEFORM_CANDLE_WIDTH}
                  candleSpacing={WAVEFORM_CANDLE_SPACING}
                  candlePlaybackPosition={candlePlaybackPosition}
                  values={
                    block.voiceMemo.waveformPreview ?? DUMMY_WAVEFORM_VALUES
                  }
                  // the Skia canvas would otherwise capture touches meant for
                  // the seek gesture
                  style={{ height: 22, pointerEvents: 'none' }}
                />
              </View>
            </GestureDetector>
            {block.voiceMemo.duration != null && (
              <Text size="$label/s" color="$secondaryText">
                {progress?.loadState === 'loaded'
                  ? makePrettyTimeFromMs(progress.currentTime * 1000)
                  : makePrettyTimeFromMs(block.voiceMemo.duration * 1000)}
              </Text>
            )}
          </XStack>
        </XStack>

        {block.voiceMemo.transcription && (
          <VoiceMemoTranscription
            transcription={block.voiceMemo.transcription}
          />
        )}
      </Reference.Body>
    </Reference.Frame>
  );
}

function VoiceMemoTranscription({ transcription }: { transcription: string }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <XStack gap="$s" alignItems="baseline">
      <Text
        flex={1}
        size="$label/m"
        numberOfLines={expanded ? undefined : 1}
        ellipsizeMode="tail"
        selectable
      >
        {transcription}
      </Text>
      {!expanded && (
        <Pressable onPress={() => setExpanded(true)}>
          <Text size="$label/m" color="$tertiaryText">
            See more
          </Text>
        </Pressable>
      )}
    </XStack>
  );
}

export function FileUploadBlock({
  block,
  ...passedProps
}: ForwardingProps<
  typeof FileUploadPreview,
  { block: cn.FileUploadBlockData },
  'file'
>) {
  return <FileUploadPreview file={block.file} {...passedProps} />;
}

export function BigEmojiBlock({
  block,
  ...props
}: { block: cn.BigEmojiBlockData } & ComponentProps<typeof BigEmojiText>) {
  return <BigEmojiText {...props}>{block.emoji}</BigEmojiText>;
}

const BigEmojiText = styled(Text, {
  size: '$emoji/l',
  flexWrap: 'wrap',
  trimmed: true,
});

export function LinkBlock({
  block,
  imageProps,
  renderDescription = true,
  renderTitle = true,
  renderImage = true,
  clickable = true,
  ...props
}: {
  block: cn.LinkBlockData;
  clickable?: boolean;
  renderDescription?: boolean;
  renderTitle?: boolean;
  renderImage?: boolean;
  imageProps?: ComponentProps<typeof ContentImage>;
} & ComponentProps<typeof Reference.Frame>) {
  const urlIsValid = useMemo(() => isValidUrl(block.url), [block.url]);

  const domain = useMemo(() => {
    if (!urlIsValid) {
      return block.url;
    }

    const url = new URL(block.url);
    return url.hostname;
  }, [block.url, urlIsValid]);

  const onPress = useCallback(() => {
    if (!urlIsValid) {
      return;
    }

    trackEvent(AnalyticsEvent.ExternalLinkOpened);

    if (Platform.OS === 'web') {
      window.open(block.url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(block.url);
    }
  }, [block.url, urlIsValid]);

  if (!urlIsValid) {
    return (
      <Reference.Frame {...props}>
        <Reference.Header>
          <Reference.Title>
            <Icon type="Link" color="$tertiaryText" customSize={[12, 12]} />
            <Reference.TitleText>Invalid URL</Reference.TitleText>
          </Reference.Title>
        </Reference.Header>
        <Reference.Body>
          <View padding="$xl">
            <Text size="$label/m" color="$secondaryText">
              {block.url}
            </Text>
          </View>
        </Reference.Body>
      </Reference.Frame>
    );
  }

  return (
    <Reference.Frame {...props} onPress={clickable ? onPress : undefined}>
      <Reference.Header>
        <Reference.Title>
          <Icon type="Link" color="$tertiaryText" customSize={[12, 12]} />
          <Reference.TitleText>{domain}</Reference.TitleText>
        </Reference.Title>
      </Reference.Header>
      <Reference.Body>
        {renderImage && block.previewImageUrl && (
          <ContentImage
            fallback={null}
            source={block.previewImageUrl}
            flex={1}
            aspectRatio={2}
            flexShrink={0}
            width="100%"
            contentFit="cover"
            contentPosition="center"
            {...imageProps}
          />
        )}
        <YStack flex={0} padding="$xl" gap="$xl">
          <YStack gap="$s">
            <Text fontWeight="500" color="$secondaryText">
              {block.siteName && block.siteName.length > 0
                ? block.siteName
                : domain}
            </Text>
            {renderTitle && (
              <Text size="$label/m" numberOfLines={1}>
                {block.title && block.title.length > 0
                  ? block.title
                  : block.url}
              </Text>
            )}
          </YStack>
          {block.description && renderDescription && (
            <Text size="$label/s" color="$secondaryText">
              {block.description}
            </Text>
          )}
        </YStack>
      </Reference.Body>
    </Reference.Frame>
  );
}

export function VideoBlock({
  block,
  ...props
}: { block: cn.VideoBlockData } & Omit<
  ComponentProps<typeof VideoPreview>,
  'video'
>) {
  return <VideoPreview video={block.video} {...props} />;
}

export function ImageBlock({
  block,
  imageProps,
  maxWindowHeightFraction,
  ...props
}: {
  block: cn.ImageBlockData;
  imageProps?: ComponentProps<typeof ContentImage>;
  /**
   * Share of the window height this image may occupy, so a very tall image
   * cannot claim an unbounded amount of vertical space. Callers that scroll
   * their content (conversations) set this; full-bleed surfaces leave it unset
   * and render at the natural ratio however tall that is. An image over the cap
   * is narrowed until it fits, keeping its proportions and all of its content,
   * and opens at full size in the image viewer.
   */
  maxWindowHeightFraction?: number;
} & ComponentProps<typeof View>) {
  const { getImageViewerId, onPressImage, onLongPress } = useContentContext();
  const [dimensions, setDimensions] = useState(() => {
    const known =
      block.width && block.height
        ? { width: block.width, height: block.height }
        : loadedImageSizes.get(block.src);
    return {
      width: known?.width || null,
      height: known?.height || null,
      aspect: known ? known.width / known.height : null,
    };
  });

  // Until the picture arrives, its box is filled so it reads as an image
  // loading rather than as a gap in the conversation.
  const [isLoaded, setIsLoaded] = useState(() =>
    imagesLoadedThisSession.has(block.src)
  );

  const isInsideReference = useContext(IsInsideReferenceContext);

  const handlePress = useCallback(() => {
    onPressImage?.(block.src);
  }, [block.src, onPressImage]);

  const handleImageLoaded = useCallback(
    (e: ImageLoadEventData) => {
      noteImageLoadedThisSession(block.src);
      if (!(block.width && block.height)) {
        rememberLoadedImageSize(block.src, e.source.width, e.source.height);
      }
      const aspect = e.source.width / e.source.height;
      setDimensions({
        width: e.source.width,
        height: e.source.height,
        aspect,
      });
      setIsLoaded(true);
    },
    [block.height, block.src, block.width]
  );

  const shouldUseAspectRatio = imageProps?.aspectRatio !== 'unset';
  const viewerId = getImageViewerId?.(block.src);

  // Two callers, one calculation. Web chat caps images with fixed pixel
  // numbers; a scrolling native surface caps the share of the window one may
  // take, which needs the column it is actually in -- a fixed number tuned to a
  // phone leaves a tablet column unbounded, and height alone cannot be capped
  // without either cropping the picture or letterboxing it.
  const propMaxWidth = imageProps?.maxWidth;
  const propMaxHeight = imageProps?.maxHeight;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const maxHeight = resolveImageMaxHeight({
    windowHeight,
    maxWindowHeightFraction,
  });
  const needsColumnWidth = shouldMeasureColumn({
    windowWidth,
    maxHeight,
    naturalAspectRatio: dimensions.aspect,
    naturalPixelWidth: dimensions.width,
  });
  const [columnWidth, setColumnWidth] = useState<number | null>(null);
  const handleColumnLayout = useCallback((e: LayoutChangeEvent) => {
    const { width } = e.nativeEvent.layout;
    setColumnWidth((current) =>
      current != null && Math.abs(current - width) < 1 ? current : width
    );
  }, []);
  const constrainedSize = useMemo(
    () =>
      resolveConstrainedImageSize({
        maxWidth: needsColumnWidth ? columnWidth : numericStyle(propMaxWidth),
        maxHeight: needsColumnWidth ? maxHeight : numericStyle(propMaxHeight),
        naturalAspectRatio: dimensions.aspect,
        // Only the measured path holds an image to its own pixels; the
        // fixed-cap callers have always been free to scale one up to their box.
        naturalPixelWidth: needsColumnWidth ? dimensions.width : null,
      }),
    [
      needsColumnWidth,
      columnWidth,
      maxHeight,
      propMaxWidth,
      propMaxHeight,
      dimensions.aspect,
      dimensions.width,
    ]
  );

  // When using constrained sizing, strip maxWidth/maxHeight from imageProps
  // so they don't override responsive sizing on narrow viewports.
  const {
    maxWidth: _imageMaxWidth,
    maxHeight: _imageMaxHeight,
    ...remainingImageProps
  } = imageProps ?? {};

  const imagePressable = (
    <Pressable
      overflow="hidden"
      onPress={handlePress}
      onLongPress={onLongPress}
      {...props}
      {...(isLoaded
        ? {}
        : { backgroundColor: '$secondaryBackground', borderRadius: '$s' })}
      {...(constrainedSize
        ? {
            alignSelf: 'flex-start' as const,
            width: constrainedSize.width,
            height: constrainedSize.height,
            maxWidth: '100%',
          }
        : {
            ...(dimensions.width ? { maxWidth: dimensions.width } : {}),
            // Only reached while a column that needs measuring reports its
            // width. Holds the row's final height so nothing reflows, and stays
            // invisible because the width is not known yet.
            ...(needsColumnWidth ? { maxHeight, opacity: 0 } : {}),
          })}
    >
      <ContentImage
        source={{
          uri: block.src,
        }}
        {...(constrainedSize ? { width: '100%', height: '100%' } : {})}
        {...(shouldUseAspectRatio && !constrainedSize
          ? { aspectRatio: dimensions.aspect || UNKNOWN_IMAGE_ASPECT_RATIO }
          : {})}
        {...(isInsideReference
          ? {
              maxHeight: 250,
              resizeMode: 'contain',
            }
          : {})}
        contentFit="contain"
        borderRadius="$s"
        alt={block.alt}
        onLoad={handleImageLoaded}
        {...(constrainedSize ? remainingImageProps : imageProps)}
      />
    </Pressable>
  );

  // The viewer transitions from the pressable itself, so the trigger stays
  // wrapped tightly around it and the width probe goes outside.
  const triggered = viewerId ? (
    <GestureTrigger id={viewerId}>{imagePressable}</GestureTrigger>
  ) : (
    imagePressable
  );

  if (!needsColumnWidth) {
    return triggered;
  }

  // Full-width probe for the column's width; the image sizes itself to what
  // this reports rather than assuming the window is the column.
  return (
    <RNView style={styles.measureColumn} onLayout={handleColumnLayout}>
      {triggered}
    </RNView>
  );
}

// The box an image with no stored size holds until it loads. A square the
// width of the column left a screenful of nothing when the reader followed new
// posts to the end; this is closer to most photos and screenshots, so the row
// changes less once the real size is known.
const UNKNOWN_IMAGE_ASPECT_RATIO = 4 / 3;

// The sizes of images with no stored size that have loaded, kept across
// launches. Without it, every render of such an image (a row recycled, a
// conversation opened again, the app relaunched) started from the
// placeholder's shape and changed height once the cached picture loaded.
const loadedImageSizes = new Map<string, { width: number; height: number }>();
const imageSizesLogger = createDevLogger('loadedImageSizes', false);
const MAX_REMEMBERED_IMAGE_SIZES = 500;
const SAVE_IMAGE_SIZES_DELAY_MS = 2000;
// Images that loaded in this session are likely still in memory and draw in
// the first frame, so they skip the loading fill. A size kept from an earlier
// launch says nothing about that.
const imagesLoadedThisSession = new Set<string>();

function noteImageLoadedThisSession(src: string) {
  imagesLoadedThisSession.delete(src);
  imagesLoadedThisSession.add(src);
  if (imagesLoadedThisSession.size > MAX_REMEMBERED_IMAGE_SIZES) {
    const oldest = imagesLoadedThisSession.values().next().value;
    if (oldest !== undefined) {
      imagesLoadedThisSession.delete(oldest);
    }
  }
}

function rememberLoadedImageSize(src: string, width: number, height: number) {
  if (!(width > 0 && height > 0)) {
    return;
  }
  const known = loadedImageSizes.get(src);
  loadedImageSizes.delete(src);
  loadedImageSizes.set(src, { width, height });
  trimLoadedImageSizes();
  if (known?.width !== width || known?.height !== height) {
    scheduleSaveLoadedImageSizes();
  }
}

function trimLoadedImageSizes() {
  while (loadedImageSizes.size > MAX_REMEMBERED_IMAGE_SIZES) {
    const oldest = loadedImageSizes.keys().next().value;
    if (oldest === undefined) {
      return;
    }
    loadedImageSizes.delete(oldest);
  }
}

let saveImageSizesTimeout: ReturnType<typeof setTimeout> | undefined;
function scheduleSaveLoadedImageSizes() {
  clearTimeout(saveImageSizesTimeout);
  saveImageSizesTimeout = setTimeout(() => {
    db.loadedImageSizes
      .setValue(
        [...loadedImageSizes].map(([src, { width, height }]) => [
          src,
          width,
          height,
        ])
      )
      .catch((error) => {
        imageSizesLogger.trackError('failed to save loaded image sizes', error);
      });
  }, SAVE_IMAGE_SIZES_DELAY_MS);
}

// Storage is reset on logout. The sizes in memory, and a save still waiting,
// belong to the account that left and must not be written back for the next.
db.registerStorageItemListener<[string, number, number][]>(
  db.loadedImageSizes.config.key,
  async (value) => {
    if (value.length === 0) {
      clearTimeout(saveImageSizesTimeout);
      loadedImageSizes.clear();
      imagesLoadedThisSession.clear();
    }
  }
);

// Sizes measured this session are newer than the stored ones, so they stay
// at the recent end.
function restoreLoadedImageSizes(stored: [string, number, number][]) {
  const thisSession = [...loadedImageSizes];
  loadedImageSizes.clear();
  for (const [src, width, height] of stored) {
    if (width > 0 && height > 0) {
      loadedImageSizes.set(src, { width, height });
    }
  }
  for (const [src, size] of thisSession) {
    loadedImageSizes.delete(src);
    loadedImageSizes.set(src, size);
  }
  trimLoadedImageSizes();
}

try {
  db.loadedImageSizes
    .getValue()
    .then((stored) => {
      if (Array.isArray(stored)) {
        restoreLoadedImageSizes(stored);
      }
    })
    .catch((error) => {
      imageSizesLogger.trackError(
        'failed to restore loaded image sizes',
        error
      );
    });
} catch {
  // Storage isn't available, as in some tests; sizes last the session.
}

const numericStyle = (value: unknown) =>
  typeof value === 'number' ? value : null;

const styles = StyleSheet.create({
  // Full width so the layout reports the column, and flex-start so the trigger
  // node inside shrink-wraps the image -- the viewer zooms from that node, and
  // a stretched one hands it a rect wider than the picture being tapped.
  measureColumn: { width: '100%', alignItems: 'flex-start' },
});

const ContentImage = styled(Image, {
  name: 'ContentImage',
  width: '100%',
});

export function RuleBlock({
  block: _block,
  ...props
}: { block: cn.RuleBlockData } & ComponentProps<typeof Rule>) {
  return <Rule {...props} />;
}

const Rule = styled(View, {
  borderBottomWidth: 1,
  borderColor: '$border',
});

export function BlockquoteBlock({
  block,
  ...props
}: { block: cn.BlockquoteBlockData } & ComponentProps<typeof YStack>) {
  return (
    <YStack paddingLeft="$l" {...props}>
      <BlockquoteSideBorder />
      <LineRenderer inlines={block.content} color={'$tertiaryText'} />
    </YStack>
  );
}

export function HeaderBlock({
  block,
  ...props
}: { block: cn.HeaderBlockData } & ComponentProps<typeof HeaderText>) {
  return (
    <HeaderText render={block.level} level={block.level} {...props}>
      {block.children.map((con, i) => (
        <InlineRenderer key={`${con}-${i}`} inline={con} />
      ))}
    </HeaderText>
  );
}

export const HeaderText = styled(Text, {
  variants: {
    level: {
      h1: {
        fontSize: 24,
        fontWeight: 'bold',
      },
      h2: {
        fontSize: 20,
        fontWeight: 'bold',
      },
      h3: {
        fontSize: 16,
        fontWeight: 'bold',
      },
      h4: {
        fontSize: 14,
        fontWeight: 'bold',
      },
      h5: {
        fontSize: 12,
        fontWeight: 'bold',
      },
      h6: {
        fontSize: 10,
        fontWeight: 'bold',
      },
    },
  } as const,
});
HeaderText.displayName = 'HeaderText';

function alignToTextAlign(
  align: cn.TableAlignment | null | undefined
): 'left' | 'center' | 'right' | 'auto' {
  if (align === 'left' || align === 'center' || align === 'right') return align;
  return 'auto';
}

const TABLE_MAX_COLUMN_WIDTH = 280;

export function TableBlock({ block }: { block: cn.TableBlockData }) {
  const columnCount = Math.max(
    block.header.cells.length,
    ...block.rows.map((r) => r.cells.length)
  );
  const allRows = [block.header, ...block.rows];

  const cellRefs = useRef<Map<string, Pick<ViewInstance, 'measure'>>>(
    new Map()
  );
  const [columnWidths, setColumnWidths] = useState<number[] | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number | null>(null);

  // Reset measurement when the table's actual content changes. We can't key
  // on `block` reference — upstream memoization invalidates often enough
  // (every time the `post` object gets a new ref from the data layer) that
  // a [block]-dep reset clears measurement mid-flight and the table never
  // converges to aligned columns. Fingerprint the cell content itself so
  // edits that change rendered width (e.g. "iii" → "WWW", swapped emoji,
  // re-styled inlines) invalidate the cache while pure reference churn
  // over equivalent content is a no-op.
  const contentKey = useMemo(
    () =>
      JSON.stringify([
        block.header.cells.map((c) => c.content),
        block.rows.map((r) => r.cells.map((c) => c.content)),
        block.align,
      ]),
    [block]
  );
  const lastContentKeyRef = useRef(contentKey);
  if (lastContentKeyRef.current !== contentKey) {
    lastContentKeyRef.current = contentKey;
    if (columnWidths !== null) {
      setColumnWidths(null);
    }
  }

  // Measure each cell imperatively after first paint. `View.measure` reports
  // post-layout dimensions deterministically, even when an `onLayout`-driven
  // pipeline would race against upstream re-renders and miss events.
  useLayoutEffect(() => {
    if (columnWidths !== null) return;
    const widths: number[] = new Array(columnCount).fill(0);
    let pending = 0;
    let resolved = 0;
    let cancelled = false;
    for (let row = 0; row < allRows.length; row++) {
      for (let col = 0; col < columnCount; col++) {
        const ref = cellRefs.current.get(`${row}-${col}`);
        if (!ref) continue;
        pending++;
        ref.measure((_x, _y, w) => {
          if (cancelled) return;
          if (w > widths[col]) widths[col] = w;
          resolved++;
          if (resolved === pending) {
            setColumnWidths(
              widths.map((cw) => Math.min(cw, TABLE_MAX_COLUMN_WIDTH))
            );
          }
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [columnWidths, columnCount, allRows.length, contentKey]);

  const setCellRef = useCallback(
    (rowIdx: number, colIdx: number) =>
      (node: Pick<ViewInstance, 'measure'> | null) => {
        const key = `${rowIdx}-${colIdx}`;
        if (node) {
          cellRefs.current.set(key, node);
        } else {
          cellRefs.current.delete(key);
        }
      },
    []
  );

  const totalWidth = columnWidths?.reduce((a, b) => a + b, 0);
  const tableWidth =
    totalWidth == null || viewportWidth == null
      ? totalWidth
      : Math.max(totalWidth, viewportWidth);

  // Use react-native-gesture-handler's ScrollView so horizontal pans aren't
  // swallowed by the vertical FlatList that wraps each chat message —
  // RN's stock ScrollView shares the JS responder system with the parent and
  // loses the gesture race; the GH version uses native gesture recognizers.
  // On web the scrollbar is the only cue that a wide table continues past the
  // edge; base.css keys on the testID to keep it drawn under overlay
  // scrollbars too.
  return (
    <GHScrollView
      horizontal
      testID="TableScrollView"
      style={{ width: '100%', maxWidth: '100%' }}
      showsHorizontalScrollIndicator={Platform.OS === 'web'}
      onLayout={(event) => {
        const width = Math.ceil(event.nativeEvent.layout.width);
        setViewportWidth((current) => (current === width ? current : width));
      }}
    >
      <YStack {...(tableWidth != null ? { width: tableWidth } : {})}>
        {allRows.map((row, rowIdx) => {
          const isHeader = rowIdx === 0;
          return (
            <XStack
              key={rowIdx}
              width="100%"
              flexShrink={0}
              borderBottomWidth={rowIdx < allRows.length - 1 ? 1 : 0}
              borderColor="$border"
            >
              {Array.from({ length: columnCount }).map((_, colIdx) => {
                const cell = row.cells[colIdx] ?? { content: [] };
                const align = block.align[colIdx] ?? null;
                const textAlign = alignToTextAlign(align);
                const colWidth = columnWidths?.[colIdx];
                return (
                  <MeasurableView
                    key={colIdx}
                    ref={setCellRef(rowIdx, colIdx)}
                    flexShrink={0}
                    paddingVertical="$xl"
                    paddingLeft={colIdx === 0 ? 0 : '$l'}
                    paddingRight="$l"
                    {...(colWidth != null
                      ? { width: colWidth }
                      : { maxWidth: TABLE_MAX_COLUMN_WIDTH })}
                  >
                    <LineRenderer
                      inlines={cell.content}
                      size="$label/m"
                      textAlign={textAlign}
                      {...(isHeader ? { color: '$tertiaryText' } : {})}
                    />
                  </MeasurableView>
                );
              })}
            </XStack>
          );
        })}
      </YStack>
    </GHScrollView>
  );
}

export type BlockRenderer<T extends cn.BlockData> = (props: {
  block: T;
}) => React.ReactNode;

export type BlockRendererConfig = {
  [K in cn.BlockType]: BlockRenderer<cn.BlockFromType<K>>;
} & {
  blockWrapper: (
    props: PropsWithChildren<{
      block: cn.BlockData;
    }>
  ) => React.ReactNode;
  lineText: (props: ComponentProps<typeof LineText>) => React.ReactNode;
};

export const defaultBlockRenderers: BlockRendererConfig = {
  blockWrapper: BlockWrapper,
  lineText: LineText,
  blockquote: BlockquoteBlock,
  paragraph: ParagraphBlock,
  a2ui: () => null,
  'browser-card': BrowserCardBlock,
  link: LinkBlock,
  image: ImageBlock,
  video: VideoBlock,
  reference: ReferenceBlock,
  code: CodeBlock,
  header: HeaderBlock,
  rule: RuleBlock,
  list: ListBlock,
  bigEmoji: BigEmojiBlock,
  file: FileUploadBlock,
  voicememo: VoiceMemoBlock,
  table: TableBlock,
};

// `ComponentType` alone means `ComponentType<{}>`, which TypeScript 7 rejects
// for components that declare required props.
type BlockSettings<T extends ComponentType<any>> = Partial<
  ComponentProps<T>
> & {
  wrapperProps?: Partial<ComponentProps<typeof BlockWrapper>>;
};

export type DefaultRendererProps = {
  blockWrapper: Partial<ComponentProps<typeof BlockWrapper>>;
  lineText: Partial<ComponentProps<typeof LineText>>;
  blockquote: BlockSettings<typeof BlockquoteBlock>;
  paragraph: BlockSettings<typeof ParagraphBlock>;
  a2ui: BlockSettings<typeof A2UIBlock>;
  'browser-card': BlockSettings<typeof BrowserCardBlock>;
  link: BlockSettings<typeof LinkBlock>;
  image: BlockSettings<typeof ImageBlock>;
  video: BlockSettings<typeof VideoBlock>;
  reference: BlockSettings<typeof ReferenceBlock>;
  code: BlockSettings<typeof CodeBlock>;
  header: BlockSettings<typeof HeaderBlock>;
  rule: BlockSettings<typeof RuleBlock>;
  list: BlockSettings<typeof ListBlock>;
  bigEmoji: BlockSettings<typeof BigEmojiBlock>;
  file: BlockSettings<typeof FileUploadBlock>;
  voicememo: BlockSettings<typeof VoiceMemoBlock>;
  table: BlockSettings<typeof TableBlock>;
};

interface BlockRendererContextValue {
  renderers?: Partial<BlockRendererConfig>;
  settings?: Partial<DefaultRendererProps>;
}

const BlockRendererContext = createContext<BlockRendererContextValue>({});

export const BlockRendererProvider = React.memo(function BlockRendererProvider({
  children,
  ...props
}: PropsWithChildren<BlockRendererContextValue>) {
  return (
    <BlockRendererContext.Provider value={props}>
      {children}
    </BlockRendererContext.Provider>
  );
});

export function BlockRenderer({ block }: { block: cn.BlockData }) {
  const { renderers, settings: defaultProps } =
    useContext(BlockRendererContext);
  const Wrapper = renderers?.blockWrapper ?? BlockWrapper;
  const Renderer = (renderers?.[block.type] ??
    defaultBlockRenderers[block.type]) as BlockRenderer<typeof block>;
  const { wrapperProps, ...defaultPropsForBlock } =
    defaultProps?.[block.type] ?? {};
  const defaultPropsForBlockWrapper = defaultProps?.blockWrapper;

  return (
    <Wrapper {...defaultPropsForBlockWrapper} {...wrapperProps} block={block}>
      <Renderer {...defaultPropsForBlock} block={block} />
    </Wrapper>
  );
}
